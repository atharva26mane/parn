// The "day" changes at 4 AM local time, not midnight. Change it here only.
export const DAY_CHANGE_HOUR = 4;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Which day a log belongs to, as 'YYYY-MM-DD' in the phone's current local time zone.
 * Logs are stored in UTC; the day is always derived, never stored.
 */
export function dayKey(loggedAtUtc: string | Date, dayChangeHour: number = DAY_CHANGE_HOUR): string {
  const d = new Date(loggedAtUtc);
  if (Number.isNaN(d.getTime())) throw new RangeError('Invalid log time');
  const shifted = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() - dayChangeHour, d.getMinutes());
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

/** UTC ISO bounds [start, end) of the day identified by `key` in local time. */
export function dayBoundsUtc(key: string, dayChangeHour: number = DAY_CHANGE_HOUR): { start: string; end: string } {
  const [y, m, d] = key.split('-').map(Number);
  const start = new Date(y, m - 1, d, dayChangeHour, 0, 0, 0);
  const end = new Date(y, m - 1, d + 1, dayChangeHour, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}
