# Task: Scheduled reminders list and daily check-in (short version)

**Tool:** Claude Code   **Branch:** feat/checkin-and-reminder-list   **Phase:** 4

## Goal (one sentence)
Let the user see exactly which reminders are queued and whether they match the plan, and add a short daily check-in that opens once each morning and is saved for History.

## Read first
- CLAUDE.md, AGENTS.md, docs/decisions.md ("Check-in" and "Reminders" sections win)
- docs/requirements.md section 3 only (daily check-in) and its last list, "Additional check-in ideas", which are NOT requirements
- tasks/06-water-plan-engine.md, tasks/07-water-reminders.md, and the code in `src/plan/`, `src/reminders/`, `src/db/`, `src/sync/`

## How to work
Plan mode first. In your plan, show the new table design and how you extend sync to a second table without changing how water logs sync. I will approve before you code. This task needs a Supabase migration: write it, and say clearly in your report what I must run.

## Part A: Scheduled reminders list (so reminders can be checked in seconds)
1. Settings > Reminders gets an item **"Scheduled reminders"** that opens a screen.
2. The screen lists every reminder the phone has queued, grouped Today and Tomorrow: time and amount ("14:00, 150 ml"), plus any snoozed one marked "Snoozed".
3. At the top, a one-line status computed by comparing the queued reminders with what the plan says should be queued: **"Reminders match your plan"** or **"Reminders do not match your plan"**. Never show the status by colour alone.
4. A **"Fix now"** button that re-plans and re-schedules reminders (the same resync the app already uses), then refreshes the list.
5. Empty states with a clear reason: reminders switched off, notifications blocked on the phone, goal reached, or no more sips planned.
6. Plain language, text in en, hi, mr. No technical wording, ids or error text.

## Part B: Daily check-in, short version
Questions (fixed list, no AI), one per screen, in this order:
1. **Sleep quality**, 0 to 10, with the ends labelled in words.
2. **Woke up at night**: how many times (0, 1, 2, 3, 4 or more).
3. **Breakfast**: Yes, Not yet, Skipping today.
4. **Energy**, 0 to 10, with the ends labelled in words.

Behaviour:
- Full-screen. A warm greeting that changes by time of day and uses the user's name ("Good morning, Atharva"). One question at a time, a progress bar plus text "Question 2 of 4", big tap targets, a Back button, and a **Skip** button on every screen. Skip ends the check-in for that day, and it is not asked again that day.
- For the 0 to 10 questions, prefer a tap control built from existing components (a row of numbered buttons) so no new package is needed. If you want a slider package, say why in your plan.
- **When it opens:** the first time the app is opened after the user's wake time each day, only if today's check-in is not done or skipped, and only before the user's sleep time. Use the 4 AM day rule. Opening the app before wake time does nothing.
- Save each answer as the user moves forward. If the app is closed in the middle, reopen on the same question with earlier answers kept.
- At the end, a short warm closing line with the name and a button to go to Home. **Answers do not change the water plan in this version.**
- Settings gets a **Check-in** section: a switch "Daily check-in" (on by default), and an item "Open today's check-in" so the user can do or change today's answers any time.
- History: the day detail shows a short summary line when a check-in exists (for example "Sleep 7 of 10, woke 1 time, breakfast yes, energy 6 of 10"), or "Skipped". Read-only in this task.
- Do not send check-in answers to any AI service. They are stored on the phone (encrypted like the rest) and synced only to the user's own account.

## Data
- New table `check_ins` for the user's account (one row per user per day), with answers, a status (done or skipped), created and updated times, and a soft-delete marker. Same rules as `water_logs`: row-level security for the owner only, no delete policy.
- New numbered file in `supabase/migrations/`. Local table and sync queue entries must follow the existing offline-first pattern (write locally first, queue, sync later, last write wins by updated time).
- Do not change how `water_logs` or profiles sync. Extend the sync layer only as far as needed for the second table, with tests proving water-log sync is unchanged.

## Files to create or change
- `src/screens/` (check-in flow, reminders list), `src/components/`, `src/db/`, `src/sync/` (minimal extension), `src/reminders/` (read-only helper for the list), `supabase/migrations/`, translation files, tests
- No new dependencies unless you ask first. No native rebuild should be needed.

## Do NOT
- Build AI-chosen questions, voice answers, mood, planned activity, toilet visit, fasting or festival, illness or fever, caffeine or meal questions, weather, the evening summary, the guided tour, or individual question switches.
- Change the water plan, plan engine rules, reminder rules or sign-in.
- Hard-code text or colours. Hindi and Marathi text is drafted by you and reviewed by me.
- Build anything under "Not in Version 1" in docs/decisions.md.

## Edge cases to handle
- Offline: check-in and the reminders list work fully offline, and the check-in syncs later
- App opened before wake time, after sleep time, and across 4 AM
- Skip on any screen: counted as done for the day, never asked again that day
- Check-in already done today and the user opens "Open today's check-in": edits today's row, not a second row
- Two devices or a repeated sync: one row per user per day
- Reminders switched off, notifications blocked, goal reached: the list shows the right empty state and status
- Large font size and the largest in-app text step, Hindi and Marathi text, TalkBack labels on every control, tap targets at least 44 dp
- Dark mode and high contrast

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass, with tests for: when the check-in opens, skip, resume, one row per day, sync of check-ins, water-log sync unchanged, and the reminders-vs-plan comparison
- [ ] All new text exists in en, hi, mr
- [ ] Scheduled reminders screen lists the right times and amounts, and says "match" for a normal day
- [ ] After I log water, the list and the status update to match the new plan
- [ ] "Fix now" refreshes the list
- [ ] With "Water reminders" off, the screen shows the right empty state
- [ ] The check-in opens once on the first morning open after wake time, not before
- [ ] Skip stops it for the day; finishing it saves 4 answers
- [ ] Closing the app halfway resumes on the same question
- [ ] "Open today's check-in" edits today's answers
- [ ] History day detail shows the summary or "Skipped"
- [ ] Check-in rows appear in Supabase after the migration is run, with no duplicate for the same day

## Report back (short)
What changed, the table design, what you ran, anything unsure. List any new dependency and the migration file, and write the exact steps I must follow to run the migration in Supabase.
