import { dayKey } from '../lib/day';
import { shiftKey as shiftKeyBy } from '../lib/water';
import { newId } from '../lib/id';
import { dueFor } from '../logic/todoDue';
import { enqueue } from './queue';
import type { CustomReminder, ReminderRepeat, BodySignalName, BodySignal, ActivityKind, ActivityLog, Db, Entry, FoodLog, Meal, Note, Preset, PresetKind, SupplementLog, Todo, TodoDue } from './types';
import { getProfile } from './profile';
import { plainTime, usualMeals, validLink, type MealLink } from '../reminders/mealLink';
import { formatDays, reminderOn } from '../reminders/sheet';

export const LIMITS = { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120, entry: 500, cat: 40 } as const;
export const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const BODY_SIGNALS: readonly BodySignalName[] = ['energy', 'headache', 'stomach', 'thirst', 'lips', 'urine', 'sweat', 'tired'];
/** Highest level per signal, as the server allows (urine colour runs 0 to 3, the rest 0 to 2). */
const SIGNAL_MAX: Partial<Record<BodySignalName, number>> = { urine: 3 };
export const ACTIVITY_KINDS: readonly ActivityKind[] = ['walk', 'run', 'gym', 'other'];
export const ACTIVITY_MINUTES: readonly number[] = [15, 30, 45, 60];
export const TODO_DUES: readonly TodoDue[] = ['today', 'tomorrow', 'week', '2weeks', 'month'];
export type DailyLogTable = 'reminders' | 'body_signals' | 'activity_logs' | 'food_logs' | 'supplement_logs' | 'notes' | 'todos' | 'presets' | 'entries';

export class DailyLogError extends Error {
  constructor(public readonly code: 'empty' | 'tooLong' | 'invalid' | 'notFound') {
    super(code);
    this.name = 'DailyLogError';
  }
}

/** Trim, block empty text and cap the length. */
export function cleanText(value: string, max: number, optional = false): string | null {
  const v = value.trim();
  if (!v) {
    if (optional) return null;
    throw new DailyLogError('empty');
  }
  if (v.length > max) throw new DailyLogError('tooLong');
  return v;
}

/** Local rows keep 0/1; the server column is a real boolean. To-do time and daily repeat sync too (migration 0011). */
function toRemote<T extends object>(row: T): object {
  const out = { ...row } as Record<string, unknown>;
  if ('late' in out) out.late = out.late === 1 || out.late === true;
  if ('done' in out) out.done = out.done === 1 || out.done === true;
  // A reminder's switch; the sync engine sends it as the server's `enabled` (migration 0012).
  if ('is_on' in out) out.is_on = !(out.is_on === 0 || out.is_on === false);
  return out;
}

async function insert<T extends { id: string; user_id: string }>(db: Db, userId: string, table: DailyLogTable, row: T, now: Date): Promise<T> {
  const cols = Object.keys(row);
  await db.transaction(async (tx) => {
    await tx.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => (row as Record<string, never>)[c] ?? null));
    await enqueue(tx, userId, 'insert', table, row.id, toRemote(row), now);
  });
  return row;
}

async function bump(db: Db, userId: string, kind: PresetKind, meal: Meal | null, text: string, dose: string | null, now: Date): Promise<void> {
  const stamp = now.toISOString();
  await db.transaction(async (tx) => {
    const found = await tx.first<Preset>('SELECT * FROM presets WHERE user_id = ? AND kind = ? AND COALESCE(meal, \'\') = ? AND text = ? AND COALESCE(dose, \'\') = ?', [userId, kind, meal ?? '', text, dose ?? '']);
    if (found) {
      const next = { ...found, use_count: found.use_count + 1, last_used_at: stamp, updated_at: stamp, deleted_at: null };
      await tx.run('UPDATE presets SET use_count = ?, last_used_at = ?, updated_at = ?, deleted_at = NULL WHERE id = ? AND user_id = ?', [next.use_count, stamp, stamp, found.id, userId]);
      await enqueue(tx, userId, 'update', 'presets', found.id, next, now);
    } else {
      const row: Preset = { id: newId(), user_id: userId, kind, meal, text, dose, use_count: 1, last_used_at: stamp, created_at: stamp, updated_at: stamp, deleted_at: null };
      const cols = Object.keys(row);
      await tx.run(`INSERT INTO presets (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => (row as unknown as Record<string, never>)[c] ?? null));
      await enqueue(tx, userId, 'insert', 'presets', row.id, row, now);
    }
  });
}

export async function addFood(db: Db, userId: string, input: { meal: Meal; late?: boolean; text: string; fullness?: number | null; loggedAt?: Date }, now: Date = new Date()): Promise<FoodLog> {
  if (!MEALS.includes(input.meal)) throw new DailyLogError('invalid');
  const fullness = input.fullness ?? null;
  if (fullness !== null && (!Number.isInteger(fullness) || fullness < 0 || fullness > 10)) throw new DailyLogError('invalid');
  const text = cleanText(input.text, LIMITS.food) as string;
  const at = input.loggedAt ?? now;
  const stamp = now.toISOString();
  const row = await insert<FoodLog>(db, userId, 'food_logs', { id: newId(), user_id: userId, day_key: dayKey(at), meal: input.meal, late: input.late ? 1 : 0, text, fullness, logged_at: at.toISOString(), created_at: stamp, updated_at: stamp, deleted_at: null }, now);
  await bump(db, userId, 'food', input.meal, text, null, now);
  return row;
}

export async function addSupplement(db: Db, userId: string, input: { name: string; dose?: string; loggedAt?: Date }, now: Date = new Date()): Promise<SupplementLog> {
  const name = cleanText(input.name, LIMITS.supplementName) as string;
  const dose = cleanText(input.dose ?? '', LIMITS.dose, true);
  const at = input.loggedAt ?? now;
  const stamp = now.toISOString();
  const row = await insert<SupplementLog>(db, userId, 'supplement_logs', { id: newId(), user_id: userId, day_key: dayKey(at), name, dose, logged_at: at.toISOString(), created_at: stamp, updated_at: stamp, deleted_at: null }, now);
  await bump(db, userId, 'supplement', null, name, dose, now);
  return row;
}

export async function addActivity(db: Db, userId: string, input: { kind: ActivityKind; minutes: number; loggedAt?: Date }, now: Date = new Date()): Promise<ActivityLog> {
  if (!ACTIVITY_KINDS.includes(input.kind) || !Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 600) throw new DailyLogError('invalid');
  const at = input.loggedAt ?? now;
  const stamp = now.toISOString();
  return insert<ActivityLog>(db, userId, 'activity_logs', { id: newId(), user_id: userId, day_key: dayKey(at), kind: input.kind, minutes: input.minutes, logged_at: at.toISOString(), created_at: stamp, updated_at: stamp, deleted_at: null }, now);
}

/** Saves each chosen signal (level 0 to 2, urine colour 0 to 3) as its own entry. Health data: the caller must have the person's consent first. */
export async function addBodySignals(db: Db, userId: string, input: Partial<Record<BodySignalName, number>>, now: Date = new Date()): Promise<BodySignal[]> {
  const entries = Object.entries(input).filter(([, v]) => v !== undefined) as [BodySignalName, number][];
  if (entries.length === 0) throw new DailyLogError('empty');
  for (const [name, level] of entries) if (!BODY_SIGNALS.includes(name) || !Number.isInteger(level) || level < 0 || level > (SIGNAL_MAX[name] ?? 2)) throw new DailyLogError('invalid');
  const stamp = now.toISOString();
  const out: BodySignal[] = [];
  for (const [signal, level] of entries) {
    out.push(await insert<BodySignal>(db, userId, 'body_signals', { id: newId(), user_id: userId, day_key: dayKey(now), signal, level, logged_at: stamp, created_at: stamp, updated_at: stamp, deleted_at: null }, now));
  }
  return out;
}

export function listBodySignalsForDay(db: Db, userId: string, key: string): Promise<BodySignal[]> {
  return db.all<BodySignal>('SELECT * FROM body_signals WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}

export function listActivityForDay(db: Db, userId: string, key: string): Promise<ActivityLog[]> {
  return db.all<ActivityLog>('SELECT * FROM activity_logs WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}

/**
 * Saves a reminder. With a meal link ("after lunch, 20 min") the stored time is the usual meal time plus or minus the
 * gap (older app builds fire then); this build moves it each day from the logged meal.
 */
export async function addReminder(db: Db, userId: string, input: { title: string; time: string; repeat: ReminderRepeat; link?: MealLink | null; days?: readonly number[]; alertStyle?: 'call' | 'normal' | null }, now: Date = new Date()): Promise<CustomReminder> {
  const title = cleanText(input.title, LIMITS.todo) as string;
  const link = input.link ?? null;
  if (link && !validLink(link)) throw new DailyLogError('invalid');
  if (link) input = { ...input, time: plainTime(link, usualMeals(await getProfile(db, userId))[link.meal]) };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time) || !['once', 'daily'].includes(input.repeat)) throw new DailyLogError('invalid');
  if (input.alertStyle != null && !['call', 'normal'].includes(input.alertStyle)) throw new DailyLogError('invalid');
  const stamp = now.toISOString();
  let onceDay: string | null = null;
  if (input.repeat === 'once') {
    // Today if the time is still ahead, otherwise tomorrow (calendar days, not the 4 AM rule).
    const [h, m] = input.time.split(':').map(Number);
    const at = new Date(now);
    at.setHours(h, m, 0, 0);
    if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
    onceDay = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  }
  // Week days only matter for a daily reminder; a one-time reminder rings on its own day.
  const days = input.repeat === 'daily' ? formatDays(input.days ?? []) : null;
  const row: CustomReminder = { id: newId(), user_id: userId, title, time: input.time, repeat: input.repeat, once_day_key: onceDay, meal: link?.meal ?? null, meal_side: link?.side ?? null, meal_gap_min: link?.gap ?? null, created_at: stamp, updated_at: stamp, deleted_at: null };
  // Only fields that are set go in the row; the server's defaults are every day and on.
  if (input.alertStyle) row.alert_style = input.alertStyle;
  if (days) row.days = days;
  return insert<CustomReminder>(db, userId, 'reminders', row, now);
}

export function listReminders(db: Db, userId: string): Promise<CustomReminder[]> {
  return db.all<CustomReminder>('SELECT * FROM reminders WHERE user_id = ? AND deleted_at IS NULL ORDER BY time', [userId]);
}

export async function addNote(db: Db, userId: string, input: { text: string; loggedAt?: Date }, now: Date = new Date()): Promise<Note> {
  const text = cleanText(input.text, LIMITS.note) as string;
  const at = input.loggedAt ?? now;
  const stamp = now.toISOString();
  return insert<Note>(db, userId, 'notes', { id: newId(), user_id: userId, day_key: dayKey(at), text, logged_at: at.toISOString(), created_at: stamp, updated_at: stamp, deleted_at: null }, now);
}

function hhmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A free-text line with a category, on the day of `at` (4 AM rule) at its clock time. */
export async function addEntry(db: Db, userId: string, input: { cat: string; text: string; at?: Date }, now: Date = new Date()): Promise<Entry> {
  const text = cleanText(input.text, LIMITS.entry) as string;
  const cat = cleanText(input.cat, LIMITS.cat) as string;
  const at = input.at ?? now;
  const stamp = now.toISOString();
  return insert<Entry>(db, userId, 'entries', { id: newId(), user_id: userId, day_key: dayKey(at), cat, text, time: hhmm(at), created_at: stamp, updated_at: stamp, deleted_at: null }, now);
}

export function listEntriesForDay(db: Db, userId: string, key: string): Promise<Entry[]> {
  return db.all<Entry>('SELECT * FROM entries WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY time', [userId, key]);
}

/** Entries from `fromKey` to `toKey` (day keys, both included), newest day first. */
export function listEntriesBetween(db: Db, userId: string, fromKey: string, toKey: string): Promise<Entry[]> {
  return db.all<Entry>('SELECT * FROM entries WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY day_key DESC, time DESC', [userId, fromKey, toKey]);
}

export type RecentLine = { day_key: string; cat: string; text: string };

/**
 * Every typed line from `fromKey` on, for the "Again" chips: entries, food, medicines, notes and water
 * (water as "water 300 ml", like Daily Log Next's quick water line). Order does not matter; againList sorts.
 */
export async function recentLines(db: Db, userId: string, fromKey: string): Promise<RecentLine[]> {
  const rows = await db.all<RecentLine>(
    `SELECT day_key, cat, text FROM entries WHERE user_id = ? AND day_key >= ? AND deleted_at IS NULL
     UNION ALL SELECT day_key, 'food', text FROM food_logs WHERE user_id = ? AND day_key >= ? AND deleted_at IS NULL
     UNION ALL SELECT day_key, 'medicines', name FROM supplement_logs WHERE user_id = ? AND day_key >= ? AND deleted_at IS NULL
     UNION ALL SELECT day_key, 'notes', text FROM notes WHERE user_id = ? AND day_key >= ? AND deleted_at IS NULL`,
    [userId, fromKey, userId, fromKey, userId, fromKey, userId, fromKey],
  );
  // Water has no day column: read a day more (the 4 AM rule), then keep the days from fromKey on.
  const [y, m, d] = fromKey.split('-').map(Number);
  const since = new Date(y, m - 1, d - 1).toISOString();
  const water = await db.all<{ amount_ml: number; logged_at: string }>(
    "SELECT amount_ml, logged_at FROM water_logs WHERE user_id = ? AND drink_type = 'water' AND logged_at >= ? AND deleted_at IS NULL",
    [userId, since],
  );
  for (const w of water) {
    const key = dayKey(w.logged_at);
    if (key >= fromKey) rows.push({ day_key: key, cat: 'water', text: `water ${w.amount_ml} ml` });
  }
  return rows;
}

/**
 * "today" and "tomorrow" follow the 4 AM day rule. "week" is due the last day of the current Mon-Sun week. "2weeks" is
 * 14 days on, and "month" the month's last day (next month's when fewer than 3 days are left), as Daily Log Next.
 */
export function dueDayKey(due: TodoDue, now: Date): string {
  const today = dayKey(now);
  if (due === 'today') return today;
  if (due === 'tomorrow') return shiftKeyBy(today, 1);
  if (due === '2weeks' || due === 'month') return dueFor(due, today);
  const [y, m, d] = today.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return shiftKeyBy(today, weekday === 0 ? 0 : 7 - weekday);
}

const TODO_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
/** A to-do's alert time: "HH:MM" or null (no alert). Anything else is refused. */
function todoTime(time: string | null | undefined): string | null {
  if (time === undefined || time === null || time === '') return null;
  if (!TODO_TIME.test(time)) throw new DailyLogError('invalid');
  return time;
}

/**
 * `id` lets a plan step link to the to-do it makes. `time` gives it an alert at that time; `dailyId` marks it as a copy
 * of an every-day to-do (Daily Log Next's "Every day"; the copies share the id).
 */
export async function addTodo(db: Db, userId: string, input: { title: string; due: TodoDue; id?: string; time?: string | null; dailyId?: string | null }, now: Date = new Date()): Promise<Todo> {
  if (!TODO_DUES.includes(input.due)) throw new DailyLogError('invalid');
  const title = cleanText(input.title, LIMITS.todo) as string;
  const time = todoTime(input.time);
  const stamp = now.toISOString();
  return insert<Todo>(db, userId, 'todos', { id: input.id ?? newId(), user_id: userId, day_key: dayKey(now), title, due: input.due, due_day_key: dueDayKey(input.due, now), done: 0, done_at: null, time, daily_id: input.dailyId ?? null, created_at: stamp, updated_at: stamp, deleted_at: null }, now);
}

export async function setTodoDone(db: Db, userId: string, id: string, done: boolean, now: Date = new Date()): Promise<Todo> {
  return db.transaction(async (tx) => {
    const cur = await tx.first<Todo>('SELECT * FROM todos WHERE id = ? AND user_id = ?', [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const stamp = now.toISOString();
    const next: Todo = { ...cur, done: done ? 1 : 0, done_at: done ? stamp : null, updated_at: stamp };
    await tx.run('UPDATE todos SET done = ?, done_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [next.done, next.done_at, stamp, id, userId]);
    await enqueue(tx, userId, 'update', 'todos', id, toRemote(next), now);
    return next;
  });
}

/** Soft delete (or undo with restore = true). Rows are never removed. */
export async function setEntryDeleted(db: Db, userId: string, table: DailyLogTable, id: string, deleted: boolean, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const cur = await tx.first<Record<string, unknown>>(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`, [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const stamp = now.toISOString();
    const next = { ...cur, deleted_at: deleted ? stamp : null, updated_at: stamp };
    await tx.run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`, [next.deleted_at, stamp, id, userId]);
    await enqueue(tx, userId, deleted ? 'delete' : 'restore', table, id, toRemote(next), now);
  });
}

export type EntryChanges =
  | { table: 'food_logs'; text: string; meal: Meal }
  | { table: 'supplement_logs'; name: string; dose: string }
  | { table: 'notes'; text: string }
  | { table: 'activity_logs'; kind: ActivityKind; minutes: number };

/** Edits a food, supplement, note or activity entry. Same 30-day window as water logs. */
export async function editEntry(db: Db, userId: string, id: string, changes: EntryChanges, now: Date = new Date()): Promise<void> {
  let set: Record<string, string | number | null>;
  if (changes.table === 'food_logs') {
    if (!MEALS.includes(changes.meal)) throw new DailyLogError('invalid');
    set = { text: cleanText(changes.text, LIMITS.food), meal: changes.meal };
  } else if (changes.table === 'supplement_logs') {
    set = { name: cleanText(changes.name, LIMITS.supplementName), dose: cleanText(changes.dose, LIMITS.dose, true) };
  } else if (changes.table === 'notes') {
    set = { text: cleanText(changes.text, LIMITS.note) };
  } else {
    if (!ACTIVITY_KINDS.includes(changes.kind) || !Number.isInteger(changes.minutes) || changes.minutes < 1 || changes.minutes > 600) throw new DailyLogError('invalid');
    set = { kind: changes.kind, minutes: changes.minutes };
  }
  const table = changes.table;
  await db.transaction(async (tx) => {
    const cur = await tx.first<Record<string, unknown> & { logged_at: string }>(`SELECT * FROM ${table} WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    if (now.getTime() - new Date(cur.logged_at).getTime() > 30 * 24 * 60 * 60 * 1000) throw new DailyLogError('invalid');
    const stamp = now.toISOString();
    const cols = Object.keys(set);
    await tx.run(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND user_id = ?`, [...cols.map((c) => set[c]), stamp, id, userId]);
    await enqueue(tx, userId, 'update', table, id, toRemote({ ...cur, ...set, updated_at: stamp }), now);
  });
}

/** Changes a category line's words and time. Same 30-day window as other logs; the time can't be later than now. */
export async function editLine(db: Db, userId: string, id: string, changes: { text: string; time: string }, now: Date = new Date()): Promise<void> {
  const text = cleanText(changes.text, LIMITS.entry) as string;
  const m = /^(\d{2}):(\d{2})$/.exec(changes.time);
  if (!m || +m[1] > 23 || +m[2] > 59) throw new DailyLogError('invalid');
  await db.transaction(async (tx) => {
    const cur = await tx.first<Entry>('SELECT * FROM entries WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const [y, mo, d] = cur.day_key.split('-').map(Number);
    const h = +m[1];
    const at = new Date(y, mo - 1, d + (h < 4 ? 1 : 0), h, +m[2]);
    if (at.getTime() > now.getTime() || now.getTime() - at.getTime() > 30 * 24 * 60 * 60 * 1000) throw new DailyLogError('invalid');
    const stamp = now.toISOString();
    await tx.run('UPDATE entries SET text = ?, time = ?, updated_at = ? WHERE id = ? AND user_id = ?', [text, changes.time, stamp, id, userId]);
    await enqueue(tx, userId, 'update', 'entries', id, toRemote({ ...cur, text, time: changes.time, updated_at: stamp }), now);
  });
}

export const deleteEntry = (db: Db, userId: string, table: DailyLogTable, id: string, now?: Date) => setEntryDeleted(db, userId, table, id, true, now);
export const restoreEntry = (db: Db, userId: string, table: DailyLogTable, id: string, now?: Date) => setEntryDeleted(db, userId, table, id, false, now);

export function listFoodForDay(db: Db, userId: string, key: string): Promise<FoodLog[]> {
  return db.all<FoodLog>('SELECT * FROM food_logs WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}
export function listSupplementsForDay(db: Db, userId: string, key: string): Promise<SupplementLog[]> {
  return db.all<SupplementLog>('SELECT * FROM supplement_logs WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}
export function listNotesForDay(db: Db, userId: string, key: string): Promise<Note[]> {
  return db.all<Note>('SELECT * FROM notes WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL ORDER BY logged_at', [userId, key]);
}

export type TodoRow = Todo & { carried: boolean };
/** Open to-dos for today: due today or earlier (older ones are marked as carried over), plus to-dos done today. */
export async function listTodosForToday(db: Db, userId: string, today: string): Promise<TodoRow[]> {
  const rows = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND ((done = 0 AND due_day_key <= ?) OR (done = 1 AND due_day_key = ?)) ORDER BY done, due_day_key, created_at', [userId, today, today]);
  return rows.map((r) => ({ ...r, carried: r.due_day_key < today && r.done === 0 }));
}

/** All open to-dos plus those done today. Overdue open ones count as today (marked carried). */
export async function listPlanTodos(db: Db, userId: string, today: string): Promise<TodoRow[]> {
  const rows = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND (done = 0 OR (done = 1 AND due_day_key >= ?)) ORDER BY due_day_key, done, created_at', [userId, today]);
  return rows.map((r) => ({ ...r, carried: r.due_day_key < today && r.done === 0 }));
}

/** Groups to-dos by day for the Plan tab; overdue ones go under today. */
export function groupTodosByDay(rows: TodoRow[], today: string): { day: string; rows: TodoRow[] }[] {
  const map = new Map<string, TodoRow[]>();
  for (const r of rows) {
    const day = r.due_day_key < today ? today : r.due_day_key;
    map.set(day, [...(map.get(day) ?? []), r]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, rows: list }));
}

export function listTodosForDay(db: Db, userId: string, key: string): Promise<Todo[]> {
  return db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND due_day_key = ? AND deleted_at IS NULL ORDER BY done, created_at', [userId, key]);
}

/** Most used first, then most recent. Up to 8 chips. */
export function listPresets(db: Db, userId: string, kind: PresetKind, meal: Meal | null = null): Promise<Preset[]> {
  return db.all<Preset>('SELECT * FROM presets WHERE user_id = ? AND kind = ? AND deleted_at IS NULL AND (? IS NULL OR meal = ?) ORDER BY use_count DESC, last_used_at DESC LIMIT 8', [userId, kind, meal, meal]);
}

export const removePreset = (db: Db, userId: string, id: string, now?: Date) => setEntryDeleted(db, userId, 'presets', id, true, now);

type Timed = 'food_logs' | 'supplement_logs' | 'activity_logs' | 'notes';

/** Moves a food, medicine, activity or note entry to another time (and so maybe another day). Same 30-day window. */
export async function moveEntry(db: Db, userId: string, table: Timed, id: string, at: Date, now: Date = new Date()): Promise<void> {
  if (Number.isNaN(at.getTime()) || at.getTime() > now.getTime() + 60_000) throw new DailyLogError('invalid');
  if (now.getTime() - at.getTime() > 30 * 24 * 60 * 60 * 1000) throw new DailyLogError('invalid');
  await db.transaction(async (tx) => {
    const cur = await tx.first<Record<string, unknown>>(`SELECT * FROM ${table} WHERE id = ? AND user_id = ? AND deleted_at IS NULL`, [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const stamp = now.toISOString();
    const set = { logged_at: at.toISOString(), day_key: dayKey(at), updated_at: stamp };
    await tx.run(`UPDATE ${table} SET logged_at = ?, day_key = ?, updated_at = ? WHERE id = ? AND user_id = ?`, [set.logged_at, set.day_key, stamp, id, userId]);
    await enqueue(tx, userId, 'update', table, id, toRemote({ ...cur, ...set }), now);
  });
}

/** Changes a to-do's words, when it is due, its alert time (null clears it) or its every-day link (null ends it). */
export async function editTodo(db: Db, userId: string, id: string, changes: { title?: string; due?: TodoDue; time?: string | null; dailyId?: string | null }, now: Date = new Date()): Promise<Todo> {
  if (changes.due !== undefined && !TODO_DUES.includes(changes.due)) throw new DailyLogError('invalid');
  const title = changes.title !== undefined ? (cleanText(changes.title, LIMITS.todo) as string) : undefined;
  const time = changes.time !== undefined ? todoTime(changes.time) : undefined;
  return db.transaction(async (tx) => {
    const cur = await tx.first<Todo>('SELECT * FROM todos WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const stamp = now.toISOString();
    const due = changes.due ?? cur.due;
    const next: Todo = {
      ...cur, title: title ?? cur.title, due, due_day_key: changes.due ? dueDayKey(changes.due, now) : cur.due_day_key,
      time: time !== undefined ? time : (cur.time ?? null), daily_id: changes.dailyId !== undefined ? changes.dailyId : (cur.daily_id ?? null), updated_at: stamp,
    };
    await tx.run('UPDATE todos SET title = ?, due = ?, due_day_key = ?, time = ?, daily_id = ?, updated_at = ? WHERE id = ? AND user_id = ?', [next.title, next.due, next.due_day_key, next.time ?? null, next.daily_id ?? null, stamp, id, userId]);
    await enqueue(tx, userId, 'update', 'todos', id, toRemote(next), now);
    return next;
  });
}

/**
 * Changes a reminder's name, time, repeat, alert style, meal link, week days or switch. A one-time reminder gets its day
 * worked out again. A meal link sets the stored time from the usual meal time; link null makes it a clock-time reminder.
 */
export async function editReminder(db: Db, userId: string, id: string, changes: { title?: string; time?: string; repeat?: ReminderRepeat; alertStyle?: 'call' | 'normal' | null; link?: MealLink | null; days?: readonly number[]; on?: boolean }, now: Date = new Date()): Promise<CustomReminder> {
  if (changes.alertStyle !== undefined && changes.alertStyle !== null && !['call', 'normal'].includes(changes.alertStyle)) throw new DailyLogError('invalid');
  if (changes.time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(changes.time)) throw new DailyLogError('invalid');
  if (changes.repeat !== undefined && !['once', 'daily'].includes(changes.repeat)) throw new DailyLogError('invalid');
  if (changes.link && !validLink(changes.link)) throw new DailyLogError('invalid');
  const title = changes.title !== undefined ? (cleanText(changes.title, LIMITS.todo) as string) : undefined;
  if (changes.link) changes = { ...changes, time: plainTime(changes.link, usualMeals(await getProfile(db, userId))[changes.link.meal]) };
  return db.transaction(async (tx) => {
    const cur = await tx.first<CustomReminder>('SELECT * FROM reminders WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
    if (!cur) throw new DailyLogError('notFound');
    const stamp = now.toISOString();
    const time = changes.time ?? cur.time;
    const repeat = changes.repeat ?? cur.repeat;
    let onceDay: string | null = null;
    if (repeat === 'once') {
      const [h, m] = time.split(':').map(Number);
      const at = new Date(now);
      at.setHours(h, m, 0, 0);
      if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
      onceDay = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    }
    // Changing only the alert style, the days or the switch keeps a one-time reminder's day as it was.
    if (changes.time === undefined && changes.repeat === undefined && changes.title === undefined) onceDay = cur.once_day_key;
    const alertStyle = changes.alertStyle !== undefined ? changes.alertStyle : (cur.alert_style ?? null);
    const meal = changes.link !== undefined ? { meal: changes.link?.meal ?? null, meal_side: changes.link?.side ?? null, meal_gap_min: changes.link?.gap ?? null } : { meal: cur.meal ?? null, meal_side: cur.meal_side ?? null, meal_gap_min: cur.meal_gap_min ?? null };
    const days = repeat !== 'daily' ? null : changes.days !== undefined ? formatDays(changes.days) : (cur.days ?? null);
    const isOn = changes.on !== undefined ? (changes.on ? 1 : 0) : reminderOn(cur) ? 1 : 0;
    const next: CustomReminder = { ...cur, title: title ?? cur.title, time, repeat, once_day_key: onceDay, alert_style: alertStyle, ...meal, days, is_on: isOn, updated_at: stamp };
    await tx.run('UPDATE reminders SET title = ?, time = ?, repeat = ?, once_day_key = ?, alert_style = ?, meal = ?, meal_side = ?, meal_gap_min = ?, days = ?, is_on = ?, updated_at = ? WHERE id = ? AND user_id = ?', [next.title, time, repeat, onceDay, alertStyle, meal.meal, meal.meal_side, meal.meal_gap_min, days, isOn, stamp, id, userId]);
    await enqueue(tx, userId, 'update', 'reminders', id, toRemote(next), now);
    return next;
  });
}
