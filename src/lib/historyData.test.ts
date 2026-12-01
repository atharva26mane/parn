import { addFood, addNote, addSupplement } from '../db/dailyLogs';
import { addLog } from '../db/logs';
import { createTestDb } from '../db/testDb';
import { addTodo } from '../db/todos';
import type { Db } from '../db/types';
import { dayHasContent, loadHistory } from './historyData';
import { loadHomeData } from './homeData';

jest.mock('./id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (d: number, h: number) => new Date(2026, 10, d, h, 0);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('History shows every category together, per day', () => {
  it('groups water, food, supplements, notes and to-dos by day and respects the filter', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 500, loggedAt: at(29, 9) }, at(29, 9));
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: at(28, 3) }, at(28, 3)); // 3 AM belongs to the 27th
    await addFood(db, U, { meal: 'lunch', text: 'dal', loggedAt: at(29, 13) }, at(29, 13));
    await addSupplement(db, U, { name: 'D3', loggedAt: at(29, 8) }, at(29, 8));
    await addNote(db, U, { text: 'ok', loggedAt: at(28, 20) }, at(28, 20));
    await addTodo(db, U, { title: 'x', due: 'today' }, at(29, 7));
    const h = await loadHistory(db, U, ['2026-11-29', '2026-11-28', '2026-11-27']);
    const [d29, d28, d27] = h.days;
    expect(d29.waterTotal).toBe(500);
    expect(d29.food).toHaveLength(1);
    expect(d29.supplements).toHaveLength(1);
    expect(d29.todos).toHaveLength(1);
    expect(d28.notes).toHaveLength(1);
    expect(d28.food).toHaveLength(0);
    expect(d27.waterTotal).toBe(250);
    expect(dayHasContent(d28, 'food')).toBe(false);
    expect(dayHasContent(d28, 'notes')).toBe(true);
    expect(dayHasContent(d29, 'all')).toBe(true);
  });
  it('can load one day far in the past (calendar jump) and an empty list', async () => {
    expect((await loadHistory(db, U, ['2025-01-05'])).days[0].waterTotal).toBe(0);
    expect((await loadHistory(db, U, [])).days).toEqual([]);
  });
});

describe('Home data', () => {
  it('lists today only, keeps the best streak, and shows the last 7 days', async () => {
    const today = '2026-11-29';
    await addFood(db, U, { meal: 'dinner', text: 'roti', loggedAt: at(29, 20) }, at(29, 20));
    await addFood(db, U, { meal: 'dinner', text: 'old', loggedAt: at(20, 20) }, at(20, 20));
    const home = await loadHomeData(db, U, today);
    expect(home.foods.map((f) => f.text)).toEqual(['roti']);
    expect(home.week).toHaveLength(7);
    expect(home.streak).toEqual({ current: 0, best: 0 });
  });
});
