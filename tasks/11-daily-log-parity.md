# Task: Daily Log parity — new logs, quick menu, Home redesign

**Tool:** Claude Code   **Branch:** feat/daily-log-parity   **Phase:** 5

## Goal (one sentence)
Bring the main features and the look of the old Daily Log website into Parn: food, supplement, note and to-do logging from one full-screen quick menu, a redesigned Home over a nature scene, a Tasks tab, and History that shows everything together.

## Read first
- CLAUDE.md, AGENTS.md, docs/decisions.md (wins), docs/requirements.md sections 8, 10, 11, 12, 13 only
- **The Daily Log website, as a read-only design and feature reference:** GitHub repo `atharva26mane/daily-log`. Attach it to this session read-only. Study its Home layout, scene, cards, greeting, proverb, water quick-add, water timeline, to-do list and how entries are logged. Copy the feel and layout ideas, not its code. Never copy any key, URL or secret from it.
- In Parn: `src/db/`, `src/sync/`, `src/lib/day.ts` (4 AM day rule), `src/screens/`, `src/navigation/`, `src/components/`, `src/theme/`, `src/i18n/`, `supabase/migrations/`

## How to work
Plan mode first. Your plan must include: the new tables and their columns, the migration file, the new tab layout, a sketch (ASCII is fine) of the new Home and of the quick menu, and which website ideas you are taking. I approve before you code.
Build in **three stages**, one commit each, tests passing at every stage: 1) data, 2) quick menu and logging screens, 3) Home, tabs and History. Push to `feat/daily-log-parity` only after stage 3, with `[apk]` at the end of the last commit message. Do not merge.

## Decisions (already made, do not change)
- **Tabs:** Home, History, Tasks, Profile, with the round **+** button in the middle. Settings moves inside Profile (Profile shows name, photo from Google, then the existing Settings sections). Nothing in Settings is removed.
- **+ button:** opens a **full-screen quick menu** (not a bottom sheet) with five big tiles: Water, Food, Supplement, Note, To-do. Close with back or an X.
- **Water from the menu:** shows Glass, Cup, Katori and Custom. One tap logs it at once with the existing logging code and the 5-second undo. No extra confirm.
- **Food:** pick the meal: Breakfast, Lunch, Dinner, Snack, each with a "Late" option. Type what you ate in plain text. Saved food becomes a **preset**: next time the user's recent and saved foods show as one-tap chips for that meal. No calories, no food photos, no fixed list of Indian foods, no AI in this task.
- **Supplement:** name and optional dose as text (for example "Vitamin D, 1 tablet"). Saved as a preset; next time one tap logs it again.
- **Note:** a free text note with the time.
- **To-do:** title and when: Today, Tomorrow, This week. Tick to complete. Long-press to delete, with a confirm and the 5-second undo. Unfinished tasks from past days move to Today with a small "from yesterday" label.
- **Feedback after any log:** a small animation, the card on Home updates, and a short haptic. Settings has one switch "Animations and haptics" (on by default) that turns off the animation and haptic.
- **Deleting:** soft delete only (a deleted flag), like water logs, so sync works. Edit past entries for 30 days, same as water.
- **Not in this task:** AI of any kind, voice logging, calories, weather and location, more than one scene, scene picker, badges, Pro or paywall, health trackers, export, delete account, app lock, widget changes.

## Build exactly this

### Stage 1 — Data
1. New tables, local (encrypted SQLite) and in Supabase, each with `id` (uuid), `user_id`, `day_key` (4 AM rule), `created_at`, `updated_at`, `deleted`:
   - `food_logs`: meal (breakfast/lunch/dinner/snack), late (bool), text, logged_at
   - `supplement_logs`: name, dose (text, optional), logged_at
   - `notes`: text, logged_at
   - `todos`: title, due (today/tomorrow/week), due_day_key, done (bool), done_at
   - `presets`: kind (food/supplement), meal (for food, optional), text, dose (optional), use_count, last_used_at
2. Supabase migration file `supabase/migrations/0004_daily_logs.sql` with RLS so each user reads and writes only their own rows, and the `keep_newest_row` trigger like the existing tables. I will run it in the Supabase SQL Editor myself; tell me when.
3. Sync: same rules as water (upsert by uuid, last write wins by updated_at, offline queue). Restore on sign-in and after the database recovery must include the new tables.
4. Tests for: day_key at 3:59 and 4:00 AM, preset use_count and ordering, soft delete syncs, RLS (SQL comments explaining the policy are fine if a live test is not possible).

### Stage 2 — Quick menu and logging screens
5. Full-screen quick menu as decided above. Tiles are large (at least 64 dp tall), with an icon and a text label.
6. Food, Supplement, Note and To-do screens as decided above. Presets: show up to 8 chips, most used first; long-press a chip to remove the preset (with confirm).
7. Text limits: food and note up to 500 characters, supplement name 80, dose 40, to-do 120. Trim spaces; block empty saves with a plain message.
8. Every save works offline and shows on Home and in History at once.

### Stage 3 — Home, Tasks tab, History
9. **Home redesign (take the feel from the website):**
   - **Full-screen nature scene** behind everything. Use one scene image from the daily-log repo (the one the website uses on Home). Compress it to WebP under 400 KB. A soft overlay changes by time of day: morning, afternoon, evening, night. If no suitable image exists, use a calm gradient and tell me.
   - Cards blend into the scene (soft translucent surfaces). Text must keep WCAG AA contrast on every time-of-day overlay.
   - Order, top to bottom: greeting by time of day with the user's name ("Good evening, Badshah"), **proverb of the day** (one line, changes at the 4 AM day rule, a list of at least 60 short proverbs in en, hi, mr), **today's to-dos** (up to 3, tick from Home, "See all" opens Tasks), **water card** (progress with "1250 of 2500 ml" text, next sip line, quick-add chips Glass/Cup/Katori/Custom), **water timeline** (today's planned sips and logs on one line or list, clearly labelled "Planned" and "Logged"), **today's food, supplements and notes** (short list cards, tap to edit), **weekly strip** (last 7 days, each day with ml and a tick or dash, not colour alone), **streak** ("Streak: 4 days · Best: 9"; counts days the water goal was met, resets to 0, keeps best).
   - Settings switch "Show Copy today" (off by default). When on, Home shows a "Copy today" button that copies a plain text summary of the day (water, food, supplements, notes, to-dos, check-in answers if done) to the clipboard. This existed on the website.
10. **Tasks tab:** sections Today, Tomorrow, This week, Done (last 7 days). Add button at the top. Same tick, delete and undo rules.
11. **History:** each day shows water, food, supplements, notes, to-dos and check-in together, newest first. Filter chips by category. Edit and delete for 30 days, confirm before delete, 5-second undo. A calendar button to jump to any date. (Charts, search and best/worst day are later; do not build them.)
12. **Profile tab** as decided above.

### All stages
13. All new text in en, hi and mr. No hard-coded colours; add new theme tokens if needed. Respect large font and system dark mode (the scene overlay must also work in dark mode).
14. Accessibility: labels on every button and tile, tap targets at least 44 dp.
15. Update `docs/decisions.md` in a separate commit: add a "Daily logs" section with the Food, Supplement, Note, To-do, tabs, quick menu and feedback decisions above, and change the Home screen line to list the new Home order. Show me the diff first.

## Files to create or change
`src/db/`, `src/sync/`, `supabase/migrations/0004_daily_logs.sql`, `src/screens/` (Home, History, Tasks, Profile, QuickMenu, Food, Supplement, Note, Todo), `src/navigation/`, `src/components/`, `src/theme/`, `assets/` (one scene image), `src/i18n/locales/*`, `docs/decisions.md`. New packages only if needed (for example haptics or clipboard from Expo); list every one and why.

## Do NOT
- Change the water plan engine, reminders, the widget, sign-in, encryption or the database recovery logic.
- Copy code, keys or URLs from the daily-log repo. Use it only to look.
- Show raw errors to the user. Log no health data, food text or notes in log lines.
- Build anything listed under "Not in this task".

## Edge cases to handle
- First day with no logs: every card has a friendly empty state with one action ("Log your first meal")
- Offline: all logging works, syncs later
- 4 AM day change while the app is open: Home moves to the new day without a restart
- Sleep after midnight: logs before 4 AM belong to the previous day
- To-do due "This week" when the week ends: moves to Today with "from last week"
- Very long text, Hindi and Marathi text, large font
- Same preset tapped twice quickly: two logs only if tapped twice on purpose (ignore taps within 1 second)
- Signed out mid-use, then signed in again: data restores

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass at every stage
- [ ] Migration runs in Supabase without errors; another user cannot read my rows
- [ ] I can log water, food, supplement, note and to-do from the + menu, offline too
- [ ] Presets appear the second time and log in one tap
- [ ] Home shows the scene, greeting, proverb, to-dos, water card, timeline, today's logs, weekly strip and streak, and looks close to the website's feel
- [ ] Tasks tab works with tick, delete and undo
- [ ] History shows all categories, filter works, edit and delete work
- [ ] Profile holds all old Settings
- [ ] All text exists in en, hi, mr; Hindi and Marathi fit
- [ ] Light and dark mode, morning and night overlays are readable

## Report back (short)
What changed per stage, the tables and migration, the website ideas you used, the scene image used and its size, every new package, what you ran, and anything unsure.
