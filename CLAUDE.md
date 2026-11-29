# Parn — project rules (read this first, every session)

App: **Parn** — "A little care, every day." Android daily-companion app for adults in India. Starts with water; also food, daily check-in, habits, optional health trackers.
Working name in old files: "Daily Log". Same app.

## Stack (do not change without asking)
- React Native with **Expo** (development builds / prebuild, because widgets and alarms need native code), **TypeScript** (strict).
- Backend: **Supabase** (auth + database). Google sign-in. Push notifications later (Firebase).
- Local storage first (offline-first). Sync to Supabase when online.
- Builds: GitHub Actions. Min Android **12**. Main test phone: Samsung Galaxy S23.
- Languages: **English, Hindi, Marathi** from day one.

## Where the truth lives
- `docs/decisions.md` — latest decisions. **Wins over everything else.**
- `docs/requirements.md` — full decision register (older; decisions.md overrides it).
- `tasks/` — one file per feature. Work only on the task you are given.

## Hard rules
1. **Do not build deferred features** (list in docs/decisions.md, "Not in Version 1").
2. **No medical advice or diagnosis.** Never prescribe a hydration amount as clinically valid. Show "not medical advice" where health answers change the plan.
3. **AI may suggest; it never changes settings or logs uncertain things without user confirmation.**
4. **Health data is optional, off by default, and needs separate consent.** Never send health or personal data to an AI service without asking.
5. **Every log is editable and deletable** (5-second undo). Water amounts are stored in **ml**; units are display only.
6. **Offline-first:** write locally first, queue unsent changes, sync later, show pending count. Never lose a log.
7. **No hardcoded text.** Every string goes in the i18n files for en, hi, mr.
8. **Accessibility:** respect system font size, label every control, never use colour alone, minimum 44dp tap targets.
9. **Respect battery:** animations turn static in battery saver.
10. **Secrets:** never commit `.env`, keys or tokens. Use environment variables.

## How to work
- Plan first: reply with a short plan and wait for approval before large changes.
- Small commits, one feature per branch (`feat/<task-name>`).
- Before saying "done": run typecheck, lint and tests; list what you ran.
- If the task is unclear or conflicts with decisions.md, ask. Do not guess.
- Do not add dependencies without saying why.
- Keep answers short. Do not repeat the task back.
