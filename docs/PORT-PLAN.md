# Port plan: Daily Log's logic and new look in Parn

Parn becomes the polished native version of Daily Log. Daily Log (atharva26mane/daily-log) is read-only: we read its code and copy ideas, never change it.
Design v2 (branch `fix/ui-match-refs`) stays untouched as a backup. Its logic, tables and tests are reused piece by piece; its 5-tab layout and old look are not.

## Steps (one pull request each, each builds an installable APK named `parn-debug-<branch>`)

| # | Step | What it adds |
|---|------|--------------|
| 1 | Logic port (`feat/logic-port`) | Pure logic in `src/logic` with tests, Design v2's tables and sync, a tested upgrade of phone data, Parn's own AI function (not deployed), CI on every PR |
| 2 | Theme, kit and gallery | Themes (light, dark, follow phone), the component kit, a hidden Gallery screen (Settings > About > tap the version 5 times) | **Done**: PR "Theme, kit and gallery".
| 3 | Home | Week strip with goal rings, morning line, next up, check-in cards, to-dos, the + sheet (Ask AI bar, Track signal, quick tiles, log by category) | **Done**: PR "Home and the + sheet".
| 4 | Morning welcome | Full screen once each morning, warm line, sleep faces, hours slept, bedtime and wake time; wake time moves today's water plan | **Done**: PR "Morning welcome and sleep records".
| 5 | Water | Drag-to-pour, quick amounts, bottle with "finish in" steps, the day's plan and body signals | **Done**: PR "Water screen".
| 6 | AI | Chat with confirm cards and undo, plain errors, rule-based mode when AI is off | **Done**: PR "AI chat".
| 7 | History | Calendar, search and filters, 30-day edit, best and worst day, badges, weekly summary | **Done**: PR "History".
| 8 | Settings | Theme, PIN lock, reminders, account deletion, "not medical advice" note | **Done**: PR "Settings, PIN lock and account deletion".
| 9 | Widgets and notifications | Restyled home widget, reminders that vibrate in silent mode | **Done**: PR "Widget look, vibrate on silent and bottle reminders".
| 10 | Polish | Screenshots of every screen in each theme, light and dark, in `docs/screens/`, and `docs/device-checklist.md` | **Done**: PR "Screenshots and phone checklist".

## Where the logic lives

| Daily Log part | Parn file |
|---|---|
| 4 AM day, time words, due days | `src/logic/dates.ts`, `time.ts`, `todoDue.ts` |
| Keyword sorting, local parser, water amounts | `categories.ts`, `localParse.ts`, `waterParse.ts` |
| AI answer checks, change planning, undo, quick sorting, local commands | `src/logic/ai/*` |
| AI Edge Function | `supabase/functions/ai/` (Parn's own copy) |
| Check-in slots and cards | `checkinSlots.ts` |
| Water plan with check-in, body signals, meals, slow down | `src/plan/engine.ts` (Parn's engine, extended) |
| Bottle "finish in" steps | `bottle.ts` |
| To-dos: daily repeat, order, prune, swipe | `todos.ts` |
| History, badges, weekly summary, done log | `history.ts` |
| PIN lock rules | `pinLock.ts` |
| Morning welcome | `welcome.ts` |
| Week strip | `weekStrip.ts` |
| Track signal | `trackSignal.ts` |

Logic returns codes and numbers, never English. All words go through `src/i18n` so Hindi and Marathi can follow.

## Server changes (owner's OK, 12 Dec 2026)

- Done: Parn's AI function `ai` is deployed in the Parn Supabase project. Its two secrets (`GROQ_API_KEY`, `GEMINI_API_KEY`) are the owner's to add; see `docs/AI-SETUP.md`.
- Done: migration 0010 (Daily Log's body signals, sleep records) and 0011 (to-do time and daily repeat, How I feel answers). To-do text stays at 120 characters.
- Done: the 7-day account delete job (end of 0008) is on.
