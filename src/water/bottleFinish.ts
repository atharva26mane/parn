// The "Finish bottle" sheet: when it was started and finished, and how much of it was drunk.
// Times are typed as HH:MM on today's date (Daily Log does the same). Returns codes, never words.
import { splitDrink, type BottlePart } from '../logic/bottle';
import { cleanTime } from '../welcome/sleep';

export const DRANK_PARTS = [1, 0.75, 0.5, 0.25] as const;
export type DrankPart = (typeof DRANK_PARTS)[number];

export type FinishCheck =
  | { ok: false; error: 'times' | 'future' | 'order' }
  | { ok: true; ml: number; startMs: number; endMs: number; parts: BottlePart[] };

/** HH:MM on the same calendar date as `now`, in ms. */
export function timeToday(hhmm: string, now: Date): number | null {
  const c = cleanTime(hhmm);
  if (!c) return null;
  const [h, m] = c.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

/**
 * Checks the typed times and works out the ml still to log (rounded to 5) and how it will be spread. Water
 * already logged from the bottle (`drunkMl`) is taken off, so nothing is counted twice.
 */
export function checkFinish(input: { size: number; part: DrankPart; from: string; to: string; now: Date; dayStartMs: number; drunkMl?: number }): FinishCheck {
  const a = timeToday(input.from, input.now);
  const z = timeToday(input.to, input.now);
  if (a == null || z == null) return { ok: false, error: 'times' };
  if (z > input.now.getTime() + 60_000) return { ok: false, error: 'future' };
  if (a >= z) return { ok: false, error: 'order' };
  const ml = Math.max(0, Math.round((input.size * input.part - (input.drunkMl ?? 0)) / 5) * 5);
  return { ok: true, ml, startMs: a, endMs: z, parts: ml > 0 ? splitDrink(ml, a, z, input.dayStartMs) : [] };
}
