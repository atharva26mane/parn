import * as SecureStore from 'expo-secure-store';
import { decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_BYTES, type WidgetSnapshot } from './snapshot';

const KEY = 'parn_widget_snapshot';

export async function readSnapshot(): Promise<WidgetSnapshot | null> {
  try {
    return decodeSnapshot(await SecureStore.getItemAsync(KEY));
  } catch {
    return null;
  }
}

/** Size in UTF-8 bytes (Hindi and Marathi letters take 3 bytes each). */
export function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
}

export async function writeSnapshot(s: WidgetSnapshot): Promise<void> {
  // Too big: drop the least needed parts first (last logs, then the strip, then to-do titles).
  let value = encodeSnapshot(s);
  if (byteLength(value) > MAX_SNAPSHOT_BYTES) value = encodeSnapshot({ ...s, l: [] });
  if (byteLength(value) > MAX_SNAPSHOT_BYTES) value = encodeSnapshot({ ...s, l: [], tl: undefined });
  if (byteLength(value) > MAX_SNAPSHOT_BYTES) value = encodeSnapshot({ ...s, l: [], tl: undefined, tt: undefined });
  await SecureStore.setItemAsync(KEY, value);
}

export async function clearSnapshot(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing stored.
  }
}
