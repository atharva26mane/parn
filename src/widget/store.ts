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

export async function writeSnapshot(s: WidgetSnapshot): Promise<void> {
  let value = encodeSnapshot(s);
  if (value.length > MAX_SNAPSHOT_BYTES) value = encodeSnapshot({ ...s, l: [] });
  await SecureStore.setItemAsync(KEY, value);
}

export async function clearSnapshot(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Nothing stored.
  }
}
