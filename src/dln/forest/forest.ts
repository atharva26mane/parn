// Forest: a tree for every day the water goal was reached. Ports `hash`, `nice`, `firstDay`, `dayKind`, `stats`,
// `plant`, `scene`, `caption`, the stats row and the home strip text of the FOREST block (old index.html
// ~9660-9767, exposed there as `window.__forest`). Water totals come from the water area, so a
// `waterOf(dayKey)` function is passed in.
import { C } from '../design/jsPalette';
import type { AllData } from '../storage/types';
import { keyToDate, shiftDateKey } from '../time/day';
import { fmtNum } from '../home/format';

const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** FNV-1a, scaled to 0..1. Gives every day its own stable look. */
export function forestHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

/** "Mon 3 Jan". */
export function niceDay(key: string): string {
  const d = keyToDate(key);
  return DN[d.getDay()] + ' ' + d.getDate() + ' ' + MN[d.getMonth()];
}

/** Total water of one day. */
export type WaterOf = (key: string) => number;

/** First day with any entry, else today. */
export function firstDay(data: AllData, todayKey: string): string {
  const ks = Object.keys(data || {})
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(data[k]) && data[k].length > 0)
    .sort();
  return ks[0] || todayKey;
}

export type DayKindName = 'future' | 'tree' | 'grow' | 'none' | 'young' | 'dry';
export interface DayKind {
  k: DayKindName;
  ml: number;
  /** Today only: how far to the goal (0..1). */
  p?: number;
  today?: true;
}

/** tree = goal reached, young = 60%+, dry = less, none = before you started, future, grow = today not done. */
export function dayKind(key: string, first: string, today: string, waterOf: WaterOf, goal: number): DayKind {
  if (key > today) return { k: 'future', ml: 0 };
  const ml = waterOf(key);
  if (key === today) return { k: ml >= goal ? 'tree' : 'grow', ml, p: Math.min(1, ml / goal), today: true };
  if (key < first) return { k: 'none', ml: 0 };
  return { k: ml >= goal ? 'tree' : ml >= goal * 0.6 ? 'young' : 'dry', ml };
}

export interface ForestStats {
  trees: number;
  best: number;
  cur: number;
}

/** Trees so far, best streak and current streak (ending today, or yesterday while today is not done). */
export function forestStats(first: string, today: string, waterOf: WaterOf, goal: number): ForestStats {
  let trees = 0;
  let best = 0;
  let run = 0;
  let k = first;
  let guard = 0;
  while (k <= today && guard++ < 1500) {
    const met = waterOf(k) >= goal;
    if (met) {
      trees++;
      run++;
      best = Math.max(best, run);
    } else if (k !== today) run = 0;
    k = shiftDateKey(k, 1);
  }
  let cur = 0;
  let d = today;
  if (waterOf(d) < goal) d = shiftDateKey(d, -1);
  while (d >= first && waterOf(d) >= goal && cur < 1500) {
    cur++;
    d = shiftDateKey(d, -1);
  }
  return { trees, best, cur };
}

export type TreeVariant = 'pine' | 'round' | 'tall';
export function treeVariant(seed: number): TreeVariant {
  return seed < 0.45 ? 'pine' : seed < 0.78 ? 'round' : 'tall';
}
export function treeTone(seed: number): string {
  return [C.c_3f6b4a, C.c_4a7a52, C.c_365f46][Math.floor(seed * 7) % 3];
}

/** One plant as SVG, base at 0,0 (same markup as the old `plant`). */
export function plantSvg(kind: DayKindName, seed: number, p: number): string {
  const v = treeVariant(seed);
  const tone = treeTone(seed);
  function tree(s: number): string {
    let t = '<g transform="scale(' + s.toFixed(3) + ')">';
    if (v === 'pine')
      t +=
        '<rect x="-2" y="-8" width="4" height="9" rx="1" fill="' +
        C.c_8a6a4a +
        '"/><path d="M0 -44 L13 -20 L7 -20 L16 -6 L-16 -6 L-7 -20 L-13 -20Z" fill="' +
        tone +
        '"/>';
    else if (v === 'round')
      t +=
        '<rect x="-2" y="-12" width="4" height="13" rx="1" fill="' +
        C.c_8a6a4a +
        '"/><circle cx="0" cy="-24" r="14" fill="' +
        C.c_609966 +
        '"/><circle cx="-5" cy="-28" r="6" fill="' +
        C.c_77ab74 +
        '"/>';
    else
      t +=
        '<rect x="-2" y="-8" width="4" height="9" rx="1" fill="' +
        C.c_8a6a4a +
        '"/><ellipse cx="0" cy="-27" rx="8" ry="21" fill="' +
        tone +
        '"/>';
    return t + '</g>';
  }
  if (kind === 'tree') return tree(0.9 + seed * 0.2);
  if (kind === 'young') return tree(0.5);
  if (kind === 'grow')
    return (
      '<ellipse cx="0" cy="1" rx="15" ry="4" fill="none" stroke="' +
      C.c_40513b +
      '" stroke-width="1.4" stroke-dasharray="3 3" opacity=".55"/>' +
      (p > 0.02
        ? tree(0.22 + 0.6 * p)
        : '<path d="M0 0 C0 -6 -4 -8 -6 -8 M0 -3 C1 -7 4 -8 6 -8" stroke="' +
          C.c_609966 +
          '" stroke-width="2" fill="none" stroke-linecap="round"/>')
    );
  if (kind === 'dry')
    return (
      '<ellipse cx="0" cy="1" rx="12" ry="3.5" fill="' +
      C.c_c9a77c +
      '" opacity=".75"/><path d="M0 0 L0 -10 M0 -6 L-4 -10 M0 -8 L3 -12" stroke="' +
      C.c_8a6a4a +
      '" stroke-width="1.6" fill="none" stroke-linecap="round"/>'
    );
  if (kind === 'future')
    return (
      '<ellipse cx="0" cy="1" rx="11" ry="3" fill="none" stroke="' +
      C.c_40513b +
      '" stroke-width="1.1" stroke-dasharray="2 3" opacity=".3"/>'
    );
  return (
    '<circle cx="-4" cy="0" r="1.2" fill="' +
    C.c_609966 +
    '" opacity=".5"/><circle cx="3" cy="-1" r="1" fill="' +
    C.c_609966 +
    '" opacity=".4"/>'
  );
}

/** Screen-reader label of one day in the forest. */
export function cellLabel(key: string, K: DayKind): string {
  return (
    niceDay(key) +
    ': ' +
    (K.k === 'future'
      ? 'coming up'
      : K.k === 'none'
        ? 'before you started'
        : fmtNum(K.ml) +
          ' ml' +
          (K.k === 'tree'
            ? ', a tree grew'
            : K.k === 'young'
              ? ', a young tree'
              : K.k === 'grow'
                ? ', growing now'
                : ', a dry day'))
  );
}

export const FOREST_ROWS = 8;

export interface ForestCell {
  key: string;
  kind: DayKind;
  x: number;
  y: number;
  scale: number;
  label: string;
  seed: number;
}

/** The 8 x 7 grid: back row = 7 weeks ago, front row = this week (Monday first), with its perspective. */
export function forestCells(first: string, today: string, waterOf: WaterOf, goal: number): ForestCell[] {
  const dt = keyToDate(today);
  const dow = (dt.getDay() + 6) % 7;
  const monday = shiftDateKey(today, -dow);
  const out: ForestCell[] = [];
  for (let r = 0; r < FOREST_ROWS; r++) {
    const f = r / (FOREST_ROWS - 1);
    const s = 0.52 + 0.48 * f;
    const y = 92 + r * 27 + f * f * 8;
    const W = 210 + 135 * f;
    const wk = shiftDateKey(monday, -7 * (FOREST_ROWS - 1 - r));
    for (let c = 0; c < 7; c++) {
      const key = shiftDateKey(wk, c);
      const K = dayKind(key, first, today, waterOf, goal);
      const sd = forestHash(key);
      const x = 180 - W / 2 + ((c + 0.5) * W) / 7 + (sd - 0.5) * 6 * s;
      const yy = y + (forestHash(key + 'y') - 0.5) * 4 * s;
      out.push({ key, kind: K, x, y: yy, scale: s, label: cellLabel(key, K), seed: sd });
    }
  }
  return out;
}

/** Line under the forest for the picked day. */
export function forestCaption(selKey: string, K: DayKind | null): string {
  if (!selKey || !K) return 'Tap a tree to see that day.';
  if (K.k === 'future') return niceDay(selKey) + ': not here yet.';
  if (K.k === 'none') return niceDay(selKey) + ': before you started.';
  return (
    niceDay(selKey) +
    ': ' +
    fmtNum(K.ml) +
    ' ml. ' +
    (K.k === 'tree'
      ? 'Goal reached, a tree grew.'
      : K.k === 'young'
        ? 'Close, a young tree.'
        : K.k === 'grow'
          ? 'Today. Your tree grows as you drink.'
          : 'A dry day.')
  );
}

/** The three numbers at the top. */
export function forestStatLabels(st: ForestStats): [string, string][] {
  return [
    [String(st.trees), st.trees === 1 ? 'tree' : 'trees'],
    [String(st.cur), 'day streak'],
    [String(st.best), 'best streak'],
  ];
}

export const FOREST_TITLE = 'Your forest';
export const FOREST_NOTE =
  'Every day you reach your water goal, a tree grows here. Back rows are older weeks, the front row is this week.';
export const FOREST_LEGEND = ['Goal reached', 'Close (60%+)', 'Dry day'] as const;
export const FOREST_ARIA = 'Your forest, the last 8 weeks';

/** Home strip sub line. */
export function forestStripSub(st: ForestStats): string {
  return st.trees
    ? st.trees + (st.trees === 1 ? ' tree' : ' trees') + (st.cur > 1 ? ', ' + st.cur + '-day streak' : '')
    : 'Reach your goal to grow your first tree';
}

/** The 7 small plants on the home strip (6 days ago .. today). */
export function stripDays(
  first: string,
  today: string,
  waterOf: WaterOf,
  goal: number,
): { key: string; kind: DayKind; seed: number; now: boolean }[] {
  const out: { key: string; kind: DayKind; seed: number; now: boolean }[] = [];
  for (let i = 6; i >= 0; i--) {
    const k = shiftDateKey(today, -i);
    out.push({ key: k, kind: dayKind(k, first, today, waterOf, goal), seed: forestHash(k), now: i === 0 });
  }
  return out;
}

/** The "plant" pop on today's mini tree plays when the goal turns from not met to met (not with reduced motion). */
export function shouldPlant(lastMet: boolean | null, met: boolean, reducedMotion: boolean): boolean {
  return lastMet === false && met && !reducedMotion;
}
export const FOREST_REDRAW_MS = 60000;
