-- 0013: meal-linked reminders and usual meal times. Adds columns and checks only; nothing is dropped or changed.
-- Owner said OK on 13 Dec 2026 (09:09 UTC). Run on Parn Supabase the same day; existing profiles and reminders checked unchanged.
begin;

alter table public.reminders
  add column if not exists meal text,
  add column if not exists meal_side text,
  add column if not exists meal_gap_min smallint;

alter table public.reminders
  add constraint reminders_meal_check check (meal is null or meal in ('breakfast', 'lunch', 'dinner')),
  add constraint reminders_meal_side_check check (meal_side is null or meal_side in ('before', 'after')),
  add constraint reminders_meal_gap_check check (
    meal_gap_min is null
    or (meal_side = 'after' and meal_gap_min in (15, 20, 30))
    or (meal_side = 'before' and meal_gap_min in (15, 30, 45))
  ),
  add constraint reminders_meal_all_or_none check (
    (meal is null and meal_side is null and meal_gap_min is null)
    or (meal is not null and meal_side is not null and meal_gap_min is not null)
  );

alter table public.profiles
  add column if not exists breakfast_time text,
  add column if not exists lunch_time text,
  add column if not exists dinner_time text;

alter table public.profiles
  add constraint profiles_breakfast_time_check check (breakfast_time is null or breakfast_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add constraint profiles_lunch_time_check check (lunch_time is null or lunch_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add constraint profiles_dinner_time_check check (dinner_time is null or dinner_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

commit;
