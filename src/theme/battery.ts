// Battery saver source (Parn rule 9: animations turn static in battery saver). App.tsx passes `!useBatterySaver()` to
// <MotionProvider>, so every part that checks useMotionEnabled() goes still while the phone is in battery saver.
// Android's Power saving mode comes from expo-battery (isLowPowerModeEnabledAsync + its listener). On web, in tests,
// or on a build without the native module, it stays false and only the phone's Reduce Motion stops movement.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

type BatteryApi = {
  isLowPowerModeEnabledAsync(): Promise<boolean>;
  addLowPowerModeListener(cb: (e: { lowPowerMode: boolean }) => void): { remove(): void };
};

function load(): BatteryApi | null {
  if (Platform.OS === 'web' || process.env.JEST_WORKER_ID) return null;
  try {
    // Loaded lazily: requiring it throws where the native module is missing (an older build).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-battery') as BatteryApi;
  } catch {
    return null;
  }
}

let api: BatteryApi | null | undefined;
let low = false;
let sub: { remove(): void } | null = null;
const subs = new Set<() => void>();

function set(v: boolean): void {
  if (v === low) return;
  low = v;
  subs.forEach((f) => f());
}

function start(): void {
  if (api === undefined) api = load();
  if (!api || sub) return;
  try {
    sub = api.addLowPowerModeListener((e) => set(!!e.lowPowerMode));
    api.isLowPowerModeEnabledAsync().then((v) => set(!!v), () => undefined);
  } catch {
    sub = null;
  }
}

function subscribe(f: () => void): () => void {
  subs.add(f);
  start();
  return () => {
    subs.delete(f);
    if (!subs.size && sub) {
      sub.remove();
      sub = null;
    }
  };
}

/** Tests only: swap the battery API (null = none) and reset the state. */
export function setBatteryApiForTests(next: BatteryApi | null): void {
  sub?.remove();
  sub = null;
  api = next;
  low = false;
}

/** True while the phone is in battery saver (Android Power saving mode). Always false where it can't be read. */
export function useBatterySaver(): boolean {
  return useSyncExternalStore(subscribe, () => low, () => false);
}
