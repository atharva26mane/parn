# Task: Ai Chat

**Tool:** Claude Code   **Branch:** feat/ai-chat-ui   **Phase:** Design v2

## Goal (one sentence)
AI chat UI with confirm cards (UI only; model call behind an interface).

## Read first
- CLAUDE.md, docs/decisions.md (section "Design v2" overrides older lines)
- docs/design/screens/26-27-ai-chat.md, CLAUDE.md rules 3 and 4
- docs/design/DESIGN.md and docs/design/COMPONENTS.md (use shared components from task 12; never restyle controls locally)

## Build exactly this
Floating AI button on every screen opens the chat. Confirm card before any change. Ask consent before sending
any personal/health data. Use a mock AI service first.

## Files to create or change
- src/screens/, src/components/

## Do NOT
- Real AI keys or server function (separate task).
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
