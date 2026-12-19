// Deleting a Parn account, with a 7-day grace (server functions from migration 0008).
// First every unsent change is sent, so nothing is lost if the person changes their mind. Then the server is asked
// to delete the account in 7 days, and this person's data is removed from the phone. Signing in again within
// 7 days cancels the request and brings the data back from the server.
import type { Db } from '../db/types';
import type { SyncResult } from '../sync/engine';

/** Every phone table that holds a person's rows. */
export const USER_TABLES = ['water_logs', 'check_ins', 'food_logs', 'supplement_logs', 'notes', 'todos', 'presets', 'activity_logs', 'body_signals', 'reminders', 'sleep_logs', 'feel_logs', 'entries', 'medicines', 'habits', 'habit_ticks', 'ai_memory', 'fav_meals', 'plans', 'sync_queue', 'profile'] as const;

export type DeletionDeps = {
  sync: () => Promise<SyncResult>;
  /** Calls the server function request_account_deletion. Resolves an error text or null. */
  request: () => Promise<string | null>;
  /** Phone-only tidy up after the data is gone: reminders, PIN. Failures are ignored. */
  afterwards: () => Promise<void>;
};

export type DeletionResult = 'ok' | 'offline' | 'failed';

/** Removes one person's rows and settings from the phone. */
export async function wipeUserData(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    for (const table of USER_TABLES) await tx.run(`DELETE FROM ${table} WHERE user_id = ?`, [userId]);
    await tx.run('DELETE FROM settings WHERE key LIKE ?', [`%${userId}%`]);
  });
}

export async function requestAccountDeletion(db: Db, userId: string, deps: DeletionDeps): Promise<DeletionResult> {
  const synced = await deps.sync().catch(() => ({ ok: false as const, error: 'sync' }));
  if (!synced.ok) return 'offline';
  const error = await deps.request().catch(() => 'request');
  if (error) return 'failed';
  await wipeUserData(db, userId);
  await deps.afterwards().catch(() => undefined);
  return 'ok';
}
