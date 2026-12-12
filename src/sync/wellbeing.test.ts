import { addBodySignals, DailyLogError, listBodySignalsForDay } from '../db/dailyLogs';
import { getSetting } from '../db/profile';
import { listQueue, pendingCount } from '../db/queue';
import { createTestDb } from '../db/testDb';
import type { Db, SyncTable } from '../db/types';
import { addFeel, backfillWellbeingSync, getSleepRecord, listFeelSince, listPlanSignalsSince, removeWellbeing, restoreWellbeing, saveSleepRecord, updateSleepRecord } from '../db/wellbeing';
import { pull, syncNow, type Remote, type RemoteRow } from './engine';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` };
});

const U = 'user-a';
const T0 = new Date(2026, 11, 12, 9, 0);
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
  of(table: SyncTable) {
    return [...this.rows.entries()].filter(([k]) => k.startsWith(`${table}:`)).map(([, r]) => r);
  }
}

let a: Db;
beforeEach(async () => { a = await createTestDb(); });

describe('body signals', () => {
  it('accepts the old three and the five Daily Log signals, with urine colour up to 3', async () => {
    const rows = await addBodySignals(a, U, { energy: 2, headache: 1, stomach: 0, thirst: 2, lips: 1, urine: 3, sweat: 2, tired: 1 }, at(0));
    expect(rows.map((r) => r.signal)).toEqual(['energy', 'headache', 'stomach', 'thirst', 'lips', 'urine', 'sweat', 'tired']);
    expect(await pendingCount(a, U)).toBe(8);
  });

  it('refuses unknown names and levels the server would refuse', async () => {
    await expect(addBodySignals(a, U, { thirst: 3 }, at(0))).rejects.toThrow(DailyLogError);
    await expect(addBodySignals(a, U, { urine: 4 }, at(0))).rejects.toThrow(DailyLogError);
    await expect(addBodySignals(a, U, { mood: 1 } as never, at(0))).rejects.toThrow(DailyLogError);
  });
});

describe('How I feel copies its water signals into body signals', () => {
  it('saves them in the same step and queues each one', async () => {
    const f = await addFeel(a, U, { thirst: 2, urine: 6, headache: 2, weak: 1, stress: 2, note: 'Long day' }, at(0), at(0));
    const rows = await listBodySignalsForDay(a, U, f.dayKey);
    expect(rows.map((r) => [r.signal, r.level])).toEqual([['urine', 3], ['thirst', 2], ['headache', 1], ['tired', 1]]);
    const queue = await listQueue(a, U);
    expect(queue.map((q) => q.table_name)).toEqual(['feel_logs', 'body_signals', 'body_signals', 'body_signals', 'body_signals']);
    expect(JSON.parse(queue[0].payload)).toMatchObject({ id: f.id, answers: { thirst: 2, urine: 6, note: 'Long day' } });
    expect(JSON.parse(queue[1].payload)).toMatchObject({ signal: 'urine', level: 3, logged_at: at(0).toISOString() });
  });

  it('copies nothing for answers the water plan does not use', async () => {
    await addFeel(a, U, { stress: 2, mood: 3 }, at(0), at(0));
    expect((await listQueue(a, U)).map((q) => q.table_name)).toEqual(['feel_logs']);
  });

  it('removes and brings back the copies with the answer (undo and delete)', async () => {
    const f = await addFeel(a, U, { thirst: 1, lips: 1 }, at(0), at(0));
    await removeWellbeing(a, U, 'feel_logs', f.id, at(5));
    expect(await listBodySignalsForDay(a, U, f.dayKey)).toEqual([]);
    expect(await listPlanSignalsSince(a, U, at(-60))).toEqual([]);
    await restoreWellbeing(a, U, 'feel_logs', f.id, at(6));
    expect((await listBodySignalsForDay(a, U, f.dayKey)).map((r) => r.signal)).toEqual(['thirst', 'lips']);
    const ops = (await listQueue(a, U)).map((q) => `${q.table_name} ${q.operation}`);
    expect(ops).toEqual([
      'feel_logs insert', 'body_signals insert', 'body_signals insert',
      'feel_logs delete', 'body_signals delete', 'body_signals delete',
      'feel_logs restore', 'body_signals restore', 'body_signals restore',
    ]);
  });

  it('leaves other body signals alone when an answer is removed', async () => {
    const f = await addFeel(a, U, { thirst: 1 }, at(0), at(0));
    await addBodySignals(a, U, { energy: 1, thirst: 2 }, at(1));
    await removeWellbeing(a, U, 'feel_logs', f.id, at(5));
    expect((await listBodySignalsForDay(a, U, f.dayKey)).map((r) => [r.signal, r.level])).toEqual([['energy', 1], ['thirst', 2]]);
  });

  it('gives the plan synced signals, headache as yes or no', async () => {
    await addBodySignals(a, U, { headache: 2, sweat: 1, energy: 2 }, at(0));
    expect(await listPlanSignalsSince(a, U, at(-60))).toEqual([
      { kind: 'headache', level: 1, at: at(0) },
      { kind: 'sweat', level: 1, at: at(0) },
    ]);
    expect(await listPlanSignalsSince(a, U, at(1))).toEqual([]);
  });
});

describe('sleep record sync', () => {
  it('queues saves, edits, deletes and undo, with skipped as a real boolean', async () => {
    const r = await saveSleepRecord(a, U, { dayKey: '2026-12-12', bed: '23:30', wake: '07:00', quality: 4, src: 'welcome' }, at(0));
    await updateSleepRecord(a, U, r.id, { bed: '23:00', wake: '07:00', quality: 5 }, at(1));
    await removeWellbeing(a, U, 'sleep_logs', r.id, at(2));
    await restoreWellbeing(a, U, 'sleep_logs', r.id, at(3));
    const queue = await listQueue(a, U);
    expect(queue.map((q) => [q.table_name, q.operation])).toEqual([['sleep_logs', 'insert'], ['sleep_logs', 'update'], ['sleep_logs', 'delete'], ['sleep_logs', 'restore']]);
    expect(JSON.parse(queue[1].payload)).toMatchObject({ id: r.id, user_id: U, minutes: 480, quality: 5, skipped: false, src: 'welcome' });
    expect(JSON.parse(queue[2].payload).deleted_at).toBe(at(2).toISOString());
    expect(JSON.parse(queue[3].payload).deleted_at).toBeNull();
  });

  it('reaches a fresh phone, skips included', async () => {
    const remote = new FakeRemote();
    await saveSleepRecord(a, U, { dayKey: '2026-12-11', bed: '23:00', wake: '06:30', quality: 3, src: 'add' }, at(0));
    await saveSleepRecord(a, U, { dayKey: '2026-12-12', skipped: true, src: 'welcome' }, at(1));
    await addFeel(a, U, { thirst: 2 }, at(2), at(2));
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(remote.of('sleep_logs').map((r) => r.skipped)).toEqual([false, true]);

    const b = await createTestDb();
    expect((await pull(b, remote, U)).ok).toBe(true);
    expect(await getSleepRecord(b, U, '2026-12-11')).toMatchObject({ bed: '23:00', wake: '06:30', hours: 7.5, quality: 3, skipped: false, src: 'add' });
    expect(await getSleepRecord(b, U, '2026-12-12')).toMatchObject({ skipped: true, hours: null });
    expect(await listPlanSignalsSince(b, U, at(-60))).toEqual([{ kind: 'thirst', level: 2, at: at(2) }]);
    expect(await pendingCount(b, U)).toBe(0);
  });
});

describe('How I feel sync', () => {
  it('reaches a fresh phone with its answers, and deletes follow', async () => {
    const remote = new FakeRemote();
    const keep = await addFeel(a, U, { thirst: 1, mood: 4, note: 'Hot day' }, at(0), at(0));
    const gone = await addFeel(a, U, { sweat: 2 }, at(1), at(1));
    await removeWellbeing(a, U, 'feel_logs', gone.id, at(2));
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(remote.rows.get(`feel_logs:${keep.id}`)).toMatchObject({ answers: { thirst: 1, mood: 4, note: 'Hot day' } });

    const b = await createTestDb();
    expect((await pull(b, remote, U)).ok).toBe(true);
    const feel = await listFeelSince(b, U, at(-60));
    expect(feel).toEqual([{ id: keep.id, dayKey: keep.dayKey, answers: { thirst: 1, mood: 4, note: 'Hot day' }, at: at(0) }]);
    expect(await listPlanSignalsSince(b, U, at(-60))).toEqual([{ kind: 'thirst', level: 1, at: at(0) }]);
  });

  it('sends older answers even after sleep records were already sent', async () => {
    await a.run("INSERT INTO settings (key, value) VALUES (?, 'done')", [`wellbeing_sync_backfill:${U}`]);
    await a.run("INSERT INTO feel_logs (id, user_id, day_key, answers, logged_at, created_at, updated_at, deleted_at) VALUES ('f9', ?, '2026-12-10', '{\"thirst\":2}', ?, ?, ?, NULL)", [U, at(1).toISOString(), at(1).toISOString(), at(1).toISOString()]);
    await backfillWellbeingSync(a, U, at(10));
    expect((await listQueue(a, U)).map((q) => [q.table_name, q.row_id])).toEqual([['feel_logs', 'f9']]);
  });
});

describe('records saved before sync', () => {
  async function oldRows(db: Db) {
    await db.run("INSERT INTO sleep_logs (id, user_id, day_key, bed, wake, minutes, quality, skipped, src, created_at, updated_at, deleted_at) VALUES ('s1', ?, '2026-12-10', '23:00', '07:00', 480, 4, 0, 'welcome', ?, ?, NULL)", [U, at(0).toISOString(), at(0).toISOString()]);
    await db.run("INSERT INTO feel_logs (id, user_id, day_key, answers, logged_at, created_at, updated_at, deleted_at) VALUES ('f1', ?, '2026-12-10', ?, ?, ?, ?, NULL)", [U, JSON.stringify({ lips: 1, mood: 2 }), at(1).toISOString(), at(1).toISOString(), at(1).toISOString()]);
  }

  it('are queued once, and the next sync sends them', async () => {
    await oldRows(a);
    await backfillWellbeingSync(a, U, at(10));
    await backfillWellbeingSync(a, U, at(11));
    expect((await listQueue(a, U)).map((q) => q.table_name)).toEqual(['feel_logs', 'sleep_logs', 'body_signals']);
    expect(JSON.parse((await listQueue(a, U))[0].payload).answers).toEqual({ lips: 1, mood: 2 });
    expect(await getSetting(a, `wellbeing_sync_backfill:${U}`)).toBe(at(10).toISOString());
    expect(await getSetting(a, `feel_sync_backfill:${U}`)).toBe(at(10).toISOString());
  });

  it('go up with the first sync', async () => {
    await oldRows(a);
    const remote = new FakeRemote();
    expect((await syncNow(a, remote, U)).ok).toBe(true);
    expect(remote.of('sleep_logs')).toHaveLength(1);
    expect(remote.of('feel_logs')).toHaveLength(1);
    expect(remote.of('body_signals').map((r) => r.signal)).toEqual(['lips']);
  });
});
