import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Call-like alerts: a full-screen alert over the lock screen that vibrates until a button is pressed or its time runs
// out. Native side: modules/parn-alarm (Call.kt, CallActivity.kt). Android only; elsewhere every call here does nothing.

type Native = {
  scheduleCall(id: string, atMs: number, daily: boolean, spec: string): void;
  cancelCall(id: string): void;
  cancelCallPrefix(prefix: string): void;
  scheduledCalls(): string;
  takeCallActions(): string;
  setupCallChannels(spec: string): void;
  canFullScreen(): boolean;
  openFullScreenSettings(): void;
};

let native: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('ParnAlarm') : null;
if (native && typeof native.scheduleCall !== 'function') native = null;

/** Tests only: swap the native module. */
export function setCallNativeForTests(n: Native | null): void {
  native = n;
}

/** Call-like alerts can work on this phone (Android, with the native module). */
export function callsAvailable(): boolean {
  return !!native;
}

/** Colours for the alert screen, from the app's theme. */
export type CallColors = { bg: string; text: string; text2: string; accent: string; onAccent: string; line: string };

export type CallSpec = {
  title: string;
  body: string;
  done: string;
  snooze: string;
  /** How long it vibrates before it goes quiet. 0 means until a button is pressed. */
  stopMs: number;
  mode: 'system' | 'light' | 'dark';
  light: CallColors;
  dark: CallColors;
  channels: { loud: string; full: string; quiet: string };
  /** The small line above the title ("Parn · water", "Parn · reminder"), in the person's language. Left out, none shows. */
  kicker?: string;
  /** What the buttons need, as JSON. Comes back with each press. */
  data: string;
};

export type ScheduledCall = { id: string; at: number; daily: boolean; data: unknown };
export type CallPress = { id: string; action: 'done' | 'snooze'; data: unknown; at: number };

function parse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function scheduleCall(id: string, at: Date, daily: boolean, spec: CallSpec): void {
  native?.scheduleCall(id, at.getTime(), daily, JSON.stringify(spec));
}

export function cancelCall(id: string): void {
  native?.cancelCall(id);
}

export function cancelCallPrefix(prefix: string): void {
  native?.cancelCallPrefix(prefix);
}

export function scheduledCalls(prefix = ''): ScheduledCall[] {
  if (!native) return [];
  const list = parse(native.scheduledCalls());
  if (!Array.isArray(list)) return [];
  return list
    .filter((x): x is { id: string; at: number; daily: boolean; data: string } => !!x && typeof x.id === 'string')
    .filter((x) => x.id.startsWith(prefix))
    .map((x) => ({ id: x.id, at: Number(x.at), daily: !!x.daily, data: typeof x.data === 'string' ? parse(x.data) : null }));
}

/** Presses not handled yet. Taking them clears them, so each press is handled once. */
export function takeCallPresses(): CallPress[] {
  if (!native) return [];
  const list = parse(native.takeCallActions());
  if (!Array.isArray(list)) return [];
  return list
    .filter((x) => !!x && typeof x.id === 'string' && (x.action === 'done' || x.action === 'snooze'))
    .map((x) => ({ id: x.id, action: x.action, at: Number(x.at) || 0, data: typeof x.data === 'string' ? parse(x.data) : null }));
}

export function setupCallChannels(names: CallSpec['channels']): void {
  try {
    native?.setupCallChannels(JSON.stringify({ channels: names }));
  } catch {
    // Channels are made again when an alert goes off.
  }
}

/** Android 14 and later ask the user to allow full-screen alerts. Older phones allow them. */
export function canFullScreen(): boolean {
  try {
    return native ? native.canFullScreen() : false;
  } catch {
    return false;
  }
}

export function openFullScreenSettings(): void {
  try {
    native?.openFullScreenSettings();
  } catch {
    // Nothing to open on this phone.
  }
}
