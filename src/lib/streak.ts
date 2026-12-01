import { shiftKey } from './water';

export type Streak = { current: number; best: number };
export type WeekDay = { key: string; ml: number; met: boolean };

/**
 * Days the water goal was met. The streak runs back from today; if today is not met yet it runs from yesterday,
 * so it only resets to 0 when a whole day passes without reaching the goal. `best` is the longest run in the data.
 * Past days use the current goal (the app keeps no goal history).
 */
export function computeStreak(totals: Record<string, number>, goal: number, todayKey: string): Streak {
  const met = (key: string) => (totals[key] ?? 0) >= goal && goal > 0;
  let cursor = met(todayKey) ? todayKey : shiftKey(todayKey, -1);
  let current = 0;
  while (met(cursor)) {
    current++;
    cursor = shiftKey(cursor, -1);
  }
  const keys = Object.keys(totals).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of keys) {
    if (!met(key)) { run = 0; prev = key; continue; }
    run = prev !== null && shiftKey(prev, 1) === key && run > 0 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = key;
  }
  return { current, best: Math.max(best, current) };
}

/** The last 7 days, oldest first, ending today. */
export function lastSevenDays(totals: Record<string, number>, goal: number, todayKey: string): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = shiftKey(todayKey, i - 6);
    const ml = totals[key] ?? 0;
    return { key, ml, met: goal > 0 && ml >= goal };
  });
}
