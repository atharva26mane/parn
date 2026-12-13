// Morning welcome: the rules that read and write the diary and settings. Pure: every function takes the data,
// the settings and the clock, and the writers return new objects (the inputs are never changed). The store-bound
// API the screen calls is in ./index.ts.
//
// Where things are kept (exactly as in the old app, index.html `welcome-logic`):
// - The sleep record of a day is a normal Sleep entry in that day's diary (daily_log_data_v1[day]) with an extra
//   field `sleep: { bed, wake, hours, quality, skipped: false, src: 'welcome' }`. So it syncs, it is in the backup
//   file, the Sleep trends read it from the text ("slept 22:40, woke 07:00"), and Copy Today shows it. The day is the
//   4 AM day the person woke up in: last night's bedtime and this morning's wake time are stored on today.
// - A skip writes no diary entry. It is kept, with the show-once mark and the line history, in `settings.welcome`
//   (daily_log_settings_v1, synced with the other settings):
//     settings.welcome = { days: { 'YYYY-MM-DD': { s: 'done' | 'skip', at } }, hist: [{ k: day, i: line }],
//                          msg: { k, text, i, ai } }
/** Daily Log Next's short AI timeout (its src/lib/ai/client.ts AI_TIMEOUT_MS). */
import type { AllData, Entry, Settings } from '../storage/types';
import { waterTargetOf } from '../storage/store';
import { getTodayKey, shiftDateKey, type DayKey, type HHMM } from '../time/day';
import { extractWaterMl } from '../water/amount';
import {
  FULL_UNTIL,
  LINES,
  NO_REPEAT_DAYS,
  cleanAiLine,
  dayKeyOf,
  dayMin,
  fmtHours,
  hoursBetween,
  keyDays,
  normT,
  nowDayMin,
  pickDefaults,
  pickLine,
  summaryOf,
  type LineHist,
  type SleepRecord,
  type WelcomeDefaults,
} from './core';
const AI_TIMEOUT_MS = 8000;

/** `entry.sleep.src` of a sleep entry written by the welcome. */
export const WELCOME_SRC = 'welcome';

/** The extra field on the Sleep entry. */
export interface SleepFields {
  bed: HHMM;
  wake: HHMM;
  hours: number;
  quality: number | null;
  skipped: false;
  src: 'welcome';
}
export interface WelcomeDay {
  s: 'done' | 'skip';
  at: number;
}
export interface WelcomeMsg {
  k: DayKey;
  text: string;
  i?: number;
  ai: boolean;
}
/** `settings.welcome` */
export interface WelcomeState {
  days: Record<DayKey, WelcomeDay>;
  hist: LineHist[];
  msg?: WelcomeMsg;
  [extra: string]: unknown;
}

// ---------- settings.welcome ----------

/** Old `Wr()`: settings.welcome as it is (read only), or {}. */
function readW(settings: Settings): Partial<WelcomeState> {
  const w = settings && settings.welcome;
  return w && typeof w === 'object' ? (w as Partial<WelcomeState>) : {};
}
/** Old `W()`: a copy of settings.welcome with `days` and `hist` made sure of, ready to change. */
function editW(settings: Settings): WelcomeState {
  const cur = readW(settings);
  const days = cur.days && typeof cur.days === 'object' ? { ...cur.days } : {};
  const hist = Array.isArray(cur.hist) ? cur.hist.slice() : [];
  return { ...cur, days, hist } as WelcomeState;
}
/** Keeps the last 45 marked days and the history of the last 35 days. Changes `w`. */
function tidy(w: WelcomeState, key: DayKey): void {
  Object.keys(w.days)
    .sort()
    .slice(0, -45)
    .forEach((k) => {
      delete w.days[k];
    });
  w.hist = w.hist.filter((h) => h && typeof h.k === 'string' && keyDays(h.k, key) < NO_REPEAT_DAYS + 5);
}
function withW(settings: Settings, w: WelcomeState): Settings {
  return { ...settings, welcome: w };
}

// ---------- the sleep record ----------

function entries(data: AllData, key: DayKey): Entry[] {
  return data && Array.isArray(data[key]) ? data[key] : [];
}
function sleepOf(e: Entry | null | undefined): SleepFields | null {
  const s = e && (e.sleep as SleepFields | undefined);
  return e && e.cat === 'sleep' && s && s.src === WELCOME_SRC ? s : null;
}
/** Index of the day's welcome Sleep entry (the last one), or -1. */
export function sleepEntryIndex(data: AllData, key: DayKey): number {
  const es = entries(data, key);
  for (let i = es.length - 1; i >= 0; i--) if (sleepOf(es[i])) return i;
  return -1;
}
/** The day's welcome Sleep entry, or null. */
export function sleepEntry(data: AllData, key: DayKey): Entry | null {
  const i = sleepEntryIndex(data, key);
  return i < 0 ? null : entries(data, key)[i];
}

/** The sleep record of a day: { bed, wake, hours, quality, skipped }, or null when nothing was answered. */
export function welcomeRecord(data: AllData, settings: Settings, key: DayKey): SleepRecord | null {
  const e = sleepEntry(data, key);
  if (e) {
    const s = e.sleep as SleepFields;
    return { bed: s.bed, wake: s.wake, hours: s.hours, quality: s.quality == null ? null : s.quality, skipped: false };
  }
  const d = (readW(settings).days || {})[key];
  if (d && d.s === 'skip') return { bed: null, wake: null, hours: null, quality: null, skipped: true };
  return null;
}

/** Today's answered welcome (a skipped one does not count). Used by the check-in (old `welcomeSleep()`). */
export function welcomeAnswered(data: AllData, settings: Settings, key: DayKey): SleepRecord | null {
  const r = welcomeRecord(data, settings, key);
  return r && !r.skipped ? r : null;
}

/** Not answered or skipped yet that day. Counts as answered when the answer came from another phone by sync. */
function isOpen(data: AllData, settings: Settings, key: DayKey): boolean {
  const d = (readW(settings).days || {})[key];
  if (d && (d.s === 'done' || d.s === 'skip')) return false;
  return !sleepEntry(data, key);
}
/** Full screen: from the 4 AM rollover until 12:00, while today is not answered or skipped. */
export function welcomeShouldShow(data: AllData, settings: Settings, now: Date): boolean {
  return nowDayMin(now) < FULL_UNTIL && isOpen(data, settings, getTodayKey(now));
}
/** Small Home card "Log last night's sleep": from 12:00 until the next 4 AM, while not answered or skipped. */
export function welcomeCardShouldShow(data: AllData, settings: Settings, now: Date): boolean {
  return nowDayMin(now) >= FULL_UNTIL && isOpen(data, settings, getTodayKey(now));
}

/** The usual times from the profile (06:30 and 22:30 when not set). */
export function usualTimes(settings: Settings): { wake: HHMM; bed: HHMM } {
  const p = settings.profile || {};
  return { wake: normT(p.wake) || '06:30', bed: normT(p.bed) || '22:30' };
}

/** What the screen starts with: today's answer when there is one, else the pre-fill guess (see core pickDefaults). */
export function welcomeDefaults(data: AllData, settings: Settings, now: Date): WelcomeDefaults {
  const key = getTodayKey(now);
  const today = welcomeRecord(data, settings, key);
  if (today && !today.skipped)
    return {
      bed: today.bed,
      wake: today.wake,
      hours: today.hours,
      quality: today.quality,
      src: { bed: 'today', wake: 'today' },
    };
  const y = welcomeRecord(data, settings, shiftDateKey(key, -1));
  return pickDefaults({ usual: usualTimes(settings), yesterday: y && !y.skipped ? y : null, now: nowDayMin(now) });
}

export interface WelcomeAnswer {
  bed?: unknown;
  wake?: unknown;
  /** 1..5, optional */
  quality?: unknown;
}
export type WelcomeSaveResult =
  { ok: false; err: string } | { ok: true; record: SleepRecord; data: AllData; settings: Settings };

/** The entry text: "slept 23:00, woke 07:00 (8h, quality 4/5)". */
export function sleepText(bed: HHMM, wake: HHMM, hours: number, quality: number | null): string {
  return (
    'slept ' + bed + ', woke ' + wake + ' (' + fmtHours(hours) + (quality ? ', quality ' + quality + '/5' : '') + ')'
  );
}

/**
 * Save the answer on today (4 AM day). Saving again the same day changes the same entry. Returns the new data and
 * settings to store, or { ok: false, err } and nothing changes. `rand` gives the 4 letters of the new entry id.
 */
export function welcomeSave(
  data: AllData,
  settings: Settings,
  a: WelcomeAnswer | null | undefined,
  now: Date,
  rand: () => string = () => Math.random().toString(36).slice(2, 6),
): WelcomeSaveResult {
  a = a || {};
  const bed = normT(a.bed);
  const wake = normT(a.wake);
  const q = a.quality == null || a.quality === '' ? null : +(a.quality as number);
  if (!bed) return { ok: false, err: 'Bedtime is not a time' };
  if (!wake) return { ok: false, err: 'Wake time is not a time' };
  if (q !== null && !(q >= 1 && q <= 5 && Math.round(q) === q)) return { ok: false, err: 'Sleep quality is 1 to 5' };
  const h = hoursBetween(bed, wake);
  if (h === null) return { ok: false, err: 'Bedtime and wake time cannot be the same' };
  if (h > 20) return { ok: false, err: 'That is more than 20 hours' };
  const ms = now.getTime();
  const key = getTodayKey(now);
  const rec: SleepFields = { bed, wake, hours: h, quality: q, skipped: false, src: 'welcome' };
  const text = sleepText(bed, wake, h, q);
  const list = entries(data, key).slice();
  const at = sleepEntryIndex(data, key);
  if (at >= 0) list[at] = { ...list[at], text, time: wake, sleep: rec, editedAt: ms };
  else list.push({ id: ms + '-slp' + rand(), text, cat: 'sleep', time: wake, createdAt: ms, sleep: rec });
  const nextData: AllData = { ...data, [key]: list };
  const w = editW(settings);
  w.days[key] = { s: 'done', at: ms };
  tidy(w, key);
  const nextSettings = withW(settings, w);
  return {
    ok: true,
    record: welcomeRecord(nextData, nextSettings, key) as SleepRecord,
    data: nextData,
    settings: nextSettings,
  };
}

/** Skip today: no diary entry, only the mark (an answer already saved today stays "done"). Returns new settings. */
export function welcomeSkip(settings: Settings, now: Date): Settings {
  const key = getTodayKey(now);
  const w = editW(settings);
  if (!(w.days[key] && w.days[key].s === 'done')) w.days[key] = { s: 'skip', at: now.getTime() };
  tidy(w, key);
  return withW(settings, w);
}

/** "Slept well · 8h · up at 7:00" for a day; '' when not answered or skipped. */
export function welcomeSummaryLine(data: AllData, settings: Settings, key: DayKey): string {
  return summaryOf(welcomeRecord(data, settings, key));
}

/**
 * Water plan: the day's logged wake time moves the plan. Returns day minutes, or null to use the usual wake time
 * (nothing logged, skipped, or the logged time leaves no room for the plan before bedtime).
 */
export function welcomePlanWake(
  data: AllData,
  settings: Settings,
  key: DayKey,
  bedDayMin?: number | null,
): number | null {
  const r = welcomeRecord(data, settings, key);
  if (!r || r.skipped || !r.wake) return null;
  const w = dayMin(r.wake);
  if (w === null) return null;
  if (typeof bedDayMin === 'number') {
    const b = bedDayMin < w ? bedDayMin + 1440 : bedDayMin;
    if (b - w < 180) return null; // the plan needs 3 h (2 h stop before bed + one 60 min slot)
  }
  return w;
}

/**
 * The check-in's sleep face (0 great .. 4 bad) from the welcome quality (5 great .. 1 bad), so the water plan still
 * hears about poor sleep when the check-in skipped its sleep card. Null when there is no quality.
 */
export function welcomeSleepFace(r: SleepRecord | null | undefined): number | null {
  return r && r.quality ? 5 - r.quality : null;
}

// ---------- the daily message ----------

export interface MessageResult {
  text: string;
  /** new settings to save, or null when nothing changed */
  settings: Settings | null;
}

/** Old `fixedMessage`: today's fixed line; the day goes into the history the first time. */
export function welcomeFixedMessage(settings: Settings, key: DayKey): MessageResult {
  const w = editW(settings);
  const i = pickLine(key, w.hist);
  let next: Settings | null = null;
  if (!w.hist.some((h) => h && h.k === key)) {
    w.hist.push({ k: key, i });
    tidy(w, key);
    next = withW(settings, w);
  }
  return { text: LINES[i], settings: next };
}

/** The day's kept message (AI or fixed), or null. */
export function keptMessage(settings: Settings, key: DayKey): string | null {
  const m = readW(settings).msg;
  return m && m.k === key && typeof m.text === 'string' ? m.text : null;
}

/** Old `message()`: the kept message for today, else the fixed line (no AI call). */
export function welcomeMessage(settings: Settings, now: Date): MessageResult {
  const key = getTodayKey(now);
  const kept = keptMessage(settings, key);
  if (kept !== null) return { text: kept, settings: null };
  return welcomeFixedMessage(settings, key);
}

/** Yesterday in a few plain words, for the AI. */
export function yesterdayFacts(data: AllData, settings: Settings, key: DayKey): string {
  const y = shiftDateKey(key, -1);
  let ml = 0;
  const bits: string[] = [];
  entries(data, y).forEach((e) => {
    if (e && e.cat === 'water') {
      try {
        ml += extractWaterMl(e.text) || 0;
      } catch {
        /* ignore, like the old try */
      }
    }
  });
  const r = welcomeRecord(data, settings, y);
  if (r && !r.skipped) bits.push('Sleep the night before: ' + summaryOf(r) + '.');
  bits.push('Water: ' + ml + ' of ' + waterTargetOf(settings) + ' ml.');
  const td = Array.isArray(settings.todos) ? settings.todos : [];
  let done = 0;
  let open = 0;
  td.forEach((t) => {
    if (!t) return;
    if (t.done && t.doneAt && dayKeyOf(t.doneAt) === y) done++;
    else if (!t.done && t.due && t.due <= key) open++;
  });
  bits.push('To-dos: ' + done + ' done yesterday, ' + open + ' open today.');
  return bits.join(' ');
}

/** The request body for the AI line (same words and settings as the old app). */
export function aiLineRequest(facts: string): {
  contents: { parts: { text: string }[] }[];
  generationConfig: { temperature: number; maxOutputTokens: number };
} {
  const txt =
    'Write ONE warm, short good-morning line (at most 20 words) for the person who keeps this diary. ' +
    'You may gently mention one thing from yesterday. Plain words, sentence case, no emojis, no hashtags, no quotes, ' +
    'no health or medical advice, no numbers of calories. Yesterday: ' +
    facts +
    ' Reply with the line only.';
  return { contents: [{ parts: [{ text: txt }] }], generationConfig: { temperature: 0.8, maxOutputTokens: 80 } };
}

/** What the welcome needs of the app's AI client (src/lib/ai/client.ts `AiClient`). */
export interface WelcomeAi {
  hasAi(): boolean;
  generate(body: unknown, timeoutMs: number): Promise<string | null>;
}

/** Asks the AI for today's line. Null when AI is off, fails or gives a line that does not pass `cleanAiLine`. */
export async function askAiLine(
  data: AllData,
  settings: Settings,
  key: DayKey,
  ai: WelcomeAi | null | undefined,
): Promise<string | null> {
  let on = false;
  try {
    on = !!(ai && ai.hasAi());
  } catch {
    on = false;
  }
  if (!on || !ai) return null;
  try {
    const raw = await ai.generate(aiLineRequest(yesterdayFacts(data, settings, key)), AI_TIMEOUT_MS);
    return cleanAiLine(raw);
  } catch {
    return null;
  }
}

/**
 * Keeps the day's message after the AI answered (`line`) or not (null: the fixed line, which also goes into the
 * history). Returns the text and the settings to save.
 */
export function keepMessage(
  settings: Settings,
  key: DayKey,
  line: string | null,
): { text: string; settings: Settings } {
  let s = settings;
  let w: WelcomeState;
  if (line) {
    w = editW(s);
    w.msg = { k: key, text: line, ai: true };
  } else {
    const f = welcomeFixedMessage(s, key);
    if (f.settings) s = f.settings;
    w = editW(s);
    w.msg = { k: key, text: f.text, i: pickLine(key, w.hist), ai: false };
  }
  return { text: w.msg.text, settings: withW(s, w) };
}
