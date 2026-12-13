// Home "late", "Next up" and "Later today" lists (data only). Ports `nowMin`, `toMin`, `clock`, `inWords`, `items`,
// `what`, the time line of `nextCard` and the list rules of `draw` from block "home-next" (index.html ~2785-2860).
// Water rows come from the water plan / bottle (other modules): pass them in already built (see `planWaterItems`).
import type { CustomReminder } from '../storage/types';
import { getTodayKey } from '../time/day';
import type { TodoItem } from './todos';

/** Minutes from midnight, with 00:00-03:59 counted as 1440+. */
export function homeNowMin(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < 240 ? m + 1440 : m;
}

/** "HH:MM" -> day minutes (00:00-03:59 as 1440+), or null when it is not a time. */
export function homeToMin(t: string | null | undefined): number | null {
  if (!/^\d{1,2}:\d{2}$/.test(t || '')) return null;
  const p = (t as string).split(':');
  const m = +p[0] * 60 + +p[1];
  return m < 240 ? m + 1440 : m;
}

/** "3:05 pm" */
export function homeClock(m: number): string {
  m = Math.round(m) % 1440;
  const h = Math.floor(m / 60);
  const mi = m % 60;
  return (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm');
}

/** "now", "in 25 min", "in 1 h 5 min", "in 2 h" */
export function inWords(d: number): string {
  d = Math.round(d);
  if (d <= 0) return 'now';
  if (d < 60) return 'in ' + d + ' min';
  const h = Math.floor(d / 60);
  const r = d % 60;
  return 'in ' + h + ' h' + (r ? ' ' + r + ' min' : '');
}

export interface WaterItem {
  kind: 'water';
  at: number;
  ml: number;
  due?: boolean;
  first?: boolean;
}
/** Bottle step from the bottle plan (`__bottlePace.homeItems()`); extra fields are kept. */
export interface BottleItem {
  kind: 'bottle';
  at: number;
  ml: number;
  size?: number;
  by?: string;
  [k: string]: unknown;
}
export interface TodoHomeItem {
  kind: 'todo';
  id: string;
  text: string;
  at: number | null;
}
export interface RemHomeItem {
  kind: 'rem';
  text: string;
  at: number;
}
export type HomeItem = WaterItem | BottleItem | TodoHomeItem | RemHomeItem;
export interface LateItem {
  kind: 'todo';
  id: string;
  text: string;
  why: string;
}

/** The smallest water plan shape `items()` reads (`__wp2ui.plan()`). */
export interface PlanLike {
  next?: { now?: boolean; at: number; ml: number; i: number } | null;
  slots?: { state: string; planned: number; i: number; start: number }[];
}

/** Water plan sips as Home items: the next sip (now = Due now), then every later slot with a planned amount. */
export function planWaterItems(P: PlanLike | null | undefined, nowMin: number): WaterItem[] {
  const out: WaterItem[] = [];
  if (P && P.next)
    out.push({ kind: 'water', at: P.next.now ? nowMin : P.next.at, ml: P.next.ml, due: !!P.next.now, first: true });
  if (P && P.slots)
    P.slots
      .filter((s) => s.state !== 'past' && s.planned > 0 && !(P.next && P.next.i === s.i))
      .forEach((s) => out.push({ kind: 'water', at: s.start, ml: s.planned }));
  return out;
}

export interface HomeItemsInput {
  now: Date;
  todos: readonly TodoItem[] | undefined;
  reminders: readonly CustomReminder[] | undefined;
  /** bottle items; when non-empty they replace the plan sips */
  bottle?: readonly BottleItem[] | null;
  /** the water plan (wp2ui.plan()) or null */
  plan?: PlanLike | null;
}

export interface HomeItems {
  timed: HomeItem[];
  open: HomeItem[];
  late: LateItem[];
}

/** Everything still to come today, in time order, plus the late to-dos. Old `items()`. */
export function homeItems(i: HomeItemsInput): HomeItems {
  let out: HomeItem[] = [];
  const now = homeNowMin(i.now);
  const key = getTodayKey(i.now);
  let P = i.plan || null;
  if (i.bottle && i.bottle.length) {
    out = out.concat(i.bottle);
    P = null;
  }
  out = out.concat(planWaterItems(P, now));
  const late: LateItem[] = [];
  (i.todos || [])
    .filter((t) => t && !t.done && t.due && t.due <= key)
    .forEach((t) => {
      const m = homeToMin(t.time);
      if (t.due < key) late.push({ kind: 'todo', id: t.id, text: t.text, why: 'from an earlier day' });
      else if (m === null) out.push({ kind: 'todo', id: t.id, text: t.text, at: null });
      else if (m < now) late.push({ kind: 'todo', id: t.id, text: t.text, why: 'was due at ' + homeClock(m) });
      else out.push({ kind: 'todo', id: t.id, text: t.text, at: m });
    });
  (i.reminders || [])
    .filter((r) => r && r.on !== false)
    .forEach((r) => {
      const m = homeToMin(r.time);
      if (m !== null && m >= now) out.push({ kind: 'rem', text: r.label || 'Reminder', at: m });
    });
  const timed = out
    .filter((x) => x.at !== null)
    .sort((a, b) => (a.at as number) - (b.at as number) || (a.kind === 'water' ? -1 : 1));
  const open = out.filter((x) => x.at === null);
  return { timed, open, late };
}

/** The main line of a row or card: "drink 250 ml", the bottle label, or the text. */
export function itemWhat(x: HomeItem, bottleLabel?: (ml: number) => string): string {
  if (x.kind === 'water') return 'drink ' + x.ml + ' ml';
  if (x.kind === 'bottle') return bottleLabel ? bottleLabel(x.ml) : x.ml + ' ml';
  return x.text;
}

export interface HomeLists {
  late: LateItem[];
  /** the Next up card; null = "all set. Nothing else is planned for today." */
  first: HomeItem | null;
  /** "Later today" rows (max 8; only the next 2 water/bottle rows) */
  rows: HomeItem[];
  /** show "See the whole day" */
  more: boolean;
}

/** Old `draw()` selection rules. */
export function homeLists(I: HomeItems): HomeLists {
  const first = I.timed[0] || I.open[0] || null;
  const rest = I.timed.concat(I.open).filter((x) => x !== first);
  let sips = 0;
  const show = rest.filter((x) => (x.kind !== 'water' && x.kind !== 'bottle') || ++sips <= 2);
  return {
    late: I.late,
    first,
    rows: show.slice(0, 8),
    more: show.length > 0 && rest.length > Math.min(show.length, 8),
  };
}

/** Next up time line: "Due now" with nothing after it, or "3:05 pm" + "in 25 min". */
export function nextWhen(x: HomeItem, now: Date): { time: string; inWords: string | null } {
  const due = x.kind === 'water' && !!x.due;
  if (due) return { time: 'Due now', inWords: null };
  return { time: homeClock(x.at as number), inWords: inWords((x.at as number) - homeNowMin(now)) };
}

/** Left column of a Later-today row. */
export function rowTime(x: HomeItem): string {
  return x.at === null ? 'any time' : homeClock(x.at);
}

export const NEXT_EMPTY = { what: 'all set.', sub: 'Nothing else is planned for today.' } as const;
