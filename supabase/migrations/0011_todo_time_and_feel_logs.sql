-- 0011: to-do time and daily repeat, and "How I feel" answers on the server. Adds only; no table, column or row is removed.
-- Run once in the Supabase SQL Editor, after 0010_body_signals_and_sleep.sql. Approved by the owner on Dec 12, 2026.
-- The 7-day delete job (end of 0008) and the "ai" Edge Function were checked or set up the same day, outside SQL.

begin;

-- To-dos: the time of day (HH:MM) and the daily repeat link, until now kept only on the phone.
alter table public.todos add column if not exists time text check (time is null or time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
alter table public.todos add column if not exists daily_id text check (daily_id is null or char_length(daily_id) between 1 and 64);

-- "How I feel" answers: the answers object as the app saves it (each row's level, urine shade, mood, note).
create table if not exists public.feel_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 4000),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists feel_logs_user_updated_idx on public.feel_logs (user_id, updated_at);
alter table public.feel_logs enable row level security;
create policy "feel_logs_select_own" on public.feel_logs for select using (user_id = auth.uid());
create policy "feel_logs_insert_own" on public.feel_logs for insert with check (user_id = auth.uid());
create policy "feel_logs_update_own" on public.feel_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger feel_logs_keep_newest before update on public.feel_logs for each row execute function public.keep_newest_row();

commit;
