// Weekly summary (Monday to Sunday; local only, no AI call). Ports `pl`, `monKey`, `wkKeys`, `firstLogged`,
// `wkVisible`, `hideKey`, `weekData`, `weekText`, the `weekHtml` texts and the toasts of the p5-rewards block
// (index.html ~10592-10660).
import type { AllData } from '../storage/types';
import { weekHideKey } from '../storage/keys';
import { NEW_DAY_HOUR, getTodayKey, keyToDate, shiftDateKey } from '../time/day';
import { dayEntries, isKey, niceDay } from '../history/days';
import { doneCount } from '../history/doneLog';
import { bestWorst, type DayScore } from '../history/score';
import { getWaterTotal, type WaterTotalFn } from '../history/water';
import { BADGE_IDS, BADGE_NAMES, cleanBadges, type BadgeId } from './badges';

export function pl(n: number, one: string, many: string): string {
  return n + ' ' + (n === 1 ? one : many);
}
/** Monday of this week (off 0), last week (-1)... by the 4 AM day. */
export function monKey(off: number, now: Date): string {
  const t = getTodayKey(now);
  return shiftDateKey(t, -((keyToDate(t).getDay() + 6) % 7) + (off || 0) * 7);
}
export function wkKeys(off: number, now: Date): string[] {
  const m = monKey(off, now);
  const o: string[] = [];
  for (let i = 0; i < 7; i++) o.push(shiftDateKey(m, i));
  return o;
}
export function firstLogged(data: AllData): string {
  const ks = Object.keys(data || {})
    .filter((k) => isKey(k) && dayEntries(data, k).length)
    .sort();
  return ks[0] || '';
}
/** Shown from Sunday 18:00 until the Monday 4 AM rollover (Monday 00:00 to 03:59 is still the Sunday day). */
export function wkVisible(now: Date): boolean {
  if (keyToDate(getTodayKey(now)).getDay() !== 0) return false;
  const h = now.getHours();
  return h >= 18 || h < NEW_DAY_HOUR;
}
/** One hide flag per Monday, so next week starts fresh. */
export function hideKey(now: Date): string {
  return weekHideKey(monKey(0, now));
}

export interface WeekCtx {
  data: AllData;
  todos?: unknown;
  doneLog?: unknown;
  /** WATER_TARGET_ML */
  target: number;
  /** SETTINGS.badges */
  badges?: unknown;
  waterTotal?: WaterTotalFn;
}
export interface WeekData {
  keys: string[];
  avg: number;
  days: number;
  goal: number;
  met: number;
  any: number;
  todos: number;
  best: DayScore | null;
  badges: { id: BadgeId; on: string }[];
}

export function weekData(off: number, c: WeekCtx, now: Date): WeekData {
  const wt = c.waterTotal || getWaterTotal;
  const keys = wkKeys(off, now);
  const today = getTodayKey(now);
  const first = firstLogged(c.data);
  let ml = 0;
  let met = 0;
  let any = 0;
  let todos = 0;
  let days = 0;
  keys.forEach((k) => {
    if (k > today) return;
    if (first && k >= first) days++;
    const es = dayEntries(c.data, k);
    const w = wt(es);
    ml += w;
    if (w >= c.target) met++;
    if (es.length) any++;
    todos += doneCount(k, c.todos, c.doneLog);
  });
  const bw = bestWorst(
    keys,
    { data: c.data, todos: c.todos, doneLog: c.doneLog, target: c.target, waterTotal: wt },
    now,
    { includeToday: true },
  ).best;
  const bd = cleanBadges(c.badges);
  const got = BADGE_IDS.filter((id) => bd[id] && keys.indexOf((bd[id] as { on: string }).on) >= 0).map((id) => ({
    id,
    on: (bd[id] as { on: string }).on,
  }));
  // OLD-BUG: the average divides by the days since the first log in this week (FEATURES 40), not by 7.
  return {
    keys,
    avg: Math.round(ml / Math.max(1, days)),
    days: Math.max(1, days),
    goal: Math.round(c.target),
    met,
    any,
    todos,
    best: bw,
    badges: got,
  };
}

/** Plain text that reads well when pasted into Claude. */
export function weekText(d: WeekData): string {
  const L = [
    'Parn weekly summary: ' +
      niceDay(d.keys[0]) +
      ' to ' +
      niceDay(d.keys[6]) +
      ' ' +
      keyToDate(d.keys[6]).getFullYear(),
  ];
  L.push('Water: average ' + d.avg + ' ml a day over ' + pl(d.days, 'day', 'days') + ' (goal ' + d.goal + ' ml)');
  L.push('Days water goal met: ' + d.met + ' of 7');
  L.push('Days with any log: ' + d.any + ' of 7');
  L.push('To-dos done: ' + d.todos);
  L.push(
    'Best day: ' +
      (d.best
        ? niceDay(d.best.k) +
          ' (' +
          Math.round(d.best.ml) +
          ' ml, ' +
          pl(d.best.n, 'entry', 'entries') +
          ', ' +
          pl(d.best.todos, 'to-do', 'to-dos') +
          ' done)'
        : 'not enough logged days yet'),
  );
  L.push(
    'Badges earned this week: ' +
      (d.badges.length ? d.badges.map((b) => BADGE_NAMES[b.id] + ' (' + niceDay(b.on) + ')').join(', ') : 'none'),
  );
  L.push('', 'Please read my week and tell me, in a few short lines, what went well and one thing to try next week.');
  return L.join('\n');
}

export interface WeekView {
  title: 'Your week';
  range: string;
  tiles: { value: string; label: string }[];
  best: string;
  badges: string;
}
/** What the card shows (old `weekHtml`). Buttons: "Copy summary", and on Home "Hide this week". */
export function weekView(d: WeekData): WeekView {
  return {
    title: 'Your week',
    range: niceDay(d.keys[0]) + ' to ' + niceDay(d.keys[6]),
    tiles: [
      { value: String(d.avg), label: 'ml water a day' },
      { value: d.met + '/7', label: 'goal days' },
      { value: d.any + '/7', label: 'days with a log' },
      { value: String(d.todos), label: 'to-dos done' },
    ],
    best: d.best ? niceDay(d.best.k) + ', ' + Math.round(d.best.ml) + ' ml' : 'not enough logged days yet',
    badges: d.badges.length ? d.badges.map((b) => BADGE_NAMES[b.id] + ' (' + niceDay(b.on) + ')').join(', ') : 'none',
  };
}

/** Home card shows: Sunday evening, not hidden this week, not looking at a past day. */
export function showWeekCard(now: Date, hidden: boolean, viewingPastDay: boolean): boolean {
  return wkVisible(now) && !hidden && !viewingPastDay;
}

export const WK_HIDDEN_TOAST = 'Hidden until next Sunday';
export const WK_COPIED_TOAST = 'Summary copied';
export const WK_COPY_FAIL_TOAST = 'Could not copy';
/** copyText resolves false on failure. */
export function copyToast(ok: unknown): string {
  return ok === false ? WK_COPY_FAIL_TOAST : WK_COPIED_TOAST;
}
