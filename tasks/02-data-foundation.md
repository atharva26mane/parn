# Task: Data foundation

**Tool:** Claude Code   **Branch:** feat/data-foundation   **Phase:** 2

## Goal (one sentence)
Build the storage and sync layer for water logs, profile and settings, so offline logging never loses data and every later feature can use it.

## Read first
- CLAUDE.md, docs/decisions.md
- Relevant section of docs/requirements.md: 4 (water), 12 (history), 14 (data), 15 (offline and sync)

## Build exactly this
1. Local database (expo-sqlite) with these tables:
   - profile: name, age, language, wake_time, sleep_time, daily_goal_ml (default 2500), preferred unit.
   - water_logs: id (uuid made on the phone), drink_type, amount_ml, logged_at (UTC), created_at, updated_at, deleted_at (soft delete), user_id.
   - settings: key and value.
   - sync_queue: operation, table, row id, payload, attempts, created_at.
2. Drink types: water, chai, coffee, juice, milk, coconut water, buttermilk, soft drink. No hydration percentages. Store only the real amount in ml.
3. Units: ml is the stored unit. Defaults: glass 250 ml, cup 200 ml, katori 150 ml. Values are editable and shown as "approx". One helper converts between ml, glass, cup and katori, and the user can pick a unit per drink.
4. Logs: add, edit (only logs from the last 30 days), soft delete, and restore a deleted log (for the 5-second undo). Never hard delete from the app.
5. Day grouping: one function decides which day a log belongs to. Use a 4 AM day change like the old app, kept in one constant so it is easy to change. Do not store a "day" column.
6. Sync: every change goes into sync_queue. When online, push to Supabase in order. Each push is safe to repeat (use upsert by uuid). Last change wins by updated_at. Expose "number of logs waiting to sync" and "last sync time".
7. Restore: after sign-in on a new phone, pull the user's data from Supabase before showing any empty screen.
8. Supabase: a SQL migration file in `supabase/migrations/` that creates profiles and water_logs tables with Row Level Security. A user can read and write only rows where user_id equals their own id.
9. Encrypt the local database. Keep the key in expo-secure-store. If this cannot work with expo-sqlite, do not skip it quietly. Stop and tell me why.
10. Tests: day grouping, unit conversion, 30-day edit rule, delete and restore, queue order, repeat-safe sync.

## Files to create or change
- `src/db/` (schema, queries), `src/sync/`, `src/lib/units.ts`, `src/lib/day.ts`
- `supabase/migrations/0001_init.sql`
- Replace the old test table from task 01.

## Do NOT
- Build screens (only a temporary debug screen is allowed, remove it before finishing).
- Build the water plan, reminders, food, check-in, health data or AI.
- Touch other features or add new dependencies without saying why.
- Build anything listed under "Not in Version 1".
- Run SQL on my Supabase yourself. Give me the file and I will run it.

## Edge cases to handle
- Offline / no internet, and the app killed in the middle of a sync
- Same log pushed twice
- Phone clock or time zone changes
- Sign out and sign in as a different person on the same phone (no mixing of data)
- Large font size, long Hindi/Marathi text (any text added)
- Permission denied
- Supabase returns an error

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Works on Samsung S23 (Android 16/17) and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] In airplane mode I add a log and the waiting count is 1. After internet returns, it becomes 0 and the row shows in Supabase.
- [ ] Two different accounts cannot see each other's rows
- [ ] A deleted log comes back with restore, and a log older than 30 days cannot be edited

## Report back (short)
What changed, what you ran, anything unsure. Also tell me exactly how to run the SQL file in Supabase.
