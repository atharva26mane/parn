import { bottleSteps, type OpenBottle } from '../logic/bottle';

// Bottle step reminders: while a bottle is open, one notification for each step that is still to come.
export const BOTTLE_PREFIX = 'bottle:';
/** The "Finished it?" nudge, 3 hours after a bottle is started (Daily Log Next schedule.ts, "an open bottle"). */
export const BOTTLE_NOTE_PREFIX = 'bottle:note:';
export const BOTTLE_NOTE_AFTER_MS = 3 * 60 * 60 * 1000;
/** A bottle older than this gets no nudge (Daily Log Next: 6 hours). */
const BOTTLE_OPEN_MS = 6 * 60 * 60 * 1000;

/** `mark` is the step's number on the bottle, from 1. `catchUp`: a step of a catch-up plan, which has no mark to drink to. */
export type BottleReminder = { id: string; at: Date; ml: number; mark: number; last: boolean; catchUp?: boolean };

/**
 * Steps not done yet and still ahead of now (a step due within the next 30 seconds is skipped: the screen already
 * shows it). Water logged since the bottle was started counts, so steps already drunk get no reminder.
 */
export function planBottleReminders(open: OpenBottle | null, now: number, loggedMl = 0): BottleReminder[] {
  if (!open) return [];
  const steps = bottleSteps(open, loggedMl);
  const kept = open.re ? open.re.kept : Infinity;
  return steps
    .filter((s) => !s.done && s.at > now + 30_000)
    .map((s) => {
      const r: BottleReminder = { id: `${BOTTLE_PREFIX}${open.start}:${s.i}`, at: new Date(s.at), ml: s.ml, mark: s.i + 1, last: s.i === steps.length - 1 };
      if (s.i >= kept) r.catchUp = true;
      return r;
    });
}

/** The one "Finished it? Tap to log it." nudge for an open bottle, or null (none, too late, or already past). */
export function planBottleNote(open: OpenBottle | null, now: number): { id: string; at: Date } | null {
  if (!open || now - open.start >= BOTTLE_OPEN_MS) return null;
  const at = open.start + BOTTLE_NOTE_AFTER_MS;
  if (at <= now + 60_000) return null;
  return { id: `${BOTTLE_NOTE_PREFIX}${open.start}`, at: new Date(at) };
}

/** Until when the regular water reminders stay quiet: the bottle's last step, while one is open. */
export function bottleQuietUntil(open: OpenBottle | null, loggedMl = 0): Date | null {
  if (!open) return null;
  const steps = bottleSteps(open, loggedMl);
  return steps.length ? new Date(steps[steps.length - 1].at) : null;
}
