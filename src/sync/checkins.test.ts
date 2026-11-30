import { addLog } from '../db/logs';
import { finishCheckIn, getCheckIn, saveAnswer, skipCheckIn } from '../db/checkins';
import { listQueue, pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import type { Db, SyncTable } from '../db/types';
import { pull, pushPending, syncNow, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const DAY = '2026-11-29';
const NOW = new Date(2026, 10, 29, 9, 0);
const at = (s: number) => new Date(NOW.getTime() + s * 1000);

/** Same rules as the SQL: check_ins unique by (user_id, day_key); older updated_at never wins. */
class FakeRemote implements Remote {
  rows = new Map<string, Record<string, unknown>>();
  failNext = 0;
  private key(table: SyncTable, r: Record<string, unknown>) {
    return table === 'check_ins' ? `${table}:${String(r.user_id)}:${String(r.day_key)}` : `${table}:${String(table === 'profiles' ? r.user_id : r.id)}`;
  }
  async upsert(table: SyncTable, row: Record<string, unknown>) {
    if (this.failNext > 0) { this.failNext--; throw new Error('network down'); }
    const k = this.key(table, row);
    const old = this.rows.get(k);
    if (old && String(row.updated_at) < String(old.updated_at)) return;
    this.rows.set(k, { ...row });
  }
  async fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]> {
    return [...this.rows.entries()].filter(([k]) => k.startsWith(`${table}:`)).map(([, r]) => r)
      .filter((r) => r.user_id === userId && (!since || String(r.updated_at) >= since))
      .sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at))) as RemoteRow[];
  }
}

let db: Db;
let remote: FakeRemote;
beforeEach(async () => { db = await createTestDb(); remote = new FakeRemote(); });

describe('check-in sync', () => {
  it('offline: kept and counted; online: pushed, one row per day', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 7 }, at(0));
    await saveAnswer(db, U, DAY, { energy: 5 }, at(1));
    remote.failNext = 1;
    expect((await pushPending(db, remote, U)).ok).toBe(false);
    expect(await pendingCount(db, U)).toBe(2);
    expect((await pushPending(db, remote, U)).ok).toBe(true);
    expect(await pendingCount(db, U)).toBe(0);
    expect(remote.rows.size).toBe(1);
    expect(remote.rows.get(`check_ins:${U}:${DAY}`)).toMatchObject({ sleep_quality: 7, energy: 5 });
  });

  it('a second phone pulls the row; a repeated pull changes nothing', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 7, night_wakeups: 1, breakfast: 'yes', energy: 6 }, at(0));
    await finishCheckIn(db, U, DAY, at(1));
    await syncNow(db, remote, U);
    const other = await createTestDb();
    await pull(other, remote, U);
    await pull(other, remote, U);
    expect(await getCheckIn(other, U, DAY)).toMatchObject({ status: 'done', sleep_quality: 7, breakfast: 'yes' });
    expect((await other.all('SELECT * FROM check_ins')).length).toBe(1);
    expect(await pendingCount(other, U)).toBe(0);
  });

  it('last write wins by updated time, both ways', async () => {
    await skipCheckIn(db, U, DAY, at(0));
    await syncNow(db, remote, U);
    const other = await createTestDb();
    await pull(other, remote, U);
    await saveAnswer(other, U, DAY, { sleep_quality: 9 }, at(60));
    await finishCheckIn(other, U, DAY, at(61));
    await syncNow(other, remote, U);
    await syncNow(db, remote, U);
    expect(await getCheckIn(db, U, DAY)).toMatchObject({ status: 'done', sleep_quality: 9 });
    // an older remote row never overwrites newer local data
    await pull(other, { ...remote, fetchSince: async () => [{ user_id: U, day_key: DAY, status: 'skipped', created_at: at(0).toISOString(), updated_at: at(5).toISOString() }] } as unknown as Remote, U);
    expect((await getCheckIn(other, U, DAY))?.status).toBe('done');
  });
});

describe('water-log sync is unchanged', () => {
  it('queue payload and remote row keep their exact shape', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    const [item] = await listQueue(db, U);
    expect(item).toMatchObject({ table_name: 'water_logs', operation: 'insert', row_id: log.id });
    expect(Object.keys(JSON.parse(item.payload)).sort()).toEqual(['amount_ml', 'created_at', 'deleted_at', 'drink_type', 'id', 'logged_at', 'updated_at', 'user_id']);
    await syncNow(db, remote, U);
    expect([...remote.rows.keys()]).toEqual([`water_logs:${log.id}`]);
    const other = await createTestDb();
    await pull(other, remote, U);
    expect((await other.all('SELECT * FROM water_logs')).length).toBe(1);
  });
});
