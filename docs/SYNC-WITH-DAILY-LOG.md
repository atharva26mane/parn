# Keeping Parn in step with Daily Log

Daily Log's look comes from its `design/` folder (on the `ui/design-system` branch until PR #12 merges). Parn copies it. When Daily Log changes, check these places and copy the change.

| Daily Log (index.html section) | Parn |
|---|---|
| `design/tokens.css`: colours, spacing, type, radius, sizes, motion | Copy it over `docs/design/daily-log-tokens.css`, run `npx jest src/theme/dailyLog.test.ts`, then fix `src/theme/palettes.ts`, `tokens.ts`, `motion.ts` until it passes |
| `design/icons.js` | `node scripts/sync-icons.mjs <path to icons.js>` |
| `design/components.css` and `components.js`: how each part looks and moves | `src/components/kit/` (each file names the Daily Log class it copies) |
| `design/RULES.md` | `docs/design/RULES.md` |
| Font: Plus Jakarta Sans | `@expo-google-fonts/plus-jakarta-sans`, loaded in `App.tsx` |
| Time words, the 4 AM day, due days | `src/logic/time.ts`, `dates.ts`, `todoDue.ts` |
| Categories and keywords | `src/logic/categories.ts` |
| Local parser (`__nlpFix`) and water amounts | `src/logic/localParse.ts`, `waterParse.ts` |
| AI checks, actions, undo | `src/logic/ai/` |
| AI function (`supabase/functions/ai/core.ts`) | `supabase/functions/ai/core.ts` (Parn's copy, see port-decisions.md for the differences) |
| Check-in slots, urine chart, meal signals | `src/logic/checkinSlots.ts`, `trackSignal.ts` |
| Water plan (`__wp2`) | `src/plan/engine.ts` |
| Bottle pacing | `src/logic/bottle.ts` |
| To-dos | `src/logic/todos.ts` |
| History, badges, weekly summary (`p5-history`) | `src/logic/history.ts` |
| PIN lock | `src/logic/pinLock.ts` |

Every Parn logic file has tests. When copying a Daily Log change, copy its test cases too.
