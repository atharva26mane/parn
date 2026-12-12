-- 0010: Daily Log body signals and the sleep record. Adds only; no table, column or row is removed.
-- Run once in the Supabase SQL Editor, after 0009_reminders.sql. Approved by the owner on Dec 12, 2026.
begin;

-- 1. Body signals: allow Daily Log's signals and urine's 4 levels (0-3).
-- A check rule can't be widened in place, so each old rule is replaced by a wider one in the same step.
alter table public.body_signals drop constraint if exists body_signals_signal_check;
alter table public.body_signals add constraint body_signals_signal_check
  check (signal in ('energy','headache','stomach','thirst','lips','urine','sweat','tired'));
alter table public.body_signals drop constraint if exists body_signals_level_check;
alter table public.body_signals add constraint body_signals_level_check
  check (level between 0 and 3);

-- 2. Sleep record: one row per night (bedtime, wake time, minutes slept, quality 1-5, skipped).
create table if not exists public.sleep_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  bed text check (bed is null or bed ~ '^[0-2][0-9]:[0-5][0-9]$'),
  wake text check (wake is null or wake ~ '^[0-2][0-9]:[0-5][0-9]$'),
  minutes integer check (minutes is null or minutes between 1 and 1440),
  quality smallint check (quality is null or quality between 1 and 5),
  skipped boolean not null default false,
  src text not null check (src in ('welcome','add')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists sleep_logs_user_updated_idx on public.sleep_logs (user_id, updated_at);
alter table public.sleep_logs enable row level security;
create policy "sleep_logs_select_own" on public.sleep_logs for select using (user_id = auth.uid());
create policy "sleep_logs_insert_own" on public.sleep_logs for insert with check (user_id = auth.uid());
create policy "sleep_logs_update_own" on public.sleep_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger sleep_logs_keep_newest before update on public.sleep_logs for each row execute function public.keep_newest_row();

commit;
