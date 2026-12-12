// Pure helpers for the morning welcome's sleep answer (quality 1 to 5, like Daily Log's sleep face).
import type { CheckinAnswers } from '../plan/engine';

export const SLEEP_QUALITY = [1, 2, 3, 4, 5] as const;

/** The water plan's sleep level: 0 slept well, 1 so-so, 2 badly (bad sleep adds 5% to today's goal). */
export function planSleepLevel(quality: number | null | undefined): CheckinAnswers['sleep'] {
  if (quality == null) return null;
  if (quality >= 4) return 0;
  if (quality === 3) return 1;
  return 2;
}

/** Older phones answered sleep 0 to 10 in the check-in; this turns that into 1 to 5. */
export function qualityFromTen(score: number | null | undefined): number | null {
  if (score == null) return null;
  return Math.max(1, Math.min(5, Math.round(score / 2.5) + 1));
}

/** A typed time like 7:05 or 07:05, cleaned to HH:MM; null when it is not a time. */
export function cleanTime(text: string): string | null {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}
