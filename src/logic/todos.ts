import { bucket, dueFor, type DueWhen } from './todoDue';
import { dayDiff } from './dates';

/** A to-do in the list. `daily` holds the id of the daily pattern it was made from. */
export type Todo = {
  id: string;
  text: string;
  when: DueWhen;
  due: string;
  time: string;
  done: boolean;
  doneAt?: number;
  created: number;
  daily?: string;
};

/** A to-do that comes back each day. */
export type DailyPattern = { id: string; text: string; time: string };

export type TodoState = { items: Todo[]; daily: DailyPattern[] };

// Daily Log allows 140; Parn's server table allows 120, so Parn uses 120.
export const TODO_MAX_LEN = 120;
export const DONE_KEEP_MS = 14 * 864e5;
export const SWIPE_PX = 88;

/** "every day", "daily", "roz" and similar words that turn a to-do into a daily one. */
export const DAILY_RE =
  /\s*[,.(-]?\s*\b(every ?day|daily|each day|roz|every morning|every night|every evening)\b\s*[).]?\s*/i;

function cleanTime(time: string | undefined): string {
  const t = (time ?? '').trim();
  return /^\d{1,2}:\d{2}$/.test(t) ? t.padStart(5, '0') : '';
}

/** Takes undone daily copies from earlier days out and adds today's copy for each daily pattern. */
export function ensureDaily(
  state: TodoState,
  today: string,
  newId: () => string,
  now: number,
): { state: TodoState; changed: boolean } {
  let changed = false;
  const items = state.items.filter((t) => {
    const stale = !!t.daily && !t.done && t.due < today;
    if (stale) changed = true;
    return !stale;
  });
  const added: Todo[] = [];
  for (const d of state.daily) {
    if (items.some((x) => x.daily === d.id && x.due === today)) continue;
    added.push({
      id: newId(),
      text: d.text,
      when: 'today',
      due: today,
      time: d.time || '',
      done: false,
      created: now,
      daily: d.id,
    });
    changed = true;
  }
  return { state: { items: [...added.reverse(), ...items], daily: state.daily }, changed };
}

export type AddTodo = { text: string; when?: DueWhen; time?: string; due?: string };

/**
 * Adds a to-do. Returns the new to-do (or the existing daily one with the same words).
 * Returns null for empty text.
 */
export function addTodo(
  state: TodoState,
  input: AddTodo,
  today: string,
  newId: () => string,
  now: number,
): { state: TodoState; todo: Todo | null } {
  let text = (input.text ?? '').trim();
  if (!text) return { state, todo: null };
  let when: DueWhen = input.when ?? 'today';
  if ((when === 'today' || when === 'daily') && DAILY_RE.test(text)) {
    const clean = text.replace(DAILY_RE, ' ').replace(/\s{2,}/g, ' ').trim();
    if (clean.length >= 2) {
      text = clean;
      when = 'daily';
    }
  }
  const time = cleanTime(input.time);
  if (when === 'daily') {
    const words = text.slice(0, TODO_MAX_LEN);
    const same = (s: string) => s.toLowerCase() === words.toLowerCase();
    if (state.daily.some((d) => same(d.text))) {
      const ex = state.items.find((x) => x.daily && same(x.text) && x.due === today) ?? null;
      return { state, todo: ex };
    }
    const pattern: DailyPattern = { id: 'd' + newId(), text: words, time };
    const next = ensureDaily({ items: state.items, daily: [...state.daily, pattern] }, today, newId, now).state;
    return { state: next, todo: next.items.find((x) => x.daily === pattern.id) ?? null };
  }
  let due: string;
  if (input.due && /^\d{4}-\d{2}-\d{2}$/.test(input.due)) {
    due = input.due;
    const n = dayDiff(today, due);
    when = n <= 0 ? 'today' : n === 1 ? 'tomorrow' : n <= 7 ? 'week' : n <= 14 ? '2weeks' : 'month';
  } else {
    due = dueFor(when, today);
  }
  const todo: Todo = { id: newId(), text: text.slice(0, TODO_MAX_LEN), when, due, time, done: false, created: now };
  return { state: { items: [todo, ...state.items], daily: state.daily }, todo };
}

/** Sort order: due day, then time (no time goes last), then when it was made. */
export function compareTodos(a: Todo, b: Todo): number {
  if (a.due !== b.due) return a.due < b.due ? -1 : 1;
  const at = a.time || '99';
  const bt = b.time || '99';
  if (at !== bt) return at < bt ? -1 : 1;
  return a.created - b.created;
}

/** Drops to-dos that were done more than 14 days ago. */
export function pruneDone(items: Todo[], now: number): Todo[] {
  const cut = now - DONE_KEEP_MS;
  return items.filter((t) => !(t.done && t.doneAt && t.doneAt < cut));
}

export function setDone(items: Todo[], id: string, done: boolean, now: number): Todo[] {
  return items.map((t) => (t.id === id ? { ...t, done, doneAt: done ? now : undefined } : t));
}

/** Removes a to-do and gives back what is needed to put it back in the same place. */
export function removeTodo(items: Todo[], id: string): { items: Todo[]; undo: (() => Todo[]) | null } {
  const i = items.findIndex((t) => t.id === id);
  if (i < 0) return { items, undo: null };
  const gone = items[i];
  const rest = items.filter((t) => t.id !== id);
  return {
    items: rest,
    undo: () => {
      const copy = rest.slice();
      copy.splice(Math.min(i, copy.length), 0, gone);
      return copy;
    },
  };
}

/** Deleting a daily copy also stops the pattern, so it does not come back tomorrow. */
export function removeDaily(state: TodoState, todoId: string): TodoState {
  const t = state.items.find((x) => x.id === todoId);
  if (!t?.daily) return { ...state, items: state.items.filter((x) => x.id !== todoId) };
  return {
    items: state.items.filter((x) => x.daily !== t.daily),
    daily: state.daily.filter((d) => d.id !== t.daily),
  };
}

export type SwipeAction = 'edit' | 'delete' | null;

/** Swipe right to edit, left to delete, once the row has moved 88 px. */
export function swipeAction(dx: number): SwipeAction {
  if (dx >= SWIPE_PX) return 'edit';
  if (dx <= -SWIPE_PX) return 'delete';
  return null;
}

export type TodoGroup = { bucket: ReturnType<typeof bucket>; items: Todo[] };

/** Undone to-dos in list groups (overdue ones sit in today), sorted inside each group. */
export function groupTodos(items: Todo[], today: string): TodoGroup[] {
  const order: TodoGroup['bucket'][] = ['today', 'tomorrow', 'week', '2weeks', 'month'];
  const map = new Map<TodoGroup['bucket'], Todo[]>();
  for (const t of items) {
    if (t.done) continue;
    const b = bucket(t.due, today);
    map.set(b, [...(map.get(b) ?? []), t]);
  }
  return order.filter((b) => map.has(b)).map((b) => ({ bucket: b, items: (map.get(b) ?? []).sort(compareTodos) }));
}

export function isLate(t: Todo, today: string): boolean {
  return !t.done && t.due < today;
}
