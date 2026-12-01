import * as SecureStore from 'expo-secure-store';

// "Last widget tap" line for Settings. Stored encrypted. Holds only a time, a result and a short reason code:
// no amounts, no user id, no health data.
const KEY = 'parn_widget_last_tap';
export type TapResult = 'logged' | 'opened' | 'failed';
export type TapReason = 'saved' | 'already_logged' | 'stale' | 'bad_link' | 'save_failed' | 'signed_out' | 'onboarding' | 'received' | 'open_only';
export type LastTap = { at: number; result: TapResult; reason: TapReason };

const listeners = new Set<() => void>();
/** Settings listens here so the line updates while the screen is already open. */
export function onLastTapChanged(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export async function writeLastTap(tap: LastTap): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(tap));
  } catch {
    // Diagnostics must never break a tap.
  }
  listeners.forEach((fn) => fn());
}

export async function readLastTap(): Promise<LastTap | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<LastTap>) : null;
    return v && typeof v.at === 'number' && v.result && v.reason ? (v as LastTap) : null;
  } catch {
    return null;
  }
}
