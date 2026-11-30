# Task: First-run onboarding

**Tool:** Codex   **Branch:** feat/onboarding   **Phase:** 2

## Goal (one sentence)
After a new user signs in, walk them through a short, calm setup (language, name, age, wake and sleep time, water goal, privacy, notification permission) and finish with their first real water log.

## Read first
- AGENTS.md, CLAUDE.md, docs/decisions.md
- Relevant section of docs/requirements.md: onboarding / first run, water goal, privacy, languages
- Use the design-mobile-apps and ui-ux-pro-max skills for layout, colour and touch sizes, if they are installed.

## Build exactly this
1. Show onboarding once, right after the first sign-in, before the main tabs. Save a "setup done" flag in the existing `settings` table. After that, never show it again.
2. Screens, one question per screen, in this order:
   1. **Language** (English, Hindi, Marathi). Pre-select the phone's language. Switching changes the screen text at once. This is the first screen so everything after it is in the user's language.
   2. **Name.** Pre-fill from the Google account name. Editable. Short line: why we ask ("so Parn can greet you").
   3. **Age.** A number. Short line: why we ask ("to suggest a daily water goal"). Never block the user for any age. Do not show a medical warning here.
   4. **Wake time and sleep time.** Two time pickers with sensible defaults (06:30 and 23:00). Short line: why we ask ("so reminders only come while you are awake").
   5. **Daily water goal.** Pre-filled with 2500 ml, editable. Show it with a note that it is approximate and can be changed later in Settings. Water is stored in ml. Show the same goal in glasses (250 ml each) as extra help text.
   6. **Privacy summary.** Three or four plain lines: what Parn stores, that it is saved on the phone and synced to the user's own account, that health entries can be deleted any time, and that Parn is not a medical advice app. One "I understand" button. No link to a policy page yet.
   7. **Notification permission.** One screen only for this permission. Explain why in one line, then two buttons: "Allow" (asks Android) and "Not now". Continue either way. Do not ask for any other permission in this task.
   8. **First water log.** A friendly screen with one button "Log my first glass". It must write one 250 ml log through the existing data layer (same function the app will use later, with a proper uuid and the 4 AM day rule), then go to Home. Show a short "done" message.
3. Every screen has: a clear title, one line of explanation, a big Continue button, and a Back button (except the first screen). Show progress as "Step 2 of 8" text plus a simple bar. Do not use colour alone for progress.
4. Save each answer as soon as the user moves forward. If the app is closed or killed in the middle, reopen on the step where the user stopped, with earlier answers kept.
5. Store answers like this: name, age, wake time, sleep time, goal in the existing `profiles` data/table from the data layer if the columns exist. If a column is missing, add it with a new numbered file in `supabase/migrations/` and tell me in the report. Phone-only values (language, setup-done, current step) go in the existing `settings` table. Do not create a new storage method.
6. Use the theme tokens from `src/theme/`. No colours or sizes written inside screens.
7. Add all new text to en, hi, mr.

## Files to create or change
- `src/screens/onboarding/` (one file per step or one file with step components), `src/navigation/` (show onboarding before tabs when not done)
- Translation files for en, hi, mr
- A small test for the "resume at the right step" logic and for the first-log write
- Update README.md if run steps change

## Do NOT
- Touch sign-in, sync or database engine logic (only use the existing functions).
- Add new dependencies without saying why. A time picker package is allowed only if a plain built-in option would be poor; say why.
- Build the water plan, reminders, scheduling, the Home water card, food, check-in or the nature scene.
- Ask for any permission other than notifications.
- Build anything listed under "Not in Version 1".

## Edge cases to handle
- Offline during onboarding: everything still works and is saved on the phone, synced later
- Empty name, age outside 5 to 110, goal outside 500 to 6000 ml, sleep time equal to wake time: show a clear, kind message and do not continue
- Sleep time after midnight (for example wake 09:00, sleep 01:00)
- Large font size and the largest in-app text step: no cut-off text, no overlapping buttons
- Long Hindi/Marathi text on every screen
- Gesture navigation and 3-button navigation: buttons must not sit under the system bar
- Notification permission denied or permanently denied: continue normally
- Double tap on "Log my first glass": only one log is written
- Dark mode and high contrast: check every screen
- Tap targets at least 44 dp, and a text label on each control for screen readers

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Works on Samsung S23 (Android 16/17) and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] A fresh install shows language first, and later screens switch language immediately
- [ ] Closing the app halfway reopens on the same step with answers kept
- [ ] Invalid inputs are blocked with a clear message
- [ ] Denying notifications still lets me finish
- [ ] Finishing creates exactly one 250 ml log, visible in Home counters and in Supabase
- [ ] Onboarding never shows again after it is done
- [ ] Light, Dark and High contrast all look readable

## Report back (short)
What changed, what you ran, anything unsure. List any new dependency and why, and any new migration file.
