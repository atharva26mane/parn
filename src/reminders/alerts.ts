import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { loadQuiet } from './quiet';

// Settings → Alerts: call-like (full screen, vibrates until answered) or normal (a plain notification), for each kind.
export type AlertKind = 'water' | 'bottle' | 'reminder' | 'todo';
export type AlertStyle = 'call' | 'normal';
export type StopAfter = '30s' | '1m' | '2m' | 'tap';

export const ALERT_KINDS: readonly AlertKind[] = ['water', 'bottle', 'reminder', 'todo'];
export const STOP_AFTER: readonly StopAfter[] = ['30s', '1m', '2m', 'tap'];

/**
 * Defaults. Bottle steps, reminders and to-dos are call-like: they are few, and missing one matters.
 * Water sips stay normal: there are many each day, and a full-screen alert for every sip would wear people out.
 */
export const DEFAULT_ALERT_STYLE: Record<AlertKind, AlertStyle> = { water: 'normal', bottle: 'call', reminder: 'call', todo: 'call' };
export const DEFAULT_STOP_AFTER: StopAfter = '2m';

const styleKey = (userId: string, kind: AlertKind) => `alerts.style.${kind}:${userId}`;
const stopKey = (userId: string) => `alerts.stopAfter:${userId}`;
const askedKey = (userId: string) => `alerts.fullScreenAsked:${userId}`;

export const isAlertStyle = (v: unknown): v is AlertStyle => v === 'call' || v === 'normal';

/** The style the user picked, shown in Settings. */
export async function getSavedAlertStyle(db: Db, userId: string, kind: AlertKind): Promise<AlertStyle> {
  const v = await getSetting(db, styleKey(userId, kind));
  return isAlertStyle(v) ? v : DEFAULT_ALERT_STYLE[kind];
}

/** The style alerts go out in now: always normal while Quiet for today is on (no call-like alert until 4 AM). */
export async function getAlertStyle(db: Db, userId: string, kind: AlertKind): Promise<AlertStyle> {
  if (await loadQuiet(db, userId)) return 'normal';
  return getSavedAlertStyle(db, userId, kind);
}

export async function setAlertStyle(db: Db, userId: string, kind: AlertKind, style: AlertStyle): Promise<void> {
  await setSetting(db, styleKey(userId, kind), style);
}

export async function getAlertStyles(db: Db, userId: string): Promise<Record<AlertKind, AlertStyle>> {
  const out = { ...DEFAULT_ALERT_STYLE };
  for (const k of ALERT_KINDS) out[k] = await getAlertStyle(db, userId, k);
  return out;
}

/** The styles the user picked, for Settings (Quiet for today does not change them). */
export async function getSavedAlertStyles(db: Db, userId: string): Promise<Record<AlertKind, AlertStyle>> {
  const out = { ...DEFAULT_ALERT_STYLE };
  for (const k of ALERT_KINDS) out[k] = await getSavedAlertStyle(db, userId, k);
  return out;
}

export async function getStopAfter(db: Db, userId: string): Promise<StopAfter> {
  const v = await getSetting(db, stopKey(userId));
  return (STOP_AFTER as readonly string[]).includes(v ?? '') ? (v as StopAfter) : DEFAULT_STOP_AFTER;
}

export async function setStopAfter(db: Db, userId: string, v: StopAfter): Promise<void> {
  await setSetting(db, stopKey(userId), v);
}

export function stopAfterMs(v: StopAfter): number {
  switch (v) {
    case '30s': return 30_000;
    case '1m': return 60_000;
    case '2m': return 120_000;
    default: return 0;
  }
}

/** A reminder's own choice, or the Settings choice for reminders when it has none (null). */
export function reminderStyle(own: string | null | undefined, global: AlertStyle): AlertStyle {
  return isAlertStyle(own) ? own : global;
}

/** The full-screen permission is asked about once. */
export async function fullScreenAsked(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, askedKey(userId))) === 'true';
}

export async function markFullScreenAsked(db: Db, userId: string): Promise<void> {
  await setSetting(db, askedKey(userId), 'true');
}
