import { dayBoundsUtc } from '../lib/day';
import { newId } from '../lib/id';
import { enqueue } from './queue';
import { DRINK_TYPES, type Db, type DrinkType, type WaterLog } from './types';

export const EDIT_WINDOW_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export type LogErrorCode = 'invalidAmount' | 'invalidDrink' | 'invalidTime' | 'notFound' | 'tooOld' | 'notDeleted' | 'empty' | 'tooLong' | 'invalidMeal' | 'invalidDue';

export class LogError extends Error {
  constructor(public readonly code: LogErrorCode) {
    super(code);
    this.name = 'LogError';
  }
}

export type NewLog = {
  drinkType: DrinkType;
  amountMl: number;
  loggedAt?: Date;
  id?: string;
};

function checkAmount(ml: number): void {
  if (!Number.isInteger(ml) || ml <= 0) throw new LogError('invalidAmount');
}
function checkDrink(d: string): void {
  if (!(DRINK_TYPES as readonly string[]).includes(d)) throw new LogError('invalidDrink');
}
function checkTime(d: Date): void {
  if (Number.isNaN(d.getTime())) throw new LogError('invalidTime');
}

/** A log can be edited only if it was logged within the last 30 days. */
export function canEdit(log: Pick<WaterLog, 'logged_at'>, now: Date = new Date()): boolean {
  return now.getTime() - new Date(log.logged_at).getTime() <= EDIT_WINDOW_DAYS * DAY_MS;
}

async function getOwned(tx: Db, userId: string, id: string): Promise<WaterLog> {
  const row = await tx.first<WaterLog>('SELECT * FROM water_logs WHERE id = ? AND user_id = ?', [id, userId]);
  if (!row) throw new LogError('notFound');
  return row;
}

export async function addLog(db: Db, userId: string, input: NewLog, now: Date = new Date()): Promise<WaterLog> {
  checkAmount(input.amountMl);
  checkDrink(input.drinkType);
  const loggedAt = input.loggedAt ?? now;
  checkTime(loggedAt);
  const stamp = now.toISOString();
  const row: WaterLog = {
    id: input.id ?? newId(),
    user_id: userId,
    drink_type: input.drinkType,
    amount_ml: input.amountMl,
    logged_at: loggedAt.toISOString(),
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  };
  await db.transaction(async (tx) => {
    await tx.run(
      'INSERT INTO water_logs (id, user_id, drink_type, amount_ml, logged_at, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)',
      [row.id, row.user_id, row.drink_type, row.amount_ml, row.logged_at, row.created_at, row.updated_at],
    );
    await enqueue(tx, userId, 'insert', 'water_logs', row.id, row, now);
  });
  return row;
}

export type LogChanges = { drinkType?: DrinkType; amountMl?: number; loggedAt?: Date };

export async function editLog(
  db: Db,
  userId: string,
  id: string,
  changes: LogChanges,
  now: Date = new Date(),
): Promise<WaterLog> {
  if (changes.amountMl !== undefined) checkAmount(changes.amountMl);
  if (changes.drinkType !== undefined) checkDrink(changes.drinkType);
  if (changes.loggedAt !== undefined) checkTime(changes.loggedAt);
  return db.transaction(async (tx) => {
    const current = await getOwned(tx, userId, id);
    if (!canEdit(current, now)) throw new LogError('tooOld');
    const next: WaterLog = {
      ...current,
      drink_type: changes.drinkType ?? current.drink_type,
      amount_ml: changes.amountMl ?? current.amount_ml,
      logged_at: changes.loggedAt ? changes.loggedAt.toISOString() : current.logged_at,
      updated_at: now.toISOString(),
    };
    // The new time must also be inside the window, or the log could be moved out of reach.
    if (!canEdit(next, now)) throw new LogError('tooOld');
    await tx.run(
      'UPDATE water_logs SET drink_type = ?, amount_ml = ?, logged_at = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [next.drink_type, next.amount_ml, next.logged_at, next.updated_at, id, userId],
    );
    await enqueue(tx, userId, 'update', 'water_logs', id, next, now);
    return next;
  });
}

/** Soft delete only. The app never hard-deletes a log. */
export async function deleteLog(db: Db, userId: string, id: string, now: Date = new Date()): Promise<WaterLog> {
  return db.transaction(async (tx) => {
    const current = await getOwned(tx, userId, id);
    const stamp = now.toISOString();
    const next: WaterLog = { ...current, deleted_at: stamp, updated_at: stamp };
    await tx.run('UPDATE water_logs SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [
      stamp,
      stamp,
      id,
      userId,
    ]);
    await enqueue(tx, userId, 'delete', 'water_logs', id, next, now);
    return next;
  });
}

/** Undo a delete (the 5-second undo). */
export async function restoreLog(db: Db, userId: string, id: string, now: Date = new Date()): Promise<WaterLog> {
  return db.transaction(async (tx) => {
    const current = await getOwned(tx, userId, id);
    if (current.deleted_at === null) throw new LogError('notDeleted');
    const next: WaterLog = { ...current, deleted_at: null, updated_at: now.toISOString() };
    await tx.run('UPDATE water_logs SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?', [
      next.updated_at,
      id,
      userId,
    ]);
    await enqueue(tx, userId, 'restore', 'water_logs', id, next, now);
    return next;
  });
}

/** Live (not deleted) logs for one day key, oldest first. */
export function listLogsForDay(db: Db, userId: string, dayKeyValue: string): Promise<WaterLog[]> {
  const { start, end } = dayBoundsUtc(dayKeyValue);
  return db.all<WaterLog>(
    'SELECT * FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ? ORDER BY logged_at ASC',
    [userId, start, end],
  );
}

export async function countLiveLogs(db: Db, userId: string): Promise<number> {
  const row = await db.first<{ c: number }>(
    'SELECT COUNT(*) AS c FROM water_logs WHERE user_id = ? AND deleted_at IS NULL',
    [userId],
  );
  return row?.c ?? 0;
}

/** Live logs with logged time in [fromMs, toMs), oldest first. Used by the plan engine. */
export function logsBetween(db: Db, userId: string, fromMs: number, toMs: number): Promise<WaterLog[]> {
  return db.all<WaterLog>(
    'SELECT * FROM water_logs WHERE user_id = ? AND deleted_at IS NULL AND logged_at >= ? AND logged_at < ? ORDER BY logged_at ASC',
    [userId, new Date(fromMs).toISOString(), new Date(toMs).toISOString()],
  );
}
