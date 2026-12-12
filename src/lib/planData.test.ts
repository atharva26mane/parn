import { createTestDb } from '../db/testDb';
import type { Db } from '../db/types';
import { saveProfile } from '../db/profile';
import { saveAnswer } from '../db/checkins';
import { addFeel, saveSleepRecord } from '../db/wellbeing';
import { loadPlanInputs } from './planData';

let mockDb: Db;
jest.mock('../db/expoDb', () => ({ getDb: async () => mockDb, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const U = 'user-a';
const today = '2026-12-12';
beforeEach(async () => {
  mockDb = await createTestDb();
  await saveProfile(mockDb, U, { wake_time: '06:30', sleep_time: '23:00' });
});

describe('plan inputs from the morning welcome', () => {
  it('uses the routine wake time when there is no record for today', async () => {
    await saveSleepRecord(mockDb, U, { dayKey: '2026-12-11', bed: '23:00', wake: '08:00', quality: 4, src: 'welcome' });
    const { settings, extras } = await loadPlanInputs(mockDb, U, today);
    expect(settings.wake).toBe('06:30');
    expect(extras).toEqual({});
  });

  it("moves today's plan to today's wake time and lets bad sleep raise the goal", async () => {
    await saveSleepRecord(mockDb, U, { dayKey: today, bed: '00:30', wake: '07:45', quality: 2, src: 'welcome' });
    const { settings, extras } = await loadPlanInputs(mockDb, U, today);
    expect(settings.wake).toBe('07:45');
    expect(extras).toEqual({ checkin: { sleep: 2 } });
  });

  it('keeps the routine and asks nothing of the plan after a skip', async () => {
    await saveAnswer(mockDb, U, today, { sleep_quality: 2 });
    await saveSleepRecord(mockDb, U, { dayKey: today, skipped: true, src: 'welcome' });
    const { settings, extras } = await loadPlanInputs(mockDb, U, today);
    expect(settings.wake).toBe('06:30');
    expect(extras).toEqual({});
  });

  it('still reads an older 0 to 10 check-in answer', async () => {
    await saveAnswer(mockDb, U, today, { sleep_quality: 3 });
    const { extras } = await loadPlanInputs(mockDb, U, today);
    expect(extras).toEqual({ checkin: { sleep: 2 } });
  });

  it('passes How I feel answers to the plan as signals', async () => {
    const at = new Date(2026, 11, 12, 9, 0);
    await addFeel(mockDb, U, { thirst: 2, urine: 5, note: 'Long day' }, at, at);
    const { extras } = await loadPlanInputs(mockDb, U, today);
    expect(extras.signals?.map((s) => s.kind)).toEqual(['urine', 'thirst']);
  });
});
