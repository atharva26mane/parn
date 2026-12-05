# Build plan — three tools, no collisions
Rule: one task = one branch = one tool. Two tools never edit the same file. All wait for task 12.

| Order | Task | Tool |
|---|---|---|
| 1 | 12 design system | Claude Code |
| 2 (parallel after 12) | 13 Home, 15 wake-up check-in, 17 + menu | Claude Code (one at a time) |
| 2 | 14 water sheet, 16 meal check-in, 18 Plan tab, 22 first-open | Codex |
| 2 | 19 History, 21 You/Settings | Antigravity |
| 3 | 20 AI chat UI, 23 widgets | Claude Code |
Dependencies: 13, 17, 18 need task 11 stage 1 (data). Merge order is decided by the owner; each branch rebases on main before PR.
How the tools "connect": they share this repo. CLAUDE.md is the rulebook, AGENTS.md (Codex) and GEMINI.md (Antigravity) point to it, tasks/ is the work queue, docs/design/ is the look.
