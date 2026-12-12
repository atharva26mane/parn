import { addFood, addReminder, addTodo, getProfile, listFoodForDay, listReminders, listTodosForToday, saveProfile } from '../db';
import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { planAction, type Planned } from '../logic/ai/actions';
import { DEFAULT_UNITS } from '../logic/waterParse';
import { applyChange } from './apply';
import { parnCheck } from './checks';
import { buildChatState, type ChatState } from './state';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});

const U = 'u';
const today = '2026-12-12';
const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m);

async function stateNow(db: Db): Promise<ChatState> {
  const [food, todos, reminders, prof] = await Promise.all([listFoodForDay(db, U, today), listTodosForToday(db, U, today), listReminders(db, U), getProfile(db, U)]);
  return buildChatState({
    today, yesterday: '2026-12-11',
    todayRows: { water: [], food, meds: [], activity: [], notes: [], sleep: null, feel: [] },
    yesterdayRows: { water: [], food: [], meds: [], activity: [], notes: [], sleep: null, feel: [] },
    todos, reminders, wake: prof?.wake_time ?? null, bed: prof?.sleep_time ?? null, goalMl: prof?.daily_goal_ml ?? 2000,
    units: { ...DEFAULT_UNITS }, bottleOpen: false, name: '', ui: { mode: 'system', text_size: 'normal', vibration: 'on', water_sound: 'off' },
  });
}
const plan = (s: ChatState, name: string, args: Record<string, unknown>) => planAction({ name, args }, s.snapshot) as Planned;
const ui = { setUi: jest.fn() };

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '07:00', sleep_time: '23:00', daily_goal_ml: 2000 });
  jest.useFakeTimers({ now: at(12), doNotFake: ['setImmediate', 'nextTick'] });
});
afterEach(() => jest.useRealTimers());

describe('applying a change from the chat', () => {
  it('sets the wake time and the goal, and undoes both', async () => {
    const s = await stateNow(mockDb);
    const undoWake = await applyChange(mockDb, U, plan(s, 'set_times', { wake: '06:15' }), s, ui);
    const undoGoal = await applyChange(mockDb, U, plan(s, 'set_water_goal', { ml: 2800 }), s, ui);
    expect(await getProfile(mockDb, U)).toMatchObject({ wake_time: '06:15', daily_goal_ml: 2800 });
    await undoGoal();
    await undoWake();
    expect(await getProfile(mockDb, U)).toMatchObject({ wake_time: '07:00', daily_goal_ml: 2000 });
  });

  it('moves and deletes a food entry, with undo', async () => {
    const f = await addFood(mockDb, U, { meal: 'breakfast', text: 'poha', loggedAt: at(8) }, at(9));
    const s = await stateNow(mockDb);
    const undoMove = await applyChange(mockDb, U, plan(s, 'log_edit', { id: f.id, time: '08:45' }), s, ui);
    expect((await listFoodForDay(mockDb, U, today))[0].logged_at).toBe(at(8, 45).toISOString());
    await undoMove();
    expect((await listFoodForDay(mockDb, U, today))[0].logged_at).toBe(at(8).toISOString());
    const undoDel = await applyChange(mockDb, U, plan(s, 'log_delete', { id: f.id }), s, ui);
    expect(await listFoodForDay(mockDb, U, today)).toHaveLength(0);
    await undoDel();
    expect(await listFoodForDay(mockDb, U, today)).toHaveLength(1);
  });

  it('changes a to-do and deletes a reminder, with undo', async () => {
    const t = await addTodo(mockDb, U, { title: 'buy milk', due: 'today' }, at(9));
    const r = await addReminder(mockDb, U, { title: 'Vitamins', time: '21:00', repeat: 'daily' }, at(9));
    const s = await stateNow(mockDb);
    const undoTodo = await applyChange(mockDb, U, plan(s, 'todo_edit', { id: t.id, text: 'buy curd' }), s, ui);
    expect((await listTodosForToday(mockDb, U, today))[0].title).toBe('buy curd');
    await undoTodo();
    expect((await listTodosForToday(mockDb, U, today))[0].title).toBe('buy milk');
    const undoRem = await applyChange(mockDb, U, plan(s, 'reminder_delete', { id: r.id }), s, ui);
    expect(await listReminders(mockDb, U)).toHaveLength(0);
    await undoRem();
    expect(await listReminders(mockDb, U)).toHaveLength(1);
  });

  it('changes the look through the screen', async () => {
    const s = await stateNow(mockDb);
    const undo = await applyChange(mockDb, U, plan(s, 'setting_set', { key: 'text_size', value: 'extra large' }), s, ui);
    expect(ui.setUi).toHaveBeenLastCalledWith('text_size', 'extraLarge');
    await undo();
    expect(ui.setUi).toHaveBeenLastCalledWith('text_size', 'normal');
  });

  it('refuses what Parn cannot hold yet', async () => {
    const s = await stateNow(mockDb);
    expect(parnCheck(plan(s, 'set_times', { lunch: '14:00' }), s)).toEqual({ err: 'mealTimes' });
    expect(parnCheck(plan(s, 'set_times', { bed: '22:30' }), s)).toBeNull();
    expect(parnCheck({ action: 'water_plan', args: {}, before: {}, after: { on: false }, times: [] }, s)).toEqual({ err: 'waterPlanAlwaysOn' });
  });
});
