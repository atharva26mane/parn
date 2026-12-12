// The live parts of account deletion: Supabase, sync, reminders and the PIN.
import { getDb } from '../db';
import { syncNow } from '../sync/engine';
import { supabaseRemote } from '../sync/supabaseRemote';
import { cancelWaterReminders } from '../reminders';
import { resyncCustomReminders } from '../reminders/customSync';
import { clearPin } from '../lock/pinStore';
import { supabase } from './supabase';
import { requestAccountDeletion, type DeletionResult } from './account';

export async function deleteMyAccount(userId: string): Promise<DeletionResult> {
  const db = await getDb();
  return requestAccountDeletion(db, userId, {
    sync: () => syncNow(db, supabaseRemote, userId),
    request: async () => (await supabase.rpc('request_account_deletion')).error?.message ?? null,
    afterwards: async () => {
      await cancelWaterReminders().catch(() => undefined);
      await resyncCustomReminders(userId).catch(() => undefined);
      await clearPin(userId).catch(() => undefined);
    },
  });
}

/** Signing in again cancels a pending deletion. Quiet: an error is tried again on the next start. */
export async function cancelAccountDeletion(): Promise<void> {
  try { await supabase.rpc('cancel_account_deletion'); } catch { /* offline: next start */ }
}

/** Sends every unsent change. Forgot PIN uses this so nothing is lost when it signs out. */
export async function everythingSaved(userId: string): Promise<boolean> {
  const db = await getDb();
  return (await syncNow(db, supabaseRemote, userId).catch(() => ({ ok: false }))).ok;
}
