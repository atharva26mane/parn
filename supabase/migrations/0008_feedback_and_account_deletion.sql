-- Parn feedback and account deletion (7-day grace). Run once in the Supabase SQL Editor, after 0007_food_fullness.sql.

-- Feedback: people can send, never read back. No health details are asked for.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('feature', 'bug')),
  message text not null check (char_length(message) between 1 and 1000),
  app_version text,
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "feedback_insert_own" on public.feedback;
create policy "feedback_insert_own" on public.feedback for insert with check (user_id = auth.uid());

-- Deletion requests. Signing in again within 7 days cancels the request.
create table if not exists public.account_deletions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table public.account_deletions enable row level security;
-- No policies: only the functions below touch this table.

create or replace function public.request_account_deletion() returns void
language sql security definer set search_path = public as $$
  insert into public.account_deletions (user_id, requested_at) values (auth.uid(), now())
  on conflict (user_id) do update set requested_at = excluded.requested_at;
$$;
create or replace function public.cancel_account_deletion() returns void
language sql security definer set search_path = public as $$
  delete from public.account_deletions where user_id = auth.uid();
$$;
revoke all on function public.request_account_deletion() from public, anon;
revoke all on function public.cancel_account_deletion() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;

-- Erases accounts whose request is older than 7 days. Every Parn table references auth.users with
-- "on delete cascade", so deleting the user removes all their rows. Not callable from the app.
create or replace function public.purge_deleted_accounts() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare n integer;
begin
  delete from auth.users u using public.account_deletions d
   where d.user_id = u.id and d.requested_at < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_deleted_accounts() from public, anon, authenticated;

-- OWNER STEP (once): turn on the pg_cron extension in Supabase (Database > Extensions), then run:
-- select cron.schedule('parn-purge-deleted-accounts', '30 3 * * *', 'select public.purge_deleted_accounts()');
