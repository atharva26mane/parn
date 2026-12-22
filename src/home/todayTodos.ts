// Today's to-dos on Home, from Daily Log Next (lib/home/p2.ts todoRows): open ones first (earlier days first, then by
// time), then the ones done today. Six open at most, and two done ones when there is room.
import { dayMinutes, nowDayMinutes } from '../logic/checkinSlots';
import { dayDiff, shiftKey } from '../logic/dates';
import { DAILY_RE } from '../logic/todos';
import { fmtTime } from '../dln/todos/dates';
import type { Todo, TodoDue } from '../db/types';

export type TodaySub = 'done' | 'earlierDay' | 'wasDue' | 'daily' | 'todo';
export type TodayTodo = { id: string; title: string; done: boolean; late: boolean; sub: TodaySub; at: number | null };
export type TodayTodos = { rows: TodayTodo[]; total: number; more: number };

export const OPEN_MAX = 6;
export const DONE_MAX = 2;

const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Null when there is nothing to show. `more` is how many the See all sheet holds beyond these rows. */
export function todayTodos(todos: readonly Pick<Todo, 'id' | 'title' | 'due_day_key' | 'done' | 'done_at' | 'time' | 'daily_id'>[], today: string, now: Date): TodayTodos | null {
  const nowMin = nowDayMinutes(now);
  const mine = todos.filter((x) => x.due_day_key <= today);
  const tk = (x: { time?: string | null }) => x.time || '99';
  const open = mine.filter((x) => !x.done).sort((a, b) => a.due_day_key.localeCompare(b.due_day_key) || tk(a).localeCompare(tk(b)));
  // Done today needs a done time on today's date, as in Daily Log Next (a done row with no time is not counted).
  const done = mine.filter((x) => x.done && !!x.done_at && localDay(x.done_at) === localDay(now.toISOString()));
  if (!open.length && !done.length) return null;
  const list = open.slice(0, OPEN_MAX).concat(done.slice(0, open.length >= OPEN_MAX ? 0 : DONE_MAX));
  const rows = list.map((x): TodayTodo => {
    const at = dayMinutes(x.time ?? null);
    const isDone = !!x.done;
    const late = !isDone && (x.due_day_key < today || (at !== null && at < nowMin));
    const sub: TodaySub = isDone ? 'done' : x.due_day_key < today ? 'earlierDay' : late ? 'wasDue' : x.daily_id ? 'daily' : 'todo';
    return { id: x.id, title: x.title, done: isDone, late, sub, at };
  });
  const total = open.length + done.length;
  return { rows, total, more: total - rows.length };
}

/** A to-do's time as Daily Log Next shows it on Home: "9:00 am", "3:30 pm" (from minutes in the day). */
export function todoClock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Today's to-dos for the Today strip: open ones due by today, and ones done today. */
export function stripTodos<T extends Pick<Todo, 'due_day_key' | 'done' | 'done_at'>>(todos: readonly T[], today: string, now: Date): T[] {
  const day = localDay(now.toISOString());
  return todos.filter((x) => x.due_day_key <= today && (!x.done || (!!x.done_at && localDay(x.done_at) === day)));
}

// ---------- the To-do sheet (Daily Log Next features/todos/TodoSheet.tsx and lib/todos/views.ts) ----------

/** The "When" choices of the add form and of an open row, in Daily Log Next's order. */
export const WHENS = ['today', 'daily', 'tomorrow', 'week', '2weeks', 'month'] as const;
export type SheetWhen = (typeof WHENS)[number];
export type SheetGroupKey = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';
type SheetTodo = Pick<Todo, 'id' | 'title' | 'due' | 'due_day_key' | 'done' | 'done_at' | 'created_at'> & { time?: string | null; daily_id?: string | null };
export type SheetGroup<T> = { key: SheetGroupKey; late: boolean; rows: T[] };
export type SheetView<T> = { groups: SheetGroup<T>[]; empty: boolean; done: T[] };

/** Done to-dos shown behind "Show done", newest first. */
export const DONE_SHOWN = 15;
/** Done to-dos stay in the sheet for 14 days after they were done. */
export const DONE_KEEP_MS = 14 * 864e5;
/** A tick shows "done" at once; the lists move 620 ms later. */
export const TICK_HOLD_MS = 620;

/** Due day, then time (no time last), then when it was made. */
export function sheetOrder(a: SheetTodo, b: SheetTodo): number {
  return a.due_day_key.localeCompare(b.due_day_key) || (a.time || '99').localeCompare(b.time || '99') || a.created_at.localeCompare(b.created_at);
}

/** Overdue, Today, Tomorrow, This week, Later (empty groups left out), and the done ones. */
export function sheetView<T extends SheetTodo>(todos: readonly T[], today: string): SheetView<T> {
  const open = todos.filter((x) => !x.done).sort(sheetOrder);
  const tomorrow = shiftKey(today, 1);
  const groups: SheetGroup<T>[] = [
    { key: 'overdue' as const, late: true, rows: open.filter((x) => x.due_day_key < today) },
    { key: 'today' as const, late: false, rows: open.filter((x) => x.due_day_key === today) },
    { key: 'tomorrow' as const, late: false, rows: open.filter((x) => x.due_day_key === tomorrow) },
    { key: 'week' as const, late: false, rows: open.filter((x) => x.due_day_key > tomorrow && dayDiff(today, x.due_day_key) <= 7) },
    { key: 'later' as const, late: false, rows: open.filter((x) => dayDiff(today, x.due_day_key) > 7) },
  ].filter((g) => g.rows.length);
  const done = todos.filter((x) => x.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')).slice(0, DONE_SHOWN);
  return { groups, empty: !open.length, done };
}

export type RowTags = { overdue: boolean; daily: boolean; time: string; activeWhen: SheetWhen | null };

/** The tags on a row (Overdue, Daily, "3:00 pm") and which move chip is lit when it is open (none when overdue). */
export function rowTags(t: SheetTodo, today: string): RowTags {
  const late = !t.done && t.due_day_key < today;
  const activeWhen: SheetWhen | null = late ? null : t.daily_id ? 'daily' : t.due;
  return { overdue: late, daily: !!t.daily_id, time: t.time ? fmtTime(t.time) : '', activeWhen };
}

/** "Every day", "daily", "roz" in the words of a to-do for today make it an every-day one, with those words taken out. */
export function splitDaily(text: string, when: SheetWhen): { text: string; when: SheetWhen } {
  const raw = text.trim();
  if ((when === 'today' || when === 'daily') && DAILY_RE.test(raw)) {
    const clean = raw.replace(DAILY_RE, ' ').replace(/\s{2,}/g, ' ').trim();
    if (clean.length >= 2) return { text: clean, when: 'daily' };
  }
  return { text: raw, when };
}

/** The due choice a "When" is stored as: an every-day to-do is due today. */
export const dueOf = (w: SheetWhen): TodoDue => (w === 'daily' ? 'today' : w);

/**
 * What a tick from open to done gives: sparkles always, and the cheer when it closed the last open to-do of today
 * (Daily Log Next lib/todos/cheer.ts tickEffects).
 */
export function tickEffects(todos: readonly Pick<Todo, 'id' | 'done' | 'due_day_key'>[], id: string, today: string): { sparkle: boolean; cheer: boolean } {
  const row = todos.find((x) => x.id === id);
  if (!row || row.done) return { sparkle: false, cheer: false };
  const openToday = todos.filter((x) => !x.done && x.due_day_key <= today).length;
  return { sparkle: true, cheer: row.due_day_key <= today && openToday === 1 };
}

type DailyRow = Pick<Todo, 'id' | 'title' | 'due_day_key' | 'done' | 'deleted_at' | 'updated_at'> & { time?: string | null; daily_id?: string | null };
export type DailyAdd = { id: string; dailyId: string; title: string; time: string | null };

/**
 * Every-day to-dos (Daily Log Next ensureDaily). Parn keeps no pattern table: the rows that share a `daily_id` are the
 * pattern, and the newest one gives its words and time. An undone copy from an earlier day goes away (it is not
 * overdue), and each pattern that is still in use gets one copy for today. A copy for today that was deleted stays
 * deleted. `rows` must hold every row with a daily_id, deleted ones too.
 */
export function dailyPlan(rows: readonly DailyRow[], userId: string, today: string): { add: DailyAdd[]; drop: string[] } {
  const live = new Map<string, DailyRow>();
  const hasToday = new Set<string>();
  const ids = new Set(rows.map((r) => r.id));
  for (const r of rows) {
    if (!r.daily_id) continue;
    if (r.due_day_key === today) hasToday.add(r.daily_id);
    if (r.deleted_at) continue;
    const cur = live.get(r.daily_id);
    if (!cur || r.due_day_key > cur.due_day_key || (r.due_day_key === cur.due_day_key && r.updated_at > cur.updated_at)) live.set(r.daily_id, r);
  }
  const drop = rows.filter((r) => r.daily_id && !r.deleted_at && !r.done && r.due_day_key < today).map((r) => r.id);
  const add: DailyAdd[] = [];
  for (const [dailyId, r] of live) {
    if (hasToday.has(dailyId)) continue;
    const id = dailyCopyId(userId, dailyId, today);
    if (ids.has(id)) continue;
    add.push({ id, dailyId, title: r.title, time: r.time ?? null });
  }
  return { add, drop };
}

/**
 * The id of a pattern's copy for one day, the same on every phone, so two phones that both make today's copy before
 * they sync make one row, not two. A UUID-shaped hash (the server column is a uuid).
 */
export function dailyCopyId(userId: string, dailyId: string, day: string): string {
  const str = `${userId}|${dailyId}|${day}`;
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 3) | 8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
