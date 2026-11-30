# Task: Home and water logging

**Tool:** Codex   **Branch:** feat/water-logging   **Phase:** 2

## Goal (one sentence)
Let the user log water in two taps, see today's progress against their goal on Home, undo a mistake, and fix past logs for up to 30 days.

## Read first
- AGENTS.md, CLAUDE.md, docs/decisions.md
- Relevant section of docs/requirements.md: home, water logging, units, history, undo and edit rules (if the file is missing, the rules below are the source of truth)
- Use the design-mobile-apps and ui-ux-pro-max skills for layout, colour and touch sizes, if they are installed.

## Build exactly this
1. **Home water card** at the top of Home:
   - Today's total in ml and the goal, as text: "1250 of 2500 ml", plus the same total in glasses (250 ml each) as small help text.
   - A progress bar or ring. Never show progress by colour alone, the text must always be there.
   - When the goal is reached, show a short kind message ("Goal reached today"). Going above the goal is allowed and never shown as an error.
   - "Today" follows the 4 AM day rule from `src/lib/day.ts`. If the app stays open across 4 AM, Home refreshes to the new day.
2. **Add sheet** (the "+" button) becomes "Add water":
   - Three big quick buttons: Glass 250 ml, Cup 200 ml, Katori 150 ml. One tap logs the amount at the current time and closes the sheet.
   - A "Custom amount" field in ml (10 to 1500). Show a clear message outside that range.
   - A "Time" row, default "Now". The user can pick an earlier time within today's day window. A future time is not allowed.
3. **Units are editable:** add a "Water units" item in Settings (under Look, or a new section "Water") where the three sizes can be changed. Save in the existing `settings` table. Show "approx" next to the sizes. Quick buttons use the saved sizes. Water is always stored in ml.
4. **Undo:** after every log, show a message for 5 seconds with an Undo button. Undo soft-deletes that log (never a hard delete). The text must work for screen readers.
5. **Today's list on Home** under the card: each log with time and amount, newest first. Tap a log to edit its amount or time, or delete it (soft delete, with a short confirm).
6. **History tab:** a list of the last 30 days, each day with its total and goal progress as text. Tap a day to see its logs and edit or delete them, same as Home. Days older than 30 days are read-only. Show an empty state for days with no logs.
7. **Gentle slow-down:** after a log, if the user has logged more than 800 ml in the last 60 minutes, show one soft line ("That's a lot in an hour. Sip slowly."). It never blocks or undoes the log. Show it at most once per hour.
8. All writes use the existing data layer and sync queue (uuid per log, `updated_at` set on every edit, soft delete sets a deleted flag). Do not write to Supabase directly. Edits and deletes must sync like new logs.
9. Remove the old debug counters ("Logs on this phone", "Waiting to sync") from Home. Keep the sync dot in the header.
10. Use theme tokens from `src/theme/`. No colours or sizes written inside screens. Add all new text to en, hi, mr.

## Files to create or change
- `src/screens/` (Home, History, a day-detail screen or sheet), `src/components/` (water card, add sheet content, log row, undo message, edit sheet)
- `src/db/` only to add small helper functions on top of the existing ones (day total, logs for a day, edit log, soft delete log, undo). No change to table structure unless truly needed. If a migration is needed, add a new numbered file in `supabase/migrations/` and tell me in the report.
- Translation files for en, hi, mr
- Tests for: day totals with the 4 AM rule, 30-day edit limit, undo, soft delete sync flag, double tap on a quick button writes one log
- Update README.md if run steps change

## Do NOT
- Touch sign-in, the sync engine itself, or the encryption setup.
- Add new dependencies without saying why.
- Build the water plan, reminders, scheduling, notifications, food, check-in, badges, streaks, the nature scene or widgets.
- Hard-delete anything.
- Build anything listed under "Not in Version 1".

## Edge cases to handle
- Offline: logging, undo, edit and delete all work and sync later
- Double tap on a quick button: one log only
- A log at 3:30 AM belongs to the previous day (4 AM rule); a log at 4:00 AM belongs to the new day
- App open across 4 AM: Home moves to the new day
- Editing a log's time into another day: allowed only within the 30-day window and not into the future
- Undo after the 5 seconds have passed: not offered (the user can still delete from the list)
- Goal changed in the future: past days keep showing the goal that was set at that time if the data layer stores it; if not, use the current goal and say so in the report
- Large font size and the largest in-app text step: no cut-off text, no overlapping buttons
- Long Hindi/Marathi text on the card, sheet and rows
- Gesture navigation and 3-button navigation: the sheet and buttons must not sit under the system bar
- Dark mode and high contrast: check every screen
- Tap targets at least 44 dp, and a text label on each control for screen readers

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Works on Samsung S23 (Android 16/17) and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] One tap on Glass adds 250 ml, the card and list update at once, and the log reaches Supabase
- [ ] Undo within 5 seconds removes the log; after that it is not offered
- [ ] Custom amount and earlier time work; a future time and bad amounts are blocked with a clear message
- [ ] Editing and deleting a log from Home and from History work and sync (check Supabase: deleted logs are soft-deleted, not removed)
- [ ] Changing the Glass size in Settings changes the quick button
- [ ] History shows 30 days with totals; older days are read-only
- [ ] Airplane mode: I can log, undo and edit, then turn it back on and everything syncs
- [ ] Light, Dark and High contrast are readable on every new screen

## Report back (short)
What changed, what you ran, anything unsure. List any new dependency and why, and any new migration file.
