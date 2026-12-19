import { createTestDb } from '../db/testDb';
import { addLog } from '../db/logs';
import { addNote, addTodo, setTodoDone } from '../db/dailyLogs';
import { saveSleepRecord } from '../db/wellbeing';
import type { AllData, Entry } from '../dln/storage/types';
import { fitSize, groupMl, loadTodayCard, streakOf, todayFileName } from './todayCard';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const e = (id: string): Entry => ({ id, cat: 'notes', text: 'x', time: '09:00', createdAt: 0 });

describe('Share today', () => {
  it('counts days in a row with something logged, from yesterday when today is empty', () => {
    const data: AllData = { '2026-12-17': [e('a')], '2026-12-18': [e('b')], '2026-12-15': [e('c')] };
    expect(streakOf(data, '2026-12-18')).toBe(2);
    expect(streakOf(data, '2026-12-19')).toBe(2);
    expect(streakOf({}, '2026-12-19')).toBe(0);
  });

  it('reads water, the goal, to-dos, last night and the streak for today', async () => {
    const db = await createTestDb();
    const U = 'u';
    const now = new Date(2026, 11, 19, 13);
    await addLog(db, U, { drinkType: 'water', amountMl: 1250, loggedAt: new Date(2026, 11, 19, 9) }, now);
    await addNote(db, U, { text: 'fine', loggedAt: new Date(2026, 11, 18, 12) }, now);
    const t1 = await addTodo(db, U, { title: 'call', due: 'today' }, now);
    await addTodo(db, U, { title: 'buy', due: 'today' }, now);
    await setTodoDone(db, U, t1.id, true, now);
    await saveSleepRecord(db, U, { dayKey: '2026-12-19', bed: '23:00', wake: '06:30', src: 'welcome' }, now);
    const card = await loadTodayCard(db, U, '2026-12-19');
    expect(card).toMatchObject({ waterMl: 1250, goalMl: 2500, pct: 0.5, todosDone: 1, todosTotal: 2, sleep: 7.5, streak: 2, name: '' });
  });

  it('formats numbers and keeps words inside their box', () => {
    expect(groupMl(1850)).toBe('1,850');
    expect(todayFileName('2026-12-19')).toBe('parn-today-2026-12-19.png');
    expect(fitSize('short', 900, 96)).toBe(96);
    expect(fitSize('a very long weekday name here', 300, 96)).toBeLessThan(30);
  });
});
