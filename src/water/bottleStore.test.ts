import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { addLog, listLogsForDay } from '../db/logs';
import { setSetting } from '../db/profile';
import { bottleState, bottleSteps } from '../logic/bottle';
import { addBodySignals } from '../db/dailyLogs';
import { bedAfter, canUndoBottle, finishBottle, loadBottle, planRate, saveBottleSize, startBottleNow, tickOpen, undoBottle } from './bottleStore';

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
    const last = (await finishBottle(db, U, { ml: 500, startMs: t(9), endMs: t(11), day: DAY, now }))!;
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

  it('counts water logged after the start toward the bottle, but not other drinks or earlier water', async () => {
    await startBottleNow(db, U, 750, t(9), 0);
    await addLog(db, U, { drinkType: 'water', amountMl: 200, loggedAt: new Date(t(8, 50)) }, new Date(t(8, 50)));
    await addLog(db, U, { drinkType: 'water', amountMl: 150, loggedAt: new Date(t(9, 10)) }, new Date(t(9, 10)));
    await addLog(db, U, { drinkType: 'chai', amountMl: 100, loggedAt: new Date(t(9, 12)) }, new Date(t(9, 12)));
    expect((await loadBottle(db, U, t(9, 15))).loggedMl).toBe(150);
  });

  it('closes the bottle once all of it is logged, so the regular plan comes back', async () => {
    await startBottleNow(db, U, 500, t(9), 0);
    await addLog(db, U, { drinkType: 'water', amountMl: 300, loggedAt: new Date(t(9, 10)) }, new Date(t(9, 10)));
    expect((await loadBottle(db, U, t(9, 15))).open).not.toBeNull();
    await addLog(db, U, { drinkType: 'water', amountMl: 200, loggedAt: new Date(t(9, 20)) }, new Date(t(9, 20)));
    expect((await loadBottle(db, U, t(9, 25))).open).toBeNull();
    expect((await loadBottle(db, U, t(9, 26))).open).toBeNull();
  });

  it('plans the rest again when behind, 20 minutes apart with no urine today, and keeps it', async () => {
    const open = await startBottleNow(db, U, 1000, t(9), 0);
    expect(open.gap).toBe(20);
    // Default bedtime 23:00: no steps after 21:00.
    expect(open.stop).toBe(t(21));
    const late = await loadBottle(db, U, t(10, 30));
    expect(late.open?.re).toEqual({ at: t(10, 30), to: open.by, base: 0, kept: 0, gap: 20 });
    expect((await loadBottle(db, U, t(10, 31))).open?.re?.at).toBe(t(10, 30));
  });

  it('uses 15 minutes between catch-up steps after a dark urine colour', async () => {
    await startBottleNow(db, U, 1000, t(9), 0);
    await addBodySignals(db, U, { urine: 3 }, new Date(t(10, 10)));
    const late = await loadBottle(db, U, t(10, 30));
    expect(late.open?.re?.gap).toBe(15);
  });

  it('stops the steps 2 hours before bedtime from the profile', async () => {
    const open = await startBottleNow(db, U, 1000, t(19, 30), 0);
    const late = await loadBottle(db, U, t(20, 30));
    const s = bottleState(late.open!, t(20, 30), 0);
    expect(open.stop).toBe(t(21));
    expect(s.steps.every((x) => x.at <= t(21))).toBe(true);
    expect(s.stopsEarly).toBe(true);
  });

  it('keeps an old saved bottle that was ticked before logging counted', async () => {
    const old = { start: t(9), size: 600, by: t(11), byAuto: true, done: 2 };
    await setSetting(db, `bottle_open:${U}`, JSON.stringify(old));
    const got = await loadBottle(db, U, t(9, 30));
    expect(got.open).toEqual(old);
    expect(bottleSteps(got.open!, got.loggedMl).filter((s) => s.done)).toHaveLength(2);
  });

  it('finishing with nothing missing only closes the bottle', async () => {
    await startBottleNow(db, U, 500, t(9), 0);
    expect(await finishBottle(db, U, { ml: 0, startMs: t(9), endMs: t(10), day: DAY, now: new Date(t(10)) })).toBeNull();
    expect(await listLogsForDay(db, U, DAY)).toHaveLength(0);
    expect((await loadBottle(db, U, t(10))).open).toBeNull();
  });

  it('finds the next bedtime, after midnight too', () => {
    expect(bedAfter('23:00', t(9))).toBe(t(23));
    expect(bedAfter('00:30', t(22))).toBe(new Date(2026, 11, 13, 0, 30).getTime());
    expect(bedAfter('08:00', t(9))).toBe(new Date(2026, 11, 13, 8).getTime());
  });
});
