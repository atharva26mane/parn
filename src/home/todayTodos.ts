// Today's to-dos on Home, from Daily Log Next (lib/home/p2.ts todoRows): open ones first (earlier days first, then by
// time), then the ones done today. Six open at most, and two done ones when there is room.
import { dayMinutes, nowDayMinutes } from '../logic/checkinSlots';
import type { Todo } from '../db/types';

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
  const done = mine.filter((x) => x.done && (!x.done_at || localDay(x.done_at) === localDay(now.toISOString())));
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
  return todos.filter((x) => x.due_day_key <= today && (!x.done || !x.done_at || localDay(x.done_at) === day));
}
