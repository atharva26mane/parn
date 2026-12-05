# Task: You And Settings

**Tool:** Antigravity   **Branch:** feat/you-settings   **Phase:** Design v2

## Goal (one sentence)
You tab and settings restyle.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/28-32-you-and-settings.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Group existing settings into the lists in the doc; add PIN lock screen, delete-account screen (7-day grace,
decisions.md), feedback form.

## Files to create or change
- src/screens/SettingsScreen.tsx and new files

## Do NOT
- Remove any existing setting.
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
