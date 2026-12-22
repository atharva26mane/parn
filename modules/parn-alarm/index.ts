import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Parn's own native module (android/…/ParnAlarmModule.kt): the functions added for Settings tests and the home
// screen widgets. Reminders use the same module through src/reminders/alarm.ts, call.ts and health.ts.
// Android only; elsewhere, or when the module is missing, every call here does nothing and returns a safe value.

export type ParnAlarmExtras = {
  /** Shows one call-like alert now (the alert screen opens). `spec` is the CallSpec JSON; use data {"kind":"test"}. */
  testCall(spec: string): string;
  /** Vibrates once now, the way a reminder does on silent. */
  testBuzz(): void;
  /** A 15-minute widget refresh while a widget that shows the time is on the home screen. Safe to call often. */
  startWidgetTick(): void;
  stopWidgetTick(): void;
};

function load(): ParnAlarmExtras | null {
  if (Platform.OS !== 'android') return null;
  const m = requireOptionalNativeModule<ParnAlarmExtras>('ParnAlarm');
  // An older build of the app may have the module without these functions.
  return m && typeof m.startWidgetTick === 'function' ? m : null;
}

let native: ParnAlarmExtras | null = load();

/** Tests only: swap the native module. */
export function setParnAlarmNativeForTests(n: ParnAlarmExtras | null): void {
  native = n;
}

/** The phone can show a test call-like alert and buzz (Android with this build's native module). */
export function nativeTestsAvailable(): boolean {
  return !!native;
}

/** "Try a call-like alert": shows one now. Returns its id, or null when it could not be shown. */
export function testCall(spec: object | string): string | null {
  if (!native) return null;
  try {
    return native.testCall(typeof spec === 'string' ? spec : JSON.stringify(spec));
  } catch {
    return null;
  }
}

/** "Test the silent buzz": vibrates once now. Returns false when it could not. */
export function testBuzz(): boolean {
  if (!native) return false;
  try {
    native.testBuzz();
    return true;
  } catch {
    return false;
  }
}

/**
 * Turns on the 15-minute widget refresh. Call it whenever widgets are drawn (for example after refreshWidget):
 * the tick stops by itself when no widget that shows the time is on the home screen.
 */
export function startWidgetTick(): void {
  try {
    native?.startWidgetTick();
  } catch {
    // Without the tick the widgets still get Android's own 30-minute update.
  }
}

export function stopWidgetTick(): void {
  try {
    native?.stopWidgetTick();
  } catch {
    // Nothing to stop.
  }
}
