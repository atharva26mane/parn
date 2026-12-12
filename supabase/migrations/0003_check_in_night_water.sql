-- Parn wake-up check-in: "water at night" answer. Run once in the Supabase SQL Editor, after 0002_check_ins.sql.
alter table public.check_ins
  add column if not exists night_water text
  check (night_water is null or night_water in ('none', 'sips', 'glass', 'more'));
