// Weight and body trend (Part B #1). A weight is a normal "weight" entry ("Weight 72.5 kg, waist 82 cm"), the same
// kind the old app logs, so the Insights chart and the old app read it as before.
import type { AllData } from '../storage/types';
import { getTodayKey, shiftDateKey, type DayKey } from '../time/day';
import { entriesOf, parseWeight } from '../insights/trends';

export const KG_MIN = 20;
export const KG_MAX = 300;
export const WAIST_MIN = 40;
export const WAIST_MAX = 200;

/** A number from a box ("72,5" works too); NaN when empty or not a number. */
export function num(v: string | number | null | undefined): number {
  if (typeof v === 'number') return v;
  const t = String(v ?? '')
    .trim()
    .replace(',', '.');
  return t && /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
}

/** What is wrong with the boxes, in plain words; '' when they are fine. Waist is optional. */
export function weightCheck(kg: string, waist: string): string {
  const w = num(kg);
  if (!String(kg).trim()) return 'Type your weight in kg.';
  if (isNaN(w)) return 'Weight should be a number, like 72.5.';
  if (w < KG_MIN || w > KG_MAX) return 'Weight should be between ' + KG_MIN + ' and ' + KG_MAX + ' kg.';
  if (String(waist).trim()) {
    const c = num(waist);
    if (isNaN(c)) return 'Waist should be a number, like 82.';
    if (c < WAIST_MIN || c > WAIST_MAX) return 'Waist should be between ' + WAIST_MIN + ' and ' + WAIST_MAX + ' cm.';
  }
  return '';
}

const one = (v: number) => String(Math.round(v * 10) / 10);

/** The entry text: "Weight 72.5 kg" or "Weight 72.5 kg, waist 82 cm". */
export function weightText(kg: number, waist?: number | null): string {
  return 'Weight ' + one(kg) + ' kg' + (waist != null && !isNaN(waist) ? ', waist ' + one(waist) + ' cm' : '');
}

/** "waist 82 cm" in a text; NaN when there is none. */
export function parseWaist(t: string): number {
  const m = /waist\D{0,6}(\d+(?:\.\d+)?)\s*(cm)?/i.exec(t);
  const v = m ? parseFloat(m[1]) : NaN;
  return v >= WAIST_MIN && v <= WAIST_MAX ? v : NaN;
}

/** The last weight logged that day (NaN when none). The waist entry text is not read as a weight. */
export function dayWeight(data: AllData, k: DayKey): number {
  const es = entriesOf(data, k, 'weight');
  for (let i = es.length - 1; i >= 0; i--) {
    const v = parseWeight(es[i].text.replace(/waist\D{0,6}\d+(\.\d+)?\s*(cm)?/i, ''));
    if (!isNaN(v)) return v;
  }
  return NaN;
}

function avgOf(data: AllData, today: DayKey, from: number, to: number): number {
  const v: number[] = [];
  for (let i = from; i < to; i++) {
    const w = dayWeight(data, shiftDateKey(today, -i));
    if (!isNaN(w)) v.push(w);
  }
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
}

export interface WeightStats {
  /** last 7 days' average, NaN when no weight this week */
  week: number;
  /** this 30 days' average minus the 30 days before; NaN when either has no weight */
  month: number;
  /** last waist and its day */
  waist: number;
  /** "72.4 kg this week" */
  weekLine: string;
  /** "0.8 kg less than last month" / "about the same as last month" / '' */
  monthLine: string;
}

export function weightStats(data: AllData, now: Date): WeightStats {
  const t = getTodayKey(now);
  const week = avgOf(data, t, 0, 7);
  const cur = avgOf(data, t, 0, 30);
  const prev = avgOf(data, t, 30, 60);
  const month = isNaN(cur) || isNaN(prev) ? NaN : cur - prev;
  let waist = NaN;
  for (let i = 0; i < 60 && isNaN(waist); i++) {
    const es = entriesOf(data, shiftDateKey(t, -i), 'weight');
    for (let j = es.length - 1; j >= 0 && isNaN(waist); j--) waist = parseWaist(es[j].text);
  }
  const d = Math.round(month * 10) / 10;
  return {
    week,
    month,
    waist,
    weekLine: isNaN(week) ? '' : one(week) + ' kg average this week',
    monthLine: isNaN(month)
      ? ''
      : Math.abs(d) < 0.2
        ? 'About the same as last month'
        : one(Math.abs(d)) + ' kg ' + (d < 0 ? 'less' : 'more') + ' than last month',
  };
}
