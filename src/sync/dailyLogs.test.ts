import { addFood } from '../db/dailyLogs';
import { addLog } from '../db/logs';
import { getSetting, setSetting } from '../db/profile';
import { pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import { addTodo, deleteTodo } from '../db/todos';
import type { Db, SyncTable } from '../db/types';
import { pull, pushPending, syncNow, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const NOW = new Date(2026, 10, 29, 12, 0);

/** Server fake. `missing` tables behave like a table the migration has not created yet. */
class FakeRemote implements Remote {
  rows = new Map<string, Record<string, unknown>>();
  missing = new Set<string>();
  async upsert(table: SyncTable, row: Record<string, unknown>) {
    if (this.missing.has(table)) throw new Error(`Could not find the table 'public.${table}'`);
    const k = `${table}:${String(table === 'profiles' ? row.user_id : row.id)}`;
    const old = this.rows.get(k);
    if (old && String(row.updated_at) < String(old.updated_at)) return;
    this.rows.set(k, { ...row });
  }
  async fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]> {
    if (this.missing.has(table)) throw new Error(`Could not find the table 'public.${table}'`);
    return [...this.rows.entries()]
      .filter(([k]) => k.startsWith(`${table}:`))
      .map(([, r]) => r)
      .filter((r) => r.user_id === userId && (!since || String(r.updated_at) >= since)) as RemoteRow[];
  }
}

let db: Db;
let remote: FakeRemote;
beforeEach(async () => {
  db = await createTestDb();
  remote = new FakeRemote();
});

describe('new tables sync like water', () => {
  it('push then pull on a fresh phone restores food and todos, booleans included', async () => {
    await addFood(db, U, { meal: 'dinner', late: true, text: 'khichdi' }, NOW);
    const t = await addTodo(db, U, { title: 'call', due: 'today' }, NOW);
    expect((await syncNow(db, remote, U)).ok).toBe(true);
    expect(await pendingCount(db, U)).toBe(0);

    const fresh = await createTestDb();
    expect((await pull(fresh, remote, U)).ok).toBe(true);
    const food = await fresh.first<{ late: number; text: string; day_key: string }>('SELECT * FROM food_logs');
    expect(food).toMatchObject({ late: 1, text: 'khichdi', day_key: '2026-11-29' });
    expect(await fresh.first<{ title: string }>('SELECT title FROM todos WHERE id = ?', [t.id])).toMatchObject({ title: 'call' });
    expect(await fresh.first<{ use_count: number }>('SELECT use_count FROM presets')).toMatchObject({ use_count: 1 });
  });

  it('soft delete syncs and the deleted flag reaches another phone', async () => {
    const t = await addTodo(db, U, { title: 'x', due: 'today' }, NOW);
    await syncNow(db, remote, U);
    await deleteTodo(db, U, t.id, new Date(NOW.getTime() + 1000));
    await syncNow(db, remote, U);
    const other = await createTestDb();
    await pull(other, remote, U);
    expect((await other.first<{ deleted_at: string | null }>('SELECT deleted_at FROM todos'))?.deleted_at).not.toBeNull();
  });

  it('last write wins: an older remote row does not overwrite a newer local one', async () => {
    const t = await addTodo(db, U, { title: 'mine', due: 'today' }, NOW);
    await remote.upsert('todos', { id: t.id, user_id: U, day_key: '2026-11-29', title: 'old', due: 'today', due_day_key: '2026-11-29', done: false, done_at: null, created_at: NOW.toISOString(), updated_at: new Date(NOW.getTime() - 5000).toISOString(), deleted_at: null });
    await pull(db, remote, U);
    expect((await db.first<{ title: string }>('SELECT title FROM todos'))?.title).toBe('mine');
  });
});

describe('cursors', () => {
  it('each table has its own cursor: a phone that already restored water still pulls the new tables', async () => {
    // Server already holds food for this user (made on another phone).
    const other = await createTestDb();
    await addFood(other, U, { meal: 'lunch', text: 'dal' }, NOW);
    await syncNow(other, remote, U);

    // This phone finished its water restore long ago (old app version): only old cursors exist.
    for (const t of ['profiles', 'water_logs', 'check_ins']) await setSetting(db, `pull_cursor:${t}:${U}`, new Date(0).toISOString());
    expect(await getSetting(db, `pull_cursor:food_logs:${U}`)).toBeNull();

    expect((await syncNow(db, remote, U)).ok).toBe(true);
    expect((await db.first<{ text: string }>('SELECT text FROM food_logs'))?.text).toBe('dal');
    expect(await getSetting(db, `pull_cursor:food_logs:${U}`)).not.toBeNull();
  });
});

describe('migration 0003 not run yet', () => {
  it('water still syncs, nothing is reported, new-table changes wait in the queue', async () => {
    remote.missing = new Set(['food_logs', 'supplement_logs', 'notes', 'todos', 'presets']);
    await addFood(db, U, { meal: 'lunch', text: 'rice' }, NOW); // queues food_logs + presets
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    const res = await syncNow(db, remote, U);
    expect(res).toEqual({ ok: true });
    expect([...remote.rows.keys()].filter((k) => k.startsWith('water_logs:'))).toHaveLength(1);
    expect(await pendingCount(db, U)).toBe(2); // food + preset still waiting, not lost
    expect(await getSetting(db, `pull_cursor:food_logs:${U}`)).toBeNull();
  });

  it('a water change made after a failed daily push is not blocked by it', async () => {
    remote.missing = new Set(['food_logs', 'presets']);
    await addFood(db, U, { meal: 'lunch', text: 'rice' }, NOW);
    expect((await pushPending(db, remote, U)).ok).toBe(true);
    await addLog(db, U, { drinkType: 'water', amountMl: 150 }, NOW);
    expect((await pushPending(db, remote, U)).ok).toBe(true);
    expect([...remote.rows.keys()].some((k) => k.startsWith('water_logs:'))).toBe(true);
  });

  it('once the tables exist, the waiting changes go up on the next sync', async () => {
    remote.missing = new Set(['food_logs', 'presets']);
    await addFood(db, U, { meal: 'lunch', text: 'rice' }, NOW);
    await syncNow(db, remote, U);
    expect(await pendingCount(db, U)).toBe(2);
    remote.missing.clear();
    expect((await syncNow(db, remote, U)).ok).toBe(true);
    expect(await pendingCount(db, U)).toBe(0);
    expect([...remote.rows.keys()].some((k) => k.startsWith('food_logs:'))).toBe(true);
  });

  it('a real water failure is still reported (core tables are not quiet)', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    remote.missing = new Set(['water_logs']);
    expect((await syncNow(db, remote, U)).ok).toBe(false);
  });
});
