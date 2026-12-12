import { addFood, addTodo, deleteEntry, listFoodForDay, listPresets, listTodosForToday, setTodoDone } from '../db/dailyLogs';
import { pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import type { Db, SyncTable } from '../db/types';
import { pull, syncNow, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
});

const U = 'user-a';
const T0 = new Date(2026, 10, 10, 9, 0);
const at = (s: number) => new Date(T0.getTime() + s * 1000);

class FakeRemote implements Remote {
  rows = new Map<string, Record<string, unknown>>();
  async upsert(table: SyncTable, row: Record<string, unknown>) {
    const k = `${table}:${String(row.id)}`;
    const old = this.rows.get(k);
    if (old && String(row.updated_at) < String(old.updated_at)) return;
    this.rows.set(k, { ...row });
  }
  async fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]> {
    return [...this.rows.entries()].filter(([k]) => k.startsWith(`${table}:`)).map(([, r]) => r)
      .filter((r) => r.user_id === userId && (!since || String(r.updated_at) >= since)) as RemoteRow[];
  }
}

describe('daily log sync', () => {
  it('pushes new logs, soft deletes and ticks, and restores them on a fresh phone', async () => {
    const a = await createTestDb();
    const remote = new FakeRemote();
    const food = await addFood(a, U, { meal: 'lunch', late: true, text: 'Dal' }, at(0));
    const gone = await addFood(a, U, { meal: 'snack', text: 'Chips' }, at(1));
    const todo = await addTodo(a, U, { title: 'Pay bill', due: 'today' }, at(2));
    await deleteEntry(a, U, 'food_logs', gone.id, at(3));
    await setTodoDone(a, U, todo.id, true, at(4));
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(await pendingCount(a, U)).toBe(0);
    expect(remote.rows.get(`food_logs:${food.id}`)).toMatchObject({ late: true });
    expect(remote.rows.get(`todos:${todo.id}`)).toMatchObject({ done: true });

    const b: Db = await createTestDb();
    expect((await pull(b, remote, U)).ok).toBe(true);
    const foods = await listFoodForDay(b, U, food.day_key);
    expect(foods.map((f) => [f.text, f.late])).toEqual([['Dal', 1]]);
    expect((await listTodosForToday(b, U, todo.day_key))).toHaveLength(1);
    expect((await listPresets(b, U, 'food')).map((p) => p.text).sort()).toEqual(['Chips', 'Dal']);
    expect(await pendingCount(b, U)).toBe(0);
  });

  it('carries a to-do time and daily repeat to a fresh phone', async () => {
    const a = await createTestDb();
    const remote = new FakeRemote();
    const todo = await addTodo(a, U, { title: 'Stretch', due: 'today' }, at(0));
    await a.run("UPDATE todos SET time = '18:30', daily_id = 'daily-1' WHERE id = ?", [todo.id]);
    await setTodoDone(a, U, todo.id, true, at(1));
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(remote.rows.get(`todos:${todo.id}`)).toMatchObject({ time: '18:30', daily_id: 'daily-1', done: true });

    const b = await createTestDb();
    expect((await pull(b, remote, U)).ok).toBe(true);
    expect(await b.first('SELECT time, daily_id, done FROM todos WHERE id = ?', [todo.id])).toEqual({ time: '18:30', daily_id: 'daily-1', done: 1 });
  });
});
