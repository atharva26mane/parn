# Parn — Decisions (latest; overrides requirements.md)
Updated 29 Nov 2026.

## Brand
- Name: **Parn**. Tagline: **A little care, every day.** (Hindi: हर दिन, थोड़ी अपनी देखभाल। Marathi: दररोज, स्वतःची थोडी काळजी।)
- Before launch: check domains (parn.in, parn.app), Play Store name, Indian trademark classes 9, 42, 44. Existing "Parn Nature Crafted" is the closest known conflict.

## Account and platform
- **Google sign-in** at the start. Mobile number + OTP comes later. No guest mode.
- Min Android **12**. Test device Samsung S23. iPhone and tablet later.
- Languages: English, Hindi, Marathi from day one; switch without restart.
- Running-cost budget: about ₹1,000/month. Supabase paid plan only if the free one is outgrown.

## Water
- Plan built from wake time and sleep time; recalculated after every log; shifts and shrinks. Missed amounts are not forced into later slots.
- Default slot every **60 min** (user can pick 30/45/60). Plan at most **500 ml in any hour**.
- Stop scheduled prompts about **2 hours before bed** (configurable). Never block the user from drinking.
- Gentle "slow down" message for fast intake; never claim a safe limit. No universal daily cap.
- Units: **glass 250 ml, cup 200 ml, katori 150 ml** (editable, shown as approx). Per-drink unit choice. Other drinks: AI explains hydration contribution in context; no hardcoded %.

## Urine colour (optional, off by default)
- Clinical chart with pictures and words. No ml amount prescribed.
- Dark reading: suggest drinking water AND seeing a doctor if persistent or very dark; ask about medicines/supplements first. Show "not medical advice".

## Check-in
- Opens automatically in the morning, adapts to the user's schedule. One question at a time, one-tap skip (not asked again that day). Sleep slider 0–10. AI chooses questions; fixed set when offline. Mood optional/off by default; energy asked.
- Illness/fever answer: suggest a doctor, no diagnosis.

## Reminders
- Notifications by default; alarm style optional per reminder. **Alarms vibrate in silent mode**; sound optional.
- Plan-driven; skip logic follows the plan (no separate setting). Stop when goal met.
- Categories (each switchable): Water plan, Check-in, Weekly summary, Streaks and badges, Meals (opt-in), Gentle re-engagement (max 1/week after 3 days away). Notification style funny/friendly/plain (global and per category). Never joke about body, weight or illness. Message library written in 3 languages, reviewed by the owner.
- Battery/background guidance per phone brand (Xiaomi, Vivo, Oppo, Samsung), shown when needed, with a Test button.
- Quiet hours follow sleep time.

## Streaks, badges, summary
- Streak counts when the daily goal is met (water default; user can add others). Broken streak resets to 0, shows best streak and a welcome-back message.
- Badges (display only): **First Log, 7-Day Streak, Comeback**.
- Weekly summary: daily average, total and best day. In-app and as notification; shareable as image.

## Widgets
- Show today's water, next planned sip (dynamic), one-tap add, drag-to-drink style, streak. Refresh on every log and about every 30 min within Android limits. No check-in status in V1. Show guidance if updates stop.
- The widget's 'Log next sip' button opens Parn and logs the planned sip there, then shows the 5-second undo. It does not log in the background, because Android and Samsung limits made that unreliable when the app was closed. Settings > Reminders shows 'Last widget tap' for diagnosis.

## Home screen
- Dynamic and configurable. Greeting with name, weather temperature, no date. One basic tree scene (changes with weather/time); static when battery saver is on. Progress ring, sync dot, notification bell with real inbox.

## Data and privacy
- Local data encrypted; PIN/fingerprint lock; separate private health section.
- Export all data (CSV and PDF). Delete account in one tap: **7-day grace**, then erase health content; keep security logs (no health content) for 1 year.
- Switching a health tracker off stops collection and deletes its data after confirmation. **No 90-day auto-delete, no indefinite retention.**
- Consent separately for health data and before any AI use. Analytics opt-in. Privacy policy link in Settings. Legal review before launch.

## Not in Version 1 (do not build)
Snippets, leaderboard, friends, tappable forest history, calorie tracking, food photos, plate/thali pictures, acne photos, body-pain and injury trackers, period tracker, medicine tracker, family linking, multi-device, tablet/iPhone, mobile-number OTP, Pro paywall and locked-feature previews, bottle-shape choice, more than one scene, 30 trees.

## Testing
- Version 1 is ready when the core loop (sign in → first log → plan → reminder → widget → history) has no crashes and no data loss. Small visual bugs are acceptable. Check Google Play closed-testing rules before planning dates.

## Full parity with Daily Log Next (13 Dec 2026)
The owner's "Parn full parity prompt" (13 Dec 2026) overrides older lines here where they differ. This file is the `docs/DECISIONS.md` that prompt names. The checklist is `docs/PARITY.md`.
- Parn matches Daily Log Next (atharva26mane/daily-log-react) feature for feature and screen for screen, except snippets, friends / leaderboard, your forest (version 2), admin and the approval step (every signed-in user gets the full app). This replaces the "Not in Version 1" list for medicines, plans, categories and the scenes.
- Tabs become Home, Water, +, History, Settings, like Daily Log Next.
- Parn keeps its own data model (typed records in SQLite, synced row by row) because it already holds user data and works offline. Daily Log's free-text entries get their own table, after the owner's OK on the SQL.
- Web-only parts of Daily Log (service worker, browser storage, web push, manifest) are not needed in a native app; their Android versions (alarms, widgets, app shortcuts) are built instead.
- The bell and updates panel on Home (PARITY 169, 170) are kept for reminders and other updates. Only their snippets parts are v2. (Owner, 13 Dec.)
- Old Daily Log bugs listed in its MIGRATION_NOTES.md are not copied (list in `docs/PARITY.md`).
- Proverb of the day changes at 4 AM with the day (Daily Log uses 5 AM, an old bug).

## Logic port from Daily Log Next (step 3)
- The pure logic from daily-log-react `src/lib` is copied into `src/dln/` with its unit tests (`src/dln/__tests__`). Why: one tested copy is safer than rewriting the same rules by hand, and later DLN fixes can be copied over file by file.
- Parn keeps its own typed tables. `src/dln/fromParn.ts` turns Parn's records into the DLN day/entry shape, and `src/db/diary.ts` loads them from the local database. Screens call DLN logic through this adapter.
- Left out on purpose: DLN's AI client, cloud sync and config (they point at Daily Log's backend; Parn uses its own Supabase and edge functions), web push and web scheduling (Parn uses phone notifications), and Daily Log invite/site text.
- Changed on copy: "Daily Log weekly summary" is now "Parn weekly summary"; the welcome AI timeout is a local constant (8 seconds, same value).

## Migration 0012 (13 Dec 2026, owner's OK)
- Run on Parn's Supabase in one step: new tables entries, category_prefs, plans and ai_memory (same privacy rules and newest-wins trigger as the others), to-dos allow "2weeks" and "month" and 140 letters, reminders get week days and an on/off switch. Checked after: all 4 tables have their 3 privacy rules and trigger, existing rows untouched (50 water, 7 check-ins).
- The phone side (local tables and sync) is added with the screen that first uses each table: entries with Add entry, plans with Plans, ai_memory with Talk to AI, category_prefs with Settings, reminder days with Reminders. Why: each part ships with the screen and tests that use it.

## Meal-linked reminders (13 Dec 2026, "Bottle plan and meal reminders" section 2)
- Migration 0013 ran on Parn's Supabase with the owner's OK: reminders get meal, meal_side and meal_gap_min (all three or none; gaps after 15/20/30, before 15/30/45), profiles get breakfast_time, lunch_time and dinner_time. Existing rows were checked unchanged.
- Words like "after lunch", "post breakfast" or "khane ke baad" link a reminder to a meal. A typed clock time wins over a meal word ("at 2 after lunch" stays a plain 2:00 reminder), because the person said the time.
- The meal time comes from that day's first logged food entry for the meal. Parn has no check-in follow-up card yet, so that source is added when the check-in screens are built.
- Without a logged meal, the usual times in Settings are used (defaults 08:30, 13:15, 20:30). The reminder's stored time is the usual-day time, so older app versions and the server still see a sensible time.
- A daily meal reminder is set one day at a time for 7 days ahead, because each day's meal time can differ. The plan is redone when food is logged or a usual time changes.
- A "before" reminder fires only once a day: the phone keeps the planned times per day, and a past one counts as fired. If the meal is logged early, it fires within a few seconds unless it already fired or the meal ended more than 30 minutes ago; then it is skipped.
- The reason line ("After lunch · moved to 13:52") shows on Home's Next up and Later now, and in the notification. Parn has no list screen for the person's own reminders yet, so the line is added there when the Reminders screen is built (parity step 4).
