# Task: Home screen widget (water)

**Tool:** Claude Code   **Branch:** feat/widget   **Phase:** 4

## Goal (one sentence)
Add an Android home screen widget that shows today's water progress and the next planned sip, and lets the user log that sip with one tap, even when the app is closed.

## Read first
- CLAUDE.md, AGENTS.md, docs/decisions.md ("Widgets" section wins)
- docs/requirements.md section 9 only (widgets)
- `src/plan/`, `src/reminders/` (the Done button already logs from the background; reuse that approach), `src/db/`, `src/theme/`
- Android 12 is the minimum. Main test phone: Samsung S23.

## How to work
Plan mode first. In your plan, name the widget library or method you will use with Expo (a config plugin or a small native module), why it fits, and how the widget gets its data. I will approve before you code. This is a native change and will need a rebuild.

## Rules (from decisions.md)
1. The widget shows **today's water, the next planned sip (dynamic), and a one-tap add button**. It adapts to the phone's light or dark theme. It never shows check-in answers or any health data.
2. **No streak number in this task.** Streaks are not built yet; leave one clear place for it later.
3. **Drag-to-drink is not possible in Android widgets.** Use the tap button instead, and say so in your report.
4. Refresh: on every log (from the app, a notification or the widget), when the app opens, and about every 30 minutes within Android limits. After the 4 AM day change it must not keep showing yesterday for long; say what delay to expect.
5. If the widget's data is old (for example older than 2 hours), show a short line "Open Parn to refresh" instead of wrong numbers. Tapping it opens the app. Per-phone-brand battery guides are a later task; do not build them.
6. Water is stored in ml; show ml in the widget (the unit setting for glass, cup and katori comes later).

## Build exactly this
1. **Widget sizes:** small, medium and large, each resizable on the home screen.
   - Small: progress (text such as "1250 of 2500 ml" plus a bar or ring) and the add button.
   - Medium: small, plus the next sip line ("Next sip: 150 ml at 14:00").
   - Large: medium, plus the last three logs of today (time and amount).
2. **Add button:** "Log next sip" logs exactly the planned amount through the existing logging code (one log, queued for sync, same rules as the notification Done button). If it cannot run reliably without opening the app, open the app instead, and tell me exactly what you chose and why.
3. **Tapping the widget body** opens the app on Home.
4. **States, always in plain text (never colour alone):** goal reached ("Goal reached today"), no more sips planned tonight ("No more sips tonight. Drink if you are thirsty."), before wake time ("First sip at 07:00"), not signed in or onboarding not finished ("Open Parn to get started"), and stale data ("Open Parn to refresh").
5. **Data:** prefer the app writing a small snapshot for the widget (today's total ml, goal ml, next sip time and ml, state, last three logs, language, timestamp) after every change, so the widget does not open the encrypted database. Keep the snapshot minimal and say in your report exactly what it contains and where it is stored. If you choose a different method, justify it in your plan.
6. **Language:** the widget text follows the app language (en, hi, mr), not the phone language. Add all new text to the three locale files.
7. **Colours and sizes:** use the same colour values as the app theme (light and dark). No one-off colours.
8. Tap targets at least 44 dp where the widget size allows. Add content descriptions for screen readers.

## Files to create or change
- `src/widget/` (widget layout, data snapshot, refresh triggers, tests), app config for the widget, translation files, small hooks into the logging and plan code to refresh the snapshot
- A widget package or module, as approved in your plan. Say which, why, and any new permission.

## Do NOT
- Build a streak number, check-in status, a lock-screen widget, drag-to-drink, Snippet widgets, or a "plan is behind" message (it is not defined yet).
- Build per-brand battery guides, a widget settings screen, or choice of widget themes.
- Change the plan engine, reminder rules, sync, sign-in or encryption.
- Put check-in answers, health data or the user's name in the snapshot.
- Hard-code text or colours.

## Edge cases to handle
- App never opened after install, user signed out, onboarding not finished
- Log from the widget while offline: queued and synced later; the widget and app both update
- Tapping the button twice quickly: one log only
- Water logged in the app, from a notification, or by editing or deleting a log: the widget updates
- 4 AM day change, sleep after midnight, wake time later than now
- Phone restart: the widget is still there and shows data (or the stale line)
- Widget removed and added again, and several widgets of different sizes at once
- Language or theme changed in the app
- Large font size and long Hindi/Marathi text in each widget size
- Goal reached, goal changed, no more sips tonight

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass, with tests for the snapshot content, the widget states, the stale rule, and one log per tap
- [ ] Works on Samsung S23 and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] I can add small, medium and large widgets and they show correct numbers
- [ ] "Log next sip" adds exactly the planned amount once, with the app closed, and the app shows it after opening
- [ ] Logging in the app updates the widget
- [ ] Tapping the widget opens Home
- [ ] Light and dark phone themes both look right
- [ ] Hindi and Marathi text fits in all three sizes
- [ ] After a phone restart the widget still works
- [ ] The "Open Parn to refresh" and "Open Parn to get started" states appear when they should
- [ ] The snapshot contains no check-in or health data

## Report back (short)
What changed, the library or method chosen and why, the snapshot contents and where they are stored, whether the add button works without opening the app, what you ran, anything unsure. List every new package and permission.
