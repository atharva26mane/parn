// Sleep insights (Part B #6): plain statements from the person's own logs about what goes with better nights:
// water by the evening, caffeine after the cutoff, a late dinner and the bedtime. Only shown with 7 or more nights.
// A night belongs to the 4 AM day you woke up in (the sleep record is stored there), so what you did "that day" is
// the day before. No medical claims: it only says what went together in your own logs.
import type { AllData, Settings } from '../storage/types';
import { dayMinutes, getTodayKey, shiftDateKey, type DayKey } from '../time/day';
import { entriesOf, sleepHours, timesIn } from '../insights/trends';
import { dayEntries, extractWaterMl } from '../water/amount';
import { cafCutoff, cafDay, cafOf } from './caffeine';

export const SLEEP_MIN_NIGHTS = 7;
/** How far back nights are read. */
export const SLEEP_LOOKBACK = 60;
const EVENING = 18 * 60;
const LATE_DINNER = 21 * 60;
const LATE_BED = 23 * 60 + 30;

/** Bedtime of the night stored on day k, as day minutes (after midnight = over 1440), or NaN. */
export function bedMin(data: AllData, k: DayKey): number {
  const es = entriesOf(data, k, 'sleep');
  for (let i = es.length - 1; i >= 0; i--) {
    const f = es[i].sleep as { bed?: string } | undefined;
    if (f && typeof f.bed === 'string' && /^\d{1,2}:\d{2}$/.test(f.bed)) return dayMinutes(f.bed);
    const t = (es[i].text || '').toLowerCase();
    const at = Math.max(t.indexOf('slept'), t.indexOf('bed'), t.indexOf('sleep'));
    if (at < 0) continue;
    const tm = timesIn(t.slice(at)).filter((x) => x.at >= 0)[0];
    if (tm) {
      const h = Math.floor(tm.min / 60);
      return dayMinutes(String(h % 24).padStart(2, '0') + ':' + String(tm.min % 60).padStart(2, '0'));
    }
  }
  return NaN;
}

/** Water logged by 6 pm that day, ml. */
function waterByEvening(data: AllData, k: DayKey): number {
  return dayEntries(data, k)
    .filter((e) => e.cat === 'water' && dayMinutes(e.time || '00:00') <= EVENING)
    .reduce((a, e) => a + extractWaterMl(e.text), 0);
}
/** The last meal that day was at 9 pm or later. */
function lateDinner(data: AllData, k: DayKey): boolean | null {
  const food = dayEntries(data, k).filter((e) => e.cat === 'food' && !cafOf(e));
  if (!food.length) return null;
  return food.some((e) => dayMinutes(e.time || '00:00') >= LATE_DINNER);
}

export interface Night {
  k: DayKey;
  hours: number;
  water: number;
  late: boolean;
  lateDinner: boolean | null;
  bed: number;
}

export function nights(data: AllData, s: Settings, now: Date): Night[] {
  const t = getTodayKey(now);
  const cut = cafCutoff(s);
  const out: Night[] = [];
  for (let i = 0; i < SLEEP_LOOKBACK; i++) {
    const k = shiftDateKey(t, -i);
    const hours = sleepHours(data, k);
    if (isNaN(hours)) continue;
    const prev = shiftDateKey(k, -1);
    out.push({
      k,
      hours,
      water: waterByEvening(data, prev),
      late: cafDay(data, prev, cut).late > 0,
      lateDinner: lateDinner(data, prev),
      bed: bedMin(data, k),
    });
  }
  return out;
}

const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** "40 min" / "1 h 10 min" */
export function minsText(m: number): string {
  const r = Math.round(m / 5) * 5;
  const h = Math.floor(r / 60);
  return h ? h + ' h' + (r % 60 ? ' ' + (r % 60) + ' min' : '') : r + ' min';
}

/** A difference worth saying: both sides have 2+ nights and the gap is 15 min or more. */
function compare(a: Night[], b: Night[]): number | null {
  if (a.length < 2 || b.length < 2) return null;
  const d = (avg(a.map((n) => n.hours)) - avg(b.map((n) => n.hours))) * 60;
  return Math.abs(d) >= 15 ? d : null;
}

export interface SleepInsights {
  /** nights with a sleep time in the last 60 days */
  n: number;
  /** plain lines; empty when there is nothing clear to say */
  lines: string[];
  /** shown instead of lines when there are fewer than 7 nights */
  wait: string;
}

export function sleepInsights(data: AllData, s: Settings, now: Date): SleepInsights {
  const ns = nights(data, s, now);
  if (ns.length < SLEEP_MIN_NIGHTS) {
    const left = SLEEP_MIN_NIGHTS - ns.length;
    return {
      n: ns.length,
      lines: [],
      wait:
        'Log ' +
        left +
        ' more ' +
        (left === 1 ? 'night' : 'nights') +
        ' of sleep to see what goes with your better nights.',
    };
  }
  const lines: string[] = [];
  const target = Math.max(500, +(s.waterTarget || 2500) / 2);
  const wd = compare(
    ns.filter((n) => n.water >= target),
    ns.filter((n) => n.water < target),
  );
  if (wd !== null)
    lines.push(
      'After days with ' +
        (Math.round(target / 100) / 10).toString() +
        ' L of water or more by 6 pm, you slept ' +
        minsText(Math.abs(wd)) +
        (wd > 0 ? ' longer' : ' less') +
        ' on average.',
    );
  const cd = compare(
    ns.filter((n) => n.late),
    ns.filter((n) => !n.late),
  );
  if (cd !== null)
    lines.push(
      'On nights after caffeine past your cutoff, you slept ' +
        minsText(Math.abs(cd)) +
        (cd < 0 ? ' less' : ' more') +
        ' on average.',
    );
  const dd = compare(
    ns.filter((n) => n.lateDinner === true),
    ns.filter((n) => n.lateDinner === false),
  );
  if (dd !== null)
    lines.push(
      'After a dinner at 9 pm or later, you slept ' +
        minsText(Math.abs(dd)) +
        (dd < 0 ? ' less' : ' more') +
        ' on average.',
    );
  const withBed = ns.filter((n) => !isNaN(n.bed));
  const bd = compare(
    withBed.filter((n) => n.bed <= LATE_BED),
    withBed.filter((n) => n.bed > LATE_BED),
  );
  if (bd !== null)
    lines.push(
      'When you went to bed by 11:30 pm, you slept ' +
        minsText(Math.abs(bd)) +
        (bd > 0 ? ' longer' : ' less') +
        ' on average.',
    );
  return {
    n: ns.length,
    lines: lines.length
      ? lines
      : ['Nothing stands out yet. Your nights look about the same whatever the day was like.'],
    wait: '',
  };
}

export const SLEEP_NOTE = 'From your own logs only. Things that go together are not always the cause.';
