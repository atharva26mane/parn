import { finishCheckIn, getCheckIn, saveAnswer, skipCheckIn } from './checkins';
import { listQueue } from './queue';
import { createTestDb } from './testDb';
import type { Db } from './types';

const U = 'user-a';
const DAY = '2026-11-29';
const T = (m: number) => new Date(2026, 10, 29, 8, m);
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

describe('check-in storage', () => {
  it('saves each answer as it comes, status in_progress, one row, one queue entry per write', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 7 }, T(0));
    await saveAnswer(db, U, DAY, { night_wakeups: 1 }, T(1));
    const row = await getCheckIn(db, U, DAY);
    expect(row).toMatchObject({ sleep_quality: 7, night_wakeups: 1, breakfast: null, status: 'in_progress' });
    expect((await db.all('SELECT * FROM check_ins')).length).toBe(1);
    expect((await listQueue(db, U)).map((q) => q.operation)).toEqual(['insert', 'update']);
  });

  it('finish makes it done with 4 answers', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 7 }, T(0));
    await saveAnswer(db, U, DAY, { night_wakeups: 4 }, T(1));
    await saveAnswer(db, U, DAY, { breakfast: 'not_yet' }, T(2));
    await saveAnswer(db, U, DAY, { energy: 6 }, T(3));
    expect(await finishCheckIn(db, U, DAY, T(4))).toMatchObject({ status: 'done', sleep_quality: 7, night_wakeups: 4, breakfast: 'not_yet', energy: 6 });
  });

  it('skip ends the day, keeps earlier answers', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 5 }, T(0));
    expect(await skipCheckIn(db, U, DAY, T(1))).toMatchObject({ status: 'skipped', sleep_quality: 5 });
    expect(await skipCheckIn(db, U, '2026-11-30', T(2))).toMatchObject({ status: 'skipped' });
  });

  it('editing a done check-in keeps it done, even if abandoned or skipped', async () => {
    await saveAnswer(db, U, DAY, { sleep_quality: 7, night_wakeups: 0, breakfast: 'yes', energy: 6 }, T(0));
    await finishCheckIn(db, U, DAY, T(1));
    expect((await saveAnswer(db, U, DAY, { energy: 2 }, T(2))).status).toBe('done');
    expect((await skipCheckIn(db, U, DAY, T(3))).status).toBe('done');
    expect((await getCheckIn(db, U, DAY))?.energy).toBe(2);
    expect((await db.all('SELECT * FROM check_ins')).length).toBe(1); // never a second row
  });

  it('editing a skipped day keeps it skipped until finished', async () => {
    await skipCheckIn(db, U, DAY, T(0));
    expect((await saveAnswer(db, U, DAY, { sleep_quality: 3 }, T(1))).status).toBe('skipped');
    expect((await finishCheckIn(db, U, DAY, T(2))).status).toBe('done');
  });

  it('rejects out-of-range answers', async () => {
    await expect(saveAnswer(db, U, DAY, { sleep_quality: 11 }, T(0))).rejects.toThrow();
    await expect(saveAnswer(db, U, DAY, { night_wakeups: 5 }, T(0))).rejects.toThrow();
  });

  it('is private per user', async () => {
    await saveAnswer(db, U, DAY, { energy: 4 }, T(0));
    expect(await getCheckIn(db, 'user-b', DAY)).toBeNull();
  });

  it('stores water at night and rejects unknown values', async () => {
    await saveAnswer(db, U, DAY, { night_water: 'sips' }, T(0));
    expect((await getCheckIn(db, U, DAY))?.night_water).toBe('sips');
    await expect(saveAnswer(db, U, DAY, { night_water: 'bucket' as never }, T(1))).rejects.toThrow(RangeError);
  });
});
