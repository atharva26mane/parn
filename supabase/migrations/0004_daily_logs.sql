-- Parn daily logs: food, supplements, notes, to-dos and presets. Run once in the Supabase SQL Editor, after 0003_check_in_night_water.sql.
-- Same rules as water_logs: each person reads and writes only their own rows (RLS), no delete policy (the app soft-deletes),
-- and the newest change wins (keep_newest_row, created in 0001_init.sql).

create table if not exists public.food_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  meal text not null check (meal in ('breakfast','lunch','dinner','snack')),
  late boolean not null default false,
  text text not null check (char_length(text) between 1 and 500),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists food_logs_user_updated_idx on public.food_logs (user_id, updated_at);
alter table public.food_logs enable row level security;
drop policy if exists "food_logs_select_own" on public.food_logs;
drop policy if exists "food_logs_insert_own" on public.food_logs;
drop policy if exists "food_logs_update_own" on public.food_logs;
create policy "food_logs_select_own" on public.food_logs for select using (user_id = auth.uid());
create policy "food_logs_insert_own" on public.food_logs for insert with check (user_id = auth.uid());
create policy "food_logs_update_own" on public.food_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists food_logs_keep_newest on public.food_logs;
create trigger food_logs_keep_newest before update on public.food_logs for each row execute function public.keep_newest_row();

create table if not exists public.supplement_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  name text not null check (char_length(name) between 1 and 80),
  dose text check (dose is null or char_length(dose) <= 40),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists supplement_logs_user_updated_idx on public.supplement_logs (user_id, updated_at);
alter table public.supplement_logs enable row level security;
drop policy if exists "supplement_logs_select_own" on public.supplement_logs;
drop policy if exists "supplement_logs_insert_own" on public.supplement_logs;
drop policy if exists "supplement_logs_update_own" on public.supplement_logs;
create policy "supplement_logs_select_own" on public.supplement_logs for select using (user_id = auth.uid());
create policy "supplement_logs_insert_own" on public.supplement_logs for insert with check (user_id = auth.uid());
create policy "supplement_logs_update_own" on public.supplement_logs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists supplement_logs_keep_newest on public.supplement_logs;
create trigger supplement_logs_keep_newest before update on public.supplement_logs for each row execute function public.keep_newest_row();

create table if not exists public.notes (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  text text not null check (char_length(text) between 1 and 500),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at);
alter table public.notes enable row level security;
drop policy if exists "notes_select_own" on public.notes;
drop policy if exists "notes_insert_own" on public.notes;
drop policy if exists "notes_update_own" on public.notes;
create policy "notes_select_own" on public.notes for select using (user_id = auth.uid());
create policy "notes_insert_own" on public.notes for insert with check (user_id = auth.uid());
create policy "notes_update_own" on public.notes for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists notes_keep_newest on public.notes;
create trigger notes_keep_newest before update on public.notes for each row execute function public.keep_newest_row();

create table if not exists public.todos (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  title text not null check (char_length(title) between 1 and 120),
  due text not null check (due in ('today','tomorrow','week')),
  due_day_key date not null,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists todos_user_updated_idx on public.todos (user_id, updated_at);
alter table public.todos enable row level security;
drop policy if exists "todos_select_own" on public.todos;
drop policy if exists "todos_insert_own" on public.todos;
drop policy if exists "todos_update_own" on public.todos;
create policy "todos_select_own" on public.todos for select using (user_id = auth.uid());
create policy "todos_insert_own" on public.todos for insert with check (user_id = auth.uid());
create policy "todos_update_own" on public.todos for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists todos_keep_newest on public.todos;
create trigger todos_keep_newest before update on public.todos for each row execute function public.keep_newest_row();

create table if not exists public.presets (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('food','supplement')),
  meal text check (meal is null or meal in ('breakfast','lunch','dinner','snack')),
  text text not null check (char_length(text) between 1 and 500),
  dose text check (dose is null or char_length(dose) <= 40),
  use_count integer not null default 0,
  last_used_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);
create index if not exists presets_user_updated_idx on public.presets (user_id, updated_at);
alter table public.presets enable row level security;
drop policy if exists "presets_select_own" on public.presets;
drop policy if exists "presets_insert_own" on public.presets;
drop policy if exists "presets_update_own" on public.presets;
create policy "presets_select_own" on public.presets for select using (user_id = auth.uid());
create policy "presets_insert_own" on public.presets for insert with check (user_id = auth.uid());
create policy "presets_update_own" on public.presets for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop trigger if exists presets_keep_newest on public.presets;
create trigger presets_keep_newest before update on public.presets for each row execute function public.keep_newest_row();

