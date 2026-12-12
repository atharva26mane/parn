-- Parn custom reminders. Run once in the Supabase SQL Editor, after 0008_feedback_and_account_deletion.sql.
create table if not exists public.reminders (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  repeat text not null check (repeat in ('once','daily')),
  once_day_key date,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists reminders_user_updated_idx on public.reminders (user_id, updated_at);
alter table public.reminders enable row level security;
drop policy if exists "reminders_select_own" on public.reminders;
drop policy if exists "reminders_insert_own" on public.reminders;
drop policy if exists "reminders_update_own" on public.reminders;
create policy "reminders_select_own" on public.reminders for select using (user_id = auth.uid());
create policy "reminders_insert_own" on public.reminders for insert with check (user_id = auth.uid());
create policy "reminders_update_own" on public.reminders for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists reminders_keep_newest on public.reminders;
create trigger reminders_keep_newest before update on public.reminders for each row execute function public.keep_newest_row();
