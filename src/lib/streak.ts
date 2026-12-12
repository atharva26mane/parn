import { shiftKey } from './water';

export type Streak = { current: number; best: number };

/**
 * Days in a row with the water goal met. Today only counts once met, so an unfinished today never breaks the streak.
 * `totals` covers `fromKey`..`todayKey`.
 */
export function waterStreak(totals: Record<string, number>, goalMl: number, fromKey: string, todayKey: string): Streak {
  const met = (k: string) => (totals[k] ?? 0) >= goalMl;
  let current = 0;
  let k = met(todayKey) ? todayKey : shiftKey(todayKey, -1);
  while (k >= fromKey && met(k)) { current++; k = shiftKey(k, -1); }
  let best = 0;
  let run = 0;
  for (let d = fromKey; d <= todayKey; d = shiftKey(d, 1)) {
    run = met(d) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}
