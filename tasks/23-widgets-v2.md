# Task: Widgets V2

**Tool:** Claude Code   **Branch:** feat/widgets-v2   **Phase:** Design v2

## Goal (one sentence)
Redo the Android widgets.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/33-35-states-and-widgets.md, decisions.md Widgets
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Next-sip widget, water counter with - / +, today's to-dos. 'Log next sip' opens the app and logs there
(decisions.md). Widgets are Android only.

## Files to create or change
- src/widget/

## Do NOT
- Background logging.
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
