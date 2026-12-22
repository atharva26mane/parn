begin;

-- 0016b (22 Dec 2026, owner ran it in the SQL editor after his OK to fix what the advisors flag): answers the Supabase security and performance advisors for the leaderboard.
-- 1. The twelve leaderboard functions run with extra rights so a board can show other people's scores. They move
--    into the private schema, which the app's API does not show; the functions the app calls stay in public with
--    the same names, run with the caller's own rights, and only pass the call on. Same checks as before: signed-in
--    only, the user from auth.uid(), fixed empty search_path.
-- 2. Two indexes for the leaderboard's links to accounts, so deleting an account stays fast.
-- Add-only apart from the twelve public functions, which keep their names, inputs and results.

grant usage on schema lb_private to authenticated;

create or replace function lb_private.lb_me() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select json_build_object('member', true, 'nickname', m.nickname, 'anonymous', m.anonymous, 'in_global', m.in_global)
       from public.lb_members m where m.user_id = (select auth.uid())),
    json_build_object('member', false));
$$;

create or replace function lb_private.lb_join(p_nick text, p_anon boolean, p_global boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.lb_members (user_id, nickname, anonymous, in_global)
  values (auth.uid(), trim(p_nick), coalesce(p_anon, false), coalesce(p_global, true))
  on conflict (user_id) do update set nickname = excluded.nickname, anonymous = excluded.anonymous, in_global = excluded.in_global;
end;
$$;

create or replace function lb_private.lb_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.lb_group_members where user_id = (select auth.uid());
  delete from public.lb_scores where user_id = (select auth.uid());
  delete from public.lb_members where user_id = (select auth.uid());
$$;

create or replace function lb_private.lb_submit(p_week date, p_points int, p_daily int[], p_perfect int) returns void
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

create or replace function lb_private.lb_global(p_week date)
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

create or replace function lb_private.lb_group_board(p_group uuid, p_week date)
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

create or replace function lb_private.lb_my_groups()
returns table (id uuid, name text, code text, members int)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code, (select count(*)::int from public.lb_group_members x where x.group_id = g.id)
    from public.lb_groups g join public.lb_group_members gm on gm.group_id = g.id
   where gm.user_id = (select auth.uid()) order by g.created_at;
$$;

create or replace function lb_private.lb_create_group(p_name text)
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

create or replace function lb_private.lb_join_group(p_code text)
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

create or replace function lb_private.lb_leave_group(p_group uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.lb_group_members where group_id = p_group and user_id = (select auth.uid());
$$;

create or replace function lb_private.lb_set_global(p_global boolean) returns void
language sql security definer set search_path = '' as $$
  update public.lb_members set in_global = coalesce(p_global, true) where user_id = (select auth.uid());
$$;

create or replace function lb_private.lb_group_peek(p_code text)
returns table (id uuid, name text, code text, members int, inviter text, joined boolean, is_full boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.name, g.code,
         (select count(*)::int from public.lb_group_members x where x.group_id = g.id),
         coalesce((select lb_private.display_name(m.user_id, m.nickname, m.anonymous) from public.lb_members m where m.user_id = g.owner), ''),
         exists (select 1 from public.lb_group_members x where x.group_id = g.id and x.user_id = (select auth.uid())),
         (select count(*) from public.lb_group_members x where x.group_id = g.id) >= 50
    from public.lb_groups g where g.code = upper(trim(p_code)) and (select auth.uid()) is not null;
$$;

-- Nothing in the private schema can be called except these twelve, and only by signed-in people.
revoke all on all functions in schema lb_private from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'lb_me()', 'lb_join(text, boolean, boolean)', 'lb_leave()', 'lb_submit(date, int, int[], int)', 'lb_global(date)', 'lb_group_board(uuid, date)', 'lb_my_groups()', 'lb_create_group(text)', 'lb_join_group(text)', 'lb_leave_group(uuid)', 'lb_set_global(boolean)', 'lb_group_peek(text)'
  ] loop
    execute format('grant execute on function lb_private.%s to authenticated', f);
  end loop;
end $$;

-- The functions the app calls: same names, inputs and results, the caller's own rights.

create or replace function public.lb_me()
returns json
language sql security invoker set search_path = '' as $$
  select lb_private.lb_me();
$$;

create or replace function public.lb_join(p_nick text, p_anon boolean, p_global boolean)
returns void
language sql security invoker set search_path = '' as $$
  select lb_private.lb_join(p_nick, p_anon, p_global);
$$;

create or replace function public.lb_leave()
returns void
language sql security invoker set search_path = '' as $$
  select lb_private.lb_leave();
$$;

create or replace function public.lb_submit(p_week date, p_points int, p_daily int[], p_perfect int)
returns void
language sql security invoker set search_path = '' as $$
  select lb_private.lb_submit(p_week, p_points, p_daily, p_perfect);
$$;

create or replace function public.lb_global(p_week date)
returns table (rank int, name text, anon boolean, points int, daily int[], perfect int, is_me boolean)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_global(p_week);
$$;

create or replace function public.lb_group_board(p_group uuid, p_week date)
returns table (rank int, name text, anon boolean, points int, daily int[], perfect int, is_me boolean)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_group_board(p_group, p_week);
$$;

create or replace function public.lb_my_groups()
returns table (id uuid, name text, code text, members int)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_my_groups();
$$;

create or replace function public.lb_create_group(p_name text)
returns table (id uuid, name text, code text)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_create_group(p_name);
$$;

create or replace function public.lb_join_group(p_code text)
returns table (id uuid, name text, code text)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_join_group(p_code);
$$;

create or replace function public.lb_leave_group(p_group uuid)
returns void
language sql security invoker set search_path = '' as $$
  select lb_private.lb_leave_group(p_group);
$$;

create or replace function public.lb_set_global(p_global boolean)
returns void
language sql security invoker set search_path = '' as $$
  select lb_private.lb_set_global(p_global);
$$;

create or replace function public.lb_group_peek(p_code text)
returns table (id uuid, name text, code text, members int, inviter text, joined boolean, is_full boolean)
language sql security invoker set search_path = '' as $$
  select * from lb_private.lb_group_peek(p_code);
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'lb_me()', 'lb_join(text, boolean, boolean)', 'lb_leave()', 'lb_submit(date, int, int[], int)', 'lb_global(date)', 'lb_group_board(uuid, date)', 'lb_my_groups()', 'lb_create_group(text)', 'lb_join_group(text)', 'lb_leave_group(uuid)', 'lb_set_global(boolean)', 'lb_group_peek(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

create index if not exists lb_group_members_user_idx on public.lb_group_members (user_id);
create index if not exists lb_groups_owner_idx on public.lb_groups (owner);

commit;
