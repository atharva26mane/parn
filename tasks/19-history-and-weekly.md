# Task: History And Weekly

**Tool:** Antigravity   **Branch:** feat/history-v2   **Phase:** Design v2

## Goal (one sentence)
History calendar + day detail + weekly summary story cards + notification inbox.

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/22-25-history-and-inbox.md
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Follow the doc. Entries editable for 30 days. Weekly summary: daily average, total, best day (decisions.md).

## Files to create or change
- src/screens/HistoryScreen.tsx and new files

## Do NOT
- Share-as-image (later).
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
