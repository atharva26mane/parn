// Loads what meal-linked reminders need from the phone's database: the usual meal times, the meals logged from today
// on, and which reminders already fired. No notification code here, so Home and the tests can use it too.
import { getProfile, getSetting, setSetting } from '../db/profile';
import type { Db, FoodLog } from '../db/types';
import { calendarKey, type MealCtx } from './custom';
import { mealTimesFrom, usualMeals } from './mealLink';

const firedKey = (userId: string) => `meal_reminders_at:${userId}`;

/** Each meal reminder's last scheduled time per day ('<id>:<YYYY-MM-DD>' to an ISO time). Past times count as fired. */
export async function readMealTimes(db: Db, userId: string): Promise<Record<string, string>> {
  try {
    const v = JSON.parse((await getSetting(db, firedKey(userId))) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Keeps the times of past fires (so they stay fired) and the new plan's times; drops days before today. */
export async function saveMealTimes(db: Db, userId: string, prev: Record<string, string>, planned: Record<string, string>, now: Date): Promise<void> {
  const today = calendarKey(now);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(prev)) if (k.slice(-10) >= today && new Date(v).getTime() <= now.getTime()) out[k] = v;
  for (const [k, v] of Object.entries(planned)) if (!out[k]) out[k] = v;
  await setSetting(db, firedKey(userId), JSON.stringify(out));
}

export async function loadMealCtx(db: Db, userId: string, now: Date): Promise<{ ctx: MealCtx; times: Record<string, string> }> {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const foods = await db.all<FoodLog>('SELECT * FROM food_logs WHERE user_id = ? AND logged_at >= ? AND deleted_at IS NULL', [userId, start]);
  const byDay = new Map<string, FoodLog[]>();
  for (const f of foods) {
    const k = calendarKey(new Date(f.logged_at));
    byDay.set(k, [...(byDay.get(k) ?? []), f]);
  }
  const usual = usualMeals(await getProfile(db, userId));
  const times = await readMealTimes(db, userId);
  return {
    times,
    ctx: {
      usual,
      logged: (day) => mealTimesFrom(byDay.get(day) ?? []),
      fired: (id, day) => {
        const at = times[`${id}:${day}`];
        return !!at && new Date(at).getTime() <= now.getTime();
      },
    },
  };
}
