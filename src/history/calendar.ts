// Month grid and time helpers for History. Weeks start on Monday, like Daily Log.
import { pad2, weekday } from '../logic/dates';
import { DAY_CHANGE_HOUR } from '../lib/day';

export type Month = { year: number; month0: number };

export function monthOf(key: string): Month {
  const [y, m] = key.split('-').map(Number);
  return { year: y, month0: m - 1 };
}

export function addMonths(m: Month, n: number): Month {
  const d = new Date(m.year, m.month0 + n, 1);
  return { year: d.getFullYear(), month0: d.getMonth() };
}

export function monthKey(m: Month): string {
  return `${m.year}-${pad2(m.month0 + 1)}`;
}

/** The month's day keys in weeks of seven, Monday first. Blank cells are null. */
export function monthGrid(m: Month): (string | null)[][] {
  const days = new Date(m.year, m.month0 + 1, 0).getDate();
  const first = `${m.year}-${pad2(m.month0 + 1)}-01`;
  const lead = (weekday(first) + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(`${m.year}-${pad2(m.month0 + 1)}-${pad2(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** A time on a log day as a real date. Times before 4 AM belong to the night after the day. */
export function timeOnDay(key: string, hhmm: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d + (h < DAY_CHANGE_HOUR ? 1 : 0), h, min);
}

/** HH:MM of a stored time, on this phone's clock. */
export function hhmmOf(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
