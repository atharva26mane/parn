import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { listLogsForDay } from '../db/logs';
import { canUndoBottle, finishBottle, loadBottle, planRate, saveBottleSize, startBottleNow, tickOpen, undoBottle } from './bottleStore';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const U = 'user-a';
const DAY = '2026-12-12';
const t = (h: number, m = 0) => new Date(2026, 11, 12, h, m).getTime();
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('bottle store', () => {
  it('saves a size from 100 to 5000 ml only', async () => {
    expect(await saveBottleSize(db, U, 50, null)).toBe(0);
    expect(await saveBottleSize(db, U, 750, null)).toBe(750);
    expect((await loadBottle(db, U, t(9))).size).toBe(750);
  });

  it('starts, ticks and closes after 8 hours', async () => {
    await saveBottleSize(db, U, 500, null);
    const open = await startBottleNow(db, U, 500, t(9), 0);
    expect((await loadBottle(db, U, t(9, 5))).open).toEqual(open);
    const ticked = await tickOpen(db, U, open, t(9, 1));
    expect(ticked.done).toBe(1);
    expect((await loadBottle(db, U, t(17, 30))).open).toBeNull();
  });

  it('logs a finished bottle in parts and undoes it', async () => {
    const now = new Date(t(11));
    const last = await finishBottle(db, U, { ml: 500, startMs: t(9), endMs: t(11), day: DAY, now });
    expect(last.parts).toBe(5);
    const logs = await listLogsForDay(db, U, DAY);
    expect(logs.reduce((s, l) => s + l.amount_ml, 0)).toBe(500);
    expect((await loadBottle(db, U, t(11))).open).toBeNull();
    expect(canUndoBottle(last, DAY, t(11, 10))).toBe(true);
    expect(canUndoBottle(last, DAY, t(11, 20))).toBe(false);
    await undoBottle(db, U, last);
    expect(await listLogsForDay(db, U, DAY)).toHaveLength(0);
    expect((await loadBottle(db, U, t(11))).last).toBeNull();
  });

  it('reads the plan pace', () => {
    expect(planRate(2500, 1000, new Date(t(21)), t(11))).toBeCloseTo(2.5);
    expect(planRate(2500, 2600, new Date(t(21)), t(11))).toBe(0);
    expect(planRate(2500, 1000, null, t(11))).toBe(0);
  });
});
