# Task: Home V2

**Tool:** Claude Code   **Branch:** feat/home-v2   **Phase:** Design v2

## Goal (one sentence)
Replace Home with the new Home: greeting + weather, big water ring with NEXT SIP in the middle, one 'Drank it' button, top 3 to-dos.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/09-home.md, refs/09-*
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Build exactly the layout in 09-home.md. 'Drank it' logs the planned sip with the existing log code and the
5-second undo. 'Add a different amount' opens the water sheet (task 14). To-do rows read from todos (task 11
stage 1; use a stub if not merged). Moments (check-ins) open as sheets over Home.

## Files to create or change
- src/screens/HomeScreen.tsx and new Home components

## Do NOT
- Body signals, food logs, plan details on Home. Tree scene, themes (Version 2).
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
