import { dayKey } from '../lib/day';
import { newId } from '../lib/id';
import { EDIT_WINDOW_DAYS, LogError } from './logs';
import { DAILY_COLUMNS, toRemoteRow } from './dailyTables';
import { enqueue } from './queue';
import type { DailyTable, Db } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;
type Row = Record<string, string | number | null>;

/** Trim; empty is blocked, too long is blocked. Never silently cuts text. */
export function cleanText(value: string | null | undefined, max: number, optional = false): string | null {
  const v = (value ?? '').trim();
  if (v === '') {
    if (optional) return null;
    throw new LogError('empty');
  }
  if ([...v].length > max) throw new LogError('tooLong');
  return v;
}

export function checkTime(d: Date): void {
  if (Number.isNaN(d.getTime())) throw new LogError('invalidTime');
}

/** Editable for 30 days from when the entry happened (same rule as water). */
export function canEditRow(row: { logged_at?: string | null; created_at: string }, now: Date = new Date()): boolean {
  return now.getTime() - new Date(row.logged_at ?? row.created_at).getTime() <= EDIT_WINDOW_DAYS * DAY_MS;
}

export async function getOwnedRow<T>(tx: Db, table: DailyTable, userId: string, id: string): Promise<T> {
  const row = await tx.first<T>(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!row) throw new LogError('notFound');
  return row;
}

/** Insert a row and queue it. Call inside a transaction. `key` is the day the row belongs to. */
export async function insertRow<T>(tx: Db, table: DailyTable, userId: string, key: string, values: Row, now: Date, id?: string): Promise<T> {
  const stamp = now.toISOString();
  const row = { id: id ?? newId(), user_id: userId, day_key: key, ...values, created_at: stamp, updated_at: stamp, deleted_at: null } as Row;
  const cols = Object.keys(row);
  await tx.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c]));
  await enqueue(tx, userId, 'insert', table, row.id as string, toRemoteRow(row), now);
  return row as unknown as T;
}

/** Save changed columns and queue the new row. `loggedAt` changes also move day_key (4 AM rule). */
export async function updateRow<T>(tx: Db, table: DailyTable, userId: string, id: string, changes: Row, now: Date, op: 'update' | 'delete' | 'restore' = 'update'): Promise<T> {
  const current = await getOwnedRow<Row>(tx, table, userId, id);
  const next: Row = { ...current, ...changes, updated_at: now.toISOString() };
  if (typeof changes.logged_at === 'string') next.day_key = dayKey(changes.logged_at);
  const cols = [...DAILY_COLUMNS[table], 'day_key', 'updated_at', 'deleted_at'];
  await tx.run(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? AND user_id = ?`, [...cols.map((c) => next[c]), id, userId]);
  await enqueue(tx, userId, op, table, id, toRemoteRow(next), now);
  return next as unknown as T;
}

/** Edit with the 30-day rule: both the old and the new time must be inside the window. */
export function editRow<T>(db: Db, table: DailyTable, userId: string, id: string, changes: Row, now: Date = new Date()): Promise<T> {
  return db.transaction(async (tx) => {
    const current = await getOwnedRow<{ logged_at?: string; created_at: string }>(tx, table, userId, id);
    if (!canEditRow(current, now)) throw new LogError('tooOld');
    if (typeof changes.logged_at === 'string' && !canEditRow({ logged_at: changes.logged_at, created_at: current.created_at }, now)) throw new LogError('tooOld');
    return updateRow<T>(tx, table, userId, id, changes, now);
  });
}

/** Soft delete only. */
export function deleteRow<T>(db: Db, table: DailyTable, userId: string, id: string, now: Date = new Date()): Promise<T> {
  return db.transaction((tx) => updateRow<T>(tx, table, userId, id, { deleted_at: now.toISOString() }, now, 'delete'));
}

/** The 5-second undo. */
export function restoreRow<T>(db: Db, table: DailyTable, userId: string, id: string, now: Date = new Date()): Promise<T> {
  return db.transaction(async (tx) => {
    const current = await getOwnedRow<{ deleted_at: string | null }>(tx, table, userId, id);
    if (current.deleted_at === null) throw new LogError('notDeleted');
    return updateRow<T>(tx, table, userId, id, { deleted_at: null }, now, 'restore');
  });
}

/** Live rows for day keys in [fromKey, toKey], oldest first. */
export function listRowsBetween<T>(db: Db, table: DailyTable, userId: string, fromKey: string, toKey: string): Promise<T[]> {
  return db.all<T>(`SELECT * FROM ${table} WHERE user_id = ? AND deleted_at IS NULL AND day_key >= ? AND day_key <= ? ORDER BY created_at ASC`, [userId, fromKey, toKey]);
}
