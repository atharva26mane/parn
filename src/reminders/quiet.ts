// "Quiet for today" (Daily Log Next PR 23, the "vibrations off for today" button): until the next 4 AM, alerts
// come as plain notifications on a silent category: no buzz, no sound, no full screen. It turns itself off at 4 AM.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { dayKey } from '../lib/day';

/** The silent notification category used while Quiet for today is on. */
export const QUIET_CHANNEL_ID = 'parn-quiet';
const quietKey = (userId: string) => `alerts.quietDay:${userId}`;

/** The first 4 AM after `now`: when the app's day changes. */
export function quietUntil(now: Date): number {
  const d = new Date(now);
  d.setHours(4, 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** On only for the day (4 AM to 4 AM) it was turned on. */
export function quietOn(savedDay: string | null, now: Date): boolean {
  return !!savedDay && savedDay === dayKey(now);
}

// The end of today's quiet time, kept here so every scheduler can ask without opening the database again.
let quietEnd = 0;

/** Reads the switch, remembers until when it is on (0 when off) and returns that time. */
export async function loadQuiet(db: Db, userId: string, now: Date = new Date()): Promise<number> {
  quietEnd = quietOn(await getSetting(db, quietKey(userId)), now) ? quietUntil(now) : 0;
  return quietEnd;
}

export async function setQuiet(db: Db, userId: string, on: boolean, now: Date = new Date()): Promise<void> {
  await setSetting(db, quietKey(userId), on ? dayKey(now) : '');
  quietEnd = on ? quietUntil(now) : 0;
}

/** Is this alert time inside the quiet time? */
export function isQuietAt(at: Date | number): boolean {
  const t = typeof at === 'number' ? at : at.getTime();
  return quietEnd > 0 && t < quietEnd;
}

/** The notification category for an alert at this time: the silent one while quiet. */
export function channelAt(at: Date | number, normal: string): string {
  return isQuietAt(at) ? QUIET_CHANNEL_ID : normal;
}

/** Quiet right now (for the switch and "Quiet until 4:00 AM"). */
export const quietNow = (now: Date = new Date()) => isQuietAt(now);

export function setQuietEndForTests(ms: number): void {
  quietEnd = ms;
}

/** How many later days a daily reminder is set for one by one while today's time is quiet (until the app opens again). */
export const QUIET_DAILY_DAYS = 7;

/**
 * A daily reminder whose next time falls in today's quiet time can't stay a repeating alert (the category is fixed for
 * every repeat). So it becomes one quiet alert today and one normal alert on each of the next days, by date. Opening the
 * app after 4 AM puts it back as a daily alert. Empty when the next time is not quiet.
 */
export function quietDailyTimes(id: string, hour: number, minute: number, now: Date, normal: string): { id: string; at: Date; channel: string }[] {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (first.getTime() <= now.getTime()) first.setDate(first.getDate() + 1);
  if (!isQuietAt(first)) return [];
  const out = [{ id, at: first, channel: QUIET_CHANNEL_ID }];
  for (let i = 1; i <= QUIET_DAILY_DAYS; i++) {
    const at = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, hour, minute, 0, 0);
    out.push({ id: `${id}:d${i}`, at, channel: channelAt(at, normal) });
  }
  return out;
}
