import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { saveOps, undoSaved } from './saveCards';
import { onDayChanged } from '../lib/dayEvents';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const U = 'user-a';
const now = new Date(2026, 11, 12, 14, 0);
const live = async (table: string) => (await mockDb.all<{ id: string }>(`SELECT id FROM ${table} WHERE deleted_at IS NULL`)).length;

beforeEach(async () => { mockDb = await createTestDb(); });

it('saves each card to its own table, then the undo takes all of them back', async () => {
  const heard = jest.fn();
  const off = onDayChanged(heard);
  const saved = await saveOps(U, [
    { table: 'water', ml: 250, at: null },
    { table: 'food', meal: 'lunch', text: 'dal rice', at: null },
    { table: 'supplement', name: 'vitamin d', at: null },
    { table: 'activity', kind: 'walk', minutes: 20, at: null },
    { table: 'note', text: 'headache', at: null },
    { table: 'todo', title: 'call mom', due: 'today' },
    { table: 'reminder', title: 'meds', time: '21:00', repeat: 'daily' },
  ], now);
  expect(saved.map((s) => s.table)).toEqual(['water_logs', 'food_logs', 'supplement_logs', 'activity_logs', 'notes', 'todos', 'reminders']);
  for (const t of ['water_logs', 'food_logs', 'supplement_logs', 'activity_logs', 'notes', 'todos', 'reminders']) expect(await live(t)).toBe(1);
  expect(heard).toHaveBeenCalledTimes(1);
  await undoSaved(U, saved);
  for (const t of ['water_logs', 'food_logs', 'supplement_logs', 'activity_logs', 'notes', 'todos', 'reminders']) expect(await live(t)).toBe(0);
  off();
});
