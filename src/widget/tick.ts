// The 15-minute widget tick (Daily Log Next's Wp2Widgets.tick / WidgetUtil.tick): Android's own widget update comes
// only every 30 minutes, so the next sip could be 30 minutes stale. A native inexact repeating alarm in parn-alarm
// asks the widgets to update about every 15 minutes, without waking the phone, while a water widget is on the home
// screen. Each update runs the widget task (task.tsx), which refreshes the numbers.
// The native side (`startWidgetTick` / `stopWidgetTick`) may not be in this build yet: then every call does nothing.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { getWidgetInfo } from 'react-native-android-widget';
import { SIGNALS_WIDGET } from './MoreWidgets';
import { NEXT_SIP_WIDGET } from './NextSipWidget';
import { TIMELINE_WIDGET } from './TimelineWidget';
import { WIDGET_NAMES } from './WaterWidget';

export const TICK_MS = 15 * 60_000;
/** The widgets whose words go stale with time (the next sip, "in 20 min", the now line). */
export const TICK_WIDGETS = [NEXT_SIP_WIDGET, TIMELINE_WIDGET, SIGNALS_WIDGET, ...Object.values(WIDGET_NAMES)];

type TickNative = { startWidgetTick?: (...args: unknown[]) => unknown; stopWidgetTick?: () => unknown };

let native: TickNative | null | undefined;
const getNative = (): TickNative | null => {
  if (native === undefined) native = Platform.OS === 'android' ? requireOptionalNativeModule<TickNative>('ParnAlarm') : null;
  return native;
};

/** Tests only: swap the native module. */
export function setTickNativeForTests(n: TickNative | null | undefined): void {
  native = n;
}

/** Starts or stops the tick. False when this build has no native tick (nothing happens then). Never throws. */
export function setWidgetTick(on: boolean): boolean {
  const n = getNative();
  try {
    if (on) {
      if (typeof n?.startWidgetTick !== 'function') return false;
      try {
        n.startWidgetTick();
      } catch {
        // A native side that wants the interval.
        n.startWidgetTick(TICK_MS);
      }
      return true;
    }
    if (typeof n?.stopWidgetTick !== 'function') return false;
    n.stopWidgetTick();
    return true;
  } catch {
    return false;
  }
}

/** True when one of the ticking widgets is on the home screen. */
export async function tickWidgetsShown(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const found = await Promise.all(TICK_WIDGETS.map((name) => getWidgetInfo(name).then((l) => l.length > 0).catch(() => false)));
  return found.some(Boolean);
}

/**
 * Runs the tick while a ticking widget is on the home screen, and stops it when the last one is removed.
 * `force` skips the check (false after sign-out). Never throws.
 */
export async function syncWidgetTick(force?: boolean): Promise<void> {
  const n = getNative();
  if (typeof n?.startWidgetTick !== 'function' && typeof n?.stopWidgetTick !== 'function') return;
  const on = force ?? (await tickWidgetsShown().catch(() => false));
  setWidgetTick(on);
}
