import { bottleSteps, type OpenBottle } from '../logic/bottle';

// Bottle step reminders: while a bottle is open, one notification for each step that is still to come.
export const BOTTLE_PREFIX = 'bottle:';

export type BottleReminder = { id: string; at: Date; ml: number; last: boolean };

/** Steps not done yet and still ahead of now (a step due within the next 30 seconds is skipped: the screen already shows it). */
export function planBottleReminders(open: OpenBottle | null, now: number): BottleReminder[] {
  if (!open) return [];
  const steps = bottleSteps(open);
  return steps
    .filter((s) => !s.done && s.at > now + 30_000)
    .map((s) => ({ id: `${BOTTLE_PREFIX}${open.start}:${s.i}`, at: new Date(s.at), ml: s.ml, last: s.i === steps.length - 1 }));
}
