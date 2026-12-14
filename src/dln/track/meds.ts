// Medicines and supplements, ported from Daily Log Next (src/lib/track/meds.ts): dose times and days, a "taken" tick
// per dose, a stock count that goes down by one per dose and a "running low" note at a number you choose. In Parn a
// medicine is a row of the medicines table and a ticked dose is a normal supplement log with med_id and dose_time
// (server migration 0015), so the day's log and History show it.
import { keyToDate, type DayKey, type HHMM } from '../time/day';

export interface Med {
  id: string;
  name: string;
  /** "1 tablet", "5 ml"; '' = none */
  dose: string;
  /** dose times, "HH:MM", sorted */
  times: HHMM[];
  /** weekdays (0 = Sunday); empty = every day */
  days: number[];
  /** how many are left; null = not counted */
  stock: number | null;
  /** "running low" at this many left; null = no note */
  low: number | null;
  on: boolean;
}

export const MED_MAX_TIMES = 6;
export const MED_NAME_MAX = 40;
export const MED_DOSE_MAX = 40;
export const MED_STOCK_MAX = 9999;
export const MED_LOW_MAX = 999;

const T = /^([01]?\d|2[0-3]):([0-5]\d)$/;
/** "9:00" -> "09:00"; '' when not a time. */
export function cleanTime(t: string): HHMM {
  const m = T.exec(String(t || '').trim());
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}

export type MedProblem = '' | 'name' | 'long' | 'times' | 'sameTime' | 'maxTimes' | 'stock' | 'low' | 'lowNoStock';

/** What is wrong with a medicine form; '' when fine. Daily Log Next's medCheck, as codes for translation. */
export function medCheck(m: { name: string; times: string[]; stock: string; low: string }): MedProblem {
  if (!m.name.trim()) return 'name';
  if (m.name.trim().length > MED_NAME_MAX) return 'long';
  const ts = m.times.map(cleanTime);
  if (!ts.length || ts.some((t) => !t)) return 'times';
  if (new Set(ts).size !== ts.length) return 'sameTime';
  if (ts.length > MED_MAX_TIMES) return 'maxTimes';
  const st = m.stock.trim();
  if (st && (!/^\d+$/.test(st) || +st > MED_STOCK_MAX)) return 'stock';
  const lo = m.low.trim();
  if (lo && (!/^\d+$/.test(lo) || +lo > MED_LOW_MAX)) return 'low';
  if (lo && !st) return 'lowNoStock';
  return '';
}

/** Is this medicine taken on that day (switched on, and its weekday is one of its days)? */
export function medDue(m: Pick<Med, 'on' | 'days'>, k: DayKey): boolean {
  return m.on !== false && (!m.days.length || m.days.includes(keyToDate(k).getDay()));
}

/** "<med id>@<HH:MM>" */
export function doseKey(medId: string, time: HHMM): string {
  return medId + '@' + time;
}

export interface Dose {
  med: Med;
  time: HHMM;
  key: string;
  taken: boolean;
}

/** That day's doses in time order (then by name). `taken` holds the dose keys ticked that day. */
export function dosesOn(list: readonly Med[], taken: ReadonlySet<string>, k: DayKey): Dose[] {
  const out: Dose[] = [];
  for (const m of list) {
    if (!medDue(m, k)) continue;
    for (const t of m.times) {
      const key = doseKey(m.id, t);
      out.push({ med: m, time: t, key, taken: taken.has(key) });
    }
  }
  return out.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.med.name.localeCompare(b.med.name)));
}

export function isLow(m: Pick<Med, 'stock' | 'low'>): boolean {
  return m.stock != null && m.low != null && m.stock <= m.low;
}

/** Switched-on medicines at or under their "running low" number. */
export function lowMeds(list: readonly Med[]): Med[] {
  return list.filter((m) => m.on !== false && isLow(m));
}

/** The day's log line for a tick: "Vitamin D, 1 tablet". */
export function doseText(m: Pick<Med, 'name' | 'dose'>): string {
  return m.name + (m.dose ? ', ' + m.dose : '');
}

/** Stock after a tick (one less, never below 0) or an untick (one back). Not counted stays not counted. */
export function stockAfter(stock: number | null, taken: boolean): number | null {
  if (stock == null) return null;
  return taken ? Math.max(0, stock - 1) : stock + 1;
}

/** A new medicine starts with one dose at 09:00, and "Add time" adds 21:00 (as Daily Log Next). */
export const FIRST_TIME: HHMM = '09:00';
export const ADD_TIME: HHMM = '21:00';
