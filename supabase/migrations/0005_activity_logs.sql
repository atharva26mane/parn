-- Parn activity logs. Run once in the Supabase SQL Editor, after 0004_daily_logs.sql.
create table if not exists public.activity_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  kind text not null check (kind in ('walk','run','gym','other')),
  minutes smallint not null check (minutes between 1 and 600),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists activity_logs_user_updated_idx on public.activity_logs (user_id, updated_at);
alter table public.activity_logs enable row level security;
drop policy if exists "activity_logs_select_own" on public.activity_logs;
drop policy if exists "activity_logs_insert_own" on public.activity_logs;
drop policy if exists "activity_logs_update_own" on public.activity_logs;
create policy "activity_logs_select_own" on public.activity_logs for select using (user_id = auth.uid());
create policy "activity_logs_insert_own" on public.activity_logs for insert with check (user_id = auth.uid());
create policy "activity_logs_update_own" on public.activity_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists activity_logs_keep_newest on public.activity_logs;
create trigger activity_logs_keep_newest before update on public.activity_logs for each row execute function public.keep_newest_row();
