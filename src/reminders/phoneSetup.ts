// Phone setup for reminders (Daily Log Next PhoneSetupPlugin): exact alarms ("Alarms and reminders"), running in the
// background (Android's battery optimisation question) and the silent-buzz test. Native side: modules/parn-alarm
// (ParnAlarmModule.kt, Exact.kt). Android only; elsewhere, or on an older build without these functions, every call
// does nothing and the checks answer "allowed", so no red line shows for something Parn cannot ask.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

type Native = {
  canExactAlarms?: () => boolean;
  openExactAlarmSettings?: () => boolean;
  ignoringBattery?: () => boolean;
  askBattery?: () => boolean;
  openBattery?: () => boolean;
  testBuzz?: () => void;
};

let native: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('ParnAlarm') : null;

/** Tests only: swap the native module. */
export function setPhoneSetupNativeForTests(n: Native | null): void {
  native = n;
}

function call<T>(fn: keyof Native, fallback: T): T {
  const f = native?.[fn] as (() => T) | undefined;
  if (typeof f !== 'function') return fallback;
  try {
    return f.call(native);
  } catch {
    return fallback;
  }
}

/** Exact alarms can be asked for here (Android with this build's module). */
export function exactAvailable(): boolean {
  return typeof native?.canExactAlarms === 'function';
}

/** Android 12+: "Alarms and reminders" is on for Parn. True where it cannot be read. */
export function canExactAlarms(): boolean {
  return call('canExactAlarms', true);
}

/** Opens Parn's "Alarms and reminders" switch. False when it could not open. */
export function openExactAlarmSettings(): boolean {
  return call('openExactAlarmSettings', false);
}

/** The run-in-the-background question can be asked here. */
export function batteryAskAvailable(): boolean {
  return typeof native?.askBattery === 'function';
}

/** The phone lets Parn run in the background (battery optimisation off). True where it cannot be read. */
export function ignoringBattery(): boolean {
  return call('ignoringBattery', true);
}

/** Phone setup, "Run in the background" Allow: Android's question (or its battery list). False when nothing opened. */
export function askBattery(): boolean {
  return call('askBattery', false);
}

/** Health check Fix for Battery: the question while Parn is optimised, else App info. False when nothing opened. */
export function openBattery(): boolean {
  return call('openBattery', false);
}

/** The silent-buzz test can run here. */
export function buzzTestAvailable(): boolean {
  return typeof native?.testBuzz === 'function';
}

/** "Test the silent buzz": vibrates once now, the way a reminder does on silent. False when it could not. */
export function testBuzz(): boolean {
  if (typeof native?.testBuzz !== 'function') return false;
  try {
    native.testBuzz();
    return true;
  } catch {
    return false;
  }
}
