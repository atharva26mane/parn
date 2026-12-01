import { dayKey } from '../lib/day';
import { shiftKey } from '../lib/water';
import { cleanText, deleteRow, editRow, insertRow, restoreRow } from './dailyCore';
import { LIMITS } from './dailyLogs';
import { LogError } from './logs';
import type { Db, Todo, TodoDue } from './types';

export const TODO_DUES: readonly TodoDue[] = ['today', 'tomorrow', 'week'];

/** Sunday of the week (Monday start) that contains `key`. */
export function weekEndKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return shiftKey(key, dow === 0 ? 0 : 7 - dow);
}

export function dueDayKey(due: TodoDue, todayKey: string): string {
  if (due === 'today') return todayKey;
  if (due === 'tomorrow') return shiftKey(todayKey, 1);
  return weekEndKey(todayKey);
}

export async function addTodo(db: Db, userId: string, input: { title: string; due: TodoDue }, now: Date = new Date()): Promise<Todo> {
  if (!TODO_DUES.includes(input.due)) throw new LogError('invalidDue');
  const title = cleanText(input.title, LIMITS.todo) as string;
  const today = dayKey(now);
  return db.transaction((tx) =>
    insertRow<Todo>(tx, 'todos', userId, today, { title, due: input.due, due_day_key: dueDayKey(input.due, today), done: 0, done_at: null }, now),
  );
}

export function setTodoDone(db: Db, userId: string, id: string, done: boolean, now: Date = new Date()): Promise<Todo> {
  return editRow<Todo>(db, 'todos', userId, id, { done: done ? 1 : 0, done_at: done ? now.toISOString() : null }, now);
}

export function editTodo(db: Db, userId: string, id: string, c: { title?: string; due?: TodoDue }, now: Date = new Date()): Promise<Todo> {
  const changes: Record<string, string | number | null> = {};
  if (c.title !== undefined) changes.title = cleanText(c.title, LIMITS.todo);
  if (c.due !== undefined) {
    if (!TODO_DUES.includes(c.due)) throw new LogError('invalidDue');
    changes.due = c.due;
    changes.due_day_key = dueDayKey(c.due, dayKey(now));
  }
  return editRow<Todo>(db, 'todos', userId, id, changes, now);
}

export const deleteTodo = (db: Db, u: string, id: string, now?: Date) => deleteRow<Todo>(db, 'todos', u, id, now);
export const restoreTodo = (db: Db, u: string, id: string, now?: Date) => restoreRow<Todo>(db, 'todos', u, id, now);

export type TodoGroup = 'today' | 'tomorrow' | 'week';
export type TodoCarry = 'yesterday' | 'lastWeek' | 'earlier';
export type TodoItem = { todo: Todo; group: TodoGroup; carried: TodoCarry | null };
export type TodoOverview = { today: TodoItem[]; tomorrow: TodoItem[]; week: TodoItem[]; done: Todo[] };

/** Where an unfinished todo shows today. Overdue ones move to Today with a "from ..." label; the row itself is not rewritten. */
export function placeTodo(todo: Todo, todayKey: string): TodoItem {
  const due = todo.due_day_key;
  if (due < todayKey) {
    const carried: TodoCarry = todo.due === 'week' ? 'lastWeek' : due === shiftKey(todayKey, -1) ? 'yesterday' : 'earlier';
    return { todo, group: 'today', carried };
  }
  if (due === todayKey) return { todo, group: 'today', carried: null };
  return { todo, group: todo.due === 'tomorrow' ? 'tomorrow' : 'week', carried: null };
}

export async function listTodoOverview(db: Db, userId: string, todayKey: string): Promise<TodoOverview> {
  const open = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND done = 0 ORDER BY created_at ASC', [userId]);
  const doneRows = await db.all<Todo>(
    'SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND done = 1 AND done_at >= ? ORDER BY done_at DESC',
    [userId, new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()],
  );
  const out: TodoOverview = { today: [], tomorrow: [], week: [], done: doneRows };
  for (const t of open) {
    const item = placeTodo(t, todayKey);
    out[item.group].push(item);
  }
  return out;
}
