// Whole-bottle tracking: start a bottle, finish it, log it once spread over the time it took.
// Ports from old index.html bottle block (~8106-8265): SIZES, size, open, hm, dur, dayStartMs, plan,
// logDrink, undo, start, finish, draw (strip text), preview, Save size check, window.__bottleChat,
// window.__bottleCtx; and the open-bottle nudge in buildSchedule (~6603-6605).
import type { AllData, Entry, Settings } from '../storage/types';
import { getTodayKey, NEW_DAY_HOUR, pad2, type DayKey } from '../time/day';
import type { RandFn } from './quick';

export const BOTTLE_SIZES: readonly number[] = [330, 500, 650, 750, 1000, 1500];

export interface BottleOpen {
  start: number;
  size: number;
  /** Bottle pace adds these (see bottlePace.ts). */
  by?: number;
  byAuto?: boolean;
  done?: number;
}
export interface BottleLast {
  key: DayKey;
  ids: string[];
  ml: number;
  n: number;
  at: number;
}

/** My water bottle size (100-5000), 0 when not set. */
export function bottleSize(settings: Settings): number {
  const n = Number(settings.bottle && settings.bottle.size);
  return n >= 100 && n <= 5000 ? Math.round(n) : 0;
}

/** The bottle being drunk now, or null. */
export function bottleOpenOf(settings: Settings): BottleOpen | null {
  const o = settings.bottleOpen as BottleOpen | null | undefined;
  return o && o.start ? o : null;
}

/** "HH:MM" of a moment (local time). */
export function hmOfMs(ms: number): string {
  const d = new Date(ms);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

/** "45 min", "1h", "1h 30m" (at least 1 min). */
export function bottleDur(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
}

/** 04:00 of the day `key` (the start of the app's day). */
export function dayStartMsOf(key: DayKey): number {
  const k = key.split('-');
  return new Date(+k[0], +k[1] - 1, +k[2], NEW_DAY_HOUR, 0, 0).getTime();
}

export interface BottleStep {
  ml: number;
  at: number;
}

/**
 * Split `total` ml into steps of about 100 ml (2-12 steps) from start to end; the last step is at the end.
 * One step when the span is under 20 min or the total under 150 ml. The start is never before 04:00 today.
 */
export function bottlePlan(total: number, startMs: number, endMs: number, todayKey: DayKey): BottleStep[] {
  startMs = Math.max(startMs, dayStartMsOf(todayKey));
  const span = endMs - startMs;
  if (span < 20 * 60000 || total < 150) return [{ ml: total, at: endMs }];
  const n = Math.max(2, Math.min(12, Math.round(total / 100)));
  const out: BottleStep[] = [];
  const base = Math.floor(total / n / 5) * 5;
  const extra = Math.round((total - base * n) / 5);
  let used = 0;
  for (let i = 0; i < n; i++) {
    const ml = i === n - 1 ? total - used : base + (i >= n - extra ? 5 : 0);
    used += ml;
    out.push({ ml, at: Math.round((startMs + ((i + 1) * span) / n) / 60000) * 60000 });
  }
  return out;
}

export interface BottleLog {
  key: DayKey;
  entries: Entry[];
  /** New SETTINGS.bottleLast (SETTINGS.bottleOpen becomes null). */
  last: BottleLast;
  n: number;
}

/** Old `logDrink`: the bottle entries (marked bottle:true) and the undo record. */
export function bottleLog(
  total: number,
  startMs: number,
  endMs: number | null | undefined,
  now: Date,
  rand: RandFn = Math.random,
): BottleLog {
  const key = getTodayKey(now);
  const nowMs = now.getTime();
  const parts = bottlePlan(total, startMs, endMs || nowMs, key);
  const ids: string[] = [];
  const entries: Entry[] = parts.map((p, i) => {
    const id = nowMs + '-b' + i + rand().toString(36).slice(2, 5);
    ids.push(id);
    return { id, text: 'water ' + p.ml + 'ml', cat: 'water', time: hmOfMs(p.at), createdAt: p.at, bottle: true };
  });
  return { key, entries, last: { key, ids, ml: total, n: parts.length, at: nowMs }, n: parts.length };
}

/** Old `undo`: the day's list without the bottle entries. Toast "Bottle removed". */
export function undoBottle(data: AllData, last: BottleLast | null | undefined): { key: DayKey; list: Entry[] } | null {
  if (!last) return null;
  const list = data[last.key];
  if (!Array.isArray(list)) return null;
  return { key: last.key, list: list.filter((e) => last.ids.indexOf(e.id) < 0) };
}
export const BOTTLE_UNDO_TOAST = 'Bottle removed';

/** Old `start`: the new bottleOpen (bottleLast is cleared) and the toast. */
export function startBottle(settings: Settings, nowMs: number, atMs?: number): { open: BottleOpen; toast: string } {
  const open = { start: atMs || nowMs, size: bottleSize(settings) };
  return { open, toast: 'Bottle started at ' + hmOfMs(open.start) };
}

/** Old `finish`: what to log, or null when there is no open bottle and no size. */
export function finishBottle(
  settings: Settings,
  nowMs: number,
  ml?: number | null,
  startMs?: number | null,
): { total: number; from: number } | null {
  const o = bottleOpenOf(settings);
  const s = bottleSize(settings);
  const total = ml != null ? ml : (o && o.size) || s;
  if (!o && !s) return null;
  const from = startMs || (o ? o.start : nowMs - 90 * 60000);
  return { total, from };
}
export function finishToast(total: number, n: number): string {
  return 'Logged ' + total + ' ml in ' + n + (n === 1 ? ' part' : ' parts');
}

/** Amount for a fraction of the bottle (All 1, 3/4, 1/2, 1/4), rounded to 5 ml. */
export function bottleFracMl(total: number, frac: number): number {
  return Math.round((total * frac) / 5) * 5;
}
export const BOTTLE_FRACS: readonly (readonly [number, string])[] = [
  [1, 'All'],
  [0.75, '¾'],
  [0.5, '½'],
  [0.25, '¼'],
];

/** The finish sheet's preview line and Log button. */
export function bottlePreview(
  ml: number,
  startMs: number,
  endMs: number,
  nowMs: number,
  todayKey: DayKey,
): { text: string; disabled: boolean; button: string | null } {
  if (isNaN(startMs) || isNaN(endMs)) return { text: 'Pick the start and finish time.', disabled: false, button: null };
  if (endMs > nowMs + 60000) return { text: 'The finish time is in the future.', disabled: true, button: null };
  if (startMs >= endMs) return { text: 'The bottle must start before it finishes.', disabled: true, button: null };
  const pl = bottlePlan(ml, startMs, endMs, todayKey);
  const text =
    pl.length === 1
      ? ml + ' ml logged at ' + hmOfMs(pl[0].at) + '.'
      : pl.length +
        ' sips of about ' +
        pl[0].ml +
        ' ml, from ' +
        hmOfMs(pl[0].at) +
        ' to ' +
        hmOfMs(pl[pl.length - 1].at) +
        '.';
  return { text, disabled: ml < 5, button: 'Log ' + ml + ' ml' };
}

/** Log is refused (the preview shows why) when a time is missing, start >= finish, or finish is in the future. */
export function bottleTimesOk(startMs: number, endMs: number, nowMs: number): boolean {
  return !(isNaN(startMs) || isNaN(endMs) || startMs >= endMs || endMs > nowMs + 60000);
}

/** Save in the size sheet. */
export function validateBottleSize(v: unknown): { ok: true; size: number } | { ok: false; toast: string } {
  const n = Math.round(Number(v));
  if (!(n >= 100 && n <= 5000)) return { ok: false, toast: 'Enter a size from 100 to 5000 ml' };
  return { ok: true, size: n };
}
export function bottleSizeSavedToast(size: number): string {
  return 'Bottle size saved: ' + size + ' ml';
}
export const BOTTLE_DROP_TOAST = 'Bottle dropped. Nothing was logged';
export const BOTTLE_DROP_CONFIRM = 'Tap again to drop';

/** Settings row value. */
export function bottleSettingsValue(settings: Settings): string {
  const s = bottleSize(settings);
  return s ? s + ' ml' : 'Not set';
}

export type BottleStrip =
  | { kind: 'hidden' }
  | {
      kind: 'open' | 'setup' | 'start';
      title: string;
      sub: string;
      button: 'Finish' | 'Set up' | 'Start';
      /** "Logged N ml in n parts." with an Undo button, for 15 min after a log today. */
      undo: { ml: number; n: number } | null;
    };

/** What the bottle strip on the water card shows. */
export function bottleStrip(settings: Settings, nowMs: number, todayKey: DayKey, past: boolean): BottleStrip {
  if (past) return { kind: 'hidden' };
  const s = bottleSize(settings);
  const o = bottleOpenOf(settings);
  const L = settings.bottleLast as BottleLast | null | undefined;
  const showUndo = !o && !!L && nowMs - L.at < 15 * 60000 && L.key === todayKey;
  const undo = showUndo && L ? { ml: L.ml, n: L.n } : null;
  if (o)
    return {
      kind: 'open',
      title: o.size + ' ml bottle',
      sub: 'Since ' + hmOfMs(o.start) + ' · ' + bottleDur(nowMs - o.start),
      button: 'Finish',
      undo,
    };
  if (!s)
    return {
      kind: 'setup',
      title: 'Track a whole bottle',
      sub: 'Log the whole bottle in one go',
      button: 'Set up',
      undo,
    };
  return { kind: 'start', title: s + ' ml bottle', sub: 'Start it, finish it, log it once', button: 'Start', undo };
}

export type BottleChatAct = { type: 'start' } | { type: 'finish'; ml: number };

/**
 * Old `window.__bottleChat(text)`: null when the text is not about the bottle. Otherwise the reply and
 * what to do (start / finish). The caller runs the act (finish also shows its toast).
 */
export function bottleChat(text: string, settings: Settings): { reply: string; act: BottleChatAct | null } | null {
  const t = String(text || '').toLowerCase();
  if (!/\b(bottle|flask|tumbler)\b/.test(t)) return null;
  const s = bottleSize(settings);
  const o = bottleOpenOf(settings);
  if (
    /\b(start|started|starting|filled|refilled|new)\b/.test(t) &&
    !/\b(finish|finished|done|drank|drunk|completed)\b/.test(t)
  ) {
    if (!s)
      return { reply: 'Tell me your bottle size first: Settings, My water bottle. Then I can track it.', act: null };
    if (o) return { reply: 'Your ' + o.size + ' ml bottle is already open since ' + hmOfMs(o.start) + '.', act: null };
    return { reply: 'Started your ' + s + ' ml bottle. Tell me when you finish it.', act: { type: 'start' } };
  }
  if (!/\b(finish|finished|done|drank|drunk|completed|empty|emptied|had)\b/.test(t)) return null;
  const tot = (o && o.size) || s;
  if (!tot)
    return { reply: 'Tell me your bottle size first: Settings, My water bottle. Then I can log it.', act: null };
  const frac = /\bhalf\b/.test(t)
    ? 0.5
    : /\b(quarter|a fourth)\b/.test(t)
      ? 0.25
      : /\bthree[- ]quarters?\b/.test(t)
        ? 0.75
        : 1;
  const ml = bottleFracMl(tot, frac);
  return {
    reply: 'Logged ' + ml + ' ml' + (o ? ', spread from ' + hmOfMs(o.start) + ' to now.' : '.'),
    act: { type: 'finish', ml },
  };
}

/** Old `window.__bottleCtx()`: the BOTTLE line for the AI. */
export function bottleCtx(settings: Settings): string {
  const s = bottleSize(settings);
  const o = bottleOpenOf(settings);
  return (
    'BOTTLE: ' +
    (s ? "the user's bottle holds " + s + ' ml' : 'no bottle size set') +
    (o ? '; one is open since ' + hmOfMs(o.start) : '') +
    '.'
  );
}

/** buildSchedule: an open bottle counts (and pauses water reminders) for 6 h. */
export function bottleOnForSchedule(settings: Settings, nowMs: number): boolean {
  const bo = settings.bottleOpen as BottleOpen | null | undefined;
  return !!(bo && bo.start && nowMs - bo.start < 6 * 3600000);
}

export interface ScheduleItem {
  at: number;
  title: string;
  body: string;
  tag: string;
  channel?: string;
}

/** buildSchedule: one nudge 3 h after the bottle was started ("Finished it? Tap to log it."). */
export function bottleScheduleItems(settings: Settings, nowMs: number, horizon: number): ScheduleItem[] {
  if (!bottleOnForSchedule(settings, nowMs)) return [];
  const bo = settings.bottleOpen as BottleOpen;
  const nb = bo.start + 3 * 3600000;
  if (nb > nowMs + 60000 && nb <= horizon)
    return [{ at: nb, title: 'Your water bottle', body: 'Finished it? Tap to log it.', tag: 'bottle' }];
  return [];
}

/** Old `toMs(hhmm)` of the finish sheet: today's date (the phone's calendar day) at that clock time; NaN when junk. */
export function timeToMsToday(hhmm: string | null | undefined, now: Date): number {
  const p = String(hhmm || '').split(':');
  if (p.length < 2) return NaN;
  const d = new Date(now.getTime());
  d.setHours(+p[0], +p[1], 0, 0);
  return d.getTime();
}
