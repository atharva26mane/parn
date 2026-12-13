import { addBodySignals, addEntry, addFood, addNote, addTodo, deleteEntry, setTodoDone } from '../db/dailyLogs';
import { addLog } from '../db/logs';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { addFeel, saveSleepRecord } from '../db/wellbeing';
import { dayStats, entryCount, firstLogKey, keysBetween, loadHistory, waterTotals } from './historyData';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('History data', () => {
  it('lists the days of a range, both ends included', () => {
    expect(keysBetween('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('groups every kind of log by its day, with the 4 AM rule for water', async () => {
    await addLog(db, U, { drinkType: 'water', amountMl: 250, loggedAt: at(10, 9) }, at(10, 9));
    await addLog(db, U, { drinkType: 'water', amountMl: 300, loggedAt: at(11, 2) }, at(11, 2)); // 2 AM counts for the 10th
    await addFood(db, U, { meal: 'lunch', text: 'dal rice', loggedAt: at(10, 13) }, at(10, 13));
    await addNote(db, U, { text: 'tired', loggedAt: at(11, 18) }, at(11, 18));
    await saveSleepRecord(db, U, { dayKey: '2026-11-11', bed: '23:00', wake: '07:00', quality: 4, src: 'add' }, at(11, 8));
    await addFeel(db, U, { thirst: 2 }, at(11, 10), at(11, 10));
    const todo = await addTodo(db, U, { title: 'call mom', due: 'today' }, at(10, 9));
    await setTodoDone(db, U, todo.id, true, at(10, 20));

    await addEntry(db, U, { cat: 'weight', text: '65 kg', at: at(10, 8) }, at(10, 8));

    const r = await loadHistory(db, U, '2026-11-09', '2026-11-11');
    expect(r.days['2026-11-10'].entries.map((e) => e.text)).toEqual(['65 kg']);
    expect(r.days['2026-11-10'].water.map((w) => w.amount_ml)).toEqual([250, 300]);
    expect(r.days['2026-11-10'].food[0].text).toBe('dal rice');
    expect(r.days['2026-11-10'].todosDone[0].title).toBe('call mom');
    expect(r.days['2026-11-11'].sleep?.quality).toBe(4);
    expect(entryCount(r.days['2026-11-11'])).toBe(3); // note, sleep, How I feel
    expect(waterTotals(r)).toMatchObject({ '2026-11-10': 550 });
    expect(dayStats(r)).toEqual([
      { key: '2026-11-09', ml: 0, entries: 0, todosDone: 0 },
      { key: '2026-11-10', ml: 550, entries: 4, todosDone: 1 },
      { key: '2026-11-11', ml: 0, entries: 3, todosDone: 0 },
    ]);
    expect(firstLogKey(r)).toBe('2026-11-10');
  });

  it('shows urine visits on their day and counts them as logs', async () => {
    await addBodySignals(db, U, { urine: 2 }, at(11, 14, 10));
    await addBodySignals(db, U, { thirst: 1 }, at(11, 15));
    const gone = await addBodySignals(db, U, { urine: 0 }, at(11, 16));
    await deleteEntry(db, U, 'body_signals', gone[0].id, at(11, 16, 1));
    const r = await loadHistory(db, U, '2026-11-11', '2026-11-11');
    expect(r.days['2026-11-11'].urine.map((u) => u.level)).toEqual([2]);
    expect(entryCount(r.days['2026-11-11'])).toBe(1);
  });

  it('does not count a skipped sleep as a log', async () => {
    await saveSleepRecord(db, U, { dayKey: '2026-11-11', skipped: true, src: 'welcome' }, at(11, 8));
    const r = await loadHistory(db, U, '2026-11-11', '2026-11-11');
    expect(entryCount(r.days['2026-11-11'])).toBe(0);
    expect(firstLogKey(r)).toBeNull();
  });
});
