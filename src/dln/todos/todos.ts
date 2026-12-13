// To-do list rules (no DOM). Ports from the to-do block (index.html ~7555-7776): `items`, `daily`, `newId`, `ensureDaily`,
// `persist` (14-day clean up), `add` (window.__todoAdd), `order`, `toggle`, the move / delete click handlers,
// the Home swipe delete + undo (`del`, undo button), `window.__todoStat`, `window.__todoSummary`.
// Every function works on a copy and returns the new lists; nothing reads SETTINGS or the clock by itself.
import type { Todo } from '../storage/types';
import { getTodayKey } from '../time/day';
import { dk, dueFor, isWhen, todoDays, type When } from './dates';

/** A to-do as the old code stores it: `doneAt` is set to null when a to-do is un-ticked. */
export type TodoItem = Omit<Todo, 'doneAt'> & { doneAt?: number | null };
export interface TodoPattern {
  id: string;
  text: string;
  time: string;
}
/** SETTINGS.todos + SETTINGS.todoDaily */
export interface TodoState {
  todos: TodoItem[];
  todoDaily: TodoPattern[];
}

/** Old `newId`: base-36 time + 4 random letters. */
export function newTodoId(nowMs: number = Date.now(), rand: () => number = Math.random): string {
  return nowMs.toString(36) + rand().toString(36).slice(2, 6);
}

export interface TodoCtx {
  now: Date;
  /** id maker; default `newTodoId(now)` */
  newId?: () => string;
}
const idOf = (c: TodoCtx) => (c.newId ? c.newId() : newTodoId(c.now.getTime()));

/** Copy the state so callers can keep the old one. */
export function cloneState(s: Partial<TodoState>): TodoState {
  return {
    todos: (Array.isArray(s.todos) ? s.todos : []).map((t) => ({ ...t })),
    todoDaily: (Array.isArray(s.todoDaily) ? s.todoDaily : []).map((d) => ({ ...d })),
  };
}

/**
 * Every-day to-dos: yesterday's undone copy goes away (it is not "overdue"), and each pattern gets one to-do for today
 * (added at the top). Mutates `s`; returns true when something changed (then the old code saves settings).
 */
export function ensureDailyIn(s: TodoState, c: TodoCtx): boolean {
  const t = getTodayKey(c.now);
  const a = s.todos;
  let ch = false;
  for (let i = a.length - 1; i >= 0; i--)
    if (a[i].daily && !a[i].done && a[i].due < t) {
      a.splice(i, 1);
      ch = true;
    }
  s.todoDaily.forEach((d) => {
    if (a.some((x) => x.daily === d.id && x.due === t)) return;
    a.unshift({
      id: idOf(c),
      text: d.text,
      when: 'today',
      due: t,
      time: d.time || '',
      done: false,
      created: c.now.getTime(),
      daily: d.id,
    });
    ch = true;
  });
  return ch;
}

/** Pure form of `ensureDailyIn`. */
export function ensureDaily(s: Partial<TodoState>, c: TodoCtx): { state: TodoState; changed: boolean } {
  const state = cloneState(s);
  const changed = ensureDailyIn(state, c);
  return { state, changed };
}

/** Old `persist` clean up: done to-dos are dropped 14 days after they were done. */
export function pruneDone(todos: TodoItem[], nowMs: number): TodoItem[] {
  const cut = nowMs - 14 * 864e5;
  return todos.filter((t) => !(t.done && t.doneAt && t.doneAt < cut));
}

/** "every day" / "daily" / "roz" in the words makes it a daily to-do. */
export const DAILY_RE =
  /\s*[,.(-]?\s*\b(every ?day|daily|each day|roz|every morning|every night|every evening)\b\s*[).]?\s*/i;
/** The same words without the surrounding punctuation (used by the AI card label). */
export const DAILY_WORDS_RE = /\b(every ?day|daily|each day|roz|every morning|every night|every evening)\b/i;

const TIME_RE = /^\d{1,2}:\d{2}$/;
const cleanTime = (time: string | undefined | null) =>
  TIME_RE.test(time || '') ? (time as string).padStart(5, '0') : '';

export interface AddResult {
  state: TodoState;
  /** the to-do made (or the existing daily copy for a repeated daily text); null when nothing was added */
  todo: TodoItem | null;
  /** true when lists changed (the old code then saved, redrew, rescheduled alerts and touched the leaderboard) */
  changed: boolean;
}

/** `window.__todoAdd(text, when, time, due)`. Text is cut at 140 characters. */
export function addTodo(
  s: Partial<TodoState>,
  text: string,
  when: string,
  time: string | undefined,
  due: string | undefined,
  c: TodoCtx,
): AddResult {
  const state = cloneState(s);
  text = (text || '').trim();
  if (!text) return { state, todo: null, changed: false };
  let w: When = isWhen(when) ? when : 'today';
  if ((w === 'today' || w === 'daily') && DAILY_RE.test(text)) {
    const clean = text
      .replace(DAILY_RE, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (clean.length >= 2) {
      text = clean;
      w = 'daily';
    }
  }
  const today = getTodayKey(c.now);
  if (w === 'daily') {
    const dt: TodoPattern = { id: 'd' + idOf(c), text: text.slice(0, 140), time: cleanTime(time) };
    if (state.todoDaily.some((x) => x.text.toLowerCase() === dt.text.toLowerCase())) {
      const ex = state.todos.filter(
        (x) => x.daily && x.text.toLowerCase() === dt.text.toLowerCase() && x.due === today,
      )[0];
      return { state, todo: ex || null, changed: false };
    }
    state.todoDaily.push(dt);
    ensureDailyIn(state, c);
    const inst = state.todos.filter((x) => x.daily === dt.id)[0];
    state.todos = pruneDone(state.todos, c.now.getTime());
    return { state, todo: inst || null, changed: true };
  }
  let d: string;
  if (due && /^\d{4}-\d{2}-\d{2}$/.test(due)) {
    const dn = todoDays(today, due);
    w = dn <= 0 ? 'today' : dn === 1 ? 'tomorrow' : dn <= 7 ? 'week' : dn <= 14 ? '2weeks' : 'month';
    d = due;
  } else d = dueFor(w, c.now);
  const t: TodoItem = {
    id: idOf(c),
    text: text.slice(0, 140),
    when: w,
    due: d,
    time: cleanTime(time),
    done: false,
    created: c.now.getTime(),
  };
  state.todos.unshift(t);
  state.todos = pruneDone(state.todos, c.now.getTime());
  return { state, todo: t, changed: true };
}

/** Sort: due day, then time ("" counts as "99", so untimed last), then created. Old `order`. */
export function todoOrder(a: TodoItem, b: TodoItem): number {
  return (
    (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) ||
    ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0) ||
    a.created - b.created
  );
}

export const ALL_DONE_TOAST = 'All done for today. Nice work.';

/**
 * Tick / un-tick. Returns the toast the old code showed (after 620 ms) when the last one of today was done.
 * `left` is counted right after the change, as the old code did.
 */
export function toggleTodo(
  s: Partial<TodoState>,
  id: string,
  now: Date,
): { state: TodoState; todo: TodoItem | null; toast: string | null } {
  const state = cloneState(s);
  const t = state.todos.filter((x) => x.id === id)[0];
  if (!t) return { state, todo: null, toast: null };
  t.done = !t.done;
  t.doneAt = t.done ? now.getTime() : null;
  const today = getTodayKey(now);
  const left = state.todos.filter((x) => !x.done && x.due <= today).length;
  return { state, todo: t, toast: t.done && left === 0 && t.due <= today ? ALL_DONE_TOAST : null };
}

/** The "move to" buttons of an open row in the sheet (incl. "Every day"). Ends with the old `persist` clean up. */
export function moveTodo(
  s: Partial<TodoState>,
  id: string,
  to: string,
  c: TodoCtx,
): { state: TodoState; toast: string | null } {
  const state = cloneState(s);
  const t = state.todos.filter((x) => x.id === id)[0];
  if (!t) return { state, toast: null };
  let toast: string | null = null;
  if (to === 'daily') {
    if (!t.daily) {
      const nd: TodoPattern = { id: 'd' + idOf(c), text: t.text, time: t.time || '' };
      state.todoDaily.push(nd);
      t.daily = nd.id;
    }
    t.when = 'today';
    t.due = getTodayKey(c.now);
    toast = 'This to-do now comes back every day';
  } else {
    if (t.daily) {
      const did = t.daily;
      state.todoDaily = state.todoDaily.filter((d) => d.id !== did);
      delete t.daily;
      toast = 'It will not repeat any more';
    }
    t.when = to;
    t.due = dueFor(to, c.now);
  }
  state.todos = pruneDone(state.todos, c.now.getTime());
  return { state, toast };
}

/** The Delete button in the sheet. A daily to-do also loses its pattern. */
export function deleteTodo(s: Partial<TodoState>, id: string, now: Date): { state: TodoState; toast: string } {
  const state = cloneState(s);
  const t4 = state.todos.filter((x) => x.id === id)[0];
  if (t4 && t4.daily) state.todoDaily = state.todoDaily.filter((d) => d.id !== t4.daily);
  state.todos = pruneDone(
    state.todos.filter((x) => x.id !== id),
    now.getTime(),
  );
  return { state, toast: t4 && t4.daily ? 'Deleted. It will not come back tomorrow.' : 'Deleted' };
}

/** What a Home swipe delete keeps for its 5 s Undo. */
export interface TodoUndo {
  idx: number;
  item: TodoItem;
}

/** Home swipe left: remove (the daily pattern stays, as in the old code). */
export function swipeDeleteTodo(
  s: Partial<TodoState>,
  id: string,
  now: Date,
): { state: TodoState; undo: TodoUndo | null } {
  const state = cloneState(s);
  const i = state.todos.findIndex((x) => x.id === id);
  if (i < 0) return { state, undo: null };
  const undo = { idx: i, item: state.todos[i] };
  state.todos.splice(i, 1);
  state.todos = pruneDone(state.todos, now.getTime());
  return { state, undo };
}

/** Undo puts it back at the same place (or at the end if the list got shorter). */
export function undoTodoDelete(s: Partial<TodoState>, u: TodoUndo, now: Date): TodoState {
  const state = cloneState(s);
  state.todos.splice(Math.min(u.idx, state.todos.length), 0, { ...u.item });
  state.todos = pruneDone(state.todos, now.getTime());
  return state;
}

/** Done today = done, due today or earlier, and doneAt on today's CALENDAR date. */
function doneToday(x: TodoItem, today: string, now: Date): boolean {
  // OLD-BUG: compares the calendar date of doneAt with the calendar date of now (not 4 AM days), so between
  // 00:00 and 03:59 the to-dos ticked before midnight no longer count as "done today".
  return !!(x.done && x.due <= today && x.doneAt && dk(new Date(x.doneAt)) === dk(now));
}

/** `window.__todoStat`: done today / (done today + still open for today or earlier). */
export function todoStat(todos: readonly TodoItem[], now: Date): { done: number; total: number } {
  const t = getTodayKey(now);
  const pend = todos.filter((x) => !x.done && x.due <= t).length;
  const done = todos.filter((x) => doneToday(x, t, now)).length;
  return { done, total: done + pend };
}

/** `window.__todoSummary`: the open to-dos as lines for the AI (max 25). */
export function todoSummary(todos: readonly TodoItem[], now: Date): string {
  const t = getTodayKey(now);
  const o = todos
    .filter((x) => !x.done)
    .slice()
    .sort(todoOrder)
    .slice(0, 25);
  return o.length
    ? o
        .map(
          (x) =>
            '- [' +
            (x.due < t ? 'overdue' : x.due === t ? 'today' : x.when) +
            '] ' +
            x.text +
            (x.time ? ' at ' + x.time : ''),
        )
        .join('\n')
    : '(none)';
}

export { doneToday as isDoneToday };
