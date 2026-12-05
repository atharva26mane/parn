# Task: Meal Checkin

**Tool:** Codex   **Branch:** feat/meal-checkin   **Phase:** Design v2

## Goal (one sentence)
Meal check-in sheet at the set meal time.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/12-meal-checkin.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Notification at meal time opens a bottom sheet: what did you eat (type; voice and AI are later), fullness
faces, water with meal. Max 2 prompts per meal. Meals are opt-in (decisions.md). Water amount logs through
existing water code.

## Files to create or change
- src/checkin/, src/components/

## Do NOT
- Calories, food photos.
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
