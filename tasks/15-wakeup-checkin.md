# Task: Wakeup Checkin

**Tool:** Claude Code   **Branch:** feat/wakeup-checkin   **Phase:** Design v2

## Goal (one sentence)
Wake-up check-in moment: 3 one-tap questions then the plan animates in.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/11-wakeup-checkin.md, docs/decisions.md Check-in section
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
One question per screen with progress bar and Skip. Sleep = 5 faces (stored as 0-10 so old data stays valid:
0,2.5,5,7.5,10). Times woken chips. Water at night chips. After the last answer show 'Building your day' (sips
slide in) then Home. Plan recalculation uses existing engine; show one-line reason. Reuse src/checkin/ logic
and gate; replace CheckInScreen UI.

## Files to create or change
- src/screens/CheckInScreen.tsx, src/checkin/

## Do NOT
- AI-chosen questions (fixed set for now). Mood question here (it is screen 13).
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
