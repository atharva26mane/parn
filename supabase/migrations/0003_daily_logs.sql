-- Parn daily logs: food, supplements, notes, to-dos, presets. Run once in the Supabase SQL Editor,
-- after 0001_init.sql and 0002_check_ins.sql. Safe to run again.
--
-- Security (RLS): every table has row level security on. A signed-in user can select, insert and
-- update only rows where user_id = auth.uid(). Another user's rows are invisible and cannot be
-- written. There is no delete policy on purpose: the app only soft-deletes (sets deleted_at).
-- A user also cannot insert a row for someone else, because the insert check requires user_id = auth.uid().

create table if not exists public.food_logs (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  late boolean not null default false,
  text text not null check (char_length(text) between 1 and 500),
  logged_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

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

create table if not exists public.todos (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  title text not null check (char_length(title) between 1 and 120),
  due text not null check (due in ('today', 'tomorrow', 'week')),
  due_day_key date not null,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

create table if not exists public.presets (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  kind text not null check (kind in ('food', 'supplement')),
  meal text check (meal is null or meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  text text not null check (char_length(text) between 1 and 500),
  dose text check (dose is null or char_length(dose) <= 40),
  use_count integer not null default 1 check (use_count >= 0),
  last_used_at timestamptz not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['food_logs', 'supplement_logs', 'notes', 'todos', 'presets'] loop
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
    execute format('create index if not exists %I on public.%I (user_id, day_key)', t || '_user_day_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for select using (user_id = auth.uid())', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert with check (user_id = auth.uid())', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);
    -- Last change wins (function created in 0001_init.sql). A repeated push is harmless.
    execute format('drop trigger if exists %I on public.%I', t || '_keep_newest', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.keep_newest_row()', t || '_keep_newest', t);
  end loop;
end $$;
