// Plans (Daily Log Next lib/plans): big goals in small steps. The rules are Daily Log Next's (src/dln/plans); this
// file keeps them in the phone table `plans` (schema 18), synced with the server's plans (migration 0012). A step can
// become a to-do, and a ticked to-do counts its step as done.
import { newId } from '../lib/id';
import { dayKey } from '../lib/day';
import { planDiff, type PlanItem, type PlanTodo, type Step, type TodoAddFn } from '../dln/plans/plans';
import { addTodo } from './dailyLogs';
import { enqueue } from './queue';
import type { Db, TodoDue } from './types';

export const PLAN_MAX = 12;

export type PlanRow = { id: string; user_id: string; title: string; why: string; how: string; due: string | null; steps: string; done_at: string | null; created_at: string; updated_at: string; deleted_at: string | null };

function stepsOf(raw: string): Step[] {
  try {
    const a = JSON.parse(raw) as unknown;
    return Array.isArray(a) ? (a.filter((s) => s && typeof (s as Step).text === 'string') as Step[]) : [];
  } catch {
    return [];
  }
}

export function planFromRow(r: PlanRow): PlanItem {
  return { id: r.id, title: r.title, why: r.why ?? '', how: r.how ?? '', due: r.due ? r.due.slice(0, 10) : '', steps: stepsOf(r.steps), created: new Date(r.created_at).getTime(), doneAt: r.done_at ? new Date(r.done_at).getTime() : 0 };
}

/** Newest first, as Daily Log Next lists them. */
export async function listPlans(db: Db, userId: string): Promise<PlanItem[]> {
  const rows = await db.all<PlanRow>('SELECT * FROM plans WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, rowid DESC', [userId]);
  return rows.map(planFromRow);
}

/** The to-dos plans read: id and done. */
export async function planTodos(db: Db, userId: string): Promise<PlanTodo[]> {
  const rows = await db.all<{ id: string; done: number }>('SELECT id, done FROM todos WHERE user_id = ? AND deleted_at IS NULL', [userId]);
  return rows.map((r) => ({ id: r.id, done: !!r.done }));
}

/** Saves the plans as given (new ones are added, changed ones updated, missing ones deleted), like Daily Log Next's list. */
export async function savePlans(db: Db, userId: string, plans: readonly PlanItem[], now: Date = new Date()): Promise<void> {
  const stamp = now.toISOString();
  await db.transaction(async (tx) => {
    const old = await tx.all<PlanRow>('SELECT * FROM plans WHERE user_id = ? AND deleted_at IS NULL', [userId]);
    const byId = new Map(old.map((r) => [r.id, r]));
    const keep = plans.slice(0, PLAN_MAX);
    for (const p of keep) {
      const prev = byId.get(p.id);
      const row: PlanRow = {
        id: p.id,
        user_id: userId,
        title: p.title,
        why: p.why || '',
        how: p.how || '',
        due: p.due || null,
        steps: JSON.stringify(p.steps.map((s) => ({ id: s.id, text: s.text, due: s.due || '', done: !!s.done, ...(s.todoId ? { todoId: s.todoId } : {}) }))),
        done_at: p.doneAt ? new Date(p.doneAt).toISOString() : null,
        created_at: prev?.created_at ?? new Date(p.created || now.getTime()).toISOString(),
        updated_at: stamp,
        deleted_at: null,
      };
      if (prev && prev.title === row.title && prev.why === row.why && prev.how === row.how && (prev.due ?? null) === row.due && prev.steps === row.steps && (prev.done_at ?? null) === row.done_at) {
        byId.delete(p.id);
        continue;
      }
      if (prev) {
        await tx.run('UPDATE plans SET title = ?, why = ?, how = ?, due = ?, steps = ?, done_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [row.title, row.why, row.how, row.due, row.steps, row.done_at, stamp, row.id, userId]);
        await enqueue(tx, userId, 'update', 'plans', row.id, row, now);
        byId.delete(p.id);
      } else {
        await tx.run('INSERT INTO plans (id, user_id, title, why, how, due, steps, done_at, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [row.id, userId, row.title, row.why, row.how, row.due, row.steps, row.done_at, row.created_at, stamp, null]);
        await enqueue(tx, userId, 'insert', 'plans', row.id, row, now);
      }
    }
    for (const gone of byId.values()) {
      const row = { ...gone, deleted_at: stamp, updated_at: stamp };
      await tx.run('UPDATE plans SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [stamp, stamp, gone.id, userId]);
      await enqueue(tx, userId, 'delete', 'plans', gone.id, row, now);
    }
  });
}

/** The to-do choice for a step's due day: today, tomorrow, this week, 2 weeks or this month. */
export function dueChoice(today: string, due: string): TodoDue {
  const n = planDiff(today, due);
  if (n <= 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n <= 7) return 'week';
  if (n <= 14) return '2weeks';
  return 'month';
}

/**
 * Daily Log Next's `todoAdd` for plans, collected first and saved after: plan logic calls it while it works, and Parn
 * writes the to-dos once the plan is ready (see `flushTodos`). Ids are made here so the steps can link to them.
 */
export function todoCollector(now: Date): { add: TodoAddFn; pending: { id: string; title: string; due: TodoDue }[] } {
  const pending: { id: string; title: string; due: TodoDue }[] = [];
  const today = dayKey(now);
  const add: TodoAddFn = (text, _when, _time, due) => {
    const title = text.trim();
    if (!title) return null;
    const item = { id: newId(), title, due: dueChoice(today, due || today) };
    pending.push(item);
    return { id: item.id };
  };
  return { add, pending };
}

export async function flushTodos(db: Db, userId: string, pending: { id: string; title: string; due: TodoDue }[], now: Date = new Date()): Promise<void> {
  for (const p of pending) await addTodo(db, userId, { title: p.title, due: p.due, id: p.id }, now);
}
