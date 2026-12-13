// History calendar data (no DOM). Ports `monthIdx`, `earliestMonth`, the cell rules of `renderCal`, the month step of the
// nav click handler and the swipe rule (index.html ~10387-10413, 10459-10484).
import type { AllData } from '../storage/types';
import { getTodayKey, keyToDate, pad2 } from '../time/day';
import { dayEntries, isKey, plural } from './days';
import { getWaterTotal, type WaterTotalFn } from './water';

export const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
export const DOWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export interface CalMonth {
  y: number;
  /** 0-11 */
  m: number;
}

export function monthIdx(y: number, m: number): number {
  return y * 12 + m;
}

/** The first month with a logged day (this month when nothing is logged). */
export function earliestMonth(data: AllData, now: Date = new Date()): number {
  const ks = Object.keys(data)
    .filter((k) => isKey(k) && dayEntries(data, k).length)
    .sort();
  const d = keyToDate(ks[0] || getTodayKey(now));
  return monthIdx(d.getFullYear(), d.getMonth());
}

/** Month step from a nav button or swipe (d = -1 or +1); wraps the year. */
export function stepMonth(cal: CalMonth, d: number): CalMonth {
  const out = { y: cal.y, m: cal.m + d };
  if (out.m < 0) {
    out.m = 11;
    out.y--;
  }
  if (out.m > 11) {
    out.m = 0;
    out.y++;
  }
  return out;
}

/** Swipe on the calendar: at least 50 px sideways and mostly sideways. -1 = previous month, +1 = next, 0 = nothing. */
export function swipeNav(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx) * 0.7) return 0;
  return dx < 0 ? 1 : -1;
}

export interface CalCell {
  k: string;
  d: number;
  met: boolean;
  today: boolean;
  sel: boolean;
  fut: boolean;
  /** up to 3 category ids, in category order */
  dots: string[];
  label: string;
}

export interface CalGrid {
  title: string;
  canPrev: boolean;
  canNext: boolean;
  /** empty cells before day 1 (Monday first) */
  lead: number;
  cells: CalCell[];
}

export interface CalOpts {
  data: AllData;
  target: number;
  /** category ids in the old CATEGORIES order */
  categoryIds: readonly string[];
  selected?: string | null;
  waterTotal?: WaterTotalFn;
}

export function monthGrid(cal: CalMonth, o: CalOpts, now: Date = new Date()): CalGrid {
  const today = getTodayKey(now);
  const td = keyToDate(today);
  const cur = monthIdx(td.getFullYear(), td.getMonth());
  const first = new Date(cal.y, cal.m, 1);
  const lead = (first.getDay() + 6) % 7;
  const n = new Date(cal.y, cal.m + 1, 0).getDate();
  const idx = monthIdx(cal.y, cal.m);
  const wt = o.waterTotal || getWaterTotal;
  const cells: CalCell[] = [];
  for (let d = 1; d <= n; d++) {
    const k = cal.y + '-' + pad2(cal.m + 1) + '-' + pad2(d);
    const es = dayEntries(o.data, k);
    const met = es.length > 0 && wt(es) >= o.target;
    const dots = o.categoryIds.filter((id) => es.some((e) => e.cat === id)).slice(0, 3);
    // OLD-BUG: plural() gives "3 entrys" here (the day panel fixes the word, the calendar label does not).
    const label =
      keyToDate(k).toDateString() +
      ', ' +
      (es.length ? plural(es.length, 'entry') : 'no entries') +
      (met ? ', water goal met' : '');
    cells.push({ k, d, met, today: k === today, sel: k === o.selected, fut: k > today, dots, label });
  }
  return {
    title: MONTHS_LONG[cal.m] + ' ' + cal.y,
    canPrev: !(idx <= earliestMonth(o.data, now)),
    canNext: !(idx >= cur),
    lead,
    cells,
  };
}

/** Tap on a day: select it, or clear when it is already selected. */
export function toggleSelected(sel: string | null, k: string): string | null {
  return sel === k ? null : k;
}
