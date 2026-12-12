import { editEntry, addReminder, listReminders, listPlanTodos, groupTodosByDay, addBodySignals as bodyAdd, listBodySignalsForDay as bodyList, addActivity, listActivityForDay, addFood, addNote, addSupplement, addTodo, deleteEntry, dueDayKey, listFoodForDay, listPresets, listTodosForToday, removePreset, restoreEntry, setTodoDone, DailyLogError } from './dailyLogs';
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

describe('daily logs', () => {
  it('uses the 4 AM day rule for day_key (3:59 is yesterday, 4:00 is today)', async () => {
    const a = await addNote(db, U, { text: 'late' }, at(10, 3, 59));
    const b = await addNote(db, U, { text: 'early' }, at(10, 4, 0));
    expect(a.day_key).toBe('2026-11-09');
    expect(b.day_key).toBe('2026-11-10');
  });

  it('trims text and blocks empty or too long text', async () => {
    expect((await addNote(db, U, { text: '  hi  ' }, at(10, 9))).text).toBe('hi');
    await expect(addNote(db, U, { text: '   ' }, at(10, 9))).rejects.toMatchObject({ code: 'empty' });
    await expect(addTodo(db, U, { title: 'x'.repeat(121), due: 'today' }, at(10, 9))).rejects.toBeInstanceOf(DailyLogError);
    await expect(addSupplement(db, U, { name: 'D3', dose: 'y'.repeat(41) }, at(10, 9))).rejects.toMatchObject({ code: 'tooLong' });
  });

  it('presets: use_count grows and the most used comes first, with recent as tie-break', async () => {
    await addFood(db, U, { meal: 'breakfast', text: 'Poha' }, at(10, 8));
    await addFood(db, U, { meal: 'breakfast', text: 'Idli' }, at(11, 8));
    await addFood(db, U, { meal: 'breakfast', text: 'Poha' }, at(12, 8));
    await addFood(db, U, { meal: 'lunch', text: 'Dal rice' }, at(12, 13));
    const chips = await listPresets(db, U, 'food', 'breakfast');
    expect(chips.map((p) => [p.text, p.use_count])).toEqual([['Poha', 2], ['Idli', 1]]);
    expect((await listPresets(db, U, 'food')).length).toBe(3);
  });

  it('removing a preset hides it but keeps the row', async () => {
    await addFood(db, U, { meal: 'snack', text: 'Fruit' }, at(10, 16));
    const [p] = await listPresets(db, U, 'food', 'snack');
    await removePreset(db, U, p.id, at(10, 17));
    expect(await listPresets(db, U, 'food', 'snack')).toHaveLength(0);
    expect(await db.all('SELECT * FROM presets')).toHaveLength(1);
  });

  it('soft delete and undo are queued for sync', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'Roti' }, at(10, 13));
    await deleteEntry(db, U, 'food_logs', f.id, at(10, 14));
    expect(await listFoodForDay(db, U, f.day_key)).toHaveLength(0);
    await restoreEntry(db, U, 'food_logs', f.id, at(10, 14, 3));
    expect(await listFoodForDay(db, U, f.day_key)).toHaveLength(1);
    const ops = (await listQueue(db, U)).filter((q) => q.table_name === 'food_logs').map((q) => q.operation);
    expect(ops).toEqual(['insert', 'delete', 'restore']);
  });

  it('queued payloads use real booleans', async () => {
    await addFood(db, U, { meal: 'dinner', late: true, text: 'Khichdi' }, at(10, 23));
    const item = (await listQueue(db, U)).find((q) => q.table_name === 'food_logs');
    expect(JSON.parse(item?.payload ?? '{}').late).toBe(true);
  });

  it('to-dos: due dates, carry-over label and ticking', async () => {
    expect(dueDayKey('tomorrow', at(10, 9))).toBe('2026-11-11');
    expect(dueDayKey('week', at(10, 9))).toBe('2026-11-15'); // Tuesday -> Sunday
    expect(dueDayKey('week', at(15, 9))).toBe('2026-11-15'); // Sunday stays
    const t = await addTodo(db, U, { title: 'Call mom', due: 'today' }, at(10, 9));
    const today = await listTodosForToday(db, U, '2026-11-11');
    expect(today).toHaveLength(1);
    expect(today[0].carried).toBe(true);
    await setTodoDone(db, U, t.id, true, at(11, 9));
    expect(await listTodosForToday(db, U, '2026-11-11')).toHaveLength(0);
  });
});

describe('activity logs', () => {
  it('adds, lists, validates and soft deletes', async () => {
    const a = await addActivity(db, U, { kind: 'walk', minutes: 30 }, at(10, 7));
    expect(await listActivityForDay(db, U, a.day_key)).toHaveLength(1);
    await expect(addActivity(db, U, { kind: 'swim' as never, minutes: 30 }, at(10, 7))).rejects.toMatchObject({ code: 'invalid' });
    await expect(addActivity(db, U, { kind: 'run', minutes: 0 }, at(10, 7))).rejects.toMatchObject({ code: 'invalid' });
    await deleteEntry(db, U, 'activity_logs', a.id, at(10, 8));
    expect(await listActivityForDay(db, U, a.day_key)).toHaveLength(0);
  });
});

describe('body signals', () => {
  it('saves only the chosen signals and rejects bad levels or an empty save', async () => {
    const { addBodySignals, listBodySignalsForDay } = { addBodySignals: bodyAdd, listBodySignalsForDay: bodyList };
    const rows = await addBodySignals(db, U, { energy: 1, headache: 2 }, at(10, 9));
    expect(rows).toHaveLength(2);
    expect((await listBodySignalsForDay(db, U, rows[0].day_key)).map((r) => [r.signal, r.level])).toEqual([['energy', 1], ['headache', 2]]);
    await expect(addBodySignals(db, U, {}, at(10, 9))).rejects.toMatchObject({ code: 'empty' });
    await expect(addBodySignals(db, U, { stomach: 5 }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('plan to-dos', () => {
  it('groups by day with overdue under today and hides old done ones', async () => {
    const list = listPlanTodos;
    const group = groupTodosByDay;
    const old = await addTodo(db, U, { title: 'Old', due: 'today' }, at(9, 9));
    await addTodo(db, U, { title: 'Tomorrow', due: 'tomorrow' }, at(10, 9));
    const doneOld = await addTodo(db, U, { title: 'Done long ago', due: 'today' }, at(8, 9));
    await setTodoDone(db, U, doneOld.id, true, at(8, 10));
    const groups = group(await list(db, U, '2026-11-10'), '2026-11-10');
    expect(groups.map((g) => [g.day, g.rows.map((r) => r.title)])).toEqual([['2026-11-10', ['Old']], ['2026-11-11', ['Tomorrow']]]);
    expect(groups[0].rows[0].id).toBe(old.id);
    expect(groups[0].rows[0].carried).toBe(true);
  });
});

describe('custom reminders', () => {
  it('a one-off time already passed today goes to tomorrow; bad times are rejected', async () => {
    const r = await addReminder(db, U, { title: 'Call mom', time: '08:00', repeat: 'once' }, at(10, 9));
    expect(r.once_day_key).toBe('2026-11-11');
    const r2 = await addReminder(db, U, { title: 'Pills', time: '21:00', repeat: 'once' }, at(10, 9));
    expect(r2.once_day_key).toBe('2026-11-10');
    await expect(addReminder(db, U, { title: 'x', time: '25:00', repeat: 'daily' }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
    expect((await listReminders(db, U)).map((x) => x.time)).toEqual(['08:00', '21:00']);
  });
});

describe('editing entries', () => {
  it('edits food text and meal, queues an update, and blocks entries older than 30 days', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'Roti' }, at(10, 13));
    await editEntry(db, U, f.id, { table: 'food_logs', text: 'Roti sabzi', meal: 'dinner' }, at(10, 14));
    const [row] = await listFoodForDay(db, U, f.day_key);
    expect([row.text, row.meal]).toEqual(['Roti sabzi', 'dinner']);
    expect((await listQueue(db, U)).filter((q) => q.table_name === 'food_logs').map((q) => q.operation)).toEqual(['insert', 'update']);
    await expect(editEntry(db, U, f.id, { table: 'food_logs', text: ' ', meal: 'dinner' }, at(10, 15))).rejects.toMatchObject({ code: 'empty' });
    const old = await addNote(db, U, { text: 'old' }, new Date(2026, 8, 1, 9));
    await expect(editEntry(db, U, old.id, { table: 'notes', text: 'new' }, at(10, 9))).rejects.toMatchObject({ code: 'invalid' });
  });
});

describe('phone-only to-do columns', () => {
  it('never sends the to-do time or daily repeat to the server', async () => {
    const t = await addTodo(db, U, { title: 'Walk', due: 'today' }, at(11, 8));
    await db.run("UPDATE todos SET time = '18:00', daily_id = 'd1' WHERE id = ?", [t.id]);
    await setTodoDone(db, U, t.id, true, at(11, 9));
    const queue = await listQueue(db, U);
    const last = JSON.parse(queue[queue.length - 1].payload) as Record<string, unknown>;
    expect(last.done).toBe(true);
    expect(last).not.toHaveProperty('time');
    expect(last).not.toHaveProperty('daily_id');
  });
});
