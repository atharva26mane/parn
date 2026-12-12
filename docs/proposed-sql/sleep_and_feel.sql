-- Update 12 Dec 2026: both parts are done, as supabase/migrations/0010_body_signals_and_sleep.sql (sleep_logs)
-- and 0011_todo_time_and_feel_logs.sql (feel_logs). Kept only as a record of the proposal.
--
-- PROPOSAL ONLY. Not a migration: nothing in this folder is run by the app or by CI.
-- Needs the owner's OK before it goes into supabase/migrations and is run on the "parn" project.
--
-- Parn now keeps the morning welcome's sleep record and "How I feel" answers on the phone only
-- (local tables sleep_logs and feel_logs, schema version 10). These two tables would let them sync
-- like every other log, so they survive a new phone and show in History everywhere.

create table if not exists public.sleep_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  bed time,
  wake time,
  minutes integer check (minutes is null or minutes between 1 and 1440),
  quality smallint check (quality is null or quality between 1 and 5),
  skipped boolean not null default false,
  src text not null check (src in ('welcome', 'add')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists sleep_logs_user_day on public.sleep_logs (user_id, day_key);
alter table public.sleep_logs enable row level security;
create policy "own sleep logs" on public.sleep_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.feel_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  answers jsonb not null,
  logged_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists feel_logs_user_day on public.feel_logs (user_id, day_key);
alter table public.feel_logs enable row level security;
create policy "own feel logs" on public.feel_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
