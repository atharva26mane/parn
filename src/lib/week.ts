import { shiftKey } from './water';

export type WeekSummary = { days: number; met: number; totalMl: number; averageMl: number; best: { day: string; ml: number } | null };

/** The 7 day keys ending on `endKey`, oldest first. */
export function weekKeys(endKey: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftKey(endKey, i - 6));
}

/** Total, daily average, best day and goal-met count. Days after `todayKey` are not counted. */
export function summarizeWeek(keys: string[], totals: Record<string, number>, goalMl: number, todayKey: string): WeekSummary {
  const counted = keys.filter((k) => k <= todayKey);
  const totalMl = counted.reduce((s, k) => s + (totals[k] ?? 0), 0);
  let best: WeekSummary['best'] = null;
  for (const k of counted) {
    const ml = totals[k] ?? 0;
    if (ml > 0 && (!best || ml > best.ml)) best = { day: k, ml };
  }
  return {
    days: counted.length,
    met: counted.filter((k) => (totals[k] ?? 0) >= goalMl).length,
    totalMl,
    averageMl: counted.length ? Math.round(totalMl / counted.length) : 0,
    best,
  };
}

/** The weekly story shows on Sunday from 6 pm, once per week (keyed by that Sunday). */
export function weeklyStoryDue(now: Date, shownFor: string | null, todayKey: string): boolean {
  return now.getDay() === 0 && now.getHours() >= 18 && shownFor !== todayKey;
}
