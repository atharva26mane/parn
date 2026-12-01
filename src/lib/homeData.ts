import { getCheckIn } from '../db/checkins';
import { listFoodBetween, listNotesBetween, listSupplementsBetween } from '../db/dailyLogs';
import { getSetting, setSetting } from '../db/profile';
import { listTodoOverview, type TodoItem } from '../db/todos';
import { dayTotalsBetween, getDailyGoal } from '../db/water';
import type { CheckIn, Db, FoodLog, Note, SupplementLog, Todo } from '../db/types';
import { computeStreak, lastSevenDays, type Streak, type WeekDay } from './streak';
import { shiftKey } from './water';

export const STREAK_LOOKBACK_DAYS = 400;

export type HomeData = {
  foods: FoodLog[];
  supplements: SupplementLog[];
  notes: Note[];
  todosToday: TodoItem[];
  /** Every to-do planned for today, done or not (for Copy today). */
  todosDay: Todo[];
  week: WeekDay[];
  streak: Streak;
  checkIn: CheckIn | null;
};

const bestKey = (userId: string) => `streak.best:${userId}`;

/** Everything Home shows besides the water card. One read, newest-first lists. */
export async function loadHomeData(db: Db, userId: string, todayKey: string): Promise<HomeData> {
  const [foods, supplements, notes, overview, goal, totals, checkIn, storedBest, todosDay] = await Promise.all([
    listFoodBetween(db, userId, todayKey, todayKey),
    listSupplementsBetween(db, userId, todayKey, todayKey),
    listNotesBetween(db, userId, todayKey, todayKey),
    listTodoOverview(db, userId, todayKey),
    getDailyGoal(db, userId),
    dayTotalsBetween(db, userId, shiftKey(todayKey, -STREAK_LOOKBACK_DAYS), todayKey),
    getCheckIn(db, userId, todayKey),
    getSetting(db, bestKey(userId)),
    db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND due_day_key = ? ORDER BY created_at ASC', [userId, todayKey]),
  ]);
  const streak = computeStreak(totals, goal, todayKey);
  // The best run is remembered, so it survives even when old days fall outside the lookback.
  const kept = Number(storedBest) || 0;
  if (streak.best > kept) await setSetting(db, bestKey(userId), String(streak.best));
  return {
    foods, supplements, notes,
    todosToday: overview.today,
    todosDay,
    week: lastSevenDays(totals, goal, todayKey),
    streak: { current: streak.current, best: Math.max(kept, streak.best) },
    checkIn,
  };
}
