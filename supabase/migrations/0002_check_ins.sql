-- Parn daily check-in. Run once in the Supabase SQL Editor, after 0001_init.sql.
-- One row per user per day. Same rules as water_logs: owner-only access, no delete policy.

create table if not exists public.check_ins (
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  sleep_quality smallint check (sleep_quality is null or (sleep_quality between 0 and 10)),
  night_wakeups smallint check (night_wakeups is null or (night_wakeups between 0 and 4)),
  breakfast text check (breakfast is null or breakfast in ('yes', 'not_yet', 'skipping')),
  energy smallint check (energy is null or (energy between 0 and 10)),
  status text not null check (status in ('in_progress', 'done', 'skipped')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  primary key (user_id, day_key)
);

create index if not exists check_ins_user_updated_idx on public.check_ins (user_id, updated_at);

alter table public.check_ins enable row level security;

drop policy if exists "check_ins_select_own" on public.check_ins;
drop policy if exists "check_ins_insert_own" on public.check_ins;
drop policy if exists "check_ins_update_own" on public.check_ins;

create policy "check_ins_select_own" on public.check_ins
  for select using (user_id = auth.uid());
create policy "check_ins_insert_own" on public.check_ins
  for insert with check (user_id = auth.uid());
create policy "check_ins_update_own" on public.check_ins
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No delete policy on purpose: the app only soft-deletes (sets deleted_at).

-- Last change wins (function created in 0001_init.sql). A repeated push is harmless.
drop trigger if exists check_ins_keep_newest on public.check_ins;
create trigger check_ins_keep_newest before update on public.check_ins
  for each row execute function public.keep_newest_row();
