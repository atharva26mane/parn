import { addFood, addReminder, addTodo, editReminder, editTodo, listFoodForDay, moveEntry } from './dailyLogs';
import { listQueue } from './queue';
import { createTestDb } from './testDb';
import type { Db } from './types';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('changes the chat can make', () => {
  it('moves an entry to another time and day', async () => {
    const f = await addFood(db, U, { meal: 'breakfast', text: 'poha', loggedAt: at(10, 8) }, at(10, 9));
    await moveEntry(db, U, 'food_logs', f.id, at(9, 21), at(10, 9));
    expect(await listFoodForDay(db, U, '2026-11-10')).toHaveLength(0);
    expect((await listFoodForDay(db, U, '2026-11-09'))[0].logged_at).toBe(at(9, 21).toISOString());
    expect((await listQueue(db, U)).at(-1)).toMatchObject({ operation: 'update', table_name: 'food_logs' });
  });

  it('will not move an entry into the future', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'dal' }, at(10, 13));
    await expect(moveEntry(db, U, 'food_logs', f.id, at(10, 18), at(10, 13))).rejects.toMatchObject({ code: 'invalid' });
  });

  it('changes a to-do and its due day', async () => {
    const t = await addTodo(db, U, { title: 'buy milk', due: 'today' }, at(10, 9));
    const next = await editTodo(db, U, t.id, { title: 'buy curd', due: 'tomorrow' }, at(10, 9));
    expect(next).toMatchObject({ title: 'buy curd', due: 'tomorrow', due_day_key: '2026-11-11' });
  });

  it('changes a reminder and works out the day of a one-time one again', async () => {
    const r = await addReminder(db, U, { title: 'Vitamins', time: '21:00', repeat: 'daily' }, at(10, 9));
    expect(await editReminder(db, U, r.id, { time: '08:00', repeat: 'once' }, at(10, 9))).toMatchObject({ time: '08:00', repeat: 'once', once_day_key: '2026-11-11' });
    expect(await editReminder(db, U, r.id, { repeat: 'daily' }, at(10, 9))).toMatchObject({ repeat: 'daily', once_day_key: null });
    await expect(editReminder(db, U, r.id, { time: '25:00' }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe("a reminder's alert style", () => {
  it('starts empty (follows Settings), can be set and cleared, and changing only the style keeps a one-time day', async () => {
    const r = await addReminder(db, U, { title: 'Call', time: '08:00', repeat: 'once' }, at(10, 9));
    expect(r.alert_style ?? null).toBeNull();
    const day = (await editReminder(db, U, r.id, { alertStyle: 'normal' }, at(10, 9))).once_day_key;
    expect(await editReminder(db, U, r.id, { alertStyle: 'call' }, at(11, 20))).toMatchObject({ alert_style: 'call', once_day_key: day });
    expect(await editReminder(db, U, r.id, { alertStyle: null }, at(11, 20))).toMatchObject({ alert_style: null });
    await expect(editReminder(db, U, r.id, { alertStyle: 'loud' as 'call' }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
    expect((await listQueue(db, U)).at(-1)?.payload).toContain('"alert_style":null');
  });
});
