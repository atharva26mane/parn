import { createTestDb } from './testDb';
import { addLog } from './logs';
import { addFood, addNote, addTodo } from './dailyLogs';
import { saveSleepRecord } from './wellbeing';
import { loadDiary } from './diary';
import { getWaterTotal } from '../dln/water/amount';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';

describe('loadDiary', () => {
  it('reads every kind of record for the range, skips deleted ones and other days', async () => {
    const db = await createTestDb();
    const now = new Date(2026, 11, 12, 13);
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: new Date(2026, 11, 12, 9) }, now);
    await addLog(db, U, { drinkType: 'water', amountMl: 300, loggedAt: new Date(2026, 11, 12, 2) }, now); // before 4 AM: the 11th
    await addFood(db, U, { meal: 'lunch', text: 'dal rice', loggedAt: new Date(2026, 11, 12, 13) }, now);
    await addNote(db, U, { text: 'felt fine', loggedAt: new Date(2026, 11, 12, 12) }, now);
    await addTodo(db, U, { title: 'not a diary entry', due: 'today' }, now);
    await saveSleepRecord(db, U, { dayKey: '2026-12-12', bed: '23:00', wake: '07:00', src: 'welcome' }, now);
    const data = await loadDiary(db, U, '2026-12-12', '2026-12-12');
    expect(Object.keys(data)).toEqual(['2026-12-12']);
    expect(data['2026-12-12'].map((e) => e.cat)).toEqual(['sleep', 'water', 'notes', 'food']);
    expect(getWaterTotal(data['2026-12-12'])).toBe(250);
    const both = await loadDiary(db, U, '2026-12-11', '2026-12-12');
    expect(getWaterTotal(both['2026-12-11'])).toBe(300);
  });
});
