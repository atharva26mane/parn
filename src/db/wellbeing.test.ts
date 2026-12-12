import { createTestDb } from './testDb';
import type { Db } from './types';
import { addFeel, getLastAnsweredSleep, getSleepRecord, listFeelSince, removeWellbeing, saveSleepRecord, sleepRow, updateSleepRecord, WellbeingError } from './wellbeing';

jest.mock('../lib/id', () => {
  let n = 0;
  return { newId: () => `id-${++n}` };
});
const U = 'user-a';
const now = new Date(2026, 11, 12, 7, 50);
let db: Db;
beforeEach(async () => { db = await createTestDb(); });

describe('sleep record', () => {
  it('saves bedtime, wake time, hours and quality on the wake day', async () => {
    const r = await saveSleepRecord(db, U, { dayKey: '2026-12-12', bed: '23:30', wake: '07:00', quality: 4, src: 'welcome' }, now);
    expect(r).toMatchObject({ dayKey: '2026-12-12', bed: '23:30', wake: '07:00', hours: 7.5, quality: 4, skipped: false });
    expect(await getSleepRecord(db, U, '2026-12-12')).toEqual(r);
  });

  it('keeps a skip with no times, and the newest answer for a day wins', async () => {
    const first = await saveSleepRecord(db, U, { dayKey: '2026-12-12', bed: '23:00', wake: '06:30', quality: 3, src: 'welcome' }, now);
    const skip = await saveSleepRecord(db, U, { dayKey: '2026-12-12', bed: '23:00', skipped: true, src: 'welcome' }, new Date(now.getTime() + 1000));
    expect(skip).toMatchObject({ skipped: true, bed: null, wake: null, hours: null, quality: null });
    expect((await getSleepRecord(db, U, '2026-12-12'))?.id).toBe(skip.id);
    // Undo removes the new row and the earlier answer shows again.
    await removeWellbeing(db, U, 'sleep_logs', skip.id);
    expect((await getSleepRecord(db, U, '2026-12-12'))?.id).toBe(first.id);
    expect((await getLastAnsweredSleep(db, U, '2026-12-13'))?.id).toBe(first.id);
  });

  it('can be edited', async () => {
    const r = await saveSleepRecord(db, U, { dayKey: '2026-12-12', bed: '23:00', wake: '06:00', quality: 2, src: 'add' }, now);
    const e = await updateSleepRecord(db, U, r.id, { bed: '22:00', wake: '06:00', quality: 5 });
    expect(e).toMatchObject({ hours: 8, quality: 5, src: 'add' });
    expect(await getSleepRecord(db, U, '2026-12-12')).toMatchObject({ hours: 8, quality: 5 });
  });

  it('refuses bad input', () => {
    expect(() => sleepRow(U, { dayKey: '2026-12-12', quality: 6, src: 'add' }, now)).toThrow(WellbeingError);
    expect(() => sleepRow(U, { dayKey: '2026-12-12', bed: '25:00', src: 'add' }, now)).toThrow(WellbeingError);
    expect(() => sleepRow(U, { dayKey: '2026-12-12', src: 'add' }, now)).toThrow(WellbeingError);
  });
});

describe('How I feel', () => {
  it('keeps the answers as data, not a note', async () => {
    const f = await addFeel(db, U, { thirst: 2, headache: 1, urine: 4, mood: 3, note: '  Long day ' }, null, now);
    expect(f.answers).toEqual({ thirst: 2, headache: 1, urine: 4, mood: 3, note: 'Long day' });
    expect(await listFeelSince(db, U, new Date(now.getTime() - 60_000))).toEqual([f]);
    await removeWellbeing(db, U, 'feel_logs', f.id);
    expect(await listFeelSince(db, U, new Date(0))).toEqual([]);
  });

  it('refuses an empty answer', async () => {
    await expect(addFeel(db, U, { note: ' ' }, null, now)).rejects.toThrow(WellbeingError);
  });
});
