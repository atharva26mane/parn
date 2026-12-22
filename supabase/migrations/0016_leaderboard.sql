-- How this ran on Parn's live project (22 Dec 2026): Supabase's apply step waited for an Allow that never reached
-- the owner, so he ran it in the SQL editor. An older draft went in first; supabase/history/0016_fix_live.sql then
-- brought it to exactly this version, and 0016b followed. A fresh project runs this file and then 0016b.
begin;

-- 0016: friends row and leaderboard, as in Daily Log Next (its DATA.md 2.3), for Parn.
-- Owner said OK on 21 Dec 2026, after these checks: execute only for signed-in users; the user always comes from
-- auth.uid(); security definer functions have a fixed search_path; one score row per user per week; boards never
-- return user ids or emails; invite codes random and 8 characters; rows go when the user is deleted; a group whose
-- owner leaves passes to another member or is deleted; nickname length limited.
-- Add-only: four new tables, a private schema with two helpers, and twelve new functions. Nothing existing changes.
-- Differences from Daily Log Next: no admin approval (Parn has none); invite codes are 8 characters, not 6.

-- 1. Who takes part, under which name, and whether they show on the public board.
create table if not exists public.lb_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(trim(nickname)) between 2 and 20),
  anonymous boolean not null default false,
  in_global boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. One row per person per week (week = that Monday): points 0-700, up to seven daily scores, perfect days 0-7.
create table if not exists public.lb_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  week date not null,
  points int not null default 0 check (points between 0 and 700),
  daily int[] not null default '{}' check (cardinality(daily) <= 7),
  perfect int not null default 0 check (perfect between 0 and 7),
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

-- 3. Friend groups, joined with an 8-character code. The owner goes to null for a moment when their account is
--    deleted; the trigger below then hands the group on or deletes it.
create table if not exists public.lb_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 24),
  code text not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$'),
  owner uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.lb_group_members (
  group_id uuid not null references public.lb_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Row security: each signed-in person can read only their own rows directly. Everything else goes through the
-- functions below, and nobody can write these tables directly.
alter table public.lb_members enable row level security;
alter table public.lb_scores enable row level security;
alter table public.lb_groups enable row level security;
alter table public.lb_group_members enable row level security;
create policy lb_members_read_own on public.lb_members for select to authenticated using (user_id = (select auth.uid()));
create policy lb_scores_read_own on public.lb_scores for select to authenticated using (user_id = (select auth.uid()));
create policy lb_group_members_read_own on public.lb_group_members for select to authenticated using (user_id = (select auth.uid()));
create policy lb_groups_read_own on public.lb_groups for select to authenticated
  using (exists (select 1 from public.lb_group_members gm where gm.group_id = lb_groups.id and gm.user_id = (select auth.uid())));
revoke all on public.lb_members, public.lb_scores, public.lb_groups, public.lb_group_members from anon;
revoke insert, update, delete, truncate, references, trigger on public.lb_members, public.lb_scores, public.lb_groups, public.lb_group_members from authenticated;

-- Helpers live in a private schema that the app's API does not show and nobody but the owner can call.
create schema if not exists lb_private;
revoke all on schema lb_private from public, anon, authenticated;

-- The name shown on a board: the nickname, or "Anonymous Fox" and the like for anonymous members.
create or replace function lb_private.display_name(p_user uuid, p_nick text, p_anon boolean) returns text
language sql immutable set search_path = '' as $$
  select case when p_anon
    then 'Anonymous ' || (array['Fox','Owl','Otter','Panda','Koala','Tiger','Heron','Lynx'])[1 + abs(hashtext(p_user::text)) % 8]
    else p_nick end;
$$;

-- An 8-character invite code from the operating system's random source.
create or replace function lb_private.new_code() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 31), 1), '' order by i)
    from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) as i;
$$;

-- When someone leaves a group (or their account is deleted) and they owned it: the longest-standing member
-- becomes the owner, or the group is deleted when nobody is left.
create or replace function lb_private.after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.lb_groups g
     set owner = (select gm.user_id from public.lb_group_members gm where gm.group_id = old.group_id order by gm.joined_at, gm.user_id limit 1)
   where g.id = old.group_id and (g.owner = old.user_id or g.owner is null);
  delete from public.lb_groups g
   where g.id = old.group_id and not exists (select 1 from public.lb_group_members gm where gm.group_id = old.group_id);
  return null;
end;
$$;
revoke all on all functions in schema lb_private from public, anon, authenticated;

create trigger lb_member_left after delete on public.lb_group_members
  for each row execute function lb_private.after_member_left();

create or replace function public.lb_me() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select json_build_object('member', true, 'nickname', m.nickname, 'anonymous', m.anonymous, 'in_global', m.in_global)
       from public.lb_members m where m.user_id = (select auth.uid())),
    json_build_object('member', false));
$$;

create or replace function public.lb_join(p_nick text, p_anon boolean, p_global boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.lb_members (user_id, nickname, anonymous, in_global)
  values (auth.uid(), trim(p_nick), coalesce(p_anon, false), coalesce(p_global, true))
  on conflict (user_id) do update set nickname = excluded.nickname, anonymous = excluded.anonymous, in_global = excluded.in_global;
end;
$$;

create or replace function public.lb_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.lb_group_members where user_id = (select auth.uid());
  delete from public.lb_scores where user_id = (select auth.uid());
  delete from public.lb_members where user_id = (select auth.uid());
$$;

-- One row per user per week: a second submit for the same week updates it.
create or replace function public.lb_submit(p_week date, p_points int, p_daily int[], p_perfect int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lb_members where user_id = auth.uid()) then return; end if;
  insert into public.lb_scores (user_id, week, points, daily, perfect, updated_at)
  values (auth.uid(), p_week, least(greatest(coalesce(p_points, 0), 0), 700),
          coalesce((select array_agg(least(greatest(coalesce(x, 0), 0), 100) order by i) from unnest(coalesce(p_daily, '{}'::int[])) with ordinality as d(x, i) where i <= 7), '{}'::int[]),
          least(greatest(coalesce(p_perfect, 0), 0), 7), now())
  on conflict (user_id, week) do update set points = excluded.points, daily = excluded.daily, perfect = excluded.perfect, updated_at = now();
end;
$$;

-- The public board: the top 50 people who show on it, and me. Names only, never ids or emails.
create or replace function public.lb_global(p_week date)
returns table (rank int, name text, anon boolean, points int, daily int[], perfect int, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with r as (
    select m.user_id, m.nickname, m.anonymous, s.points, s.daily, s.perfect,
           rank() over (order by s.points desc, s.perfect desc)::int as rk
      from public.lb_members m join public.lb_scores s on s.user_id = m.user_id and s.week = p_week
     where m.in_global and (select auth.uid()) is not null
  )
  select rk, lb_private.display_name(user_id, nickname, anonymous), anonymous, points, daily, perfect, user_id = (select auth.uid())
    from r where rk <= 50 or user_id = (select auth.uid()) order by rk, nickname;
$$;

-- A group's board: everyone in the group, with 0 points when they have no score this week.
create or replace function public.lb_group_board(p_group uuid, p_week date)
returns table (rank int, name text, anon boolean, points int, daily int[], perfect int, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lb_group_members where group_id = p_group and user_id = auth.uid()) then
    raise exception 'not in this group';
  end if;
  return query
    with r as (
      select m.user_id as uid, m.nickname as nick, m.anonymous as an, coalesce(s.points, 0) as pts, s.daily as dly, coalesce(s.perfect, 0) as pf
        from public.lb_group_members g join public.lb_members m on m.user_id = g.user_id
        left join public.lb_scores s on s.user_id = g.user_id and s.week = p_week
       where g.group_id = p_group
    )
    select (rank() over (order by r.pts desc, r.pf desc))::int, lb_private.display_name(r.uid, r.nick, r.an), r.an, r.pts, r.dly, r.pf, r.uid = auth.uid()
      from r order by 1, r.nick;
end;
$$;

create or replace function public.lb_my_groups()
returns table (id uuid, name text, code text, members int)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code, (select count(*)::int from public.lb_group_members x where x.group_id = g.id)
    from public.lb_groups g join public.lb_group_members gm on gm.group_id = g.id
   where gm.user_id = (select auth.uid()) order by g.created_at;
$$;

create or replace function public.lb_create_group(p_name text)
returns table (id uuid, name text, code text)
language plpgsql security definer set search_path = '' as $$
declare v_code text; v_id uuid;
begin
  if not exists (select 1 from public.lb_members where user_id = auth.uid()) then raise exception 'join the leaderboard first'; end if;
  if (select count(*) from public.lb_groups g where g.owner = auth.uid()) >= 5 then raise exception 'you can make up to 5 groups'; end if;
  loop
    v_code := lb_private.new_code();
    exit when not exists (select 1 from public.lb_groups g where g.code = v_code);
  end loop;
  insert into public.lb_groups (name, code, owner) values (trim(p_name), v_code, auth.uid()) returning public.lb_groups.id into v_id;
  insert into public.lb_group_members (group_id, user_id) values (v_id, auth.uid());
  return query select v_id, trim(p_name), v_code;
end;
$$;

create or replace function public.lb_join_group(p_code text)
returns table (id uuid, name text, code text)
language plpgsql security definer set search_path = '' as $$
declare v_g public.lb_groups;
begin
  if not exists (select 1 from public.lb_members where user_id = auth.uid()) then raise exception 'join the leaderboard first'; end if;
  select * into v_g from public.lb_groups g where g.code = upper(trim(p_code));
  if v_g.id is null then raise exception 'no group with that code'; end if;
  if not exists (select 1 from public.lb_group_members where group_id = v_g.id and user_id = auth.uid())
     and (select count(*) from public.lb_group_members where group_id = v_g.id) >= 50 then
    raise exception 'this group is full';
  end if;
  insert into public.lb_group_members (group_id, user_id) values (v_g.id, auth.uid()) on conflict do nothing;
  return query select v_g.id, v_g.name, v_g.code;
end;
$$;

create or replace function public.lb_leave_group(p_group uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.lb_group_members where group_id = p_group and user_id = (select auth.uid());
$$;

create or replace function public.lb_set_global(p_global boolean) returns void
language sql security definer set search_path = '' as $$
  update public.lb_members set in_global = coalesce(p_global, true) where user_id = (select auth.uid());
$$;

-- An invite preview: the group, how many are in it, who owns it, and whether I am in it or it is full.
create or replace function public.lb_group_peek(p_code text)
returns table (id uuid, name text, code text, members int, inviter text, joined boolean, is_full boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code,
         (select count(*)::int from public.lb_group_members x where x.group_id = g.id),
         coalesce((select lb_private.display_name(m.user_id, m.nickname, m.anonymous) from public.lb_members m where m.user_id = g.owner), ''),
         exists (select 1 from public.lb_group_members x where x.group_id = g.id and x.user_id = (select auth.uid())),
         (select count(*) from public.lb_group_members x where x.group_id = g.id) >= 50
    from public.lb_groups g where g.code = upper(trim(p_code)) and (select auth.uid()) is not null;
$$;

-- Only signed-in people can call these.
do $$
declare f text;
begin
  foreach f in array array[
    'lb_me()', 'lb_join(text, boolean, boolean)', 'lb_leave()', 'lb_submit(date, int, int[], int)',
    'lb_global(date)', 'lb_group_board(uuid, date)', 'lb_my_groups()', 'lb_create_group(text)',
    'lb_join_group(text)', 'lb_leave_group(uuid)', 'lb_set_global(boolean)', 'lb_group_peek(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;


commit;
