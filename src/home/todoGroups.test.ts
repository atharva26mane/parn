import { createTestDb } from '../db/testDb';
import { addTodo, dueDayKey, listPlanTodos } from '../db/dailyLogs';
import { todoGroups } from './TodosSheet';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `t${++n}` }; });

describe('to-do sheet groups', () => {
  it('sets a due day for 2 weeks and this month', () => {
    const fri = new Date(2026, 11, 18, 10);
    expect(dueDayKey('2weeks', fri)).toBe('2027-01-01');
    expect(dueDayKey('month', fri)).toBe('2026-12-31');
    expect(dueDayKey('month', new Date(2026, 11, 30, 10))).toBe('2027-01-31');
  });

  it('groups open to-dos by when they are due, overdue first and done last', async () => {
    const db = await createTestDb();
    const mon = new Date(2026, 11, 14, 10);
    await addTodo(db, 'u', { title: 'old', due: 'today' }, new Date(2026, 11, 10, 10));
    await addTodo(db, 'u', { title: 'now', due: 'today' }, mon);
    await addTodo(db, 'u', { title: 'next', due: 'tomorrow' }, mon);
    await addTodo(db, 'u', { title: 'week', due: 'week' }, mon);
    await addTodo(db, 'u', { title: 'fortnight', due: '2weeks' }, mon);
    await addTodo(db, 'u', { title: 'later', due: 'month' }, mon);
    const rows = await listPlanTodos(db, 'u', '2026-12-14');
    const groups = todoGroups(rows, '2026-12-14');
    expect(groups.map((g) => [g.key, g.rows.map((r) => r.title)])).toEqual([
      ['overdue', ['old']], ['today', ['now']], ['tomorrow', ['next']], ['week', ['week']], ['2weeks', ['fortnight']], ['month', ['later']],
    ]);
  });
});
