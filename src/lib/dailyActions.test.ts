import { listFoodBetween, listNotesBetween } from '../db/dailyLogs';
import { listPresets } from '../db/presets';
import { listQueue } from '../db/queue';
import { createTestDb } from '../db/testDb';
import { listTodoOverview } from '../db/todos';
import type { Db } from '../db/types';
import { dayKey } from './day';
import { acceptTap, logFood, logNote, logSupplement, logTodo, removeSavedPreset, undoLogged } from './dailyActions';

let db: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockHolder.db }));
const mockHolder: { db: Db } = { db: undefined as never };
jest.mock('./id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'user-a';
const today = () => dayKey(new Date());
beforeEach(async () => {
  db = await createTestDb();
  mockHolder.db = db;
});

describe('logging from the quick menu works offline', () => {
  it('writes locally and queues each log for sync, with no network at all', async () => {
    await logFood(U, { meal: 'lunch', late: false, text: 'dal rice' });
    await logSupplement(U, { name: 'Vitamin D', dose: '1 tablet' });
    await logNote(U, 'felt good');
    await logTodo(U, { title: 'call', due: 'today' });
    expect(await listFoodBetween(db, U, today(), today())).toHaveLength(1);
    expect(await listNotesBetween(db, U, today(), today())).toHaveLength(1);
    expect((await listTodoOverview(db, U, today())).today).toHaveLength(1);
    const tables = (await listQueue(db, U)).map((q) => q.table_name);
    expect(tables).toEqual(expect.arrayContaining(['food_logs', 'supplement_logs', 'notes', 'todos', 'presets']));
  });

  it('the second time, the preset is there and one tap logs it again', async () => {
    await logFood(U, { meal: 'breakfast', late: false, text: 'Poha' });
    const [chip] = await listPresets(db, U, 'food', 'breakfast');
    await logFood(U, { meal: 'breakfast', late: false, text: chip.text });
    expect(await listFoodBetween(db, U, today(), today())).toHaveLength(2);
    expect((await listPresets(db, U, 'food', 'breakfast'))[0].use_count).toBe(2);
  });

  it('blocks empty and too long text with a code, saves nothing', async () => {
    await expect(logNote(U, '   ')).rejects.toMatchObject({ code: 'empty' });
    await expect(logFood(U, { meal: 'snack', late: false, text: 'x'.repeat(501) })).rejects.toMatchObject({ code: 'tooLong' });
    expect(await listNotesBetween(db, U, today(), today())).toHaveLength(0);
    expect(await listQueue(db, U)).toHaveLength(0);
  });

  it('undo soft-deletes the log; removing a preset keeps past logs', async () => {
    const item = await logFood(U, { meal: 'dinner', late: true, text: 'khichdi' });
    await undoLogged(U, item);
    expect(await listFoodBetween(db, U, today(), today())).toHaveLength(0);
    expect(await listPresets(db, U, 'food', 'dinner')).toHaveLength(0); // undo also takes back the new chip
    const again = await logFood(U, { meal: 'dinner', late: false, text: 'roti' });
    const [chip] = await listPresets(db, U, 'food', 'dinner');
    await removeSavedPreset(U, chip.id);
    expect(await listPresets(db, U, 'food', 'dinner')).toHaveLength(0);
    expect(again.id).toBeTruthy();
    expect(await listFoodBetween(db, U, today(), today())).toHaveLength(1);
  });
});

describe('tap guard', () => {
  it('ignores a repeat tap on the same chip within 1 second', () => {
    expect(acceptTap('preset:x')).toBe(true);
    expect(acceptTap('preset:x')).toBe(false);
  });
});
