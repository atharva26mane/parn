// Best and worst day. Ports `scoreDay`, `bestWorst`, `weekKeys`, `monthKeys`, `rangeKeys`, `KINDS`
// of the p5-history block (index.html ~10325-10353, 10442).
import type { AllData } from '../storage/types';
import { MONTHS, getTodayKey, keyToDate, pad2, shiftDateKey, weekdayLong } from '../time/day';
import { dayEntries, plural } from './days';
import { doneCount } from './doneLog';
import { getWaterTotal, type WaterTotalFn } from './water';

/** What scoring reads: the diary, the to-do list + done log, and the water goal (WATER_TARGET_ML). */
export interface HistoryCtx {
  data: AllData;
  todos?: unknown;
  doneLog?: unknown;
  target: number;
  waterTotal?: WaterTotalFn;
}

export interface DayScore {
  k: string;
  score: number;
  ml: number;
  n: number;
  todos: number;
  met: boolean;
}

/** score = water (50 if the goal is met, else 0-39) + logs (2 each, up to 30) + to-dos done (5 each, up to 20) */
export function scoreDay(k: string, ctx: HistoryCtx): DayScore {
  const es = dayEntries(ctx.data, k);
  const ml = (ctx.waterTotal || getWaterTotal)(es);
  const goal = ctx.target;
  const met = ml >= goal;
  const td = doneCount(k, ctx.todos, ctx.doneLog);
  const w = met ? 50 : Math.floor((40 * ml) / goal);
  const l = Math.min(30, 2 * es.length);
  const t = Math.min(20, 5 * td);
  return { k, score: w + l + t, ml, n: es.length, todos: td, met };
}

export interface BestWorst {
  days: DayScore[];
  best: DayScore | null;
  worst: DayScore | null;
  enough: boolean;
}

/** Days with entries before today (today too with includeToday, for the weekly summary); needs 2 days. */
export function bestWorst(
  keys: readonly string[],
  ctx: HistoryCtx,
  now: Date = new Date(),
  opts?: { includeToday?: boolean },
): BestWorst {
  const today = getTodayKey(now);
  const inc = !!(opts && opts.includeToday);
  const days = keys
    .filter((k) => (k < today || (inc && k === today)) && dayEntries(ctx.data, k).length > 0)
    .map((k) => scoreDay(k, ctx));
  if (days.length < 2) return { days, best: null, worst: null, enough: false };
  const best = days.slice().sort((a, b) => b.score - a.score || b.ml - a.ml || (a.k < b.k ? 1 : -1))[0];
  const worst = days.slice().sort((a, b) => a.score - b.score || a.ml - b.ml || (a.k < b.k ? -1 : 1))[0];
  return { days, best, worst, enough: true };
}

/** Monday to Sunday of this week (off = 0), last week (-1) and so on. */
export function weekKeys(off: number, now: Date = new Date()): string[] {
  const t = getTodayKey(now);
  const mon = shiftDateKey(t, -((keyToDate(t).getDay() + 6) % 7) + off * 7);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) out.push(shiftDateKey(mon, i));
  return out;
}

/** Every day key of month m (0-11) of year y. */
export function monthKeys(y: number, m: number): string[] {
  const n = new Date(y, m + 1, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= n; d++) out.push(y + '-' + pad2(m + 1) + '-' + pad2(d));
  return out;
}

export type RangeKind = 'week' | 'lastweek' | 'month' | 'lastmonth';
export const RANGE_KINDS: readonly (readonly [RangeKind, string])[] = [
  ['week', 'This week'],
  ['lastweek', 'Last week'],
  ['month', 'This month'],
  ['lastmonth', 'Last month'],
];

/** Any kind other than week / lastweek / month gives last month (as the old code). */
export function rangeKeys(kind: string, now: Date = new Date()): string[] {
  const t = keyToDate(getTodayKey(now));
  if (kind === 'week') return weekKeys(0, now);
  if (kind === 'lastweek') return weekKeys(-1, now);
  if (kind === 'month') return monthKeys(t.getFullYear(), t.getMonth());
  const p = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  return monthKeys(p.getFullYear(), p.getMonth());
}

export const BW_NOT_ENOUGH = 'Not enough days yet. It needs 2 finished days with entries.';
export const BW_RULE =
  'Score out of 100: water goal met 50 (or up to 39), logs 2 each up to 30, to-dos done 5 each up to 20. Today is not counted.';

/** The two lines of a Best / Worst row: "Monday 2 Mar" and "2600 ml (goal met) · 8 logs · 1 to-do done". */
export function bwRowText(d: DayScore): { day: string; sub: string } {
  const dt = keyToDate(d.k);
  return {
    day: weekdayLong(d.k) + ' ' + dt.getDate() + ' ' + MONTHS[dt.getMonth()],
    sub:
      d.ml +
      ' ml' +
      (d.met ? ' (goal met)' : '') +
      ' · ' +
      plural(d.n, 'log') +
      ' · ' +
      plural(d.todos, 'to-do') +
      ' done',
  };
}
