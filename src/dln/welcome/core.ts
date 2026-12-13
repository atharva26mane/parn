// Morning welcome: the pure rules (no storage). Ported 1:1 from the old index.html block `welcome-logic`
// (old repo PR #11, merge e45eee6; unchanged by PR #16): toMin, hm, normT, dayMin, nowDayMin, keyDays, dayKeyOf,
// hoursBetween, fmtHours, fmtClock, QUALITY, summaryOf, pickDefaults, pickLine, cleanAiLine.
// The old tests call these as `window.__welcome.core.*`; tests/unit/welcome.test.ts mirrors them.
import type { HHMM } from '../time/day';
import { LINES } from './lines';

export { LINES };

/** A line is never used again within this many days. */
export const NO_REPEAT_DAYS = 30;
/** Yesterday's bedtime more than this many minutes from the usual one is a one-off and is not used for the pre-fill. */
export const BED_ONE_OFF_MIN = 120;
/** The full-screen welcome is a morning thing: from the 4 AM rollover until 12:00 noon (day minutes). */
export const FULL_UNTIL = 12 * 60;

function pad(n: number): string {
  return (n < 10 ? '0' : '') + n;
}
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "HH:MM" (or "H:MM") -> minutes since midnight; null when it is not a time. */
export function toMin(t: unknown): number | null {
  if (typeof t !== 'string') return null;
  const s = /^\d:\d\d$/.test(t) ? '0' + t : t;
  if (!TIME_RE.test(s)) return null;
  const p = s.split(':');
  return +p[0] * 60 + +p[1];
}
/** Minutes -> "HH:MM" (wraps around the day). */
export function hm(m: number): HHMM {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}
/** A time in the "HH:MM" form, or null. */
export function normT(t: unknown): HHMM | null {
  const m = toMin(t);
  return m === null ? null : hm(m);
}
/** Day minutes: the day starts at 4 AM, so 00:00-03:59 count as 1440+. */
export function dayMin(t: unknown): number | null {
  const m = toMin(t);
  return m === null ? null : m < 240 ? m + 1440 : m;
}
/** Day minutes of a moment (4 AM rule). */
export function nowDayMin(d: Date = new Date()): number {
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 240 ? m + 1440 : m;
}
/** b - a in whole days, for two "YYYY-MM-DD" keys. */
export function keyDays(a: string, b: string): number {
  const p = a.split('-');
  const q = b.split('-');
  return Math.round((Date.UTC(+q[0], +q[1] - 1, +q[2]) - Date.UTC(+p[0], +p[1] - 1, +p[2])) / 86400000);
}
/** The 4 AM day key of a moment in ms. */
export function dayKeyOf(ms: number): string {
  const d = new Date(ms - 4 * 3600000);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

// ---------- hours, texts ----------

/** Hours slept from bedtime to wake time. Works across midnight (22:30 -> 06:30 = 8 h). The same time: null. */
export function hoursBetween(bed: unknown, wake: unknown): number | null {
  const b = toMin(bed);
  const w = toMin(wake);
  if (b === null || w === null) return null;
  const d = (((w - b) % 1440) + 1440) % 1440;
  if (d === 0) return null;
  return Math.round((d / 60) * 100) / 100;
}
/** "7h", "7h 30m" (rounded to 5 minutes); '' for no hours. */
export function fmtHours(h: number | null | undefined): string {
  if (!((h as number) > 0)) return '';
  const m = Math.round(((h as number) * 60) / 5) * 5;
  const H = Math.floor(m / 60);
  const M = m % 60;
  return H + 'h' + (M ? ' ' + M + 'm' : '');
}
/** "7:00", "13:30" (no leading zero); '' when not a time. */
export function fmtClock(t: unknown): string {
  const m = toMin(t);
  return m === null ? '' : Math.floor(m / 60) + ':' + pad(m % 60);
}

/** Sleep quality 1..5 as words. */
export const QUALITY: Readonly<Record<number, string>> = {
  1: 'Slept badly',
  2: 'Slept poorly',
  3: 'Slept okay',
  4: 'Slept well',
  5: 'Slept great',
};

/** The sleep record of a day, as `record()` returns it. */
export interface SleepRecord {
  bed: HHMM | null;
  wake: HHMM | null;
  hours: number | null;
  /** 1 (badly) .. 5 (great), or null when not given */
  quality: number | null;
  skipped: boolean;
}

/** "Slept well · 8h · up at 7:00"; '' for no record or a skipped one. */
export function summaryOf(rec: SleepRecord | null | undefined): string {
  if (!rec || rec.skipped) return '';
  const bits = [(rec.quality != null && QUALITY[rec.quality]) || 'Slept'];
  const h = fmtHours(rec.hours);
  if (h) bits.push(h);
  if (rec.wake) bits.push('up at ' + fmtClock(rec.wake));
  return bits.join(' \u00b7 ');
}

// ---------- pre-fill ----------

export type DefaultSource = 'usual' | 'yesterday' | 'now' | 'today';
export interface WelcomeDefaults {
  bed: HHMM | null;
  wake: HHMM | null;
  hours: number | null;
  quality: number | null;
  src: { bed: DefaultSource; wake: DefaultSource };
}
export interface PickDefaultsInput {
  usual?: { bed?: unknown; wake?: unknown } | null;
  yesterday?: { bed?: unknown; wake?: unknown } | null;
  /** day minutes (4 AM rule); leave out for no clock hint */
  now?: number;
}

/**
 * Pre-fill. Two guesses per time: the usual time from the profile, and yesterday's logged time.
 * - Wake: the real wake time cannot be later than now, so the guess that has already passed and is closest to now
 *   wins (usual 06:30, yesterday 07:00, opened 07:10 -> 07:00; opened 06:40 -> 06:30). If neither has passed yet,
 *   the wake time is now, rounded down to 5 minutes. 00:00-03:59 count as late at night (4 AM rule).
 * - Bedtime: yesterday's bedtime, unless it is more than 2 hours from the usual time (a one-off).
 */
export function pickDefaults(o: PickDefaultsInput): WelcomeDefaults {
  const u = o.usual || {};
  const y = o.yesterday || null;
  const now = o.now;
  const uw = normT(u.wake) || '06:30';
  const ub = normT(u.bed) || '22:30';
  const src: WelcomeDefaults['src'] = { wake: 'usual', bed: 'usual' };
  let wake = uw;
  const cands: { t: HHMM; s: 'usual' | 'yesterday' }[] = [{ t: uw, s: 'usual' }];
  const yw = y ? normT(y.wake) : null;
  if (yw) cands.push({ t: yw, s: 'yesterday' });
  if (typeof now === 'number') {
    const passed = cands
      .filter((c) => (dayMin(c.t) as number) <= now)
      .sort((a, b) => (dayMin(b.t) as number) - (dayMin(a.t) as number));
    if (passed.length) {
      wake = passed[0].t;
      src.wake = passed[0].s;
    } else {
      wake = hm(Math.floor(now / 5) * 5);
      src.wake = 'now';
    }
  } else if (cands.length > 1) {
    wake = cands[1].t;
    src.wake = 'yesterday';
  }
  let bed = ub;
  const yb = y ? normT(y.bed) : null;
  if (yb) {
    let gap = Math.abs((dayMin(yb) as number) - (dayMin(ub) as number));
    gap = Math.min(gap, 1440 - gap);
    if (gap <= BED_ONE_OFF_MIN) {
      bed = yb;
      src.bed = 'yesterday';
    }
  }
  return { bed, wake, hours: hoursBetween(bed, wake), quality: null, src };
}

// ---------- the daily lines ----------

/** One day's line in the history: day key and the index in LINES. */
export interface LineHist {
  k: string;
  i: number;
}

function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * The line (index) for a day: never one used in the 30 days before it. The pick is fixed for a day (seeded by the
 * date), so opening the app twice shows the same line. A day already in the history keeps its line.
 */
export function pickLine(key: string, hist: unknown, n?: number): number {
  n = n || LINES.length;
  const hs = (Array.isArray(hist) ? hist : []) as (LineHist | null | undefined)[];
  const same = hs.filter((h) => h && h.k === key && h.i >= 0 && h.i < (n as number))[0];
  if (same) return same.i;
  const used: Record<number, 1> = {};
  hs.forEach((h) => {
    if (!h || typeof h.k !== 'string') return;
    const d = keyDays(h.k, key);
    if (d > 0 && d < NO_REPEAT_DAYS) used[h.i] = 1;
  });
  let free: number[] = [];
  for (let i = 0; i < n; i++) if (!used[i]) free.push(i);
  if (!free.length) {
    free = [];
    for (let i = 0; i < n; i++) free.push(i);
  }
  return free[seedOf(key) % free.length];
}

/** An AI line must be one short sentence or two, plain text, no emojis and nothing that sounds like medical advice. */
const MEDICAL =
  /\b(doctor|medic|medicine|cure|heal|treat|disease|diagnos|symptom|prescri|dose|dosage|therapy|illness|insomnia|disorder|clinical|deficien)/i;
/** The cleaned AI line, or null when it is refused. */
export function cleanAiLine(t: unknown): string | null {
  if (typeof t !== 'string') return null;
  let s = t.trim();
  if (/\n/.test(s)) return null;
  s = s
    .replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length < 8 || s.length > 140) return null;
  // the same character class as the old app (any emoji, variation selector or joiner refuses the line)
   
  if (/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u.test(s)) return null;
  if (MEDICAL.test(s) || /[<>{}[\]`*#]/.test(s)) return null;
  return s;
}
