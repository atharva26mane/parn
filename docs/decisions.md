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

## Design v2 (5 Dec 2026) — overrides the lines above where they differ
Source: docs/design/ (DESIGN.md, COMPONENTS.md, screens/, refs/). Owner approved the Home layout; other screens are first drafts.
- **App display name: Daily Log** (assumed from owner's earlier decision; repo and package stay `parn`). Check this before store listing.
- **Home:** greeting + weather, big water ring with NEXT SIP in the middle, one "Drank it" button, top 3 to-dos, tab bar, floating AI button. No tree scene and no date line. Themes and nature scenes move to Version 2.
- **Tabs:** Home · Plan · (+) · History · You. The + opens a bottom sheet (not full screen).
- **Moments** (wake-up, meal, mood, night) appear as sheets/full-screen cards and disappear; one question per screen, one-tap skip.
- **Wake-up check-in:** sleep (5 faces, stored 0–10), times woken, water at night, then the plan animates into place. Mood is a separate optional moment.
- **Body signals:** reachable from + only; off by default; separate consent.
- **Custom UI:** shared components built once (task 12); no stock look.
- **Platforms:** PENDING owner answer (Android first vs Android + iOS + web). Until answered, build Android only; keep code platform-neutral where free.
- Task 11 (daily-log-parity) stage 1 (data) stays valid; its Home redesign and full-screen quick menu are replaced by tasks 13 and 17.
