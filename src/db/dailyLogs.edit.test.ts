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

describe("a reminder's week days, switch and meal link", () => {
  it('saves picked days and an alert style on a new daily reminder, and no days on a one-time one', async () => {
    const r = await addReminder(db, U, { title: 'Stretch', time: '18:30', repeat: 'daily', days: [5, 1, 3], alertStyle: 'normal' }, at(10, 9));
    expect(r).toMatchObject({ days: '1,3,5', alert_style: 'normal' });
    const once = await addReminder(db, U, { title: 'Call', time: '18:30', repeat: 'once', days: [1] }, at(10, 9));
    expect(once.days ?? null).toBeNull();
    // A plain new reminder sends nothing new to the server.
    expect((await listQueue(db, U)).at(-1)?.payload).not.toContain('is_on');
  });

  it('switches off and on, keeps the days, and sends the switch as true or false', async () => {
    const r = await addReminder(db, U, { title: 'Stretch', time: '18:30', repeat: 'daily', days: [0, 6] }, at(10, 9));
    expect(await editReminder(db, U, r.id, { on: false }, at(10, 9))).toMatchObject({ is_on: 0, days: '0,6' });
    expect((await listQueue(db, U)).at(-1)?.payload).toContain('"is_on":false');
    expect(await editReminder(db, U, r.id, { on: true, days: [] }, at(10, 9))).toMatchObject({ is_on: 1, days: null });
  });

  it('links to a meal and back to a clock time', async () => {
    const r = await addReminder(db, U, { title: 'Pill', time: '09:00', repeat: 'daily' }, at(10, 9));
    expect(await editReminder(db, U, r.id, { link: { meal: 'lunch', side: 'after', gap: 20 } }, at(10, 9))).toMatchObject({ meal: 'lunch', meal_side: 'after', meal_gap_min: 20, time: '13:35' });
    expect(await editReminder(db, U, r.id, { link: null, time: '14:00' }, at(10, 9))).toMatchObject({ meal: null, meal_side: null, meal_gap_min: null, time: '14:00' });
    await expect(editReminder(db, U, r.id, { link: { meal: 'lunch', side: 'after', gap: 7 } }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
  });
});
