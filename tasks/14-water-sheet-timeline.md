# Task: Water Sheet Timeline

**Tool:** Codex   **Branch:** feat/water-sheet   **Phase:** Design v2

## Goal (one sentence)
Water add sheet and day timeline.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/10-water.md, refs/10-*
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Add-water bottom sheet (glass, - / +, chips for saved sizes, time row, Add). Day timeline from tapping the
ring: done / next / upcoming / missed sips with one-line reason when the plan changed (use
src/plan/reason.ts). Water settings stay in Settings. Goal-reached celebration once per day.

## Files to create or change
- src/components/, src/screens/ (new WaterTimelineScreen)

## Do NOT
- Change the plan engine.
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
