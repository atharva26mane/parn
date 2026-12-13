import { addTodo } from '../db/dailyLogs';
import { createTestDb } from '../db/testDb';
import type { Db, Todo } from '../db/types';
import { handleTodoDone, handleTodoSnooze, planTodoAlerts, todoAt, type TodoActionDeps, type TodoAlertData } from './todoAlerts';

jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const row = (over: Partial<Todo>): Todo => ({ id: 't', user_id: 'u', day_key: '2026-12-13', title: 'Pay rent', due: 'today', due_day_key: '2026-12-13', done: 0, done_at: null, time: '18:00', created_at: '', updated_at: '', deleted_at: null, ...over });

describe('to-do alert times', () => {
  it('uses the due day at the time, and a time before 4 AM is the next calendar day', () => {
    expect(todoAt('2026-12-13', '18:30')).toEqual(new Date(2026, 11, 13, 18, 30));
    expect(todoAt('2026-12-13', '01:15')).toEqual(new Date(2026, 11, 14, 1, 15));
    expect(todoAt('2026-12-13', '24:00')).toBeNull();
    expect(todoAt('bad', '10:00')).toBeNull();
  });

  it('plans open to-dos with a time still ahead, within about a week, soonest first', () => {
    const now = new Date(2026, 11, 13, 12, 0);
    const plan = planTodoAlerts([
      row({ id: 'a', time: '18:00' }),
      row({ id: 'b', time: '09:00' }), // already past
      row({ id: 'c', time: '15:00' }),
      row({ id: 'd', done: 1 }),
      row({ id: 'e', deleted_at: 'x' }),
      row({ id: 'f', time: null }),
      row({ id: 'g', due_day_key: '2026-12-30' }), // too far ahead for now
    ], now);
    expect(plan.map((p) => p.id)).toEqual(['todo:c', 'todo:a']);
    expect(plan[0]).toMatchObject({ todoId: 'c', title: 'Pay rent', at: new Date(2026, 11, 13, 15, 0) });
  });
});

describe('to-do alert buttons', () => {
  const now = new Date(2026, 11, 13, 18, 0);
  async function setup(): Promise<{ db: Db; deps: TodoActionDeps; scheduled: { id: string; at: Date }[]; dismissed: string[]; id: string }> {
    const db = await createTestDb();
    const t = await addTodo(db, 'u', { title: 'Pay rent', due: 'today' }, now);
    const scheduled: { id: string; at: Date }[] = [];
    const dismissed: string[] = [];
    return { db, id: t.id, scheduled, dismissed, deps: { db, now: () => now, schedule: async (id, at) => { scheduled.push({ id, at }); }, dismiss: async (id) => { dismissed.push(id); } } };
  }
  const data = (todoId: string): TodoAlertData => ({ kind: 'todo', userId: 'u', todoId, title: 'Pay rent', lang: 'en' });

  it('Done ticks the to-do once, even when pressed twice at the same moment', async () => {
    const s = await setup();
    const results = await Promise.all([handleTodoDone(data(s.id), 'n1', s.deps), handleTodoDone(data(s.id), 'n1', s.deps)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await s.db.first<Todo>('SELECT * FROM todos WHERE id = ?', [s.id]))?.done).toBe(1);
    expect(s.dismissed).toEqual(['n1', 'n1']);
    expect(await handleTodoDone(data(s.id), 'n2', s.deps)).toBe(false);
  });

  it('Done on a to-do that was deleted does nothing', async () => {
    const s = await setup();
    await s.db.run("UPDATE todos SET deleted_at = 'x' WHERE id = ?", [s.id]);
    expect(await handleTodoDone(data(s.id), 'n1', s.deps)).toBe(false);
  });

  it('Snooze brings the alert back in 10 minutes while the to-do is open, and not after it is done', async () => {
    const s = await setup();
    expect(await handleTodoSnooze(data(s.id), 'n1', s.deps)).toBe(true);
    expect(s.scheduled).toEqual([{ id: `todosnooze:${s.id}`, at: new Date(now.getTime() + 10 * 60_000) }]);
    await handleTodoDone(data(s.id), 'n2', s.deps);
    expect(await handleTodoSnooze(data(s.id), 'n3', s.deps)).toBe(false);
    expect(s.scheduled).toHaveLength(1);
  });
});
