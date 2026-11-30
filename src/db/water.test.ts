import { addLog, deleteLog, editLog, listLogsForDay } from './logs';
import { listQueue } from './queue';
import { dayTotal, dayTotalsBetween, getDailyGoal, getWaterUnits, recentTotalMl, saveWaterUnits } from './water';
import { createTestDb } from './testDb';
import type { Db } from './types';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `w-${++n}` };
});

const U = 'user-a';
const NOW = new Date(2026, 10, 30, 12, 0);

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('day totals with the 4 AM rule', () => {
  it('counts 03:30 on Nov 30 toward Nov 29, and 04:00 toward Nov 30', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 10, 30, 3, 30) }, NOW);
    await addLog(db, U, { drinkType: 'water', amountMl: 300, loggedAt: new Date(2026, 10, 30, 4, 0) }, NOW);
    await addLog(db, U, { drinkType: 'water', amountMl: 100, loggedAt: new Date(2026, 10, 29, 23, 59) }, NOW);

    expect(await dayTotal(db, U, '2026-11-29')).toBe(350);
    expect(await dayTotal(db, U, '2026-11-30')).toBe(300);
    const range = await dayTotalsBetween(db, U, '2026-11-28', '2026-11-30');
    expect(range).toEqual({ '2026-11-29': 350, '2026-11-30': 300 });
  });

  it('ignores soft-deleted logs in totals', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 10, 30, 9, 0) }, NOW);
    expect(await dayTotal(db, U, '2026-11-30')).toBe(250);
    await deleteLog(db, U, log.id, NOW);
    expect(await dayTotal(db, U, '2026-11-30')).toBe(0);
  });

  it('keeps other users totals separate', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 10, 30, 9, 0) }, NOW);
    expect(await dayTotal(db, 'user-b', '2026-11-30')).toBe(0);
  });
});

describe('undo and soft delete sync', () => {
  it('a deleted log stays in the table, is flagged, and queues a delete for sync', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: NOW }, NOW);
    await deleteLog(db, U, log.id, NOW);

    const rows = await db.all<{ deleted_at: string | null }>('SELECT deleted_at FROM water_logs WHERE id = ?', [log.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0].deleted_at).not.toBeNull();
    const ops = (await listQueue(db, U)).map((q) => q.operation);
    expect(ops).toEqual(['insert', 'delete']);
    expect(await listLogsForDay(db, U, '2026-11-30')).toHaveLength(0);
  });
});

describe('editing and the 30-day limit', () => {
  it('an edit to the amount is totalled and queued as an update', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: NOW }, NOW);
    await editLog(db, U, log.id, { amountMl: 500 }, NOW);
    expect(await dayTotal(db, U, '2026-11-30')).toBe(500);
    expect((await listQueue(db, U)).map((q) => q.operation)).toEqual(['insert', 'update']);
  });
});

describe('recent total for the slow-down line', () => {
  it('sums only the last hour', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 500, loggedAt: new Date(NOW.getTime() - 30 * 60 * 1000) }, NOW);
    await addLog(db, U, { drinkType: 'water', amountMl: 400, loggedAt: new Date(NOW.getTime() - 90 * 60 * 1000) }, NOW);
    expect(await recentTotalMl(db, U, NOW, 60 * 60 * 1000)).toBe(500);
  });
});

describe('settings helpers', () => {
  it('saves and reads unit sizes, and uses the default goal when no profile exists', async () => {
    expect(await getWaterUnits(db, U)).toEqual({ glass: 250, cup: 200, katori: 150 });
    await saveWaterUnits(db, U, { glass: 300, cup: 200, katori: 150 });
    expect((await getWaterUnits(db, U)).glass).toBe(300);
    expect(await getDailyGoal(db, U)).toBe(2500);
  });
});
