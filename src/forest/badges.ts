// Badges (Daily Log Next features/insights/badges.tsx with lib/rewards): First Log, 7-Day Streak and Comeback,
// worked out from Parn's records and kept in a setting. A badge earned today is returned once, for the toast.
import type { Db } from '../db/types';
import { getSetting, setSetting } from '../db/profile';
import { getDailyGoal } from '../db/water';
import { loadDiary } from '../db/diary';
import { getWaterTotal } from '../dln/history/water';
import { BADGE_IDS, cleanBadges, reconcileBadges, type BadgeId, type Badges } from '../dln/rewards';
import { getTodayKey, shiftDateKey } from '../dln/time/day';

/** How far back the badge check reads. Badges already earned are kept, so older days are not needed again. */
export const BADGE_DAYS = 400;
const key = (u: string) => `badges:${u}`;

export async function savedBadges(db: Db, userId: string): Promise<Badges> {
  try {
    return cleanBadges(JSON.parse((await getSetting(db, key(userId))) ?? '{}'));
  } catch {
    return {};
  }
}

/** Updates the kept badges from the records. Returns the badges earned today that were not kept before. */
export async function runBadges(db: Db, userId: string, now: Date = new Date()): Promise<{ badges: Badges; earned: BadgeId[] }> {
  const today = getTodayKey(now);
  const [stored, data, goal] = await Promise.all([savedBadges(db, userId), loadDiary(db, userId, shiftDateKey(today, -BADGE_DAYS), today), getDailyGoal(db, userId)]);
  const r = reconcileBadges(stored, stored, data, now, goal, getWaterTotal);
  if (r.save) await setSetting(db, key(userId), JSON.stringify(r.merged));
  return { badges: r.merged, earned: r.celebrate.filter((id) => BADGE_IDS.includes(id)) };
}
