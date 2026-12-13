// Date helpers of the to-do block (index.html ~7569-7581): `dk`, `dd`, `days` (window.__todoDays), `fmtTime`.
import { dateToKey, getTodayKey, keyToDate, shiftDateKey } from '../time/day';

/** Calendar day key of a Date (NOT the 4 AM day). Old `dk`. */
export const dk = dateToKey;

/** Noon of a day key. Old `dd(k) = new Date(k + 'T12:00:00')`. */
export function dd(k: string): Date {
  const d = keyToDate(k);
  d.setHours(12, 0, 0, 0);
  return d;
}

/** Whole days from a to b. Old `days` / `window.__todoDays`. */
export function todoDays(a: string, b: string): number {
  return Math.round((dd(b).getTime() - dd(a).getTime()) / 864e5);
}

/** "3:00 pm" from "15:00"; "" for no time. */
export function fmtTime(t: string | null | undefined): string {
  if (!t) return '';
  const p = t.split(':');
  const h = +p[0];
  return (h % 12 || 12) + ':' + p[1] + ' ' + (h < 12 ? 'am' : 'pm');
}

export type When = 'today' | 'daily' | 'tomorrow' | 'week' | '2weeks' | 'month';

export const WHEN: readonly (readonly [When, string])[] = [
  ['today', 'Today'],
  ['daily', 'Every day'],
  ['tomorrow', 'Tomorrow'],
  ['week', 'This week'],
  ['2weeks', '2 weeks'],
  ['month', 'This month'],
];

export const LABEL: Record<When, string> = {
  today: 'Today',
  daily: 'Every day',
  tomorrow: 'Tomorrow',
  week: 'This week',
  '2weeks': 'In 2 weeks',
  month: 'This month',
};

export function isWhen(w: unknown): w is When {
  return typeof w === 'string' && Object.prototype.hasOwnProperty.call(LABEL, w);
}

/**
 * The due day for a "when". week = next Sunday but at least 2 days away; 2weeks = +14;
 * month (and anything else) = end of this month, or end of next month if fewer than 3 days are left.
 */
export function dueFor(w: string, now: Date = new Date()): string {
  const t = getTodayKey(now);
  if (w === 'today' || w === 'daily') return t;
  if (w === 'tomorrow') return shiftDateKey(t, 1);
  if (w === 'week') {
    let add = (7 - dd(t).getDay()) % 7;
    if (add < 2) add += 7;
    return shiftDateKey(t, add);
  }
  if (w === '2weeks') return shiftDateKey(t, 14);
  const d = dd(t);
  let k = dk(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  if (todoDays(t, k) < 3) k = dk(new Date(d.getFullYear(), d.getMonth() + 2, 0));
  return k;
}

/** `window.__todoLabel` */
export function todoLabel(w: string): string {
  return isWhen(w) ? LABEL[w] : w;
}
