// Water plan v1: its settings and what it reads from the diary.
// Ports from old index.html (~9035-9219): W, isOn, setMeals, wakeBed, mealTimesIn, learned, urineState,
// gutCare, zones (without its cache: same input, same answer), inForget.
import type { AllData, Settings } from '../../storage/types';
import { shiftDateKey, type DayKey } from '../../time/day';
import { dayEntries, extractWaterMl } from '../../water/amount';
import { CONSTI, DARK, dayMin, GAPS, MEALS, PALE, SNACK, toMin } from './util';

export interface WpAct {
  id?: string;
  label: string;
  /** "HH:MM" */
  time: string;
  /** minutes */
  dur: number;
  type: 'work' | 'busy' | string;
  /** "all" = every day, "once" = only on `date`. */
  days?: string;
  date?: DayKey;
}

export interface WaterPlanSettings {
  on?: boolean;
  gap: number;
  remind: 'all' | 'hourly' | 'off';
  smart?: boolean;
  acts: WpAct[];
  [extra: string]: unknown;
}

/** Old `W()`: SETTINGS.waterPlan with gap (default 20), remind (default all) and acts fixed. Returns a copy. */
export function waterPlanSettings(settings: Settings): WaterPlanSettings {
  const raw = settings.waterPlan;
  const w: Record<string, unknown> = raw && typeof raw === 'object' ? { ...raw } : {};
  w.gap = GAPS.indexOf(+(w.gap as number)) < 0 ? 20 : +(w.gap as number);
  if (['all', 'hourly', 'off'].indexOf(w.remind as string) < 0) w.remind = 'all';
  if (!Array.isArray(w.acts)) w.acts = [];
  return w as WaterPlanSettings;
}

/** The old plan is on only when SETTINGS.waterPlan.on is truthy. */
export function wpIsOn(settings: Settings): boolean {
  const w = settings.waterPlan as { on?: unknown } | undefined;
  return !!(w && w.on);
}

export interface PlanMeal {
  k: 'breakfast' | 'lunch' | 'dinner';
  name: 'Breakfast' | 'Lunch' | 'Dinner';
  at: number;
  src?: 'logged' | 'usual';
}

/** Meal times from settings (minutes from midnight), defaults 08:30 / 13:00 / 20:30. */
export function setMeals(settings: Settings): PlanMeal[] {
  const mt = (settings.mealTimes || {}) as Record<string, unknown>;
  return MEALS.map((m) => {
    const at = toMin(mt[m[0]]);
    return { k: m[0], name: m[1], at: at === null ? (toMin(m[2]) as number) : at };
  });
}

/** Wake and bed in minutes; defaults 06:30 (390) and 23:00 (1380). */
export function wakeBed(settings: Settings): { wake: number; bed: number } {
  const pr = settings.profile || {};
  const w = toMin(pr.wake);
  const b = toMin(pr.bed);
  return { wake: w === null ? 390 : w, bed: b === null ? 1380 : b };
}

interface EntryLike {
  cat?: string;
  text?: string;
  time?: string;
}

/**
 * Meal times found in one day of entries (day minutes). A food entry naming the meal wins (earliest);
 * else the nearest food entry in a window around the usual time, skipping snacks like tea or fruit.
 */
export function mealTimesIn(
  es: readonly EntryLike[] | null | undefined,
  set: readonly PlanMeal[],
): Partial<Record<PlanMeal['k'], number>> {
  const foods = (Array.isArray(es) ? es : [])
    .filter((e) => e && e.cat === 'food')
    .map((e) => ({ m: dayMin(e.time), t: String(e.text || '').toLowerCase() }))
    .filter((x): x is { m: number; t: string } => x.m !== null);
  const used: Record<number, 1> = {};
  const out: Partial<Record<PlanMeal['k'], number>> = {};
  set.forEach((s) => {
    const re = new RegExp('\\b' + s.k + '\\b');
    let best = -1;
    foods.forEach((x, j) => {
      if (!used[j] && re.test(x.t) && (best < 0 || x.m < foods[best].m)) best = j;
    });
    if (best >= 0) {
      out[s.k] = foods[best].m;
      used[best] = 1;
    }
  });
  set.forEach((s, i) => {
    if (out[s.k] != null) return;
    const lo = Math.max(s.at - 120, i ? (set[i - 1].at + s.at) / 2 : -1e9);
    const hi = Math.min(s.at + 150, i < set.length - 1 ? (s.at + set[i + 1].at) / 2 : 1e9);
    let best = -1;
    foods.forEach((x, j) => {
      if (used[j]) return;
      if (SNACK.test(x.t) && !/breakfast|lunch|dinner|meal/.test(x.t)) return;
      if (x.m >= lo && x.m <= hi && (best < 0 || Math.abs(x.m - s.at) < Math.abs(foods[best].m - s.at))) best = j;
    });
    if (best >= 0) {
      out[s.k] = foods[best].m;
      used[best] = 1;
    }
  });
  return out;
}

/** Usual meal times: median of the last 14 days (needs 3+ days), rounded to 5 min. */
export function learned(
  data: AllData,
  settings: Settings,
  todayKey: DayKey,
): Partial<Record<PlanMeal['k'], { at: number; n: number }>> {
  const set = setMeals(settings);
  const acc: Record<PlanMeal['k'], number[]> = { breakfast: [], lunch: [], dinner: [] };
  for (let d = 1; d <= 14; d++) {
    const r = mealTimesIn(dayEntries(data, shiftDateKey(todayKey, -d)), set);
    (Object.keys(r) as PlanMeal['k'][]).forEach((k) => acc[k].push(r[k] as number));
  }
  const out: Partial<Record<PlanMeal['k'], { at: number; n: number }>> = {};
  (Object.keys(acc) as PlanMeal['k'][]).forEach((k) => {
    const a = acc[k].sort((x, y) => x - y);
    const n = a.length;
    if (n < 3) return;
    const md = n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
    out[k] = { at: Math.round(md / 5) * 5, n };
  });
  return out;
}

export interface UrineState {
  s: 'dark' | 'pale' | 'clear';
  /** day minutes */
  at: number;
  /** older than 180 min */
  old?: true;
}

/** Newest urine colour written in the day's entries (not after now). Fresh for 180 min. */
export function urineState(es: readonly EntryLike[] | null | undefined, now: number): UrineState | null {
  let best: UrineState | null = null;
  (Array.isArray(es) ? es : []).forEach((e) => {
    const t = String(e.text || '');
    const m = dayMin(e.time);
    if (m === null || m > now + 1) return;
    const s = DARK.test(t) ? 'dark' : PALE.test(t) ? (/clear|colou?rless|transparent/i.test(t) ? 'clear' : 'pale') : '';
    if (s && (!best || m >= best.at)) best = { s, at: m };
  });
  const b = best as UrineState | null;
  return b && now - b.at <= 180 ? b : b ? { s: b.s, at: b.at, old: true } : null;
}

/** Gut care: the "digestion" goal, or gudlax / constipation words today or in the 2 days before. */
export function gutCare(data: AllData, settings: Settings, key: DayKey): boolean {
  const pr = settings.profile || {};
  if ((pr.goals || []).indexOf('digestion') >= 0) return true;
  for (let d = 0; d <= 2; d++) {
    const es = dayEntries(data, shiftDateKey(key, -d));
    if (es.some((e) => e.cat === 'gudlax' || CONSTI.test(String(e.text || '')))) return true;
  }
  return false;
}

export interface ForgetZone {
  from: number;
  to: number;
  miss: number;
  of: number;
}
export interface Zones {
  forget: ForgetZone[];
  /** hour -> true */
  reliable: Record<number, true>;
  days: number;
  off?: true;
}

/**
 * Hours you usually forget water (last 14 days, needs 5+ days with 2+ waters): hours not near meals
 * with water on 30% of days or less are "forget" (joined into runs); 75%+ are "reliable".
 */
export function zones(data: AllData, settings: Settings, todayKey: DayKey): Zones {
  const w = waterPlanSettings(settings);
  if (w.smart === false) return { forget: [], reliable: {}, days: 0, off: true };
  const wb = wakeBed(settings);
  const wake = wb.wake;
  const bed = wb.bed <= wb.wake ? wb.bed + 1440 : wb.bed;
  const end = bed - 60;
  const set = setMeals(settings);
  const days: number[][] = [];
  for (let d = 1; d <= 14; d++) {
    const es = dayEntries(data, shiftDateKey(todayKey, -d)).filter(
      (e) => e.cat === 'water' && extractWaterMl(e.text) > 0,
    );
    if (es.length >= 2) days.push(es.map((e) => dayMin(e.time)).filter((m): m is number => m !== null));
  }
  const out: Zones = { forget: [], reliable: {}, days: days.length };
  if (days.length >= 5) {
    const h0 = Math.ceil((wake + 30) / 60);
    const h1 = Math.floor(end / 60) - 1;
    let run: ForgetZone | null = null;
    for (let h = h0; h <= h1; h++) {
      const from = h * 60;
      const to = from + 60;
      const mealy = set.some((m) => {
        const a = Math.max(from, m.at - 30);
        const b = Math.min(to, m.at + 30);
        return b - a >= 30;
      });
      const hit = days.filter((ms) => ms.some((m) => m >= from && m < to)).length;
      const rate = hit / days.length;
      if (!mealy && rate <= 0.3) {
        if (run && run.to === from) {
          run.to = to;
          run.miss = Math.max(run.miss, days.length - hit);
        } else {
          run = { from, to, miss: days.length - hit, of: days.length };
          out.forget.push(run);
        }
      } else {
        run = null;
        if (rate >= 0.75) out.reliable[h] = true;
      }
    }
  }
  return out;
}

export function inForget(z: Zones, m: number): boolean {
  return z.forget.some((f) => m >= f.from && m < f.to);
}
