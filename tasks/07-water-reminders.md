# Task: Water reminders (notifications)

**Tool:** Claude Code   **Branch:** feat/water-reminders   **Phase:** 3

## Goal (one sentence)
Send a reliable notification at each planned sip time from the water plan, keep the reminders in step with the plan, and let the user act on a reminder without opening the app if Android allows it.

## Read first
- CLAUDE.md, AGENTS.md, docs/decisions.md ("Reminders" section wins)
- docs/requirements.md section 7 only (reminders, notifications and alarms)
- tasks/06-water-plan-engine.md and `src/plan/` for how the plan, "next sip" and reason codes work
- Android 12 is the minimum. Main test phone: Samsung S23.

## How to work
Plan mode first. In your plan, say which scheduling method you will use on Android 12 to 17 (exact or inexact alarms, and what permission each needs) and why it keeps reminders reliable. If it needs a new permission screen or a new package, say so. I will approve before you code. Keep reminder logic separate from screen code.

## Rules (from decisions.md)
1. Reminders are **plan-driven**: one reminder per planned sip with an amount above zero. No fixed daily limit, no separate "skip if logged recently" setting. If the plan changes, reminders change.
2. **Stop when the goal is met.** No reminders after the last planned sip, and none after the cut-off before bed.
3. Notifications by default. **Alarm style is a later task**; do not build it here.
4. Never joke about body, weight or illness. Plain, friendly wording only. The final message library is written and reviewed by the owner later; use one simple line for now.
5. Notification text follows the app language (en, hi, mr), not the phone language.
6. No medical claims, and never say a safe or recommended amount.

## Build exactly this
1. **Scheduling.** Schedule a local notification at each planned sip time for today's remaining sips, and also for tomorrow's plan from wake time (so reminders continue if the user does not open the app). Text example: "Time for a sip: 150 ml". The amount comes from the plan.
2. **Keep in step with the plan.** Cancel and re-create the reminders whenever the plan changes: a log is added, edited, deleted or undone; settings change (wake, sleep, goal, slot length, stop hours); the app opens; the day rolls over at 4 AM; the phone time zone or clock changes. Never leave a duplicate reminder for the same slot.
3. **Goal reached:** cancel the rest of today's reminders at once.
4. **Android channel** named "Water plan". Default importance that makes a sound and vibration. The phone's silent mode is respected.
5. **Settings > Reminders** (new section):
   - A switch "Water reminders" (on by default).
   - A "Send test reminder" button that fires a notification in about 5 seconds.
   - If notifications are not allowed on the phone, show a clear card ("Reminders are off on this phone") with a button that opens the Android notification settings for Parn. Do not ask for the permission again here if Android has permanently blocked it.
   - One-line explanation for each item, as in the rest of Settings.
6. **Actions on the notification:**
   - **Done:** logs exactly the planned amount (through the existing logging code, one log only) and removes that notification.
   - **Snooze:** the same reminder again in 15 minutes.
   - Try to run Done and Snooze without opening the app. If that is not reliable on Android, make them open the app instead, and tell me in the report exactly what you chose and why.
7. **Tap on the notification** opens the app on the Home tab, with the Next sip card visible.
8. **Survives restarts:** reminders must still fire after the app is swiped away and after the phone restarts. Report how you verified this.
9. Use the existing permission result from onboarding. Do not add another permission screen unless the chosen scheduling method needs one; if it does, it follows the one-screen-per-permission rule with a clear reason and a "Not now" option.
10. Add all new text to en, hi, mr. Use theme tokens. No colours or sizes written inside screens.

## Files to create or change
- `src/reminders/` (scheduling logic and tests), `src/screens/` (Settings), `src/components/` (permission card), app config for the notification package and permissions, translation files
- Add only the packages needed for notifications. Say which and why. A native rebuild will be needed; say so in the report.

## Do NOT
- Build alarm style, quiet-hours settings, office hours, weekend rules, battery or per-brand setup guides, catch-up cards, tone or style choices, memes, or the message library.
- Build check-in, meal, weekly summary, streak, badge or re-engagement notifications.
- Build Firebase push or any server-sent notification.
- Change the plan engine rules, sign-in, sync or encryption.
- Hard-code text or colours.

## Edge cases to handle
- Notification permission denied, or blocked permanently
- Exact-alarm permission not granted (if your method needs it): fall back gracefully and say what changes
- App killed, phone locked, Doze, battery saver on: reminders may be late, never duplicated
- Wake, sleep or goal changed in the middle of the day
- Sleep time after midnight, and the 4 AM day rule
- User logs water before a reminder: that slot's reminder changes or disappears according to the new plan
- Tapping Done twice, or Done on an old reminder: only one log
- Language changed in Settings: new reminders use the new language
- Offline: reminders work fully offline
- Phone time zone or clock changed

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass, with tests for the scheduling logic (which slots get reminders, re-planning, goal reached, no duplicates, day rollover)
- [ ] Works on Samsung S23 and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] "Send test reminder" shows a notification in about 5 seconds
- [ ] A planned reminder fires on time with the screen off and the app swiped away
- [ ] After logging water, the reminders update to match the new plan
- [ ] When the goal is met, no further reminders come
- [ ] Changing wake, sleep, goal, slot length or stop hours changes the reminders
- [ ] Done logs exactly the planned amount once; Snooze brings it back after 15 minutes
- [ ] Tapping a reminder opens Home
- [ ] Reminders still arrive after a phone restart
- [ ] With notifications blocked, Settings shows the card and the button opens Android settings
- [ ] Hindi and Marathi reminder text is shown when the app language is Hindi or Marathi

## Report back (short)
What changed, the scheduling method chosen and why, what you ran, how restart and killed-app behaviour were verified, what Done and Snooze do, anything unsure. List every new package, permission and any migration.
