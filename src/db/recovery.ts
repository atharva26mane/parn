import * as SecureStore from 'expo-secure-store';

const KEY = 'parn_last_data_recovery';

export type RecoveryResult = 'restored' | 'waiting' | 'failed';
export type RecoveryReason = 'key_mismatch';
export type RecoveryDiagnostic = { at: number; result: RecoveryResult; reason: RecoveryReason };

export function isKeyMismatchError(error: unknown): boolean {
  const value = error as { code?: unknown; message?: unknown } | null;
  return value?.code === 26 || value?.code === '26' ||
    (typeof value?.message === 'string' && value.message.toLowerCase().includes('file is not a database'));
}

export async function writeRecoveryDiagnostic(diagnostic: RecoveryDiagnostic): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(diagnostic));
  } catch {
    // Diagnostics must never affect opening or restoring the database.
  }
}

export async function readRecoveryDiagnostic(): Promise<RecoveryDiagnostic | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const value = raw ? JSON.parse(raw) as Partial<RecoveryDiagnostic> : null;
    return value && typeof value.at === 'number' &&
      (value.result === 'restored' || value.result === 'waiting' || value.result === 'failed') &&
      value.reason === 'key_mismatch' ? value as RecoveryDiagnostic : null;
  } catch {
    return null;
  }
}
