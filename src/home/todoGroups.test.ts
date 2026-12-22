import { createTestDb } from '../db/testDb';
import { addTodo, dueDayKey, editTodo, setTodoDone } from '../db/dailyLogs';
import { dailyCopyId, dailyPlan, rowTags, sheetView, splitDaily, tickEffects } from './todayTodos';
import { addSheetTodo, deleteSheetTodo, ensureDailyTodos, listSheetTodos, moveSheetTodo } from './todoStore';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../lib/id', () => { let n = 0; return { newId: () => `t${++n}` }; });

const titles = (v: ReturnType<typeof sheetView>) => v.groups.map((g) => [g.key, g.rows.map((r) => r.title)]);

describe('to-do sheet groups', () => {
  it('sets a due day for 2 weeks and this month', () => {
    const fri = new Date(2026, 11, 18, 10);
    expect(dueDayKey('2weeks', fri)).toBe('2027-01-01');
    expect(dueDayKey('month', fri)).toBe('2026-12-31');
    expect(dueDayKey('month', new Date(2026, 11, 30, 10))).toBe('2027-01-31');
  });

  it('groups open to-dos as Daily Log Next: Overdue, Today, Tomorrow, This week, Later', async () => {
    const db = await createTestDb();
    const mon = new Date(2026, 11, 14, 10);
    await addTodo(db, 'u', { title: 'old', due: 'today' }, new Date(2026, 11, 10, 10));
    await addTodo(db, 'u', { title: 'now', due: 'today' }, mon);
    await addTodo(db, 'u', { title: 'next', due: 'tomorrow' }, mon);
    await addTodo(db, 'u', { title: 'week', due: 'week' }, mon);
    await addTodo(db, 'u', { title: 'fortnight', due: '2weeks' }, mon);
    await addTodo(db, 'u', { title: 'later', due: 'month' }, mon);
    const rows = await listSheetTodos(db, 'u', mon);
    expect(titles(sheetView(rows, '2026-12-14'))).toEqual([
      ['overdue', ['old']], ['today', ['now']], ['tomorrow', ['next']], ['week', ['week']], ['later', ['fortnight', 'later']],
    ]);
  });

  it('sorts by time inside a day, keeps done ones apart (newest first) and drops those done over 14 days ago', async () => {
    const db = await createTestDb();
    const now = new Date(2026, 11, 14, 10);
    await addTodo(db, 'u', { title: 'no time', due: 'today' }, now);
    await addTodo(db, 'u', { title: 'at 9', due: 'today', time: '09:00' }, now);
    const a = await addTodo(db, 'u', { title: 'done long ago', due: 'today' }, now);
    await setTodoDone(db, 'u', a.id, true, new Date(2026, 10, 20, 10));
    const b = await addTodo(db, 'u', { title: 'done today', due: 'today' }, now);
    await setTodoDone(db, 'u', b.id, true, now);
    const v = sheetView(await listSheetTodos(db, 'u', now), '2026-12-14');
    expect(titles(v)).toEqual([['today', ['at 9', 'no time']]]);
    expect(v.done.map((r) => r.title)).toEqual(['done today']);
    expect(v.empty).toBe(false);
  });

  it('tags a row and lights its move chip', () => {
    const base = { id: 'a', title: 'x', due: 'week' as const, due_day_key: '2026-12-20', done: 0, done_at: null, created_at: '' };
    expect(rowTags({ ...base, time: '15:00' }, '2026-12-14')).toEqual({ overdue: false, daily: false, time: '3:00 pm', activeWhen: 'week' });
    expect(rowTags({ ...base, daily_id: 'd', due_day_key: '2026-12-14' }, '2026-12-14').activeWhen).toBe('daily');
    expect(rowTags({ ...base, due_day_key: '2026-12-10' }, '2026-12-14')).toMatchObject({ overdue: true, activeWhen: null });
  });

  it('turns "every day" words into an every-day to-do', () => {
    expect(splitDaily('stretch every day', 'today')).toEqual({ text: 'stretch', when: 'daily' });
    expect(splitDaily('stretch every day', 'tomorrow')).toEqual({ text: 'stretch every day', when: 'tomorrow' });
  });

  it('sparkles on a tick and cheers when the last one of today is done', () => {
    const rows = [{ id: 'a', done: 0, due_day_key: '2026-12-14' }, { id: 'b', done: 0, due_day_key: '2026-12-20' }];
    expect(tickEffects(rows, 'a', '2026-12-14')).toEqual({ sparkle: true, cheer: true });
    expect(tickEffects(rows, 'b', '2026-12-14')).toEqual({ sparkle: true, cheer: false });
    expect(tickEffects([{ id: 'a', done: 1, due_day_key: '2026-12-14' }], 'a', '2026-12-14')).toEqual({ sparkle: false, cheer: false });
  });
});

describe('every-day to-dos', () => {
  it('gives a stable UUID-shaped id per pattern and day', () => {
    const id = dailyCopyId('u', 'd1', '2026-12-14');
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(dailyCopyId('u', 'd1', '2026-12-14')).toBe(id);
    expect(dailyCopyId('u', 'd1', '2026-12-15')).not.toBe(id);
  });

  it("adds today's copy with the words and time, and drops yesterday's undone copy", async () => {
    const db = await createTestDb();
    const mon = new Date(2026, 11, 14, 10);
    const r = await addSheetTodo(db, 'u', { text: 'Stretch', when: 'daily', time: '07:30' }, mon);
    expect(r.todo).toMatchObject({ title: 'Stretch', due: 'today', due_day_key: '2026-12-14', time: '07:30' });
    expect(r.todo?.daily_id).toBeTruthy();
    // Same words again: nothing new.
    expect((await addSheetTodo(db, 'u', { text: 'stretch', when: 'daily', time: null }, mon)).todo).toBeNull();
    const tue = new Date(2026, 11, 15, 10);
    expect(await ensureDailyTodos(db, 'u', '2026-12-15', tue)).toBe(true);
    const rows = await listSheetTodos(db, 'u', tue);
    expect(rows.map((x) => [x.title, x.due_day_key, x.time])).toEqual([['Stretch', '2026-12-15', '07:30']]);
    expect(rows[0].id).toBe(dailyCopyId('u', r.todo?.daily_id ?? '', '2026-12-15'));
    // A second run changes nothing.
    expect(await ensureDailyTodos(db, 'u', '2026-12-15', tue)).toBe(false);
  });

  it("keeps a done copy, and does not bring back today's copy once it was deleted", () => {
    const row = (id: string, day: string, extra: object = {}) => ({ id, title: 'Walk', due_day_key: day, done: 0, deleted_at: null, updated_at: day, time: null, daily_id: 'd', ...extra });
    const plan = dailyPlan([row('a', '2026-12-13', { done: 1 }), row('b', '2026-12-14', { deleted_at: 'x' })], 'u', '2026-12-14');
    expect(plan).toEqual({ add: [], drop: [] });
  });

  it('moving off "Every day" or deleting stops it coming back', async () => {
    const db = await createTestDb();
    const mon = new Date(2026, 11, 14, 10);
    const a = (await addSheetTodo(db, 'u', { text: 'Read', when: 'daily', time: null }, mon)).todo!;
    expect(await moveSheetTodo(db, 'u', a, 'tomorrow', mon)).toBe('stopped');
    expect(await ensureDailyTodos(db, 'u', '2026-12-15', new Date(2026, 11, 15, 10))).toBe(false);

    const b = (await addSheetTodo(db, 'u', { text: 'Floss', when: 'today', time: null }, mon)).todo!;
    expect(await moveSheetTodo(db, 'u', b, 'daily', mon)).toBe('daily');
    const moved = (await listSheetTodos(db, 'u', mon)).find((x) => x.id === b.id)!;
    expect(moved.daily_id).toBeTruthy();
    expect(await deleteSheetTodo(db, 'u', moved, mon)).toEqual({ daily: true });
    expect(await ensureDailyTodos(db, 'u', '2026-12-15', new Date(2026, 11, 15, 10))).toBe(false);
  });

  it('edits and clears an alert time, and refuses a bad one', async () => {
    const db = await createTestDb();
    const now = new Date(2026, 11, 14, 10);
    const a = await addTodo(db, 'u', { title: 'Call', due: 'today', time: '18:00' }, now);
    expect((await editTodo(db, 'u', a.id, { time: '19:15' }, now)).time).toBe('19:15');
    expect((await editTodo(db, 'u', a.id, { title: 'Call mum' }, now)).time).toBe('19:15');
    expect((await editTodo(db, 'u', a.id, { time: null }, now)).time).toBeNull();
    await expect(addTodo(db, 'u', { title: 'x', due: 'today', time: '25:00' }, now)).rejects.toThrow('invalid');
  });
});
