-- 0015: medicines, habits, favourite meals and the caffeine cutoff, as in Daily Log Next (its PR 25).
-- Owner said OK on 14 Dec 2026 ("Yes, run 0015"), and asked for one tick per habit a day.
-- Add-only: four new tables, three new empty columns and one guard on the new habit ticks. Nothing is dropped, renamed or changed, and no row is touched.
begin;

-- 1. Medicines: name, dose, dose times, week days (empty = every day), how many are left and when it is "running low".
create table if not exists public.medicines (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  dose text check (dose is null or char_length(dose) <= 40),
  times text[] not null default '{}' check (cardinality(times) <= 6 and array_to_string(times, ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9](,|$))*$'),
  days smallint[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  stock integer check (stock is null or stock between 0 and 9999),
  low integer check (low is null or low between 0 and 9999),
  enabled boolean not null default true,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 2. A ticked dose stays a normal supplement log; these two empty columns say which medicine and which dose time.
alter table public.supplement_logs
  add column if not exists med_id uuid,
  add column if not exists dose_time text check (dose_time is null or dose_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- 3. Habits: name, icon, week days (empty = every day) and the day it was made (a streak never reaches before it).
create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  icon text not null check (icon in ('walk','barbell','book','moon','sun','leaf','heart','drop','food','pill','note','star')),
  days smallint[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  start_day date not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 4. Habit ticks: one row for each day a habit was done. A habit can have only one live tick a day (guard below).
create table if not exists public.habit_ticks (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null,
  day_key date not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- The guard: the same habit can't get two ticks on the same day. An untick (deleted_at set) frees the day again.
create unique index if not exists habit_ticks_one_per_day
  on public.habit_ticks (user_id, habit_id, day_key) where deleted_at is null;

-- 5. Favourite meals: saved once, logged again with one tap (the app keeps at most 12).
create table if not exists public.fav_meals (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  use_count integer not null default 0 check (use_count >= 0),
  last_used_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 6. Caffeine cutoff on the profile (empty = 4:00 PM).
alter table public.profiles
  add column if not exists caffeine_cutoff text check (caffeine_cutoff is null or caffeine_cutoff ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

-- Same privacy rules and newest-wins trigger as every other Parn table (copied from 0012).
do $$
declare t text;
begin
  foreach t in array array['medicines','habits','habit_ticks','fav_meals'] loop
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (user_id = auth.uid())', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert with check (user_id = auth.uid())', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.keep_newest_row()', t || '_keep_newest', t);
  end loop;
end $$;

commit;
