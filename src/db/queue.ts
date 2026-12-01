import type { Db, QueueItem, SyncOperation, SyncTable } from './types';

/** Call inside the same transaction as the data write so a change and its queue entry are never split. */
export async function enqueue(
  tx: Db,
  userId: string,
  operation: SyncOperation,
  table: SyncTable,
  rowId: string,
  row: object,
  now: Date = new Date(),
): Promise<void> {
  await tx.run(
    'INSERT INTO sync_queue (user_id, operation, table_name, row_id, payload, attempts, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    [userId, operation, table, rowId, JSON.stringify(row), now.toISOString()],
  );
}

export function listQueue(db: Db, userId: string): Promise<QueueItem[]> {
  return db.all<QueueItem>('SELECT * FROM sync_queue WHERE user_id = ? ORDER BY id ASC', [userId]);
}

export function nextQueueItem(db: Db, userId: string): Promise<QueueItem | null> {
  return db.first<QueueItem>('SELECT * FROM sync_queue WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
}

export async function pendingCount(db: Db, userId: string): Promise<number> {
  const row = await db.first<{ c: number }>('SELECT COUNT(*) AS c FROM sync_queue WHERE user_id = ?', [userId]);
  return row?.c ?? 0;
}

/** Next queued change, skipping tables that already failed this run (so their later changes cannot overtake). */
export function nextQueueItemExcluding(db: Db, userId: string, skipTables: readonly string[]): Promise<QueueItem | null> {
  if (skipTables.length === 0) return nextQueueItem(db, userId);
  return db.first<QueueItem>(
    `SELECT * FROM sync_queue WHERE user_id = ? AND table_name NOT IN (${skipTables.map(() => '?').join(', ')}) ORDER BY id ASC LIMIT 1`,
    [userId, ...skipTables],
  );
}
