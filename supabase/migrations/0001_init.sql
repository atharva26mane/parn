-- Parn data foundation. Run once in the Supabase SQL Editor.
-- Each user can read and write only rows where user_id = their own id.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text,
  age integer check (age is null or (age between 1 and 120)),
  language text not null default 'en' check (language in ('en', 'hi', 'mr')),
  wake_time text,
  sleep_time text,
  daily_goal_ml integer not null default 2500 check (daily_goal_ml > 0),
  preferred_unit text not null default 'ml' check (preferred_unit in ('ml', 'glass', 'cup', 'katori')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.water_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  drink_type text not null check (
    drink_type in ('water', 'chai', 'coffee', 'juice', 'milk', 'coconut_water', 'buttermilk', 'soft_drink')
  ),
  amount_ml integer not null check (amount_ml > 0),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create index if not exists water_logs_user_updated_idx on public.water_logs (user_id, updated_at);
create index if not exists water_logs_user_logged_idx on public.water_logs (user_id, logged_at);

alter table public.profiles enable row level security;
alter table public.water_logs enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "water_logs_select_own" on public.water_logs;
drop policy if exists "water_logs_insert_own" on public.water_logs;
drop policy if exists "water_logs_update_own" on public.water_logs;

create policy "profiles_select_own" on public.profiles
  for select using (user_id = auth.uid());
create policy "profiles_insert_own" on public.profiles
  for insert with check (user_id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "water_logs_select_own" on public.water_logs
  for select using (user_id = auth.uid());
create policy "water_logs_insert_own" on public.water_logs
  for insert with check (user_id = auth.uid());
create policy "water_logs_update_own" on public.water_logs
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No delete policy on purpose: the app only soft-deletes (sets deleted_at).

-- Last change wins: an older update (by updated_at) never overwrites a newer row.
-- This also makes a repeated push harmless.
create or replace function public.keep_newest_row() returns trigger
language plpgsql as $$
begin
  if new.updated_at < old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists water_logs_keep_newest on public.water_logs;
create trigger water_logs_keep_newest before update on public.water_logs
  for each row execute function public.keep_newest_row();

drop trigger if exists profiles_keep_newest on public.profiles;
create trigger profiles_keep_newest before update on public.profiles
  for each row execute function public.keep_newest_row();
