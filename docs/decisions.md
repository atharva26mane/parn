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
- Full-screen nature scene behind everything (one image, static, so it costs no battery), with a soft wash for morning, afternoon, evening and night. Cards are soft translucent surfaces; text keeps WCAG AA contrast on every wash, in light and dark mode.
- Order, top to bottom: greeting by time of day with the name; proverb of the day (changes at the 4 AM day change); today's to-dos (up to 3, tick on Home, "See all" opens Tasks); water card with "x of y ml", next sip and quick-add chips (Glass, Cup, Katori, Custom); water timeline ("Logged" and "Planned"); today's food, supplements and notes (tap to edit); weekly strip (last 7 days, ml and a tick or dash); streak ("Streak: 4 days · Best: 9"). The sync dot stays in the greeting card.
- Every card has a friendly empty state with one action. Weather, notification bell and inbox are not built.
- Streak counts days the water goal was met; it resets to 0 after a missed day and keeps the best.
- Settings switch "Show Copy today" (off by default) adds a Home button that copies a plain text summary of the day.

## Daily logs
- **Tabs:** Home, History, Tasks, Profile, with the round + button in the middle. Settings lives inside Profile (name, Google photo, then all Settings sections).
- **+ button:** opens a full-screen quick menu (not a bottom sheet) with five big tiles: Water, Food, Supplement, Note, To-do. Close with back or X.
- **Water from the menu:** Glass, Cup, Katori, Custom. One tap logs at once with the 5-second undo; no extra confirm.
- **Food:** pick the meal (Breakfast, Lunch, Dinner, Snack) with a "Late" option; type what you ate as plain text. Saved food becomes a preset: recent and saved foods show as one-tap chips for that meal. No calories, no food photos, no fixed list of Indian foods, no AI.
- **Supplement:** name and optional dose as text (for example "Vitamin D, 1 tablet"). Saved as a preset; next time one tap logs it again.
- Supplement logging is a plain log of a name and optional dose. It is not the medicine tracker (no schedule, no reminders, no interaction advice), which stays in Not in Version 1.
- **Note:** free text with the time.
- **To-do:** title and when (Today, Tomorrow, This week). Tick to complete; long-press to delete with a confirm and the 5-second undo. Unfinished tasks from past days move to Today with a small "from yesterday" (or "from last week") label.
- **Presets:** up to 8 chips, most used first; long-press a chip to remove it (with confirm). A second tap on the same chip within 1 second is ignored.
- **Limits:** food and note 500 characters, supplement name 80, dose 40, to-do 120. Text is trimmed; empty saves are blocked with a plain message.
- **Feedback after any log:** a small animation, the Home card updates, and a short haptic. One Settings switch "Animations and haptics" (on by default) turns off the animation and the haptic. The animation is also static in battery saver.
- **Deleting and editing:** soft delete only, like water logs, so sync works. Entries can be edited and deleted for 30 days.
- **History:** each day shows water, food, supplements, notes, to-dos and check-in together, newest first, with filter chips and a calendar button to jump to any date. Charts, search and best/worst day are later.
- **Sync:** the new tables sync like water (own pull cursor per table, last write wins). If a table is missing on the server, sync for it waits quietly and never blocks water.

## Data and privacy
- Local data encrypted; PIN/fingerprint lock; separate private health section.
- Export all data (CSV and PDF). Delete account in one tap: **7-day grace**, then erase health content; keep security logs (no health content) for 1 year.
- Switching a health tracker off stops collection and deletes its data after confirmation. **No 90-day auto-delete, no indefinite retention.**
- Consent separately for health data and before any AI use. Analytics opt-in. Privacy policy link in Settings. Legal review before launch.

## Not in Version 1 (do not build)
Snippets, leaderboard, friends, tappable forest history, calorie tracking, food photos, plate/thali pictures, acne photos, body-pain and injury trackers, period tracker, medicine tracker, family linking, multi-device, tablet/iPhone, mobile-number OTP, Pro paywall and locked-feature previews, bottle-shape choice, more than one scene, 30 trees.

## Testing
- Version 1 is ready when the core loop (sign in → first log → plan → reminder → widget → history) has no crashes and no data loss. Small visual bugs are acceptable. Check Google Play closed-testing rules before planning dates.
