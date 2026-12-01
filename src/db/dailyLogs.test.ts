import { addFood, addNote, addSupplement, deleteFood, editFood, listFoodBetween, restoreFood } from './dailyLogs';
import { listPresets, removePreset } from './presets';
import { listQueue } from './queue';
import { createTestDb } from './testDb';
import { addTodo, deleteTodo, listTodoOverview, placeTodo, setTodoDone, weekEndKey } from './todos';
import { createTapGuard } from '../lib/tapGuard';
import type { Db, Todo } from './types';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const at = (h: number, m: number, d = 29) => new Date(2026, 10, d, h, m);
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('day_key (4 AM rule)', () => {
  it('3:59 AM belongs to the previous day, 4:00 AM to the new day', async () => {
    const early = await addFood(db, U, { meal: 'snack', text: 'tea', loggedAt: at(3, 59) }, at(3, 59));
    const later = await addNote(db, U, { text: 'hi', loggedAt: at(4, 0) }, at(4, 0));
    expect(early.day_key).toBe('2026-11-28');
    expect(later.day_key).toBe('2026-11-29');
  });
  it('moving a log across 4 AM moves its day_key', async () => {
    const f = await addFood(db, U, { meal: 'dinner', text: 'dal', loggedAt: at(20, 0) }, at(20, 0));
    const e = await editFood(db, U, f.id, { loggedAt: at(3, 30) }, at(21, 0));
    expect(e.day_key).toBe('2026-11-28');
  });
});

describe('validation', () => {
  it('trims, blocks empty and too long, keeps limits', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: '  rice  ' }, at(13, 0));
    expect(f.text).toBe('rice');
    await expect(addFood(db, U, { meal: 'lunch', text: '   ' })).rejects.toMatchObject({ code: 'empty' });
    await expect(addFood(db, U, { meal: 'lunch', text: 'x'.repeat(501) })).rejects.toMatchObject({ code: 'tooLong' });
    await expect(addSupplement(db, U, { name: 'x'.repeat(81) })).rejects.toMatchObject({ code: 'tooLong' });
    await expect(addSupplement(db, U, { name: 'D3', dose: 'x'.repeat(41) })).rejects.toMatchObject({ code: 'tooLong' });
    await expect(addTodo(db, U, { title: 'x'.repeat(121), due: 'today' })).rejects.toMatchObject({ code: 'tooLong' });
    await expect(addFood(db, U, { meal: 'brunch' as never, text: 'a' })).rejects.toMatchObject({ code: 'invalidMeal' });
  });
});

describe('presets', () => {
  it('first save creates a preset; same food again counts a use, not a duplicate', async () => {
    await addFood(db, U, { meal: 'breakfast', text: 'Poha' }, at(8, 0));
    await addFood(db, U, { meal: 'breakfast', text: 'poha' }, at(9, 0, 30));
    const p = await listPresets(db, U, 'food', 'breakfast');
    expect(p).toHaveLength(1);
    expect(p[0].use_count).toBe(2);
    expect(await listPresets(db, U, 'food', 'dinner')).toHaveLength(0);
  });
  it('orders by use_count then most recent, and caps at 8', async () => {
    for (let i = 0; i < 10; i++) await addFood(db, U, { meal: 'snack', text: `item${i}` }, at(10, i));
    await addFood(db, U, { meal: 'snack', text: 'item3' }, at(11, 0));
    await addFood(db, U, { meal: 'snack', text: 'item3' }, at(11, 1));
    await addFood(db, U, { meal: 'snack', text: 'item7' }, at(11, 2));
    const p = await listPresets(db, U, 'food', 'snack');
    expect(p).toHaveLength(8);
    expect(p.map((x) => x.text).slice(0, 3)).toEqual(['item3', 'item7', 'item9']);
  });
  it('supplement preset keeps the dose; removing hides it and a later log revives it', async () => {
    await addSupplement(db, U, { name: 'Vitamin D', dose: '1 tablet' }, at(8, 0));
    const [p] = await listPresets(db, U, 'supplement');
    expect(p.dose).toBe('1 tablet');
    await removePreset(db, U, p.id, at(9, 0));
    expect(await listPresets(db, U, 'supplement')).toHaveLength(0);
    await addSupplement(db, U, { name: 'Vitamin D', dose: '1 tablet' }, at(10, 0));
    expect((await listPresets(db, U, 'supplement'))[0].use_count).toBe(1);
  });
});

describe('soft delete', () => {
  it('hides the row, queues a delete, and undo restores it', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'roti' }, at(13, 0));
    await deleteFood(db, U, f.id, at(13, 1));
    expect(await listFoodBetween(db, U, '2026-11-29', '2026-11-29')).toHaveLength(0);
    const row = await db.first<{ deleted_at: string | null }>('SELECT deleted_at FROM food_logs WHERE id = ?', [f.id]);
    expect(row?.deleted_at).not.toBeNull();
    await restoreFood(db, U, f.id, at(13, 2));
    expect(await listFoodBetween(db, U, '2026-11-29', '2026-11-29')).toHaveLength(1);
    const ops = (await listQueue(db, U)).filter((q) => q.table_name === 'food_logs').map((q) => q.operation);
    expect(ops).toEqual(['insert', 'delete', 'restore']);
  });
  it('queued payload sends booleans as true/false', async () => {
    await addFood(db, U, { meal: 'dinner', late: true, text: 'khichdi' }, at(23, 0));
    const q = (await listQueue(db, U)).find((x) => x.table_name === 'food_logs');
    expect(JSON.parse(q?.payload ?? '{}').late).toBe(true);
  });
  it('edits older than 30 days are refused', async () => {
    const f = await addFood(db, U, { meal: 'lunch', text: 'old', loggedAt: at(12, 0, 1) }, at(12, 0, 1));
    await expect(editFood(db, U, f.id, { text: 'new' }, new Date(2026, 11, 20))).rejects.toMatchObject({ code: 'tooOld' });
  });
});

describe('todos', () => {
  it('week end is Sunday; due keys follow the day rule', async () => {
    expect(weekEndKey('2026-11-29')).toBe('2026-11-29'); // a Sunday
    expect(weekEndKey('2026-11-25')).toBe('2026-11-29');
    const t = await addTodo(db, U, { title: 'a', due: 'tomorrow' }, at(2, 0)); // 2 AM = still the 28th
    expect(t.due_day_key).toBe('2026-11-29');
  });
  it('overdue moves to Today with a label; done list; delete hides', async () => {
    const a = await addTodo(db, U, { title: 'a', due: 'today' }, at(9, 0, 27));
    const w = await addTodo(db, U, { title: 'w', due: 'week' }, at(9, 0, 25));
    const b = await addTodo(db, U, { title: 'b', due: 'tomorrow' }, at(9, 0, 29));
    const o = await listTodoOverview(db, U, '2026-11-30');
    expect(o.today.map((x) => [x.todo.title, x.carried])).toEqual([['w', 'lastWeek'], ['a', 'earlier'], ['b', null]]);
    expect(placeTodo(a as Todo, '2026-11-27').group).toBe('today');
    expect(placeTodo({ ...(a as Todo), due_day_key: '2026-11-27' }, '2026-11-28').carried).toBe('yesterday');
    expect(placeTodo(w as Todo, '2026-11-26').group).toBe('week');
    expect(placeTodo(b as Todo, '2026-11-28').group).toBe('tomorrow');
    await setTodoDone(db, U, a.id, true, new Date());
    await deleteTodo(db, U, b.id, new Date());
    const o2 = await listTodoOverview(db, U, '2026-11-30');
    expect(o2.done.map((t) => t.title)).toEqual(['a']);
    expect([...o2.today, ...o2.tomorrow, ...o2.week].map((x) => x.todo.title)).toEqual(['w']);
  });
});

describe('tap guard', () => {
  it('ignores a second tap within 1 second, accepts a deliberate second', () => {
    const g = createTapGuard();
    expect(g('p1', 1000)).toBe(true);
    expect(g('p1', 1500)).toBe(false);
    expect(g('p2', 1500)).toBe(true);
    expect(g('p1', 2100)).toBe(true);
  });
});
