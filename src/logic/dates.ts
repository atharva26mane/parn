// Plain date-key helpers for the logic layer. A day key is 'YYYY-MM-DD' in local time.
// "Today" follows the 4 AM rule; see src/lib/day.ts.

export function pad2(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

/** Noon of the day, so daylight-saving shifts never move the date. */
export function keyToDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function dateToKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function shiftKey(key: string, days: number): string {
  const d = keyToDate(key);
  d.setDate(d.getDate() + days);
  return dateToKey(d);
}

/** Whole days from a to b (b minus a). */
export function dayDiff(a: string, b: string): number {
  return Math.round((keyToDate(b).getTime() - keyToDate(a).getTime()) / 864e5);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(key: string): number {
  return keyToDate(key).getDay();
}

/** Last day of the month that is `ahead` months after the key's month. */
export function monthEnd(key: string, ahead = 0): string {
  const d = keyToDate(key);
  return dateToKey(new Date(d.getFullYear(), d.getMonth() + 1 + ahead, 0, 12));
}

/** 'HH:MM' to minutes after midnight. Bad input gives 0. */
export function toMinutes(t: string): number {
  const [h, m] = String(t || '0:0').split(':');
  return (Number(h) || 0) * 60 + (Number(m) || 0);
}

export function fromMinutes(min: number): string {
  const v = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(v / 60))}:${pad2(v % 60)}`;
}
