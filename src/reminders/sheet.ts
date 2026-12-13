// Your own reminders in the Reminders sheet, the Daily Log Next way: week days, an on/off switch, the small line under
// each row ("Weekdays · next in 2h") and the order of the list. Pure: no screen, storage or notification code.
// The rules are the same as src/dln/reminders/custom.ts (nextFire, daysText, sortedReminders, pickedDays); the words
// are i18n keys here so the sheet can say them in Hindi and Marathi too.
import type { CustomReminder } from '../db/types';

/** Day buttons, Monday first: [day number (0 = Sunday), key of the one-letter label]. */
export const DAY_BUTTONS: readonly (readonly [number, string])[] = [
  [1, 'mon'],
  [2, 'tue'],
  [3, 'wed'],
  [4, 'thu'],
  [5, 'fri'],
  [6, 'sat'],
  [0, 'sun'],
];
/** Day number to its key, Sunday first like Date.getDay(). */
export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export const LABEL_MAX = 40;
/** The first tap on Delete only arms it for this long. */
export const DELETE_ARM_MS = 3000;
/** How many days ahead a reminder with picked days is set on the phone, one alert a day. */
export const PICKED_DAYS_AHEAD = 14;

/** Stored days ('1,3,5') as day numbers, sorted. Empty or broken text means every day. */
export function parseDays(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const out = new Set<number>();
  for (const part of String(raw).split(',')) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n >= 0 && n <= 6) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}

/** Day numbers as stored text; none (or all seven) is null, which means every day. */
export function formatDays(days: readonly number[]): string | null {
  const list = parseDays(days.join(','));
  return list.length === 0 || list.length === 7 ? null : list.join(',');
}

/** Picked day buttons to day numbers, sorted. */
export function pickedDays(picked: Readonly<Record<number, boolean>>): number[] {
  return Object.keys(picked).map(Number).filter((d) => picked[d]).sort((a, b) => a - b);
}

/** Day numbers to the buttons' picked state. */
export function pickedFrom(days: readonly number[]): Record<number, boolean> {
  const out: Record<number, boolean> = {};
  for (const d of days) out[d] = true;
  return out;
}

/** Local rows keep 1 or 0; a row from before this change has no value and is on. */
export function reminderOn(r: Pick<CustomReminder, 'is_on'>): boolean {
  return r.is_on !== 0 && r.is_on !== false;
}

/** True when this reminder rings on that calendar day: it is on, and the day is picked (or no days are picked). */
export function firesOn(r: Pick<CustomReminder, 'is_on' | 'days'>, day: Date): boolean {
  if (!reminderOn(r)) return false;
  const days = parseDays(r.days);
  return days.length === 0 || days.includes(day.getDay());
}

export type DaysText = { key: 'every' | 'weekdays' | 'weekends' } | { key: 'list'; days: number[] };

/** "Every day", "Weekdays", "Weekends" or a list of days, as Daily Log Next's daysText. */
export function daysText(raw: string | null | undefined): DaysText {
  const d = parseDays(raw);
  if (!d.length) return { key: 'every' };
  if (d.length === 5 && [1, 2, 3, 4, 5].every((v) => d.includes(v))) return { key: 'weekdays' };
  if (d.length === 2 && d.includes(0) && d.includes(6)) return { key: 'weekends' };
  return { key: 'list', days: d };
}

export type NextFire =
  | { key: 'min'; n: number }
  | { key: 'hours'; h: number }
  | { key: 'hm'; h: number; m: number }
  | { key: 'today' }
  | { key: 'tomorrow' }
  | { key: 'day'; day: number };

/** When it rings next, as Daily Log Next's nextFire: "in 25 min", "in 2h", "in 2h 5m", today, tomorrow or a week day. Null: not in the next 8 days. */
export function nextFire(x: { time: string; days?: string | null }, now: Date): NextFire | null {
  const [h, mi] = String(x.time || '0:0').split(':').map((v) => Number(v) || 0);
  const days = parseDays(x.days);
  for (let k = 0; k < 8; k++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, h, mi, 0);
    if (d <= now) continue;
    if (days.length && !days.includes(d.getDay())) continue;
    const mins = Math.round((d.getTime() - now.getTime()) / 60000);
    if (mins < 60) return { key: 'min', n: mins };
    if (mins < 720) return mins % 60 ? { key: 'hm', h: Math.floor(mins / 60), m: mins % 60 } : { key: 'hours', h: mins / 60 };
    return k === 0 ? { key: 'today' } : k === 1 ? { key: 'tomorrow' } : { key: 'day', day: d.getDay() };
  }
  return null;
}

/** Rows by time, as Daily Log Next lists them. */
export function sortReminders<T extends { time: string }>(list: readonly T[]): T[] {
  return list.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/** The calendar days in the next `count` days (today first) that a reminder with these days rings on, at noon. */
export function pickedDates(days: readonly number[], now: Date, count: number = PICKED_DAYS_AHEAD): Date[] {
  const out: Date[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12);
    if (!days.length || days.includes(d.getDay())) out.push(d);
  }
  return out;
}

export type AlertsSummary = { key: 'normal' } | { key: 'all'; stop: string } | { key: 'some'; n: number; total: number; stop: string };

/** The Alerts row's value, as Daily Log Next's alertsSummary: "Normal for all", "Call-like for all, 2 min" or "Call-like for 3 of 4, 2 min". */
export function alertsSummary(styles: Readonly<Record<string, 'call' | 'normal'>>, stop: string): AlertsSummary {
  const kinds = Object.keys(styles);
  const n = kinds.filter((k) => styles[k] === 'call').length;
  if (!n) return { key: 'normal' };
  return n === kinds.length ? { key: 'all', stop } : { key: 'some', n, total: kinds.length, stop };
}
