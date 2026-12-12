-- Parn body signals (health data: optional, off by default, needs the person's consent in the app).
-- Run once in the Supabase SQL Editor, after 0005_activity_logs.sql.
create table if not exists public.body_signals (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  signal text not null check (signal in ('energy','headache','stomach')),
  level smallint not null check (level between 0 and 2),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists body_signals_user_updated_idx on public.body_signals (user_id, updated_at);
alter table public.body_signals enable row level security;
drop policy if exists "body_signals_select_own" on public.body_signals;
drop policy if exists "body_signals_insert_own" on public.body_signals;
drop policy if exists "body_signals_update_own" on public.body_signals;
create policy "body_signals_select_own" on public.body_signals for select using (user_id = auth.uid());
create policy "body_signals_insert_own" on public.body_signals for insert with check (user_id = auth.uid());
create policy "body_signals_update_own" on public.body_signals for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists body_signals_keep_newest on public.body_signals;
create trigger body_signals_keep_newest before update on public.body_signals for each row execute function public.keep_newest_row();
