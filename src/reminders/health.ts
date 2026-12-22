// Reminder health check (Daily Log Next PR 24): Settings → Alerts → Health check, and Home's warning card that points
// to it. The rules here are pure; the phone's answer comes from expo-notifications and Parn's own Android module.
// Exact alarms ("Alarms and reminders") and running in the background have their own lines, like Daily Log Next.
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { TFunction } from 'i18next';
import { getDb, listReminders } from '../db';
import { ALERT_KINDS, getSavedAlertStyles } from './alerts';
import { callsAvailable, canFullScreen, scheduledCalls } from './call';
import { getRemindersEnabled } from './prefs';
import { openBattery, openExactAlarmSettings } from './phoneSetup';

export type HealthStatus = {
  /** Notifications allowed for Parn. */
  notes: boolean;
  /** Exact alarms allowed ("Alarms and reminders"); undefined where the phone can't say. */
  exact?: boolean;
  /** Full-screen alerts allowed; undefined where call-like alerts don't exist. */
  fullScreen?: boolean;
  /** "Restricted" battery use (Android 9+), which Samsung's deep sleeping apps also sets. */
  restricted?: boolean;
  /** Parn may run in the background (battery optimisation off for Parn); undefined where unknown. */
  unrestricted?: boolean;
  /** Android's standby bucket: 45 = restricted (alarms held back). 0 = unknown. */
  bucket?: number;
  /** The phone maker, lower case ("samsung"). */
  maker?: string;
  /** Every notification category of Parn, on or off in phone settings. */
  channels?: { id: string; name: string; on: boolean }[];
  /** Alerts the phone holds now, and when the next one comes (0 = none). */
  planned?: number;
  nextAt?: number;
};

export type HealthCtx = {
  /** Any call-like alert picked (then full-screen alerts matter). */
  anyCall: boolean;
  /** Any reminder in use here: water reminders on, or a reminder of the person's own. */
  alertsOn: boolean;
};

export type HealthFix = 'notes' | 'exact' | 'full' | 'battery' | 'channel' | null;
export type HealthItem = { key: string; label: string; ok: boolean; sub: string; fix: HealthFix; channel?: string };

/** Standby bucket from which Android holds back alarms. */
export const BUCKET_RESTRICTED = 45;

/** Daily Log Next: "Optimised" battery use counts too, now that Parn can ask to run in the background. */
export function batteryOk(st: HealthStatus): boolean {
  return st.unrestricted !== false && !st.restricted && (st.bucket ?? 0) < BUCKET_RESTRICTED;
}

const clock = (ms: number) => {
  const d = new Date(ms);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};

/** Each line of the health check, green or red, in a fixed order. Empty before the phone answered. */
export function healthItems(st: HealthStatus | null, c: HealthCtx, t: TFunction): HealthItem[] {
  if (!st) return [];
  const out: HealthItem[] = [
    { key: 'notes', label: t('alerts.health.notes'), ok: st.notes, sub: t(st.notes ? 'alerts.health.notesOk' : 'alerts.health.notesOff'), fix: 'notes' },
  ];
  if (st.exact !== undefined) {
    out.push({ key: 'exact', label: t('extras.exact.label'), ok: st.exact, sub: t(st.exact ? 'extras.exact.ok' : 'extras.exact.off'), fix: 'exact' });
  }
  if (st.fullScreen !== undefined) {
    out.push({
      key: 'full',
      label: t('alerts.health.full'),
      ok: st.fullScreen || !c.anyCall,
      sub: t(st.fullScreen ? 'alerts.health.fullOk' : c.anyCall ? 'alerts.health.fullOff' : 'alerts.health.fullUnused'),
      fix: 'full',
    });
  }
  if (st.restricted !== undefined || st.bucket !== undefined || st.unrestricted !== undefined) {
    const ok = batteryOk(st);
    out.push({
      key: 'battery',
      label: t('alerts.health.battery'),
      ok,
      sub: ok ? t('alerts.health.batteryOk') : t(st.maker === 'samsung' ? 'alerts.health.batterySamsung' : 'alerts.health.batteryOff'),
      fix: 'battery',
    });
  }
  for (const ch of st.channels ?? []) {
    out.push({ key: `ch-${ch.id}`, label: ch.name, ok: ch.on, sub: t(ch.on ? 'alerts.health.channelOk' : 'alerts.health.channelOff'), fix: 'channel', channel: ch.id });
  }
  if (st.planned !== undefined) {
    const n = st.planned;
    out.push({
      key: 'alarms',
      label: t('alerts.health.alarms'),
      ok: !c.alertsOn || n > 0,
      sub: n > 0
        ? st.nextAt ? t('alerts.health.alarmsNext', { count: n, time: clock(st.nextAt) }) : t('alerts.health.alarmsCount', { count: n })
        : t(c.alertsOn ? 'alerts.health.alarmsNone' : 'alerts.health.alarmsOff'),
      fix: null,
    });
  }
  return out;
}

/** The red lines that can stop reminders (Home's warning card); empty when all is fine or no reminder is in use. */
export function healthProblems(st: HealthStatus | null, c: HealthCtx, t: TFunction): HealthItem[] {
  if (!c.alertsOn) return [];
  return healthItems(st, c, t).filter((x) => !x.ok);
}

/** The warning card's line: what is wrong, in a few words. */
export function warnText(p: readonly HealthItem[], t: TFunction): string {
  if (!p.length) return '';
  if (p.length === 1) return t('alerts.health.warnOne', { label: p[0].label, sub: p[0].sub.split('. ')[0].replace(/\.$/, '') });
  return t('alerts.health.warnMany', { count: p.length, labels: p.map((x) => x.label).join(', ') });
}

// ---------- the phone's answer ----------

type Native = { phoneStatus(): string; openAppInfo(): void };
let native: Native | null = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('ParnAlarm') : null;
if (native && typeof native.phoneStatus !== 'function') native = null;

/** Tests only: swap the native module. */
export function setHealthNativeForTests(n: Native | null): void {
  native = n;
}

/** Battery and standby from Parn's Android module; empty where it isn't there. */
export function phoneStatus(): Pick<HealthStatus, 'restricted' | 'bucket' | 'maker' | 'unrestricted' | 'exact'> {
  try {
    if (!native) return {};
    const j = JSON.parse(native.phoneStatus()) as { restricted?: boolean; bucket?: number; maker?: string; error?: boolean; unrestricted?: boolean; exact?: boolean };
    if (j.error) return { maker: j.maker };
    const out: Pick<HealthStatus, 'restricted' | 'bucket' | 'maker' | 'unrestricted' | 'exact'> = { restricted: !!j.restricted, bucket: j.bucket ?? 0, maker: j.maker };
    // Older builds don't send these: leave them out so no line shows for them.
    if (typeof j.unrestricted === 'boolean') out.unrestricted = j.unrestricted;
    if (typeof j.exact === 'boolean') out.exact = j.exact;
    return out;
  } catch {
    return {};
  }
}

/** Parn's App info page, where Battery is set to Unrestricted. */
export function openAppInfo(): void {
  try {
    native?.openAppInfo();
  } catch {
    // Nothing to open on this phone.
  }
}

const PKG = 'com.daily.parn';

/** Android's page for Parn's notifications, or for one category of them. */
export function openNotificationSettings(channel?: string): void {
  const extras = [{ key: 'android.provider.extra.APP_PACKAGE', value: PKG }];
  const send = channel
    ? Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [...extras, { key: 'android.provider.extra.CHANNEL_ID', value: channel }])
    : Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', extras);
  void send.catch(() => Linking.openSettings());
}

/** Opens the phone page that fixes one red line. */
export function runFix(item: HealthItem, openFullScreen: () => void): void {
  if (item.fix === 'notes') openNotificationSettings();
  else if (item.fix === 'channel') openNotificationSettings(item.channel);
  else if (item.fix === 'full') openFullScreen();
  else if (item.fix === 'exact') {
    if (!openExactAlarmSettings()) void Linking.openSettings();
  } else if (item.fix === 'battery') {
    if (openBattery()) return;
    if (native) openAppInfo();
    else void Linking.openSettings();
  }
}

/** Off in phone settings: importance none (the user switched the category off). */
const channelOff = (importance: number) => importance > 0 && importance <= AndroidImportance.NONE;

async function readStatus(): Promise<HealthStatus> {
  const perm = await Notifications.getPermissionsAsync();
  const st: HealthStatus = { notes: !!perm.granted, ...phoneStatus() };
  if (callsAvailable()) st.fullScreen = canFullScreen();
  if (Platform.OS === 'android') {
    const list = await Notifications.getNotificationChannelsAsync();
    st.channels = list.map((c) => ({ id: c.id, name: c.name ?? c.id, on: !channelOff(c.importance) }));
  }
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const calls = scheduledCalls();
  const now = Date.now();
  const times = [
    ...scheduled.map((n) => {
      const tr = n.trigger as { value?: number; date?: number | string } | null;
      const v = tr?.value ?? tr?.date;
      return typeof v === 'number' ? v : v ? new Date(v).getTime() : 0;
    }),
    ...calls.map((c) => c.at),
  ].filter((x) => x > now);
  st.planned = scheduled.length + calls.length;
  st.nextAt = times.length ? Math.min(...times) : 0;
  return st;
}

async function readCtx(userId: string): Promise<HealthCtx> {
  const db = await getDb();
  const [styles, waterOn, reminders] = await Promise.all([getSavedAlertStyles(db, userId), getRemindersEnabled(db, userId), listReminders(db, userId)]);
  return {
    anyCall: ALERT_KINDS.some((k) => styles[k] === 'call') || reminders.some((r) => r.alert_style === 'call'),
    alertsOn: waterOn || reminders.length > 0,
  };
}

export type HealthState = { st: HealthStatus; ctx: HealthCtx } | null;
let cur: HealthState = null;
const subs = new Set<() => void>();
let busy = false;

export function healthSet(s: HealthState): void {
  cur = s;
  subs.forEach((f) => f());
}

/** Asks the phone again (Home open, back from phone settings, Alerts opened). Android only. */
export function healthRefresh(userId: string): void {
  if (Platform.OS !== 'android' || busy) return;
  busy = true;
  Promise.all([readStatus(), readCtx(userId)]).then(
    ([st, ctx]) => { busy = false; healthSet({ st, ctx }); },
    () => { busy = false; },
  );
}

export function useHealth(): HealthState {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => cur,
    () => cur,
  );
}
