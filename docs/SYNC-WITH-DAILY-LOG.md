# Keeping Parn in step with Daily Log

Daily Log's main branch has no shared `design/` folder, so Parn builds its own theme and components. When Daily Log changes, check these places and copy the change by hand.

| Daily Log (index.html section) | Parn |
|---|---|
| Colours: page `#ecedee`, cards `#fff` with 28 radius, ink `#111111`, sub text `#5b5c60`, warm `#8e3d1c`; themes forest, volcano, himalaya | `src/theme/` |
| Fonts: Bricolage Grotesque (headings), Instrument Sans (body) | `src/theme/` |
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
