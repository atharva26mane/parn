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

describe('bottle from the chat (Daily Log Next PR 40: no double log)', () => {
  const waterMl = async () => (await mockDb.all<{ amount_ml: number }>('SELECT amount_ml FROM water_logs WHERE deleted_at IS NULL')).reduce((a, r) => a + r.amount_ml, 0);
  const { loadBottle, saveBottleSize } = jest.requireActual('../water/bottleStore') as typeof import('../water/bottleStore');

  it('starts the bottle, and Undo closes it again', async () => {
    await saveBottleSize(mockDb, U, 1000, null);
    const saved = await saveOps(U, [{ table: 'bottle', act: 'start', size: 1000 }], now);
    expect((await loadBottle(mockDb, U, now.getTime())).open?.size).toBe(1000);
    await undoSaved(U, saved);
    expect((await loadBottle(mockDb, U, now.getTime())).open).toBeNull();
  });

  it('finishing from chat logs only what is left, so the day holds exactly the bottle', async () => {
    await saveBottleSize(mockDb, U, 1000, null);
    const start = new Date(2026, 11, 12, 11, 0);
    await saveOps(U, [{ table: 'bottle', act: 'start', size: 1000 }], start);
    await saveOps(U, [{ table: 'water', ml: 180, at: new Date(2026, 11, 12, 12, 0) }], new Date(2026, 11, 12, 12, 0));
    const saved = await saveOps(U, [{ table: 'bottle', act: 'finish', ml: 1000 }], now);
    expect(await waterMl()).toBe(1000);
    expect((await loadBottle(mockDb, U, now.getTime())).open).toBeNull();
    await undoSaved(U, saved);
    expect(await waterMl()).toBe(180);
    expect((await loadBottle(mockDb, U, now.getTime())).open?.size).toBe(1000);
  });
});

describe('a plan from the chat', () => {
  it('Add saves the plan and makes to-dos for steps due today or tomorrow; Undo takes both back', async () => {
    const { listPlans } = jest.requireActual('../db/plans') as typeof import('../db/plans');
    const plan = { title: 'Gain 3 kg', why: '', how: '', due: '', replaces: '', steps: [{ id: 's1', text: 'Buy oats', due: '2026-12-12', done: false }, { id: 's2', text: 'Eat 5 meals', due: '', done: false }] };
    const saved = await saveOps(U, [{ table: 'plan', plan }], now);
    const [p] = await listPlans(mockDb, U);
    expect(p.title).toBe('Gain 3 kg');
    expect(await live('todos')).toBe(1);
    await undoSaved(U, saved);
    expect(await listPlans(mockDb, U)).toEqual([]);
    expect(await live('todos')).toBe(0);
  });
});

describe('memory notes from the chat', () => {
  it('Add keeps the notes; Undo removes them', async () => {
    const { listMemory } = jest.requireActual('../db/aiMemory') as typeof import('../db/aiMemory');
    const saved = await saveOps(U, [{ table: 'memory', notes: ['gym on Monday'] }], now);
    expect((await listMemory(mockDb, U)).map((n) => n.text)).toEqual(['gym on Monday']);
    await undoSaved(U, saved);
    expect(await listMemory(mockDb, U)).toEqual([]);
  });
});
