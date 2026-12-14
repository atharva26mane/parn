import { addLog, deleteLog, editLog, listLogsForDay } from '../db/logs';
import { addReminder, editReminder, listReminders } from '../db/dailyLogs';
import { getProfile, saveProfile } from '../db/profile';
import { pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import type { Db, SyncTable } from '../db/types';
import { getSyncStatus, pull, pushPending, reminderToServer, restoreIfNeeded, syncNow, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const NOW = new Date(2026, 10, 29, 12, 0);
const at = (s: number) => new Date(NOW.getTime() + s * 1000);

/** In-memory server with the same rules as the SQL migration: upsert by key, older updated_at never wins. */
class FakeRemote implements Remote {
  rows = new Map<string, Record<string, unknown>>();
  calls: string[] = [];
  failNext = 0;

  private key(table: SyncTable, row: Record<string, unknown>) {
    return `${table}:${String(table === 'profiles' ? row.user_id : row.id)}`;
  }
  async upsert(table: SyncTable, row: Record<string, unknown>) {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('network down');
    }
    const k = this.key(table, row);
    const old = this.rows.get(k);
    this.calls.push(`${k}@${String(row.updated_at)}`);
    if (old && String(row.updated_at) < String(old.updated_at)) return;
    this.rows.set(k, { ...row });
  }
  async fetchSince(table: SyncTable, userId: string, since: string | null): Promise<RemoteRow[]> {
    return [...this.rows.entries()]
      .filter(([k]) => k.startsWith(`${table}:`))
      .map(([, r]) => r)
      .filter((r) => r.user_id === userId && (!since || String(r.updated_at) >= since))
      .sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at))) as RemoteRow[];
  }
}

let db: Db;
let remote: FakeRemote;
beforeEach(async () => {
  db = await createTestDb();
  remote = new FakeRemote();
});

describe('push', () => {
  it('keeps the normal start sync order: queued writes push before the pull', async () => {
    const order: string[] = [];
    const ordered: Remote = {
      upsert: async () => { order.push('push'); },
      fetchSince: async () => { order.push('pull'); return []; },
    };
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    expect((await syncNow(db, ordered, U)).ok).toBe(true);
    expect(order[0]).toBe('push');
    expect(order).toContain('pull');
  });

  it('offline: waiting count stays, nothing is lost; online: it drains to 0', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    remote.failNext = 1;
    const res = await pushPending(db, remote, U);
    expect(res.ok).toBe(false);
    expect(await pendingCount(db, U)).toBe(1);
    expect((await db.first<{ attempts: number }>('SELECT attempts FROM sync_queue'))?.attempts).toBe(1);

    expect((await pushPending(db, remote, U)).ok).toBe(true);
    expect(await pendingCount(db, U)).toBe(0);
    expect(remote.rows.size).toBe(1);
  });

  it('pushes in order and stops at the first failure', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250 }, at(0));
    await editLog(db, U, log.id, { amountMl: 300 }, at(1));
    await deleteLog(db, U, log.id, at(2));
    await pushPending(db, remote, U);
    expect(remote.calls.map((c) => c.split('@')[1])).toEqual([at(0), at(1), at(2)].map((d) => d.toISOString()));

    remote = new FakeRemote();
    await addLog(db, U, { drinkType: 'water', amountMl: 100 }, at(10));
    await addLog(db, U, { drinkType: 'water', amountMl: 100 }, at(11));
    remote.failNext = 1;
    await pushPending(db, remote, U);
    expect(await pendingCount(db, U)).toBe(2); // second item did not overtake the first
  });

  it('is repeat-safe: pushing the same change twice leaves one correct row', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    const payload = (await db.first<{ payload: string }>('SELECT payload FROM sync_queue'))?.payload as string;
    await pushPending(db, remote, U);
    await remote.upsert('water_logs', JSON.parse(payload)); // same push again (e.g. app killed before queue delete)
    expect(remote.rows.size).toBe(1);
    expect(remote.rows.get(`water_logs:${log.id}`)?.amount_ml).toBe(250);
  });

  it('app killed mid-sync: the item is still queued and the next sync finishes it', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    // Server accepted, but the phone died before the queue row was deleted.
    const item = await db.first<{ payload: string }>('SELECT payload FROM sync_queue');
    await remote.upsert('water_logs', JSON.parse(item?.payload as string));
    expect(await pendingCount(db, U)).toBe(1);
    await pushPending(db, remote, U);
    expect(await pendingCount(db, U)).toBe(0);
    expect(remote.rows.size).toBe(1);
  });
});

describe('pull and restore', () => {
  it('restores a new phone from the server before any screen', async () => {
    await addLog(db, U, { drinkType: 'chai', amountMl: 150, loggedAt: NOW }, NOW);
    await saveProfile(db, U, { name: 'Asha', daily_goal_ml: 3000 }, NOW);
    await syncNow(db, remote, U);

    const phone2 = await createTestDb();
    expect((await restoreIfNeeded(phone2, remote, U)).ok).toBe(true);
    expect(await listLogsForDay(phone2, U, '2026-11-29')).toHaveLength(1);
    expect((await getProfile(phone2, U))?.daily_goal_ml).toBe(3000);
    expect(await pendingCount(phone2, U)).toBe(0); // pulled rows are not re-queued
    expect((await getSyncStatus(phone2, U)).lastSyncAt).not.toBeNull();
  });

  it('restore reports failure instead of pretending, and retries later', async () => {
    const bad: Remote = {
      upsert: remote.upsert.bind(remote),
      fetchSince: async () => {
        throw new Error('offline');
      },
    };
    expect((await restoreIfNeeded(db, bad, U)).ok).toBe(false);
    expect((await restoreIfNeeded(db, remote, U)).ok).toBe(true);
  });

  it('last change wins by updated_at', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250 }, at(0));
    await syncNow(db, remote, U);
    // Server copy is older than a newer local edit -> local stays.
    await editLog(db, U, log.id, { amountMl: 400 }, at(100));
    const stale = { ...(remote.rows.get(`water_logs:${log.id}`) as Record<string, unknown>), amount_ml: 111, updated_at: at(50).toISOString() };
    remote.rows.set(`water_logs:${log.id}`, stale);
    await pull(db, remote, U);
    expect((await db.first<{ amount_ml: number }>('SELECT amount_ml FROM water_logs'))?.amount_ml).toBe(400);
    // A newer server copy overwrites an older local row.
    remote.rows.set(`water_logs:${log.id}`, { ...stale, amount_ml: 500, updated_at: at(200).toISOString() });
    await pull(db, remote, U);
    expect((await db.first<{ amount_ml: number }>('SELECT amount_ml FROM water_logs'))?.amount_ml).toBe(500);
  });

  it('carries meal-linked reminders and usual meal times to a new phone', async () => {
    await saveProfile(db, U, { name: 'Asha', lunch_time: '12:45' }, NOW);
    await addReminder(db, U, { title: 'Pill', time: '', repeat: 'daily', link: { meal: 'lunch', side: 'after', gap: 30 } }, NOW);
    await syncNow(db, remote, U);
    const phone2 = await createTestDb();
    expect((await restoreIfNeeded(phone2, remote, U)).ok).toBe(true);
    expect((await getProfile(phone2, U))?.lunch_time).toBe('12:45');
    expect(await listReminders(phone2, U)).toEqual([expect.objectContaining({ title: 'Pill', time: '13:15', meal: 'lunch', meal_side: 'after', meal_gap_min: 30 })]);
  });

  it('carries a reminder\'s week days and switch to a new phone, as a real boolean on the server', async () => {
    const r = await addReminder(db, U, { title: 'Stretch', time: '18:30', repeat: 'daily', days: [5, 1, 3] }, NOW);
    await editReminder(db, U, r.id, { on: false }, NOW);
    await syncNow(db, remote, U);
    const up = remote.rows.get(`reminders:${r.id}`);
    expect(up).toEqual(expect.objectContaining({ days: [1, 3, 5], enabled: false }));
    expect(up).not.toHaveProperty('is_on');
    const phone2 = await createTestDb();
    expect((await restoreIfNeeded(phone2, remote, U)).ok).toBe(true);
    expect(await listReminders(phone2, U)).toEqual([expect.objectContaining({ title: 'Stretch', days: '1,3,5', is_on: 0 })]);
  });

  it('sends a change queued by an earlier build (days text, is_on) in the server shape', () => {
    expect(reminderToServer({ id: 'a', days: '1,3', is_on: 0 })).toEqual({ id: 'a', days: [1, 3], enabled: false });
    expect(reminderToServer({ id: 'b', days: null, is_on: 1 })).toEqual({ id: 'b', days: [], enabled: true });
    expect(reminderToServer({ id: 'c', title: 'x' })).toEqual({ id: 'c', title: 'x' });
  });

  it('a plain reminder goes up with no days or switch, so the server defaults (every day, on) apply', async () => {
    const r = await addReminder(db, U, { title: 'Walk', time: '07:00', repeat: 'daily' }, NOW);
    await syncNow(db, remote, U);
    const up = remote.rows.get(`reminders:${r.id}`) as Record<string, unknown>;
    expect(up).not.toHaveProperty('days');
    expect(up).not.toHaveProperty('is_on');
    expect(up).not.toHaveProperty('enabled');
  });

  it('turns an edited every-day reminder into an empty day list on the server', async () => {
    const r = await addReminder(db, U, { title: 'Walk', time: '07:00', repeat: 'daily' }, NOW);
    await editReminder(db, U, r.id, { title: 'Long walk' }, NOW);
    await syncNow(db, remote, U);
    expect(remote.rows.get(`reminders:${r.id}`)).toEqual(expect.objectContaining({ title: 'Long walk', days: [], enabled: true }));
  });

  it('a server reminder with an empty day list and enabled comes down as every day and on', async () => {
    remote.rows.set('reminders:srv', { id: 'srv', user_id: U, title: 'Read', time: '21:30', repeat: 'daily', once_day_key: null, days: [], enabled: true, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), deleted_at: null });
    remote.rows.set('reminders:wk', { id: 'wk', user_id: U, title: 'Gym', time: '18:00', repeat: 'daily', once_day_key: null, days: [6, 0], enabled: false, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), deleted_at: null });
    expect((await pull(db, remote, U)).ok).toBe(true);
    const got = await listReminders(db, U);
    expect(got.find((x) => x.id === 'srv')).toEqual(expect.objectContaining({ days: null, is_on: 1 }));
    expect(got.find((x) => x.id === 'wk')).toEqual(expect.objectContaining({ days: '0,6', is_on: 0 }));
  });

  it('a server reminder with no switch value comes down switched on', async () => {
    remote.rows.set('reminders:old', { id: 'old', user_id: U, title: 'Vitamins', time: '09:00', repeat: 'daily', once_day_key: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), deleted_at: null });
    expect((await pull(db, remote, U)).ok).toBe(true);
    expect(await listReminders(db, U)).toEqual([expect.objectContaining({ id: 'old', days: null, is_on: 1 })]);
  });

  it('accepts server timestamps in +00:00 form', async () => {
    remote.rows.set('water_logs:s1', {
      id: 's1',
      user_id: U,
      drink_type: 'water',
      amount_ml: 200,
      logged_at: '2026-11-29T06:30:00+00:00',
      created_at: '2026-11-29T06:30:00+00:00',
      updated_at: '2026-11-29T06:30:00+00:00',
      deleted_at: null,
    });
    expect((await pull(db, remote, U)).ok).toBe(true);
    expect((await db.first<{ logged_at: string }>('SELECT logged_at FROM water_logs'))?.logged_at).toBe('2026-11-29T06:30:00.000Z');
  });

  it('two users on one phone never see each other after sign-out/sign-in', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: NOW }, NOW);
    await syncNow(db, remote, U);
    await restoreIfNeeded(db, remote, 'user-b');
    expect(await listLogsForDay(db, 'user-b', '2026-11-29')).toHaveLength(0);
    expect(await pendingCount(db, 'user-b')).toBe(0);
  });
});

describe('status', () => {
  it('exposes pending count and last sync time', async () => {
    expect(await getSyncStatus(db, U)).toEqual({ pending: 0, lastSyncAt: null });
    await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    expect((await getSyncStatus(db, U)).pending).toBe(1);
    await syncNow(db, remote, U);
    const s = await getSyncStatus(db, U);
    expect(s.pending).toBe(0);
    expect(s.lastSyncAt).not.toBeNull();
  });
});
