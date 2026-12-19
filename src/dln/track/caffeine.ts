// Caffeine (Part B #5): quick tiles for chai, coffee, tea and cola; a daily cutoff (4 pm unless changed) with a
// gentle nudge after it; and the day's caffeine next to sleep. A tile logs a normal "food" entry with `caf` set,
// so the old app shows it as food. Typed entries that name a drink count too.
import type { AllData, Entry, Settings } from '../storage/types';
import { dayMinutes, type DayKey, type HHMM } from '../time/day';
import { dayEntries } from '../water/amount';

export interface CafDrink {
  id: 'chai' | 'coffee' | 'tea' | 'cola';
  label: string;
  /** rough caffeine per cup, mg */
  mg: number;
}
export const CAF_DRINKS: readonly CafDrink[] = [
  { id: 'chai', label: 'Chai', mg: 40 },
  { id: 'coffee', label: 'Coffee', mg: 90 },
  { id: 'tea', label: 'Tea', mg: 40 },
  { id: 'cola', label: 'Cola', mg: 35 },
];
export const CAF_CUTOFF_DEFAULT: HHMM = '16:00';

const WORDS = /\b(chai|coffee|tea|cola|coke|espresso|latte|cappuccino|cold brew|energy drink)\b/i;
const NOT = /\b(herbal|decaf|green tea free|caffeine free|chamomile|peppermint tea)\b/i;

export function cafCutoff(s: Settings): HHMM {
  const c = s.caffeine && typeof s.caffeine === 'object' ? (s.caffeine as { cutoff?: string }).cutoff : '';
  return /^\d{2}:\d{2}$/.test(String(c || '')) ? (c as HHMM) : CAF_CUTOFF_DEFAULT;
}

/** The drink an entry is, or null. */
export function cafOf(e: Entry): CafDrink | null {
  if (!e) return null;
  const tag = typeof e.caf === 'string' ? CAF_DRINKS.find((d) => d.id === e.caf) : undefined;
  if (tag) return tag;
  if (e.cat !== 'food' || NOT.test(e.text || '')) return null;
  const m = WORDS.exec(e.text || '');
  if (!m) return null;
  const w = m[1].toLowerCase();
  return (
    CAF_DRINKS.find((d) => d.id === w) ||
    (w === 'coke'
      ? CAF_DRINKS[3]
      : w === 'energy drink'
        ? { id: 'cola', label: 'Energy drink', mg: 80 }
        : CAF_DRINKS[1])
  );
}

export interface CafDay {
  cups: number;
  mg: number;
  /** last caffeine time, '' when none */
  last: HHMM | '';
  /** cups after the cutoff */
  late: number;
}

/** A day's caffeine. Times after midnight (00:00-03:59) are late at night of the same 4 AM day. */
export function cafDay(data: AllData, k: DayKey, cutoff: HHMM): CafDay {
  const cut = dayMinutes(cutoff);
  let cups = 0;
  let mg = 0;
  let last: HHMM | '' = '';
  let late = 0;
  dayEntries(data, k).forEach((e) => {
    const d = cafOf(e);
    if (!d) return;
    cups++;
    mg += d.mg;
    const m = dayMinutes(e.time || '00:00');
    if (!last || m > dayMinutes(last)) last = e.time;
    if (m > cut) late++;
  });
  return { cups, mg, last, late };
}

/** The entry for a tile. */
export function cafEntry(d: CafDrink, time: HHMM, nowMs: number): Entry {
  return {
    id: nowMs + '-c' + Math.random().toString(36).slice(2, 6),
    text: d.label,
    cat: 'food',
    time,
    createdAt: nowMs,
    caf: d.id,
  };
}

const t12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + ' ' + (h < 12 || h === 24 ? 'am' : 'pm');
};

/** The gentle line after a drink past the cutoff, or '' before it. */
export function cafNudge(time: HHMM, cutoff: HHMM): string {
  if (dayMinutes(time) <= dayMinutes(cutoff)) return '';
  return 'Logged. It is after ' + t12(cutoff) + ', so this one may make sleep a little harder tonight.';
}

/** "2 cups, last at 3 pm" for next to sleep; '' when none. */
export function cafLine(c: CafDay): string {
  if (!c.cups) return '';
  return c.cups + (c.cups === 1 ? ' cup' : ' cups') + ' of caffeine, last at ' + t12(c.last || '00:00');
}
export { t12 as cafTime };
