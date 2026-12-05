# Task: Plan Tab

**Tool:** Codex   **Branch:** feat/plan-tab   **Phase:** Design v2

## Goal (one sentence)
Plan tab: to-dos, reminders, routines.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/21-plan-tab.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Segmented control To-do / Reminders / Routines; list grouped by day; check-off with undo; Add opens sheets
from task 17.

## Files to create or change
- src/screens/ (new PlanScreen), src/navigation/AppTabs.tsx

## Do NOT
- Water plan here.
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
