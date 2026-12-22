// The To-do sheet's saves (Daily Log Next features/todos/model.ts and lib/todos/todos.ts): the list it shows, adding with
// "When" and an alert time, every-day to-dos, the move chips and Delete. Every change writes locally first and is queued
// for sync, like every other log; the rules themselves are in todayTodos.ts.
import { addTodo, editTodo, setEntryDeleted } from '../db/dailyLogs';
import { newId } from '../lib/id';
import { dayKey } from '../lib/day';
import type { Db, Todo } from '../db/types';
import { DONE_KEEP_MS, dailyPlan, dueOf, splitDaily, type SheetWhen } from './todayTodos';

/** Open to-dos, and the ones done in the last 14 days. */
export function listSheetTodos(db: Db, userId: string, now: Date = new Date()): Promise<Todo[]> {
  const since = new Date(now.getTime() - DONE_KEEP_MS).toISOString();
  return db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND (done = 0 OR done_at >= ?) ORDER BY due_day_key, created_at', [userId, since]);
}

// One run at a time: Home and the sheet can both ask on the same moment.
let chain: Promise<unknown> = Promise.resolve();

/** Makes today's copy of each every-day to-do and takes yesterday's undone copies away. True when something changed. */
export function ensureDailyTodos(db: Db, userId: string, today: string, now: Date = new Date()): Promise<boolean> {
  const run = chain.then(async () => {
    const rows = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND daily_id IS NOT NULL', [userId]);
    const plan = dailyPlan(rows, userId, today);
    for (const a of plan.add) {
      // Another phone's copy may have arrived meanwhile with the same id: then there is nothing to add.
      await addTodo(db, userId, { title: a.title, due: 'today', id: a.id, time: a.time, dailyId: a.dailyId }, now).catch(() => undefined);
    }
    for (const id of plan.drop) await setEntryDeleted(db, userId, 'todos', id, true, now);
    return plan.add.length > 0 || plan.drop.length > 0;
  });
  chain = run.catch(() => undefined);
  return run;
}

export type AddResult = { todo: Todo | null; when: SheetWhen };

/** The add form. "Every day" (or "daily" in the words) starts an every-day to-do; the same words twice add nothing. */
export async function addSheetTodo(db: Db, userId: string, input: { text: string; when: SheetWhen; time: string | null }, now: Date = new Date()): Promise<AddResult> {
  const { text, when } = splitDaily(input.text, input.when);
  if (!text) return { todo: null, when };
  if (when === 'daily') {
    const same = await db.first<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND daily_id IS NOT NULL AND lower(title) = lower(?) LIMIT 1', [userId, text]);
    if (same) return { todo: null, when };
  }
  const todo = await addTodo(db, userId, { title: text, due: dueOf(when), time: input.time, dailyId: when === 'daily' ? newId() : null }, now);
  return { todo, when };
}

/** Every copy of an every-day to-do stops being one, so it does not come back. */
async function stopDaily(db: Db, userId: string, dailyId: string, now: Date): Promise<void> {
  const rows = await db.all<Todo>('SELECT id FROM todos WHERE user_id = ? AND deleted_at IS NULL AND daily_id = ?', [userId, dailyId]);
  for (const r of rows) await editTodo(db, userId, r.id, { dailyId: null }, now);
}

/** A move chip on an open row. Says which note to show: now every day, or no longer repeating. */
export async function moveSheetTodo(db: Db, userId: string, row: Todo, to: SheetWhen, now: Date = new Date()): Promise<'daily' | 'stopped' | null> {
  if (to === 'daily') {
    await editTodo(db, userId, row.id, { due: 'today', dailyId: row.daily_id || newId() }, now);
    return 'daily';
  }
  let note: 'stopped' | null = null;
  if (row.daily_id) {
    await stopDaily(db, userId, row.daily_id, now);
    note = 'stopped';
  }
  await editTodo(db, userId, row.id, { due: to }, now);
  return note;
}

/** Delete on an open row. An every-day to-do stops coming back too. Undo puts the row back. */
export async function deleteSheetTodo(db: Db, userId: string, row: Todo, now: Date = new Date()): Promise<{ daily: boolean }> {
  if (row.daily_id) {
    const others = await db.all<Todo>('SELECT id FROM todos WHERE user_id = ? AND deleted_at IS NULL AND daily_id = ? AND id != ?', [userId, row.daily_id, row.id]);
    for (const r of others) await editTodo(db, userId, r.id, { dailyId: null }, now);
  }
  await setEntryDeleted(db, userId, 'todos', row.id, true, now);
  return { daily: !!row.daily_id };
}

/** Today's 4 AM day key, for callers that only hold a Date. */
export const todayOf = (now: Date) => dayKey(now);
