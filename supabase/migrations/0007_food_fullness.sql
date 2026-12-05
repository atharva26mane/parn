-- Parn meal check-in: how full after a meal (0-10). Run once in the Supabase SQL Editor, after 0006_body_signals.sql.
alter table public.food_logs
  add column if not exists fullness smallint check (fullness is null or (fullness between 0 and 10));
