import { dayBoundsUtc, dayKey } from '../lib/day';
import { DEFAULT_GOAL_ML, unitsFromJson, type WaterUnits } from '../lib/water';
import { getSetting, setSetting } from './profile';
import type { Db } from './types';

const UNITS_KEY = (userId: string) => `waterUnits:${userId}`;
const SLOW_DOWN_KEY = (userId: string) => `slowDownShownAt:${userId}`;

/** Live water totals per day key, for an inclusive range of day keys. Uses the 4 AM rule. */
export async function dayTotalsBetween(db: Db, userId: string, fromKey: string, toKey: string): Promise<Record<string, number>> {
  const { start } = dayBoundsUtc(fromKey);
  const { end } = dayBoundsUtc(toKey);
  const rows = await db.all<{ logged_at: string; amount_ml: number }>(
    'SELECT logged_at, amount_ml FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ?',
    [userId, start, end],
  );
  const totals: Record<string, number> = {};
  for (const row of rows) {
    const key = dayKey(row.logged_at);
    totals[key] = (totals[key] ?? 0) + row.amount_ml;
  }
  return totals;
}

export async function dayTotal(db: Db, userId: string, key: string): Promise<number> {
  return (await dayTotalsBetween(db, userId, key, key))[key] ?? 0;
}

/** Total ml logged in the last `windowMs` before `now` (by logged time). */
export async function recentTotalMl(db: Db, userId: string, now: Date, windowMs: number): Promise<number> {
  const since = new Date(now.getTime() - windowMs).toISOString();
  const row = await db.first<{ total: number | null }>(
    'SELECT SUM(amount_ml) AS total FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at > ? AND logged_at <= ?',
    [userId, since, now.toISOString()],
  );
  return row?.total ?? 0;
}

/** Daily goal from the profile. Past days use this same value (the data layer keeps no goal history). */
export async function getDailyGoal(db: Db, userId: string): Promise<number> {
  const row = await db.first<{ daily_goal_ml: number }>('SELECT daily_goal_ml FROM profile WHERE user_id = ?', [userId]);
  return row?.daily_goal_ml ?? DEFAULT_GOAL_ML;
}

export async function getWaterUnits(db: Db, userId: string): Promise<WaterUnits> {
  return unitsFromJson(await getSetting(db, UNITS_KEY(userId)));
}

export async function saveWaterUnits(db: Db, userId: string, units: WaterUnits): Promise<void> {
  await setSetting(db, UNITS_KEY(userId), JSON.stringify(units));
}

export async function getSlowDownShownAt(db: Db, userId: string): Promise<number | null> {
  const raw = await getSetting(db, SLOW_DOWN_KEY(userId));
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
}

export async function saveSlowDownShownAt(db: Db, userId: string, ms: number): Promise<void> {
  await setSetting(db, SLOW_DOWN_KEY(userId), String(ms));
}
