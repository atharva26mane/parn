import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { getCheckIn, getProfile, saveProfile } from '../db';
import { getSleepRecord } from '../db/wellbeing';
import { emitRemindersChanged } from '../reminders/events';
import { saveDeck, waterLine } from './saveDeck';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));
jest.mock('../reminders/events', () => ({ emitRemindersChanged: jest.fn() }));
jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const U = 'user-a';
const DAY = '2026-12-12';
const now = new Date(2026, 11, 12, 7, 0);
const R = { wake: '06:30', bed: '23:00', meals: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } };
const live = async (table: string) => (await mockDb.all<{ id: string }>(`SELECT id FROM ${table} WHERE deleted_at IS NULL`)).length;

beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '06:30', sleep_time: '23:00' }, now);
});

it('saves a morning check-in as real records, the check-in row and new meal times, and marks it done', async () => {
  const out = await saveDeck({
    userId: U,
    slot: 'wake',
    a: { sleep: 0, recovery: 4, wakeups: 1, urine: 2, meals: { breakfast: '09:00', lunch: '13:30', dinner: '21:00' }, meds: { took: ['vitamin d'] } },
    done: { meals: true },
    routine: R,
    dayKey: DAY,
    qtyWord: (q) => q,
    now,
  });
  expect(await getSleepRecord(mockDb, U, DAY)).toMatchObject({ quality: 5 });
  expect(await getCheckIn(mockDb, U, DAY)).toMatchObject({ sleep_quality: 10, energy: 10, night_wakeups: 1 });
  expect(await getProfile(mockDb, U)).toMatchObject({ breakfast_time: '09:00', lunch_time: '13:30', dinner_time: '21:00' });
  expect(emitRemindersChanged).toHaveBeenCalled();
  expect(await live('supplement_logs')).toBe(1);
  expect(out.after.done.wake).toBe(true);
  expect(out.after.answers?.wake).toMatchObject({ urine: 2 });
  expect(out.lines.some((l) => l.key === 'checkin.deck.line.meals')).toBe(true);
});

it('saves the food of a meal check-in and leaves meal times alone when nothing moved', async () => {
  const out = await saveDeck({
    userId: U,
    slot: 'lunch',
    a: { food_breakfast: { items: ['poha'], qty: 'normal' }, time_lunch: 0 },
    done: {},
    routine: R,
    dayKey: DAY,
    qtyWord: (q) => q,
    now: new Date(2026, 11, 12, 12, 30),
  });
  expect(await live('food_logs')).toBe(1);
  expect((await getProfile(mockDb, U))?.lunch_time ?? null).toBeNull();
  expect(out.after.done.lunch).toBe(true);
});

it('writes the water line with the goal, its change and the next sip', () => {
  expect(waterLine(2750, 10, { ml: 250, at: new Date(2026, 11, 12, 9, 5) })).toEqual({ key: 'checkin.deck.line.waterPctNext', params: { ml: '2,750', pct: '+10%', next: 250, time: '9:05' } });
  expect(waterLine(2500, 0, null).key).toBe('checkin.deck.line.water');
});
