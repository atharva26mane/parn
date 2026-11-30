# Task: Water plan engine and "Next sip"

**Tool:** Claude Code   **Branch:** feat/water-plan   **Phase:** 3

## Goal (one sentence)
Build the logic that turns the user's wake time, sleep time and goal into a plan for today, recalculates it after every log, and show the next planned sip on Home. No notifications in this task.

## Read first
- CLAUDE.md, AGENTS.md, docs/decisions.md ("Water" section wins over everything)
- docs/requirements.md section 4 only (water plan and dynamic timeline), and the two clinical notes inside it
- tasks/05-home-water-logging.md for what already exists on Home

## How to work
Plan mode first. In your plan, **write the exact formula** you propose for the planned amounts and show 3 worked examples. I will approve before you code. Keep the engine as plain functions with no screen code in them.

## Rules the engine must follow (from decisions.md)
1. **Inputs:** wake time, sleep time, daily goal (ml), today's logs, current time, slot length (30, 45 or 60 min, default 60), stop-before-bed hours (default 2). Nothing else for now. Leave one clear place where later inputs (check-in answers, weather, activity) can be added, but do not build them.
2. **Slots:** every slot-length minutes from wake time until (sleep time minus the stop-before-bed hours). No scheduled sip after that. The user may still drink any time, and every log counts.
3. **Recalculate after every log** (add, edit, delete, undo). The plan is always: what is still needed, spread over the slots still ahead.
4. **Drinking early or a lot at once** makes the remaining sips smaller. When the goal is reached, no more sips are planned.
5. **Missed slots are not forced into later ones.** Remaining water is spread only as far as the limit allows; whatever cannot fit is dropped, especially near the cut-off.
6. **Limit:** never plan more than **500 ml in any 60 minutes**. This is a planning limit, not a medical limit. Never block or refuse a log, and never claim a "safe amount" anywhere in the text.
7. Planned amounts are rounded to a friendly step (propose the step in your plan, for example 50 ml) and stored and calculated in ml.
8. Use the 4 AM day rule from `src/lib/day.ts`. Handle sleep time after midnight (for example wake 09:00, sleep 01:00) and wake time later than the current time.
9. No clinical claims. This is a plan, not a prescription or medical advice.

## Build exactly this
1. `src/plan/` with the pure plan functions: build today's plan, get the next sip (time and ml), and a short reason code for why the next sip changed (for example "you drank earlier", "you drank more than planned", "goal reached", "no more sips tonight").
2. **Next sip card on Home**, above Today's logs:
   - Text such as "Next sip: 150 ml at 14:00". Never use colour alone.
   - A "Log this sip" button that logs exactly the planned amount through the existing logging code (one tap, with the same 5-second undo).
   - An info button that shows the reason in one plain sentence. Reason text in en, hi, mr.
   - States: before wake time ("First sip at 07:00"), after the cut-off ("No more sips planned tonight. Drink if you are thirsty."), goal reached ("Goal reached today").
3. **Settings, new section "Water":** wake time, sleep time, daily goal, slot length (30 / 45 / 60), stop-before-bed hours (1 to 4, default 2). Reuse the same time picker and validation as onboarding. Changing any of these updates today's plan at once. Move the existing "Water units" item into this section.
4. Hide raw sync errors: Home must never show text like "Sync problem: Error: fetch failed ...". Offline is normal. Keep the amber "Waiting" dot and its short tap message. Write the technical error to the log only. Add a test.
5. Use theme tokens from `src/theme/`. No colours or sizes inside screens. Add all new text to en, hi, mr.

## Files to create or change
- `src/plan/` (engine and tests), `src/components/` (next sip card), `src/screens/` (Home, Settings), translation files, small helpers in `src/db/` only if needed
- No new dependencies. No migration unless a column is truly missing; if so, add a numbered file in `supabase/migrations/` and tell me.

## Do NOT
- Build notifications, alarms, reminders or scheduling (that is task 07).
- Build check-in, weather, activity, fasting, other-drink or "how full are you" adjustments.
- Build urine colour, health trackers, streaks, badges, widgets or the nature scene.
- Touch sign-in, sync engine or encryption.
- Hard-code any text or colour.

## Edge cases to handle
- Offline: plan works fully offline
- Wake or sleep time changed in the middle of the day
- Sleep after midnight, and current time between midnight and 4 AM (still the previous day)
- User drinks the whole goal early; user drinks far more than the goal
- Very small remaining amount (below the rounding step)
- Remaining water cannot fit before the cut-off: show what fits, drop the rest, no extra pressure
- Logs edited or deleted: plan recalculates
- Wake time equal to sleep time, or cut-off earlier than wake time: blocked with a clear message in Settings
- Large font and Hindi/Marathi text on the new card and Settings section
- Dark mode and high contrast
- Tap targets at least 44 dp, with a text label for screen readers

## Done when (checks I will run)
- [ ] typecheck, lint and tests pass
- [ ] Tests cover: even plan, drinking early, drinking a lot at once, missed slot dropped, 500 ml per hour limit, goal reached, after cut-off, sleep after midnight, 4 AM rule, slot length 30/45/60
- [ ] Works on Samsung S23 and an Android 12 device or emulator
- [ ] All new text exists in en, hi, mr
- [ ] Next sip card shows the right time and amount, and "Log this sip" logs exactly that amount
- [ ] After a log, edit or delete, the next sip changes and the info button explains why
- [ ] Changing wake, sleep, goal, slot length or cut-off in Settings changes the plan at once
- [ ] Airplane mode shows the amber dot and no raw error text
- [ ] No sentence anywhere claims a safe or recommended medical amount

## Report back (short)
What changed, the formula used with one worked example, what you ran, anything unsure. List any new dependency or migration and why.
