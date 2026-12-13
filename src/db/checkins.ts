import { enqueue } from './queue';
import type { Breakfast, CheckIn, Db, NightWater } from './types';

export type Answers = { sleep_quality: number | null; night_wakeups: number | null; breakfast: Breakfast | null; energy: number | null; night_water: NightWater | null };
export type AnswerChange = Partial<Answers>;

export const BREAKFAST_VALUES: readonly Breakfast[] = ['yes', 'not_yet', 'skipping'];
export const NIGHT_WATER_VALUES: readonly NightWater[] = ['none', 'sips', 'glass', 'more'];

function validate(c: AnswerChange): void {
  const inRange = (v: number | null | undefined, max: number) => v == null || (Number.isInteger(v) && v >= 0 && v <= max);
  if (!inRange(c.sleep_quality, 10) || !inRange(c.energy, 10) || !inRange(c.night_wakeups, 4)) throw new RangeError('invalid answer');
  if (c.breakfast != null && !BREAKFAST_VALUES.includes(c.breakfast)) throw new RangeError('invalid answer');
  if (c.night_water != null && !NIGHT_WATER_VALUES.includes(c.night_water)) throw new RangeError('invalid answer');
}

export function getCheckIn(db: Db, userId: string, dayKey: string): Promise<CheckIn | null> {
  return db.first<CheckIn>('SELECT * FROM check_ins WHERE user_id = ? AND day_key = ? AND deleted_at IS NULL', [userId, dayKey]);
}

export function getCheckInsBetween(db: Db, userId: string, fromKey: string, toKey: string): Promise<CheckIn[]> {
  return db.all<CheckIn>(
    'SELECT * FROM check_ins WHERE user_id = ? AND day_key >= ? AND day_key <= ? AND deleted_at IS NULL ORDER BY day_key',
    [userId, fromKey, toKey],
  );
}

async function write(
  db: Db,
  userId: string,
  dayKey: string,
  now: Date,
  change: AnswerChange,
  nextStatus: (current: CheckIn | null) => CheckIn['status'],
): Promise<CheckIn> {
  validate(change);
  return db.transaction(async (tx) => {
    const stamp = now.toISOString();
    const current = await tx.first<CheckIn>('SELECT * FROM check_ins WHERE user_id = ? AND day_key = ?', [userId, dayKey]);
    const next: CheckIn = {
      user_id: userId,
      day_key: dayKey,
      sleep_quality: current?.sleep_quality ?? null,
      night_wakeups: current?.night_wakeups ?? null,
      breakfast: current?.breakfast ?? null,
      energy: current?.energy ?? null,
      night_water: current?.night_water ?? null,
      ...change,
      status: nextStatus(current),
      created_at: current?.created_at ?? stamp,
      updated_at: stamp,
      deleted_at: null,
    };
    await tx.run(
      `INSERT INTO check_ins (user_id, day_key, sleep_quality, night_wakeups, breakfast, energy, night_water, status, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT(user_id, day_key) DO UPDATE SET sleep_quality = excluded.sleep_quality, night_wakeups = excluded.night_wakeups,
         breakfast = excluded.breakfast, energy = excluded.energy, night_water = excluded.night_water, status = excluded.status,
         updated_at = excluded.updated_at, deleted_at = NULL`,
      [userId, dayKey, next.sleep_quality, next.night_wakeups, next.breakfast, next.energy, next.night_water, next.status, next.created_at, stamp],
    );
    await enqueue(tx, userId, current ? 'update' : 'insert', 'check_ins', dayKey, next, now);
    return next;
  });
}

/**
 * Saves one answer. A done or skipped check-in keeps its status while it is being edited,
 * so abandoning an edit never makes it pop up again. Only a missing row becomes in_progress.
 */
export function saveAnswer(db: Db, userId: string, dayKey: string, change: AnswerChange, now: Date = new Date()): Promise<CheckIn> {
  return write(db, userId, dayKey, now, change, (c) => c?.status ?? 'in_progress');
}

/** Skip ends today's check-in. Editing an already-done check-in never turns it into "skipped". */
export function skipCheckIn(db: Db, userId: string, dayKey: string, now: Date = new Date()): Promise<CheckIn> {
  return write(db, userId, dayKey, now, {}, (c) => (c?.status === 'done' ? 'done' : 'skipped'));
}

export function finishCheckIn(db: Db, userId: string, dayKey: string, now: Date = new Date()): Promise<CheckIn> {
  return write(db, userId, dayKey, now, {}, () => 'done');
}

/** Undo of a finished morning welcome: the sleep answer goes and today's check-in is open again. */
export function reopenCheckIn(db: Db, userId: string, dayKey: string, now: Date = new Date()): Promise<CheckIn> {
  return write(db, userId, dayKey, now, { sleep_quality: null }, () => 'in_progress');
}
