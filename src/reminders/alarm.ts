import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Reminders that vibrate on silent. Android skips a notification's vibration while the phone is on silent,
// so when "Vibrate on silent" is on, each reminder also gets a quiet alarm at the same time. When it goes off
// on silent, the phone vibrates as an alarm. Native side: modules/parn-alarm.

type Native = {
  schedule(id: string, atMs: number, daily: boolean): void;
  cancelPrefix(prefix: string): void;
  scheduledIds(): string[];
};

let native: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('ParnAlarm') : null;

/** Tests only: swap the native module. */
export function setAlarmNativeForTests(n: Native | null): void {
  native = n;
}

export type Buzz = { id: string; at: Date; daily?: boolean };

/** Makes the quiet alarms for one kind of reminder (by id prefix) match `wanted`. Off, or no native module: removes them. */
export function mirrorBuzzes(prefix: string, wanted: Buzz[], on: boolean, now: Date = new Date()): void {
  if (!native) return;
  try {
    native.cancelPrefix(prefix);
    if (!on) return;
    for (const b of wanted) {
      if (!b.daily && b.at.getTime() <= now.getTime()) continue;
      native.schedule(b.id, b.at.getTime(), !!b.daily);
    }
  } catch {
    // A missing alarm only means no vibration on silent; the notification itself still comes.
  }
}

/** The next time a daily reminder at hour:minute comes, from now. */
export function nextDaily(hour: number, minute: number, now: Date): Date {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at;
}
