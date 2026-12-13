import { bottleSteps, type OpenBottle } from '../logic/bottle';

// Bottle step reminders: while a bottle is open, one notification for each step that is still to come.
export const BOTTLE_PREFIX = 'bottle:';

/** `mark` is the step's number on the bottle, from 1. */
export type BottleReminder = { id: string; at: Date; ml: number; mark: number; last: boolean };

/**
 * Steps not done yet and still ahead of now (a step due within the next 30 seconds is skipped: the screen already
 * shows it). Water logged since the bottle was started counts, so steps already drunk get no reminder.
 */
export function planBottleReminders(open: OpenBottle | null, now: number, loggedMl = 0): BottleReminder[] {
  if (!open) return [];
  const steps = bottleSteps(open, loggedMl);
  return steps
    .filter((s) => !s.done && s.at > now + 30_000)
    .map((s) => ({ id: `${BOTTLE_PREFIX}${open.start}:${s.i}`, at: new Date(s.at), ml: s.ml, mark: s.i + 1, last: s.i === steps.length - 1 }));
}

/** Until when the regular water reminders stay quiet: the bottle's last step, while one is open. */
export function bottleQuietUntil(open: OpenBottle | null, loggedMl = 0): Date | null {
  if (!open) return null;
  const steps = bottleSteps(open, loggedMl);
  return steps.length ? new Date(steps[steps.length - 1].at) : null;
}
