import { addLog } from '../db/logs';
import { addFood } from '../db/dailyLogs';
import { listQueue } from '../db/queue';
import { saveHabit, toggleHabit } from '../db/track';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { addFeel, saveSleepRecord } from '../db/wellbeing';
import { backupDue, backupSize, backupText, buildBackup, importBackup, readBackup, rowCount, toPrune, weeklyName, BackupReadError } from './backup';

jest.mock('../lib/id', () => { let n = 0; return { newId: () => `id-${++n}` }; });

const now = new Date(2026, 11, 14, 10, 0);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

const fill = async (d: Db) => {
  await addLog(d, 'u1', { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 11, 14, 9) }, now);
  await addFood(d, 'u1', { meal: 'breakfast', late: true, text: 'poha', loggedAt: new Date(2026, 11, 14, 9, 30) }, now);
  const h = await saveHabit(d, 'u1', { name: 'Walk', icon: 'walk', days: [] }, now);
  await toggleHabit(d, 'u1', h, '2026-12-14', now);
  return h;
};

const problem = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof BackupReadError ? e.problem : 'thrown';
  }
  return null;
};

describe('backup file', () => {
  it('holds this person\'s live rows and reads back', async () => {
    await fill(db);
    await addLog(db, 'u2', { drinkType: 'water', amountMl: 100 }, now);
    const file = await buildBackup(db, 'u1', now);
    expect(file.tables.water_logs).toHaveLength(1);
    expect(file.tables.food_logs).toHaveLength(1);
    expect(file.tables.habit_ticks).toHaveLength(1);
    expect(file.tables.presets).toHaveLength(1); // the meal is remembered as a quick pick
    expect(rowCount(file)).toBe(5);
    expect(readBackup(backupText(file), 'u1')).toEqual(file);
  });

  it('refuses broken files, other apps, newer versions and other accounts', () => {
    expect(problem(() => readBackup('not json', 'u1'))).toBe('bad');
    expect(problem(() => readBackup('[1,2]', 'u1'))).toBe('bad');
    expect(problem(() => readBackup(JSON.stringify({ version: 1, data: {} }), 'u1'))).toBe('otherApp');
    expect(problem(() => readBackup(JSON.stringify({ app: 'parn', version: 2, userId: 'u1', tables: {} }), 'u1'))).toBe('newer');
    expect(problem(() => readBackup(JSON.stringify({ app: 'parn', version: 1, userId: 'u2', tables: {} }), 'u1'))).toBe('otherAccount');
  });

  it('adds only what is missing, keeps what is here and queues the new rows for the account', async () => {
    await fill(db);
    const text = backupText(await buildBackup(db, 'u1', now));
    const fresh = await createTestDb();
    const file = readBackup(text, 'u1');
    expect(await importBackup(fresh, 'u1', file, now)).toEqual({ added: 5, kept: 0 });
    const queue = await listQueue(fresh, 'u1');
    expect(queue.map((q) => q.table_name).sort()).toEqual(['food_logs', 'habit_ticks', 'habits', 'presets', 'water_logs']);
    const food = JSON.parse(queue.find((q) => q.table_name === 'food_logs')!.payload);
    expect(food.late).toBe(true);
    // A second import changes nothing.
    expect(await importBackup(fresh, 'u1', file, now)).toEqual({ added: 0, kept: 5 });
    expect(await listQueue(fresh, 'u1')).toHaveLength(5);
  });

  it('never brings back a row deleted on this phone', async () => {
    await fill(db);
    const file = await buildBackup(db, 'u1', now);
    const id = file.tables.water_logs![0].id as string;
    await db.run('UPDATE water_logs SET deleted_at = ? WHERE id = ?', [now.toISOString(), id]);
    const r = await importBackup(db, 'u1', file, now);
    expect(r.added).toBe(0);
    expect((await db.first<{ deleted_at: string | null }>('SELECT deleted_at FROM water_logs WHERE id = ?', [id]))?.deleted_at).not.toBeNull();
  });

  it('skips a second tick for the same habit and day, unknown columns and rows without an id', async () => {
    const h = await fill(db);
    const file = readBackup(JSON.stringify({
      app: 'parn', version: 1, userId: 'u1', tables: {
        habit_ticks: [{ id: 'other-tick', habit_id: h, day_key: '2026-12-14', created_at: now.toISOString(), updated_at: now.toISOString() }],
        notes: [{ id: 'n1', day_key: '2026-12-14', text: 'hi', logged_at: now.toISOString(), created_at: now.toISOString(), updated_at: now.toISOString(), surprise: 'x' }, { text: 'no id' }],
      },
    }), 'u1');
    expect(await importBackup(db, 'u1', file, now)).toEqual({ added: 1, kept: 2 });
    expect(await db.first('SELECT text FROM notes WHERE id = ?', ['n1'])).toEqual({ text: 'hi' });
  });

  it('sends sleep and feel rows in the server shape', async () => {
    await saveSleepRecord(db, 'u1', { dayKey: '2026-12-14', bed: '23:00', wake: '07:00', minutes: 480, quality: 4, skipped: false, src: 'manual' } as never, now);
    await addFeel(db, 'u1', { energy: 3 } as never, now, now);
    const file = await buildBackup(db, 'u1', now);
    const fresh = await createTestDb();
    await importBackup(fresh, 'u1', file, now);
    const q = await listQueue(fresh, 'u1');
    expect(JSON.parse(q.find((x) => x.table_name === 'sleep_logs')!.payload).skipped).toBe(false);
    expect(JSON.parse(q.find((x) => x.table_name === 'feel_logs')!.payload).answers).toEqual({ energy: 3 });
  });
});

describe('weekly backups', () => {
  const b = (day: string) => ({ name: weeklyName(day) });
  it('is due with none, or when the newest is a week old, and never with nothing logged', () => {
    expect(backupDue([], '2026-12-14', true)).toBe(true);
    expect(backupDue([], '2026-12-14', false)).toBe(false);
    expect(backupDue([b('2026-12-08')], '2026-12-14', true)).toBe(false);
    expect(backupDue([b('2026-12-07'), { name: 'other.json' }], '2026-12-14', true)).toBe(true);
  });
  it('keeps the newest 4', () => {
    expect(toPrune([b('2026-11-16'), b('2026-12-14'), b('2026-11-23'), b('2026-12-07'), b('2026-11-30'), b('2026-11-09')])).toEqual([weeklyName('2026-11-16'), weeklyName('2026-11-09')]);
  });
  it('writes sizes simply', () => {
    expect(backupSize(undefined)).toBe('');
    expect(backupSize(900)).toBe('900 B');
    expect(backupSize(12_800)).toBe('13 KB');
    expect(backupSize(2_500_000)).toBe('2.4 MB');
  });
});
