-- Parn 0012: tables and allowed values for full parity with Daily Log Next. Owner said OK on 13 Dec 2026.
-- Add-only: new tables, new columns, and two wider checks on todos. No data is removed or changed.
begin;

-- 1. Free-text entries with a category (fibre, stool, symptoms, weight, custom categories, anything typed in Add entry).
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day_key date not null,
  cat text not null check (char_length(cat) between 1 and 40),
  text text not null check (char_length(text) between 1 and 500),
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 2. Category settings: renamed, hidden and custom categories (one row per person).
create table if not exists public.category_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  names jsonb not null default '{}'::jsonb check (jsonb_typeof(names) = 'object' and octet_length(names::text) <= 4000),
  hidden jsonb not null default '[]'::jsonb check (jsonb_typeof(hidden) = 'array' and octet_length(hidden::text) <= 2000),
  custom jsonb not null default '[]'::jsonb check (jsonb_typeof(custom) = 'array' and jsonb_array_length(custom) <= 12 and octet_length(custom::text) <= 8000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 3. Plans: title, why, how, due date and up to 10 steps.
create table if not exists public.plans (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  why text not null default '' check (char_length(why) <= 160),
  how text not null default '' check (char_length(how) <= 320),
  due date,
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 10 and octet_length(steps::text) <= 4000),
  done_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- 4. AI memory: short notes the AI may remember (the app keeps at most 20).
create table if not exists public.ai_memory (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 80),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz
);

-- Same privacy rules and newest-wins trigger as every other Parn table.
do $$
declare t text;
begin
  foreach t in array array['entries','category_prefs','plans','ai_memory'] loop
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_user_updated_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for select using (user_id = auth.uid())', t || '_select_own', t);
    execute format('create policy %I on public.%I for insert with check (user_id = auth.uid())', t || '_insert_own', t);
    execute format('create policy %I on public.%I for update using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);
    execute format('drop trigger if exists %I on public.%I', t || '_keep_newest', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.keep_newest_row()', t || '_keep_newest', t);
  end loop;
end $$;

-- 5. To-dos: also allow "2weeks" and "month", and 140 characters instead of 120.
--    The old checks are swapped for wider ones; every existing row still passes.
alter table public.todos drop constraint if exists todos_due_check;
alter table public.todos add constraint todos_due_check check (due in ('today','tomorrow','week','2weeks','month'));
alter table public.todos drop constraint if exists todos_title_check;
alter table public.todos add constraint todos_title_check check (char_length(title) between 1 and 140);

-- 6. Reminders: week days (0 = Sunday ... 6 = Saturday; empty = every day) and an on/off switch.
alter table public.reminders add column if not exists days smallint[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]);
alter table public.reminders add column if not exists enabled boolean not null default true;

commit;
