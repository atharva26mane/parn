# Task: First Open And Setup

**Tool:** Codex   **Branch:** feat/first-open   **Phase:** Design v2

## Goal (one sentence)
Splash, language, intro, Google sign-in, setup questions, permission explainer, plan summary, first-sip celebration.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/01-08-first-open.md, tasks/04-first-run-onboarding.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Restyle and reorder existing onboarding to the design; one question per screen.

## Files to create or change
- src/screens/SignInScreen.tsx, onboarding screens

## Do NOT
- Guest mode, phone OTP.
- Build anything listed under "Not in Version 1" or add dependencies without saying why.
- Hardcode text: add every string to en, hi, mr.

## Edge cases to handle
- Offline / no internet
- Large font size, long Hindi/Marathi text
- Reduce Motion and battery saver (no animation)
- Permission denied

## Done when
- [ ] typecheck, lint and tests pass
- [ ] Looks like the matching screenshots in docs/design/refs
- [ ] All new text exists in en, hi, mr
- [ ] Works on Samsung S23 and an Android 12 device or emulator

## Report back (short)
What changed, what you ran, anything unsure.
