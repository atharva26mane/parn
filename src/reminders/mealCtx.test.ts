import { addFood, deleteEntry } from '../db/dailyLogs';
import { saveProfile } from '../db/profile';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { loadMealCtx, readMealTimes, saveMealTimes } from './mealCtx';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('meal reminder context', () => {
  it('reads usual times from the profile and logged meals by calendar day, without deleted food', async () => {
    await saveProfile(db, U, { dinner_time: '21:00' }, at(5, 8));
    await addFood(db, U, { meal: 'lunch', text: 'Dal rice', loggedAt: at(5, 13, 40) }, at(5, 13, 40));
    const gone = await addFood(db, U, { meal: 'breakfast', text: 'Poha', loggedAt: at(5, 8, 10) }, at(5, 8, 10));
    await deleteEntry(db, U, 'food_logs', gone.id, at(5, 8, 11));
    const { ctx } = await loadMealCtx(db, U, at(5, 14));
    expect(ctx.usual).toEqual({ breakfast: '08:30', lunch: '13:15', dinner: '21:00' });
    expect(ctx.logged('2026-12-05')).toEqual({ lunch: at(5, 13, 40) });
    expect(ctx.logged('2026-12-06')).toEqual({});
  });

  it('counts a past planned time as fired and keeps it when the plan is saved again', async () => {
    const now = at(5, 14);
    await saveMealTimes(db, U, {}, { 'r:2026-12-05': at(5, 13, 35).toISOString(), 'r:2026-12-06': at(6, 13, 35).toISOString() }, at(5, 9));
    const { ctx, times } = await loadMealCtx(db, U, now);
    expect(ctx.fired('r', '2026-12-05')).toBe(true);
    expect(ctx.fired('r', '2026-12-06')).toBe(false);
    // A new plan for today does not undo the fire that already happened.
    await saveMealTimes(db, U, times, { 'r:2026-12-05': at(5, 15).toISOString(), 'r:2026-12-07': at(7, 13, 35).toISOString() }, now);
    const saved = await readMealTimes(db, U);
    expect(saved['r:2026-12-05']).toBe(at(5, 13, 35).toISOString());
    expect(saved['r:2026-12-07']).toBe(at(7, 13, 35).toISOString());
    // Older days are dropped.
    await saveMealTimes(db, U, saved, {}, at(7, 9));
    expect(Object.keys(await readMealTimes(db, U))).toEqual([]);
  });
});
