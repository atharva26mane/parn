import { addEntry, addFood, addNote, addSupplement, deleteEntry, listEntriesBetween, listEntriesForDay, recentLines } from './dailyLogs';
import { addLog } from './logs';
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

describe('category lines (entries)', () => {
  it('saves a line on its day (4 AM rule) at its clock time, queues it for sync, and lists newest first', async () => {
    const a = await addEntry(db, U, { cat: 'symptoms', text: ' headache ', at: at(10, 3, 30) }, at(10, 9));
    const b = await addEntry(db, U, { cat: 'weight', text: '65 kg' }, at(10, 9, 5));
    expect(a).toMatchObject({ day_key: '2026-11-09', time: '03:30', text: 'headache', cat: 'symptoms' });
    expect(b).toMatchObject({ day_key: '2026-11-10', time: '09:05' });
    expect((await listQueue(db, U)).filter((q) => q.table_name === 'entries')).toHaveLength(2);
    expect((await listEntriesBetween(db, U, '2026-11-09', '2026-11-10')).map((e) => e.id)).toEqual([b.id, a.id]);
    await deleteEntry(db, U, 'entries', b.id, at(10, 10));
    expect(await listEntriesForDay(db, U, '2026-11-10')).toHaveLength(0);
  });

  it('gathers recent lines from every record for the Again chips', async () => {
    await addEntry(db, U, { cat: 'symptoms', text: 'gas', at: at(10, 9) }, at(10, 9));
    await addFood(db, U, { meal: 'breakfast', text: 'poha', loggedAt: at(10, 8) }, at(10, 9));
    await addSupplement(db, U, { name: 'vitamin D', loggedAt: at(10, 8) }, at(10, 9));
    await addNote(db, U, { text: 'walked', loggedAt: at(10, 8) }, at(10, 9));
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: at(10, 8) }, at(10, 9));
    await addLog(db, U, { drinkType: 'chai', amountMl: 100, loggedAt: at(10, 8) }, at(10, 9));
    await addNote(db, U, { text: 'too old', loggedAt: at(1, 8) }, at(10, 9));
    const lines = await recentLines(db, U, '2026-11-05');
    expect(lines.map((l) => `${l.cat}:${l.text}`).sort()).toEqual(['food:poha', 'medicines:vitamin D', 'notes:walked', 'symptoms:gas', 'water:water 250 ml']);
  });
});
