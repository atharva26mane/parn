// The morning welcome's steps: sleep first (face, bedtime, wake time), then Parn's three check-in questions.
import type { CheckIn } from '../db/types';
import type { SleepRecord } from '../db/wellbeing';

export const WELCOME_STEPS = ['sleep', 'wakeups', 'breakfast', 'energy'] as const;
export type WelcomeStep = (typeof WELCOME_STEPS)[number];

/** Quality 1 to 5 as the check-in's 0 to 10 score (1, 3, 5, 8, 10), so the synced check-in keeps a sleep answer. */
export function tenFromQuality(q: number): number {
  return Math.round((q - 1) * 2.5);
}

/** Where to start: the first step without an answer today; a finished or skipped welcome starts again from the top. */
export function startStep(sleep: SleepRecord | null, row: Pick<CheckIn, 'status' | 'night_wakeups' | 'breakfast' | 'energy'> | null): number {
  if (row && row.status !== 'in_progress') return 0;
  if (!sleep) return 0;
  const answers = [row?.night_wakeups ?? null, row?.breakfast ?? null, row?.energy ?? null];
  const i = answers.findIndex((a) => a === null);
  return i === -1 ? WELCOME_STEPS.length - 1 : i + 1;
}
