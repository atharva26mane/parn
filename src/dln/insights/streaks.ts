// Insights sheet: streaks, 7-day stats, bars and the 5-week heat map, and the "last 7 days" note and copy header.
// Ports `wml`, `metDay`, `computeStreaks`, `render` (insights block, index.html ~5921-5960) and `weekKeys`, `stats`,
// the week note and the copy header/toasts (index.html ~6043-6066). `formatDayForCopy` belongs to another area:
// the caller passes it in.
import type { AllData } from '../storage/types';
import { DAYS, formatDisplayDate, getTodayKey, keyToDate, shiftDateKey, shortDate } from '../time/day';
import { dayEntries } from '../history/days';
import { getWaterTotal, type WaterTotalFn } from '../history/water';

export interface InsCtx {
  data: AllData;
  /** WATER_TARGET_ML */
  target: number;
  waterTotal?: WaterTotalFn;
}
const wml = (c: InsCtx, k: string): number => (c.waterTotal || getWaterTotal)(dayEntries(c.data, k));
const metDay = (c: InsCtx, k: string): boolean => wml(c, k) >= c.target;

/** Current streak (today counts only once met; it is still in progress) and the best run of goal days. */
export function computeStreaks(c: InsCtx, now: Date): { cur: number; best: number } {
  const today = getTodayKey(now);
  let cur = 0;
  let k = today;
  if (!metDay(c, k)) k = shiftDateKey(k, -1);
  while (metDay(c, k)) {
    cur++;
    k = shiftDateKey(k, -1);
  }
  const keys = Object.keys(c.data)
    .filter((x) => metDay(c, x))
    .sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  keys.forEach((x) => {
    run = prev && shiftDateKey(prev, 1) === x ? run + 1 : 1;
    if (run > best) best = run;
    prev = x;
  });
  return { cur, best: Math.max(best, cur) };
}

/** Today and the 6 days before, oldest first. */
export function last7(now: Date): string[] {
  const t = getTodayKey(now);
  const a: string[] = [];
  for (let i = 6; i >= 0; i--) a.push(shiftDateKey(t, -i));
  return a;
}

export interface InsStats {
  cur: number;
  best: number;
  /** average ml over logged days (any entry) */
  avg: number;
  logged: number;
}
export function insightStats(c: InsCtx, now: Date): InsStats {
  const st = computeStreaks(c, now);
  const days = last7(now);
  const vals = days.map((d) => wml(c, d));
  const sum = vals.reduce((a, b) => a + b, 0);
  const logged = days.filter((d) => dayEntries(c.data, d).length > 0).length;
  return { cur: st.cur, best: st.best, avg: logged ? Math.round(sum / logged) : 0, logged };
}
export const STAT_LABELS = ['Day streak', 'Best streak', 'Avg ml (logged days)', 'Days logged this week'] as const;

export interface InsBar {
  k: string;
  ml: number;
  /** px of 112 */
  h: number;
  met: boolean;
  today: boolean;
  day: string;
  label: string;
}
export const BAR_H = 112;
/** 7 bars; the scale tops at the goal + 15% or the biggest day + 5%. goalBottom = px of the dashed goal line. */
export function insightBars(c: InsCtx, now: Date): { bars: InsBar[]; goalBottom: number; note: string } {
  const today = getTodayKey(now);
  const days = last7(now);
  const vals = days.map((d) => wml(c, d));
  const max = Math.max(c.target * 1.15, Math.max(...vals) * 1.05);
  const bars = days.map((d, i) => {
    const dn = DAYS[keyToDate(d).getDay()];
    return {
      k: d,
      ml: vals[i],
      h: Math.round((vals[i] / max) * BAR_H),
      met: vals[i] >= c.target,
      today: d === today,
      day: dn,
      label: dn + ' ' + vals[i] + ' ml',
    };
  });
  return {
    bars,
    goalBottom: 24 + Math.round((c.target / max) * BAR_H),
    note: 'Dashed line is your goal (' + c.target + ' ml). Tap a bar to open that day.',
  };
}

export interface HeatCell {
  /** null = a future day (empty cell) */
  k: string | null;
  /** 3 goal met, 2 some water, 1 other entries, 0 nothing */
  lvl: number;
  now: boolean;
  label: string;
}
/** 5 weeks, Monday first, ending with this week. */
export function heatMap(c: InsCtx, now: Date): HeatCell[] {
  const today = getTodayKey(now);
  const dow = (keyToDate(today).getDay() + 6) % 7;
  const start = shiftDateKey(today, -(28 + dow));
  const out: HeatCell[] = [];
  for (let i = 0; i < 35; i++) {
    const k = shiftDateKey(start, i);
    if (k > today) {
      out.push({ k: null, lvl: 0, now: false, label: '' });
      continue;
    }
    const ml = wml(c, k);
    const n = dayEntries(c.data, k).length;
    const lvl = ml >= c.target ? 3 : ml > 0 ? 2 : n > 0 ? 1 : 0;
    out.push({ k, lvl, now: k === today, label: shortDate(k) + ', ' + ml + ' ml' });
  }
  return out;
}

export interface WeekStats {
  keys: string[];
  logged: string[];
  met: number;
  /** average over days with water */
  avg: number;
  nWater: number;
}
export function weekStats(c: InsCtx, now: Date): WeekStats {
  const keys = last7(now);
  const ml = keys.map((k) => wml(c, k));
  const logged = keys.filter((k) => dayEntries(c.data, k).length > 0);
  const met = ml.filter((v) => v >= c.target).length;
  const waterDays = ml.filter((v) => v > 0);
  const avg = waterDays.length ? Math.round(waterDays.reduce((a, b) => a + b, 0) / waterDays.length) : 0;
  return { keys, logged, met, avg, nWater: waterDays.length };
}
export function weekNote(st: WeekStats): string {
  return st.logged.length
    ? st.logged.length +
        ' of 7 days logged. Goal met on ' +
        st.met +
        ' day' +
        (st.met === 1 ? '' : 's') +
        '. Average ' +
        st.avg +
        ' ml on days with water.'
    : 'Nothing logged in the last 7 days yet.';
}
export const WEEK_EMPTY_TOAST = 'Nothing logged in the last 7 days';
export const WEEK_COPIED_TOAST = 'Copied your week!';
export const WEEK_COPY_FAIL_TOAST = 'Copy failed';

/** The copied text, or null when nothing was logged (show WEEK_EMPTY_TOAST). */
export function weekCopyText(
  st: WeekStats,
  target: number,
  c: InsCtx,
  formatDayForCopy: (k: string) => string,
): string | null {
  if (!st.logged.length) return null;
  const head =
    'WEEK SUMMARY: ' +
    formatDisplayDate(st.keys[0]) +
    ' to ' +
    formatDisplayDate(st.keys[6]) +
    '\n' +
    'Days logged: ' +
    st.logged.length +
    '/7. Water goal ' +
    target +
    ' ml met on ' +
    st.met +
    ' day(s). ' +
    'Average water on days with water: ' +
    st.avg +
    ' ml.';
  const blocks = st.keys.filter((k) => dayEntries(c.data, k).length > 0).map(formatDayForCopy);
  return head + '\n\n' + blocks.join('\n\n');
}
