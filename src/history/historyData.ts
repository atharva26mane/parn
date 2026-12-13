// Everything History needs for a range of days, read in one query per table.
import type { ActivityLog, BodySignal, Db, Entry, FoodLog, Note, SupplementLog, Todo, WaterLog } from '../db/types';
import { dayBoundsUtc, dayKey } from '../lib/day';
import { listFeelBetween, listSleepBetween, type FeelRow, type SleepRecord } from '../db/wellbeing';
import { shiftKey } from '../logic/dates';
import type { DayStats } from '../logic/history';

/** How far back History reads: a little over a year, for search, badges and the best streak. */
export const HISTORY_SPAN_DAYS = 400;

export type DayBundle = {
  water: WaterLog[];
  food: FoodLog[];
  meds: SupplementLog[];
  activity: ActivityLog[];
  notes: Note[];
  /** Category lines from Add entry (symptoms, weight and the like). */
  entries: Entry[];
  sleep: SleepRecord | null;
  feel: FeelRow[];
  /** Urine visits (the quick colour log and the widget). */
  urine: BodySignal[];
  todosDone: Todo[];
};

export const emptyBundle = (): DayBundle => ({ water: [], food: [], meds: [], activity: [], notes: [], entries: [], sleep: null, feel: [], urine: [], todosDone: [] });

export type HistoryRange = { from: string; to: string; days: Record<string, DayBundle> };

/** Day keys from `from` to `to`, both included, oldest first. */
export function keysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = shiftKey(k, 1)) out.push(k);
  return out;
}

export async function loadHistory(db: Db, userId: string, from: string, to: string): Promise<HistoryRange> {
  const { start } = dayBoundsUtc(from);
  const { end } = dayBoundsUtc(to);
  const byDay = 'user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY logged_at';
  const [water, food, meds, activity, notes, todos, sleep, feel, urine, entries] = await Promise.all([
    db.all<WaterLog>('SELECT * FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ? ORDER BY logged_at', [userId, start, end]),
    db.all<FoodLog>(`SELECT * FROM food_logs WHERE ${byDay}`, [userId, from, to]),
    db.all<SupplementLog>(`SELECT * FROM supplement_logs WHERE ${byDay}`, [userId, from, to]),
    db.all<ActivityLog>(`SELECT * FROM activity_logs WHERE ${byDay}`, [userId, from, to]),
    db.all<Note>(`SELECT * FROM notes WHERE ${byDay}`, [userId, from, to]),
    db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND done = 1 AND done_at IS NOT NULL AND done_at >= ? AND done_at < ? AND deleted_at IS NULL ORDER BY done_at', [userId, start, end]),
    listSleepBetween(db, userId, from, to),
    listFeelBetween(db, userId, from, to),
    db.all<BodySignal>(`SELECT * FROM body_signals WHERE signal = 'urine' AND ${byDay}`, [userId, from, to]),
    db.all<Entry>('SELECT * FROM entries WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY day_key, time', [userId, from, to]),
  ]);
  const days: Record<string, DayBundle> = {};
  const day = (k: string) => (days[k] ??= emptyBundle());
  for (const w of water) day(dayKey(w.logged_at)).water.push(w);
  for (const f of food) day(f.day_key).food.push(f);
  for (const m of meds) day(m.day_key).meds.push(m);
  for (const a of activity) day(a.day_key).activity.push(a);
  for (const n of notes) day(n.day_key).notes.push(n);
  for (const x of todos) if (x.done_at) day(dayKey(x.done_at)).todosDone.push(x);
  for (const s of sleep) day(s.dayKey).sleep = s;
  for (const f of feel) day(f.day_key).feel.push(f);
  for (const u of urine) day(u.day_key).urine.push(u);
  for (const e of entries) day(e.day_key).entries.push(e);
  return { from, to, days };
}

/** Logs on a day. Done to-dos count apart, and a skipped sleep is not a log. */
export function entryCount(b: DayBundle | undefined): number {
  if (!b) return 0;
  return b.water.length + b.food.length + b.meds.length + b.activity.length + b.notes.length + b.entries.length + b.feel.length + b.urine.length + (b.sleep && !b.sleep.skipped ? 1 : 0);
}

export function waterMl(b: DayBundle | undefined): number {
  return b ? b.water.reduce((s, w) => s + w.amount_ml, 0) : 0;
}

export function dayStats(range: HistoryRange): DayStats[] {
  return keysBetween(range.from, range.to).map((key) => {
    const b = range.days[key];
    return { key, ml: waterMl(b), entries: entryCount(b), todosDone: b?.todosDone.length ?? 0 };
  });
}

/** Water totals per day, for the streak. */
export function waterTotals(range: HistoryRange): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, b] of Object.entries(range.days)) out[k] = waterMl(b);
  return out;
}

/** The first day with any log in the range, or null. */
export function firstLogKey(range: HistoryRange): string | null {
  const keys = Object.keys(range.days).filter((k) => entryCount(range.days[k]) > 0 || range.days[k].todosDone.length > 0).sort();
  return keys[0] ?? null;
}
