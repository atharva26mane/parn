// Trends: weight (30 days), sleep (14 days) and stool (14 days). Ports `lastDays`, `entriesOf`, `parseWeight`,
// `toMin`, `timesIn`, `sleepHours`, `weightView`, `barView`, `sleepView`, `stoolView` (index.html ~6068-6127) as data.
import type { AllData, Entry } from '../storage/types';
import { DAYS, getTodayKey, keyToDate, pad2, shiftDateKey, shortDate, sortEntries } from '../time/day';
import { dayEntries } from '../history/days';

export function lastDays(n: number, now: Date): string[] {
  const t = getTodayKey(now);
  const a: string[] = [];
  for (let i = n - 1; i >= 0; i--) a.push(shiftDateKey(t, -i));
  return a;
}
export function entriesOf(data: AllData, k: string, cat: string): Entry[] {
  return sortEntries(dayEntries(data, k).filter((e) => e.cat === cat));
}

/** "62.5 kg" or a bare 2-3 digit number; only 20-300 counts, else NaN. */
export function parseWeight(t: string): number {
  const m = /(\d+(?:\.\d+)?)\s*kg/i.exec(t) || /\b(\d{2,3}(?:\.\d+)?)\b/.exec(t);
  const v = m ? parseFloat(m[1]) : NaN;
  return v >= 20 && v <= 300 ? v : NaN;
}

function toMin(h0: string, mi0: string | undefined, ap0: string | undefined): number {
  let h = +h0;
  const mi = +(mi0 || 0);
  if (ap0) {
    const ap = ap0.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
  }
  return h * 60 + mi;
}
/** Times like "6:30", "11pm", "6:30am" in a text (bare numbers are skipped), with their position. */
export function timesIn(t: string): { at: number; min: number }[] {
  const re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/gi;
  const out: { at: number; min: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    if (!m[2] && !m[3]) continue;
    if (+m[1] > 24) continue;
    out.push({ at: m.index, min: toMin(m[1], m[2], m[3]) });
  }
  return out;
}

/** Hours slept that day from sleep entries ("slept 11pm woke 6:30"); 2 to 16 hours, else NaN. */
export function sleepHours(data: AllData, k: string): number {
  const text = entriesOf(data, k, 'sleep')
    .map((e) => e.text + ' @' + e.time)
    .join(' ; ');
  const parts = text.split(';');
  let bed: number | null = null;
  let wake: number | null = null;
  parts.forEach((p) => {
    const lw = p.toLowerCase();
    // OLD-BUG: positions come from the text with "@HH:MM" removed but are read against the full text (harmless
    // while the time stamp is at the end of each part).
    timesIn(p.replace(/@\d{1,2}:\d{2}/, '')).forEach((t) => {
      const before = lw.slice(0, t.at);
      const wi = Math.max(before.lastIndexOf('woke'), before.lastIndexOf('wake'), before.lastIndexOf('up at'));
      const si = Math.max(before.lastIndexOf('slept'), before.lastIndexOf('sleep'), before.lastIndexOf('bed'));
      if (wi < 0 && si < 0) return;
      if (wi > si) wake = t.min;
      else if (bed === null) bed = t.min;
    });
  });
  if (bed === null || wake === null) return NaN;
  const d = ((((wake as number) - (bed as number)) % 1440) + 1440) % 1440;
  return d >= 120 && d <= 960 ? d / 60 : NaN;
}

export interface WeightView {
  empty: string | null;
  pts: { k: string; v: number }[];
  /** "62.5 kg" */
  top: string;
  /** "+1.5 kg since 3 Mar" or "first entry" */
  sub: string;
  /** svg path "M.. L.." in a 300 x 110 box, the area under it, and the dots */
  line: string;
  area: string;
  dots: [string, string][];
  note: string;
}
export const WEIGHT_EMPTY = 'No weight yet. Log something like "weight 62.5 kg".';
export function weightView(data: AllData, now: Date): WeightView {
  const days = lastDays(30, now);
  const pts = days
    .map((k) => {
      const es = entriesOf(data, k, 'weight');
      let v = NaN;
      for (let i = es.length - 1; i >= 0 && isNaN(v); i--) v = parseWeight(es[i].text);
      return { k, v };
    })
    .filter((p) => !isNaN(p.v));
  if (!pts.length) return { empty: WEIGHT_EMPTY, pts, top: '', sub: '', line: '', area: '', dots: [], note: '' };
  const vals = pts.map((p) => p.v);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const pad = Math.max(0.5, (hi - lo) * 0.2);
  lo -= pad;
  hi += pad;
  const W = 300;
  const H = 110;
  const xy = pts.map((p) => [8 + (days.indexOf(p.k) / 29) * (W - 16), 8 + (1 - (p.v - lo) / (hi - lo)) * (H - 24)]);
  const line = xy.map((c, i) => (i ? 'L' : 'M') + c[0].toFixed(1) + ' ' + c[1].toFixed(1)).join(' ');
  const area =
    line + ' L' + xy[xy.length - 1][0].toFixed(1) + ' ' + (H - 14) + ' L' + xy[0][0].toFixed(1) + ' ' + (H - 14) + ' Z';
  const last = pts[pts.length - 1].v;
  const first = pts[0].v;
  const diff = Math.round((last - first) * 10) / 10;
  return {
    empty: null,
    pts,
    top: last + ' kg',
    sub: pts.length > 1 ? (diff > 0 ? '+' : '') + diff + ' kg since ' + shortDate(pts[0].k) : 'first entry',
    line,
    area,
    dots: xy.map((c) => [c[0].toFixed(1), c[1].toFixed(1)] as [string, string]),
    note: 'Last 30 days. Uses the last weight you logged each day.',
  };
}

export interface BarView {
  /** the average, formatted */
  top: string;
  label: string;
  /** height in % (2 for no value), good = dark bar, title = formatted value or '' */
  bars: { h: number; good: boolean; title: string }[];
  /** first letter of each weekday */
  days: string[];
}
export function barView(
  days: string[],
  vals: number[],
  fmt: (v: number) => string,
  goodFn: (v: number) => boolean,
  label: string,
): BarView | null {
  const have = vals.filter((v) => !isNaN(v));
  if (!have.length) return null;
  const mx = Math.max(...have.concat([1])) * 1.1;
  return {
    top: fmt(have.reduce((a, b) => a + b, 0) / have.length),
    label,
    bars: vals.map((v) => ({
      h: isNaN(v) ? 2 : Math.max(3, (v / mx) * 100),
      good: !isNaN(v) && goodFn(v),
      title: isNaN(v) ? '' : fmt(v),
    })),
    days: days.map((k) => DAYS[keyToDate(k).getDay()].charAt(0)),
  };
}

export function fmtSleep(v: number): string {
  const m = Math.round(v * 60);
  return Math.floor(m / 60) + 'h ' + pad2(m % 60) + 'm';
}
export const SLEEP_EMPTY = 'No sleep times yet. Log "slept 11pm" and "woke 6:30am".';
export function sleepView(data: AllData, now: Date): { view: BarView | null; empty: string | null; note: string } {
  const days = lastDays(14, now);
  const v = barView(
    days,
    days.map((k) => sleepHours(data, k)),
    fmtSleep,
    (x) => x >= 7,
    'average sleep, last 14 days',
  );
  return v
    ? { view: v, empty: null, note: 'Dark bars are 7 hours or more. Read from entries like "slept 11pm woke 6:30".' }
    : { view: null, empty: SLEEP_EMPTY, note: '' };
}

export const STOOL_EMPTY = 'No stool entries yet.';
/** The average counts all 14 days, empty days as 0. */
export function stoolView(data: AllData, now: Date): { view: BarView | null; empty: string | null; note: string } {
  const days = lastDays(14, now);
  const vals = days.map((k) => entriesOf(data, k, 'stool').length || NaN);
  if (!vals.some((v) => !isNaN(v))) return { view: null, empty: STOOL_EMPTY, note: '' };
  const v = barView(
    days,
    vals.map((x) => (isNaN(x) ? 0 : x)),
    (x) => Math.round(x * 10) / 10 + '/day',
    (x) => x >= 1,
    'average per day, last 14 days',
  );
  return { view: v, empty: null, note: 'Dark bars are days with at least one entry.' };
}
