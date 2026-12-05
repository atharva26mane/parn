# Task: Design System V2

**Tool:** Claude Code   **Branch:** feat/design-system-v2   **Phase:** Design v2

## Goal (one sentence)
Build the shared look once: colour/type/spacing tokens, icon set, and base components (Button, Chip, Toggle, TextField, Card, BottomSheet, Toast, TabBar+PlusButton, AiFab, FacesRow, HeroRing).

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/DESIGN.md, docs/design/COMPONENTS.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Tokens in src/theme from DESIGN.md (light mode only). Components in src/components/ui/, each with a tiny test.
Motion tokens (120/220/420/700 ms, ease, spring) in one file. Respect Reduce Motion and battery saver (rule
9). Icon set: Phosphor via phosphor-react-native (PENDING owner approval; if not approved, copy icons from
docs/design/COMPONENTS.md list). Toasts: sonner-native; bottom sheet: @gorhom/bottom-sheet (PENDING owner
approval; say why for each new dependency).

## Files to create or change
- src/theme/, src/components/ui/, src/icons/

## Do NOT
- Screen work. Nothing here changes existing screens yet.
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
