// "Quiet for today" (Daily Log Next's Alerts, QuietGroup): until the next 4 AM, the kinds you pick (all by default)
// come as plain notifications on a silent channel: no buzz, no sound, no full screen. Each alert decides by its own
// time, so an alert after 4 AM is set as normal (or call-like) even if the app is not opened again.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';

/** The same four kinds as Settings → Alerts (alerts.ts AlertKind). */
export type QuietKind = 'water' | 'bottle' | 'reminder' | 'todo';
export const QUIET_KINDS: readonly QuietKind[] = ['water', 'bottle', 'reminder', 'todo'];
export type QuietPick = 'all' | QuietKind[];

/** The silent notification channel used while Quiet for today is on. */
export const QUIET_CHANNEL_ID = 'parn-quiet';
const quietKey = (userId: string) => `alerts.quietDay:${userId}`;

/** The first 4 AM after `now`: when the app's day changes. */
export function quietUntil(now: Date): number {
  const d = new Date(now);
  d.setHours(4, 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Saved as "2026-12-19" (all kinds) or "2026-12-19|water,todo". */
export function parseQuiet(saved: string | null | undefined): { day: string; kinds: QuietPick } | null {
  if (!saved) return null;
  const [day, list] = saved.split('|');
  if (!day) return null;
  if (!list) return { day, kinds: 'all' };
  const kinds = QUIET_KINDS.filter((k) => list.split(',').includes(k));
  return { day, kinds: kinds.length && kinds.length < QUIET_KINDS.length ? kinds : 'all' };
}

function formatQuiet(day: string, kinds: QuietPick): string {
  return kinds === 'all' ? day : `${day}|${kinds.join(',')}`;
}

/** On only for the day (4 AM to 4 AM) it was turned on. */
export function quietOn(saved: string | null, now: Date): boolean {
  const q = parseQuiet(saved);
  return !!q && q.day === dayKey(now);
}

/** "All" picks every kind; a kind toggles (none left, or every kind, is All again). As Daily Log Next's quietToggle. */
export function quietToggle(cur: QuietPick, pick: QuietKind | 'all'): QuietPick {
  if (pick === 'all') return 'all';
  if (cur === 'all') return [pick];
  const set = cur.includes(pick) ? cur.filter((k) => k !== pick) : [...cur, pick];
  if (!set.length || set.length === QUIET_KINDS.length) return 'all';
  return QUIET_KINDS.filter((k) => set.includes(k));
}

// Today's quiet time, kept here so every scheduler can ask without opening the database again.
let quietEnd = 0;
let quietKinds: QuietPick = 'all';

/** Reads the setting, remembers until when it is on (0 when off) and for which kinds, and returns that time. */
export async function loadQuiet(db: Db, userId: string, now: Date = new Date()): Promise<number> {
  const saved = await getSetting(db, quietKey(userId));
  const q = quietOn(saved, now) ? parseQuiet(saved) : null;
  quietEnd = q ? quietUntil(now) : 0;
  quietKinds = q ? q.kinds : 'all';
  return quietEnd;
}

/** The kinds it covers while on. */
export async function loadQuietKinds(db: Db, userId: string, now: Date = new Date()): Promise<QuietPick> {
  await loadQuiet(db, userId, now);
  return quietKinds;
}

export async function setQuiet(db: Db, userId: string, on: boolean, now: Date = new Date(), kinds: QuietPick = 'all'): Promise<void> {
  await setSetting(db, quietKey(userId), on ? formatQuiet(dayKey(now), kinds) : '');
  quietEnd = on ? quietUntil(now) : 0;
  quietKinds = on ? kinds : 'all';
}

/** Is this alert time inside the quiet time (for this kind, when given)? */
export function isQuietAt(at: Date | number, kind?: QuietKind): boolean {
  const t = typeof at === 'number' ? at : at.getTime();
  if (!(quietEnd > 0 && t < quietEnd)) return false;
  return !kind || quietKinds === 'all' || quietKinds.includes(kind);
}

/** The notification channel for an alert at this time: the silent one while quiet. */
export function channelAt(at: Date | number, normal: string, kind?: QuietKind): string {
  return isQuietAt(at, kind) ? QUIET_CHANNEL_ID : normal;
}

/** Quiet right now (for the switch and "Quiet until 4:00 AM"). */
export const quietNow = (now: Date = new Date()) => isQuietAt(now);

export function setQuietEndForTests(ms: number, kinds: QuietPick = 'all'): void {
  quietEnd = ms;
  quietKinds = kinds;
}

/** How many later days a daily reminder is set for one by one while today's time is quiet (until the app opens again). */
export const QUIET_DAILY_DAYS = 7;

/**
 * A daily reminder whose next time falls in today's quiet time can't stay a repeating alert (the channel is fixed for
 * every repeat). So it becomes one quiet alert today and one normal alert on each of the next days, by date. Opening the
 * app after 4 AM puts it back as a daily alert. Empty when the next time is not quiet.
 */
export function quietDailyTimes(id: string, hour: number, minute: number, now: Date, normal: string, kind?: QuietKind): { id: string; at: Date; channel: string }[] {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (first.getTime() <= now.getTime()) first.setDate(first.getDate() + 1);
  if (!isQuietAt(first, kind)) return [];
  const out = [{ id, at: first, channel: QUIET_CHANNEL_ID }];
  for (let i = 1; i <= QUIET_DAILY_DAYS; i++) {
    const at = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, hour, minute, 0, 0);
    out.push({ id: `${id}:d${i}`, at, channel: channelAt(at, normal, kind) });
  }
  return out;
}
