// Day and time rules, ported 1:1 from the old index.html (block ~3255-3345).
// A new day starts at 04:00 (NEW_DAY_HOUR). Before 04:00 the day key is yesterday.

export const NEW_DAY_HOUR = 4;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

/** "YYYY-MM-DD" day key. */
export type DayKey = string;
/** "HH:MM" 24-hour clock. */
export type HHMM = string;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function dateToKey(d: Date): DayKey {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function keyToDate(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Today's key with the 4 AM rule. `now` is injectable for tests. */
export function getTodayKey(now: Date = new Date()): DayKey {
  const d = new Date(now.getTime());
  if (d.getHours() < NEW_DAY_HOUR) d.setDate(d.getDate() - 1);
  return dateToKey(d);
}

export function shiftDateKey(key: DayKey, deltaDays: number): DayKey {
  const d = keyToDate(key);
  d.setDate(d.getDate() + deltaDays);
  return dateToKey(d);
}

export function getCurrentHHMM(now: Date = new Date()): HHMM {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function weekdayLong(key: DayKey): string {
  return WEEKDAYS_LONG[keyToDate(key).getDay()];
}

/** "12 Dec 2026" */
export function shortDate(key: DayKey): string {
  const d = keyToDate(key);
  return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
}

/** "12 Dec 2026 (Sat)" */
export function formatDisplayDate(key: DayKey): string {
  const d = keyToDate(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} (${DAYS[d.getDay()]})`;
}

/** Minutes for sorting inside a day: 04:00 is the start (0), 03:59 the end. */
export function timeToSortMinutes(hhmm: string | undefined | null): number {
  const parts = (hhmm || '00:00').split(':').map(Number);
  const h = isNaN(parts[0]) ? 0 : parts[0];
  const m = isNaN(parts[1]) ? 0 : parts[1];
  return ((h - NEW_DAY_HOUR + 24) % 24) * 60 + m;
}

export function sortEntries<T extends { time?: string; createdAt?: number }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => {
    const diff = timeToSortMinutes(a.time) - timeToSortMinutes(b.time);
    if (diff !== 0) return diff;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}

/**
 * "Day minutes" used by the water features: minutes since midnight, but 00:00-03:59
 * count as 1440+ so they sort after the evening (01:30 -> 1530).
 */
export function dayMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const v = (h || 0) * 60 + (m || 0);
  return (h || 0) < NEW_DAY_HOUR ? v + 1440 : v;
}

export function nowDayMinutes(now: Date = new Date()): number {
  return dayMinutes(getCurrentHHMM(now));
}

/** Monday key of the week that contains `key` (used by weekly summary / leaderboard). */
export function mondayOf(key: DayKey): DayKey {
  const d = keyToDate(key);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return dateToKey(d);
}
