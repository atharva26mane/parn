// Reads Parn's records for a range of day keys and hands them to the Daily Log logic (src/dln) as its diary shape.
import { dayBoundsUtc, dayKey } from '../lib/day';
import { toAllData, type ParnRecords, type ParnSleep } from '../dln/fromParn';
import type { AllData } from '../dln/storage/types';
import type { ActivityLog, BodySignal, Db, Entry, FoodLog, Note, SupplementLog, WaterLog } from './types';

/** All live entries from fromKey to toKey (both included), as Daily Log's { day: entries } object. */
export async function loadDiary(db: Db, userId: string, fromKey: string, toKey: string): Promise<AllData> {
  const range = [userId, fromKey, toKey];
  const byDay = 'WHERE user_id = ? AND deleted_at IS NULL AND day_key >= ? AND day_key <= ?';
  const { start } = dayBoundsUtc(fromKey);
  const { end } = dayBoundsUtc(toKey);
  const [water, food, supplements, notes, activity, signals, sleep, entries] = await Promise.all([
    db.all<WaterLog>('SELECT * FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ?', [userId, start, end]),
    db.all<FoodLog>(`SELECT * FROM food_logs ${byDay}`, range),
    db.all<SupplementLog>(`SELECT * FROM supplement_logs ${byDay}`, range),
    db.all<Note>(`SELECT * FROM notes ${byDay}`, range),
    db.all<ActivityLog>(`SELECT * FROM activity_logs ${byDay}`, range),
    db.all<BodySignal>(`SELECT * FROM body_signals ${byDay}`, range),
    db.all<ParnSleep>(`SELECT * FROM sleep_logs ${byDay}`, range),
    db.all<Entry>(`SELECT * FROM entries ${byDay}`, range),
  ]);
  const records: ParnRecords = { water: water.map((w) => ({ ...w, day_key: dayKey(w.logged_at) })), food, supplements, notes, activity, signals, sleep, entries };
  return toAllData(records);
}
