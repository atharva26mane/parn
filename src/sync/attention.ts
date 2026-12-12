import { type SyncStatus } from './engine';

/** How long unsent changes may wait before Home shows the Waiting label. Short gaps (offline for a bit) are normal. */
export const SYNC_ATTENTION_MS = 30 * 60 * 1000;

/**
 * The Waiting label on Home means: some logs are saved only on this phone and have not reached your account yet.
 * Logs are never lost while they wait, so the label shows only when that has gone on too long:
 * there are unsent changes and the last good sync was over 30 minutes ago (or never).
 */
export function syncNeedsAttention(status: SyncStatus, now: number): boolean {
  if (status.pending <= 0) return false;
  if (!status.lastSyncAt) return true;
  const last = Date.parse(status.lastSyncAt);
  return Number.isNaN(last) || now - last > SYNC_ATTENTION_MS;
}
