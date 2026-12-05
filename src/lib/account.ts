import { supabase } from './supabase';
import { getDb } from '../db';
import { syncNow } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { clearPin } from '../lock/pin';
import { resyncCustomReminders } from '../reminders/customSync';

const LOCAL_TABLES = ['water_logs', 'check_ins', 'food_logs', 'supplement_logs', 'notes', 'todos', 'presets', 'activity_logs', 'body_signals', 'reminders', 'sync_queue', 'profile'];

/** Sends unsent changes first (so nothing is lost if the person changes their mind), then asks the server to delete in 7 days. */
export async function requestAccountDeletion(userId: string): Promise<boolean> {
  const db = await getDb();
  const synced = await syncNow(db, supabaseRemote, userId);
  if (!synced.ok) return false;
  const { error } = await supabase.rpc('request_account_deletion');
  if (error) return false;
  // Remove this person's data from the phone. Signing in again within 7 days restores it from the server.
  await db.transaction(async (tx) => {
    for (const table of LOCAL_TABLES) await tx.run(`DELETE FROM ${table} WHERE user_id = ?`, [userId]);
    await tx.run("DELETE FROM settings WHERE key LIKE ?", [`%${userId}%`]);
  });
  // No reminders keep ringing and no PIN is left behind for an account being deleted.
  await resyncCustomReminders(userId).catch(() => undefined);
  await clearPin(userId).catch(() => undefined);
  return true;
}

/** Signing in again cancels a pending deletion. Quiet: errors are ignored and retried next start. */
export async function cancelAccountDeletion(): Promise<void> {
  try { await supabase.rpc('cancel_account_deletion'); } catch { /* offline: try next time */ }
}

export async function sendFeedback(userId: string, kind: 'feature' | 'bug', message: string, appVersion: string): Promise<boolean> {
  const text = message.trim().slice(0, 1000);
  if (!text) return false;
  const { error } = await supabase.from('feedback').insert({ user_id: userId, kind, message: text, app_version: appVersion });
  return !error;
}
