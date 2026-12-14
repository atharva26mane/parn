// Gentle streaks, ported from Daily Log Next (src/lib/track/freeze.ts). One free "freeze" per week per streak: a missed
// day that should have been done is covered by that week's freeze (Monday to Sunday). A frozen day keeps the streak
// going but does not add to it. Today never breaks a streak: it is still in progress.
import { mondayOf, shiftDateKey, type DayKey } from '../time/day';

export interface FreezeStreak {
  /** done days in the current run */
  n: number;
  /** missed days that a freeze covered, newest first */
  frozen: DayKey[];
}

/** How far back a streak is looked at (a year is plenty and keeps it quick). */
const MAX_BACK = 400;

/**
 * The current streak with freezes. `due(k)`: should this day be done; days that are not due are skipped. `done(k)`: was
 * it done. `first`: the first day the streak can exist (nothing before it counts or freezes).
 */
export function freezeStreak(due: (k: DayKey) => boolean, done: (k: DayKey) => boolean, today: DayKey, first: DayKey): FreezeStreak {
  let n = 0;
  const frozen: DayKey[] = [];
  const used = new Set<DayKey>();
  let k = today;
  for (let i = 0; i < MAX_BACK && k >= first; i++, k = shiftDateKey(k, -1)) {
    if (!due(k)) continue;
    if (done(k)) {
      n++;
      continue;
    }
    if (k === today) continue;
    const wk = mondayOf(k);
    if (used.has(wk)) break;
    used.add(wk);
    frozen.push(k);
  }
  // Freezes older than the oldest done day of the run bridge nothing: drop them.
  while (frozen.length && n > 0) {
    const last = frozen[frozen.length - 1];
    let anyDoneBefore = false;
    for (let j = 1, d = shiftDateKey(last, -1); j < 8 && d >= first; j++, d = shiftDateKey(d, -1)) {
      if (due(d)) {
        anyDoneBefore = done(d);
        break;
      }
    }
    if (anyDoneBefore) break;
    frozen.pop();
  }
  if (n === 0) return { n: 0, frozen: [] };
  return { n, frozen };
}

/** True when a freeze was used in this week (Monday to Sunday). */
export function freezeThisWeek(s: FreezeStreak, today: DayKey): boolean {
  const wk = mondayOf(today);
  return s.frozen.some((k) => mondayOf(k) === wk);
}
