import { dayKey } from '../lib/day';
import { scheduleFor, type PlanSettings } from '../plan/engine';
import type { CheckIn } from '../db/types';

// Pure rules for the daily check-in. No screens, no storage.
export const QUESTIONS = ['sleep', 'wakeups', 'nightWater'] as const;
export type Question = (typeof QUESTIONS)[number];

export type OpenInputs = {
  now: Date;
  wake: string; // 'HH:MM'
  sleep: string; // 'HH:MM'
  enabled: boolean;
  /** Today's row, if any (today = 4 AM day rule). */
  today: Pick<CheckIn, 'status'> | null;
  /** The user closed the auto-opened check-in (Android back) since the app was started. Only a cold start clears this. */
  dismissedThisSession?: boolean;
};

/**
 * Opens on its own only when: switched on, not done or skipped today, at or after wake time and before sleep time.
 * "Today" follows the 4 AM day rule, so opening the app at 2 AM still belongs to yesterday's day.
 */
export function shouldOpenCheckIn({ now, wake, sleep, enabled, today, dismissedThisSession = false }: OpenInputs): boolean {
  if (!enabled || dismissedThisSession) return false;
  if (today && today.status !== 'in_progress') return false;
  const { wakeAt, sleepAt } = scheduleFor(now, { wake, sleep, goalMl: 1, slotMinutes: 60, stopHours: 1 } as PlanSettings);
  return now.getTime() >= wakeAt.getTime() && now.getTime() < sleepAt.getTime();
}

export function todayKey(now: Date): string {
  return dayKey(now);
}

export type DayPart = 'morning' | 'afternoon' | 'evening';
export function dayPart(now: Date): DayPart {
  const h = now.getHours();
  return h >= 4 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening';
}

/** The first question without an answer (where to resume). All answered: the last one. */
export function firstUnanswered(row: Pick<CheckIn, 'sleep_quality' | 'night_wakeups' | 'night_water'> | null): number {
  if (!row) return 0;
  const answers = [row.sleep_quality, row.night_wakeups, row.night_water];
  const i = answers.findIndex((a) => a === null);
  return i === -1 ? QUESTIONS.length - 1 : i;
}

export type Summary = { kind: 'skipped' } | { kind: 'done'; sleep: number | null; wakeups: number | null; breakfast: CheckIn['breakfast']; energy: number | null; nightWater: CheckIn['night_water'] } | null;

/** What History shows for a day. In-progress or missing check-ins show nothing. */
export function summarize(row: CheckIn | null): Summary {
  if (!row || row.status === 'in_progress') return null;
  if (row.status === 'skipped') return { kind: 'skipped' };
  return { kind: 'done', sleep: row.sleep_quality, wakeups: row.night_wakeups, breakfast: row.breakfast, energy: row.energy, nightWater: row.night_water };
}

// Lives in memory only, so it resets on a cold app start and survives coming back to the foreground.
let dismissed = false;
export const markCheckInDismissed = (): void => { dismissed = true; };
export const isCheckInDismissed = (): boolean => dismissed;
export const resetCheckInDismissed = (): void => { dismissed = false; };
