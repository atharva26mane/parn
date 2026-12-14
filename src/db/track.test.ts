import { deleteHabit, deleteMed, habitTicksBetween, listHabits, listMeds, saveHabit, saveMed, takenDoses, tickId, toggleDose, toggleHabit } from './track';
import { listQueue } from './queue';
import { createTestDb } from './testDb';
import type { Db } from './types';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

const base = { name: ' Vitamin D ', dose: '1 tablet', times: ['21:00', '9:00'], days: [1, 3], stock: 2, low: 1 };

describe('medicines', () => {
  it('saves, lists and queues a medicine in the server shape', async () => {
    const id = await saveMed(db, U, base, at(8));
    expect(await listMeds(db, U)).toEqual([{ id, name: 'Vitamin D', dose: '1 tablet', times: ['09:00', '21:00'], days: [1, 3], stock: 2, low: 1, on: true }]);
    const q = await listQueue(db, U);
    expect(q.map((x) => [x.table_name, x.operation])).toEqual([['medicines', 'insert']]);
    expect(JSON.parse(q[0].payload)).toMatchObject({ times: ['09:00', '21:00'], days: [1, 3], enabled: true, dose: '1 tablet' });
  });
  it('changes and deletes a medicine', async () => {
    const id = await saveMed(db, U, base, at(8));
    await saveMed(db, U, { ...base, id, name: 'Iron', days: [0, 1, 2, 3, 4, 5, 6] }, at(9));
    expect((await listMeds(db, U))[0]).toMatchObject({ id, name: 'Iron', days: [] });
    await deleteMed(db, U, id, at(10));
    expect(await listMeds(db, U)).toEqual([]);
    expect((await listQueue(db, U)).map((x) => x.operation)).toEqual(['insert', 'update', 'delete']);
  });
  it('ticks a dose: one log row, one less in stock, and an untick puts it back', async () => {
    const id = await saveMed(db, U, base, at(8));
    expect(await toggleDose(db, U, id, '09:00', at(9, 5))).toEqual({ taken: true, stock: 1 });
    expect(await takenDoses(db, U, '2026-12-14')).toEqual(new Set([`${id}@09:00`]));
    const logs = await db.all<{ name: string; dose: string; med_id: string; dose_time: string }>('SELECT name, dose, med_id, dose_time FROM supplement_logs WHERE deleted_at IS NULL');
    expect(logs).toEqual([{ name: 'Vitamin D', dose: '1 tablet', med_id: id, dose_time: '09:00' }]);
    expect(await toggleDose(db, U, id, '09:00', at(9, 6))).toEqual({ taken: false, stock: 2 });
    expect(await takenDoses(db, U, '2026-12-14')).toEqual(new Set());
    expect(await toggleDose(db, U, id, '09:00', at(9, 7))).toEqual({ taken: true, stock: 1 });
    expect(await db.all('SELECT id FROM supplement_logs')).toHaveLength(1);
  });
  it('never takes stock below 0, and leaves an uncounted medicine uncounted', async () => {
    const id = await saveMed(db, U, { ...base, stock: 0 }, at(8));
    expect((await toggleDose(db, U, id, '09:00', at(9))).stock).toBe(0);
    const id2 = await saveMed(db, U, { ...base, name: 'Zinc', stock: null, low: null }, at(8));
    expect((await toggleDose(db, U, id2, '21:00', at(21))).stock).toBeNull();
  });
});

describe('habits', () => {
  it('saves, lists, ticks once a day and unticks', async () => {
    const id = await saveHabit(db, U, { name: 'Walk', icon: 'walk', days: [] }, at(8));
    expect(await listHabits(db, U)).toEqual([{ id, name: 'Walk', icon: 'walk', days: [], created: '2026-12-14' }]);
    expect(await toggleHabit(db, U, id, '2026-12-14', at(9))).toBe(true);
    expect(await habitTicksBetween(db, U, '2026-12-01', '2026-12-14')).toEqual([{ habit_id: id, day_key: '2026-12-14' }]);
    expect(await toggleHabit(db, U, id, '2026-12-14', at(10))).toBe(false);
    expect(await habitTicksBetween(db, U, '2026-12-01', '2026-12-14')).toEqual([]);
    expect(await toggleHabit(db, U, id, '2026-12-14', at(11))).toBe(true);
    expect(await db.all('SELECT id FROM habit_ticks')).toEqual([{ id: tickId(id, '2026-12-14') }]);
    expect((await listQueue(db, U)).filter((q) => q.table_name === 'habit_ticks').map((q) => q.operation)).toEqual(['insert', 'delete', 'restore']);
  });
  it('gives the same tick id on every phone', () => {
    expect(tickId('h', '2026-12-14')).toBe(tickId('h', '2026-12-14'));
    expect(tickId('h', '2026-12-14')).not.toBe(tickId('h', '2026-12-15'));
  });
  it('deletes a habit and its ticks', async () => {
    const id = await saveHabit(db, U, { name: 'Read', icon: 'book', days: [1] }, at(8));
    await toggleHabit(db, U, id, '2026-12-14', at(9));
    await deleteHabit(db, U, id, at(10));
    expect(await listHabits(db, U)).toEqual([]);
    expect(await habitTicksBetween(db, U, '2026-12-01', '2026-12-31')).toEqual([]);
  });
});
