import { getCheckInsBetween } from '../db/checkins';
import { listFoodBetween, listNotesBetween, listSupplementsBetween } from '../db/dailyLogs';
import { listRowsBetween } from '../db/dailyCore';
import { dayBoundsUtc, dayKey } from './day';
import { getDailyGoal } from '../db/water';
import type { CheckIn, Db, FoodLog, Note, SupplementLog, Todo, WaterLog } from '../db/types';

export type HistoryDay = {
  key: string;
  water: WaterLog[];
  waterTotal: number;
  food: FoodLog[];
  supplements: SupplementLog[];
  notes: Note[];
  todos: Todo[];
  checkIn: CheckIn | null;
};
export type HistoryData = { goal: number; days: HistoryDay[] };

/** Everything logged on the given day keys (any order in, same order out), in one pass per table. */
export async function loadHistory(db: Db, userId: string, keys: string[]): Promise<HistoryData> {
  if (keys.length === 0) return { goal: await getDailyGoal(db, userId), days: [] };
  const sorted = [...keys].sort();
  const from = sorted[0];
  const to = sorted[sorted.length - 1];
  const [goal, water, food, supplements, notes, todos, checkIns] = await Promise.all([
    getDailyGoal(db, userId),
    db.all<WaterLog>(
      'SELECT * FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ? ORDER BY logged_at ASC',
      [userId, dayBoundsUtc(from).start, dayBoundsUtc(to).end],
    ),
    listFoodBetween(db, userId, from, to),
    listSupplementsBetween(db, userId, from, to),
    listNotesBetween(db, userId, from, to),
    listRowsBetween<Todo>(db, 'todos', userId, from, to),
    getCheckInsBetween(db, userId, from, to),
  ]);
  const days = keys.map<HistoryDay>((key) => {
    const w = water.filter((l) => dayKey(l.logged_at) === key);
    return {
      key,
      water: w,
      waterTotal: w.reduce((s, l) => s + l.amount_ml, 0),
      food: food.filter((r) => r.day_key === key),
      supplements: supplements.filter((r) => r.day_key === key),
      notes: notes.filter((r) => r.day_key === key),
      // A to-do belongs to the day it is due, so it shows where it was planned.
      todos: todos.filter((r) => r.due_day_key === key),
      checkIn: checkIns.find((c) => c.day_key === key) ?? null,
    };
  });
  return { goal, days };
}

export type HistoryFilter = 'all' | 'water' | 'food' | 'supplements' | 'notes' | 'todos' | 'checkin';
export const HISTORY_FILTERS: readonly HistoryFilter[] = ['all', 'water', 'food', 'supplements', 'notes', 'todos', 'checkin'];

/** Does this day have anything to show under the chosen filter? */
export function dayHasContent(d: HistoryDay, filter: HistoryFilter): boolean {
  const has = {
    water: d.water.length > 0, food: d.food.length > 0, supplements: d.supplements.length > 0,
    notes: d.notes.length > 0, todos: d.todos.length > 0, checkin: d.checkIn !== null && d.checkIn.status !== 'in_progress',
  };
  return filter === 'all' ? Object.values(has).some(Boolean) : has[filter];
}
