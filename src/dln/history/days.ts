// Small helpers shared by History, badges and the weekly summary.
// Ports `getDayEntries` (index.html ~3428) and the p5 helpers `isKey`, `utc`, `dayDiff`, `nice`, `plural` (~10279-10286).
import type { AllData, Entry } from '../storage/types';
import { DAYS, MONTHS, keyToDate } from '../time/day';

export function isKey(k: unknown): k is string {
  return typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
}

/** Old `getDayEntries`: the day's array, or [] (never undefined). */
export function dayEntries(data: AllData, key: string): Entry[] {
  const v = data[key];
  return Array.isArray(v) ? v : [];
}

function utc(k: string): number {
  const p = k.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}

/** Whole days from a to b (b - a), on calendar dates (no time zone drift). */
export function dayDiff(a: string, b: string): number {
  return Math.round((utc(b) - utc(a)) / 864e5);
}

/** "Mon 3 Jan" */
export function niceDay(k: string): string {
  const d = keyToDate(k);
  return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

/** "1 entry" / "2 entrys" (the old History panel then fixes "entrys" -> "entries" itself). */
export function plural(n: number, w: string): string {
  return n + ' ' + w + (n === 1 ? '' : 's');
}
