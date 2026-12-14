// Plain rules for the Settings page, kept apart from the screen so they are easy to test.

/** Daily Log Next keeps a name to 24 letters. */
export const NAME_MAX = 24;
/** Sign out waits this long for the second tap, then goes back to "This device". */
export const SIGN_OUT_ARM_MS = 4000;
/** The water goal stepper, as in Daily Log Next: 500 to 6000 ml, 250 a tap. */
export const GOAL_MIN = 500;
export const GOAL_MAX = 6000;
export const GOAL_STEP = 250;

/** Trims the name, joins runs of spaces and keeps it to 24 letters. */
export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** One tap of the goal stepper, snapped to 250 and kept inside 500 to 6000. */
export function stepGoal(current: number, dir: 1 | -1): number {
  const snapped = Math.round(current / GOAL_STEP) * GOAL_STEP;
  const next = snapped === current ? current + dir * GOAL_STEP : dir > 0 ? Math.ceil(current / GOAL_STEP) * GOAL_STEP : Math.floor(current / GOAL_STEP) * GOAL_STEP;
  return Math.max(GOAL_MIN, Math.min(GOAL_MAX, next));
}

/** The word next to sign out: idle, armed (second tap signs out) or busy. */
export type SignOutState = 'idle' | 'armed' | 'busy';
