# Task: Add Menu And Sheets

**Tool:** Claude Code   **Branch:** feat/add-menu   **Phase:** Design v2

## Goal (one sentence)
The + menu (bottom sheet, 2x3 tiles) and the add/edit sheets for food, activity, to-do, reminder, body signals.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/15-20-add-menu-and-sheets.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Follow the doc. Depends on task 11 stage 1 (data). This replaces the full-screen quick menu described in task
11 stage 2: use the bottom sheet from the design. Body signals are OFF by default and need separate consent
(rule 4).

## Files to create or change
- src/components/AddSheet.tsx and new sheets

## Do NOT
- Health trackers beyond the signals listed in the doc.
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
