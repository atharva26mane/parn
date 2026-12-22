// Daily Log Next's gentle water streak for Insights (lib/insights/streaks.ts gentleWaterStreak): days the water goal
// was met in a row, where one missed day a week is covered by a freeze. Today never breaks it.
import type { InsCtx } from '../dln/insights/streaks';
import { dayEntries } from '../dln/history/days';
import { getWaterTotal } from '../dln/history/water';
import { getTodayKey } from '../dln/time/day';
import { freezeStreak, type FreezeStreak } from '../dln/track/freeze';

export function gentleWaterStreak(c: InsCtx, now: Date): FreezeStreak {
  const keys = Object.keys(c.data).sort();
  if (!keys.length) return { n: 0, frozen: [] };
  const met = (k: string) => (c.waterTotal || getWaterTotal)(dayEntries(c.data, k)) >= c.target;
  return freezeStreak(() => true, met, getTodayKey(now), keys[0]);
}
