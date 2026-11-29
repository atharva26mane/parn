import { addLog, canEdit, deleteLog, editLog, listLogsForDay, LogError, restoreLog } from './logs';
import { listQueue, pendingCount } from './queue';
import { createTestDb } from './testDb';
import type { Db } from './types';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const NOW = new Date(2026, 10, 29, 12, 0);
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000);

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('add', () => {
  it('stores ml, enqueues one insert, and rejects bad input', async () => {
    const log = await addLog(db, U, { drinkType: 'chai', amountMl: 150 }, NOW);
    expect(log.amount_ml).toBe(150);
    expect(await pendingCount(db, U)).toBe(1);
    await expect(addLog(db, U, { drinkType: 'water', amountMl: 0 }, NOW)).rejects.toMatchObject({ code: 'invalidAmount' });
    await expect(addLog(db, U, { drinkType: 'water', amountMl: 1.5 }, NOW)).rejects.toBeInstanceOf(LogError);
    await expect(addLog(db, U, { drinkType: 'beer' as never, amountMl: 100 }, NOW)).rejects.toMatchObject({
      code: 'invalidDrink',
    });
    expect(await pendingCount(db, U)).toBe(1); // failed adds queue nothing
  });
});

describe('30-day edit rule', () => {
  it('allows edits at 29 days and blocks at 31 days', async () => {
    const recent = await addLog(db, U, { drinkType: 'water', amountMl: 200, loggedAt: daysAgo(29) }, NOW);
    const old = await addLog(db, U, { drinkType: 'water', amountMl: 200, loggedAt: daysAgo(31) }, NOW);
    expect(canEdit(recent, NOW)).toBe(true);
    expect(canEdit(old, NOW)).toBe(false);
    const edited = await editLog(db, U, recent.id, { amountMl: 300 }, NOW);
    expect(edited.amount_ml).toBe(300);
    await expect(editLog(db, U, old.id, { amountMl: 300 }, NOW)).rejects.toMatchObject({ code: 'tooOld' });
  });

  it('cannot move a log out of the window', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 200 }, NOW);
    await expect(editLog(db, U, log.id, { loggedAt: daysAgo(40) }, NOW)).rejects.toMatchObject({ code: 'tooOld' });
  });
});

describe('delete and restore', () => {
  it('soft deletes, hides from the day list, and restores', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: NOW }, NOW);
    const key = '2026-11-29';
    expect(await listLogsForDay(db, U, key)).toHaveLength(1);

    const later = new Date(NOW.getTime() + 2000);
    const deleted = await deleteLog(db, U, log.id, later);
    expect(deleted.deleted_at).not.toBeNull();
    expect(await listLogsForDay(db, U, key)).toHaveLength(0);
    // The row is still in the database (never hard deleted).
    expect((await db.all('SELECT id FROM water_logs')).length).toBe(1);

    const restored = await restoreLog(db, U, log.id, new Date(NOW.getTime() + 4000));
    expect(restored.deleted_at).toBeNull();
    expect(await listLogsForDay(db, U, key)).toHaveLength(1);
    await expect(restoreLog(db, U, log.id, NOW)).rejects.toMatchObject({ code: 'notDeleted' });
  });
});

describe('queue order and isolation', () => {
  it('keeps changes in the order they happened', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250 }, NOW);
    await editLog(db, U, log.id, { amountMl: 300 }, NOW);
    await deleteLog(db, U, log.id, NOW);
    await restoreLog(db, U, log.id, NOW);
    const ops = (await listQueue(db, U)).map((q) => q.operation);
    expect(ops).toEqual(['insert', 'update', 'delete', 'restore']);
  });

  it('never mixes two users on one phone', async () => {
    const log = await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: NOW }, NOW);
    await addLog(db, 'user-b', { drinkType: 'water', amountMl: 100, loggedAt: NOW }, NOW);
    expect(await listLogsForDay(db, 'user-b', '2026-11-29')).toHaveLength(1);
    expect(await pendingCount(db, 'user-b')).toBe(1);
    await expect(editLog(db, 'user-b', log.id, { amountMl: 1 }, NOW)).rejects.toMatchObject({ code: 'notFound' });
    await expect(deleteLog(db, 'user-b', log.id, NOW)).rejects.toMatchObject({ code: 'notFound' });
  });
});
