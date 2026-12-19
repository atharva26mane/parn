// Weekly review (Daily Log Next lib/track/weekReview.ts): from 6 PM on Sunday, Home shows "Your week" in three lines:
// what went well, what slipped, and one small thing to try next week. The AI writes them from the week's numbers only
// (no entry text) when AI is on; otherwise, or when it gives no usable answer, they come from the numbers alone.
// Parn keeps the rules of Daily Log Next's file but reads its own tables, and writes the lines in the app's language.
import type { TFunction } from 'i18next';
import { callAi, type AiBody, type Invoke } from '../ai/client';
import { getAiOn } from '../ai/aiPrefs';
import { getSetting, setSetting, getProfile } from '../db/profile';
import { loadDiary } from '../db/diary';
import { habitTicksBetween, listHabits, listMeds, takenDoses } from '../db/track';
import type { Db } from '../db/types';
import type { AllData } from '../dln/storage/types';
import { keyToDate, mondayOf, shiftDateKey, type DayKey } from '../dln/time/day';
import { sleepHours } from '../dln/insights/trends';
import { waterTotalOf } from '../dln/water/amount';
import { cafDay } from '../dln/track/caffeine';
import { habitsOn, type Habit } from '../dln/track/habits';
import { dosesOn, type Med } from '../dln/track/meds';
import { dayKey } from '../lib/day';
import { getCafCutoff } from './trackLogic';

export const REVIEW_HOUR = 18;
export const REVIEW_TIMEOUT_MS = 20000;
/** How many weeks of reviews are kept. */
export const REVIEW_KEEP = 8;

export type WeekReview = { well: string; slipped: string; next: string; ai: boolean; at: number };

export type WeekNumbers = {
  monday: DayKey;
  days: number;
  goalDays: number;
  avgWater: number;
  todosDone: number;
  todosOpen: number;
  habitsDone: number;
  habitsDue: number;
  sleepAvg: number;
  sleepNights: number;
  lateCaf: number;
  dosesTaken: number;
  dosesDue: number;
};

/** Is it time for this week's review (Sunday, 6 PM or later, on the 4 AM day)? */
export function reviewTime(now: Date): boolean {
  if (keyToDate(dayKey(now)).getDay() !== 0) return false;
  const h = now.getHours();
  return h >= REVIEW_HOUR || h < 4;
}

export type WeekInput = {
  data: AllData;
  target: number;
  cutoff: string;
  /** Day keys of to-dos ticked done (one per to-do), and how many are still open. */
  doneDays: DayKey[];
  open: number;
  habits: Habit[];
  /** "habitId:day" for each tick. */
  ticks: ReadonlySet<string>;
  meds: Med[];
  /** Each day's taken doses ("medId@HH:MM"). */
  taken: Record<DayKey, ReadonlySet<string>>;
};

/** The week's numbers, Monday to today. */
export function weekNumbers(w: WeekInput, now: Date): WeekNumbers {
  const today = dayKey(now);
  const monday = mondayOf(today);
  const n: WeekNumbers = { monday, days: 0, goalDays: 0, avgWater: 0, todosDone: 0, todosOpen: w.open, habitsDone: 0, habitsDue: 0, sleepAvg: NaN, sleepNights: 0, lateCaf: 0, dosesTaken: 0, dosesDue: 0 };
  let water = 0;
  const sleeps: number[] = [];
  for (let i = 0; i < 7; i++) {
    const k = shiftDateKey(monday, i);
    if (k > today) break;
    n.days++;
    const ml = waterTotalOf(w.data, k);
    water += ml;
    if (ml >= w.target) n.goalDays++;
    n.todosDone += w.doneDays.filter((d) => d === k).length;
    const done = new Set(w.habits.filter((h) => w.ticks.has(`${h.id}:${k}`)).map((h) => h.id));
    for (const x of habitsOn(w.habits, done, k)) {
      n.habitsDue++;
      if (x.done) n.habitsDone++;
    }
    const h = sleepHours(w.data, k);
    if (!isNaN(h)) sleeps.push(h);
    if (cafDay(w.data, k, w.cutoff).late) n.lateCaf++;
    for (const d of dosesOn(w.meds, w.taken[k] ?? new Set(), k)) {
      n.dosesDue++;
      if (d.taken) n.dosesTaken++;
    }
  }
  n.avgWater = n.days ? Math.round(water / n.days) : 0;
  n.sleepNights = sleeps.length;
  n.sleepAvg = sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : NaN;
  return n;
}

const hrs = (h: number) => Math.round(h * 10) / 10;

/** The request for the AI: the week's numbers only, never what was written. */
export function reviewBody(n: WeekNumbers, target: number, language: string): AiBody {
  const text = [
    'You write a short weekly review for a personal daily log app. Plain, warm, simple words. No emojis.',
    `Write in this language: ${language}. No medical advice or claims. Each line at most 18 words. Use only the numbers below.`,
    'Return JSON: {"well": "...", "slipped": "...", "next": "..."}: what went well, what slipped, and one small thing to try next week.',
    'Week numbers (Monday to Sunday):',
    `- days: ${n.days}`,
    `- water goal (${target} ml) met on ${n.goalDays} days, average ${n.avgWater} ml a day`,
    `- to-dos done: ${n.todosDone}, still open: ${n.todosOpen}`,
    n.habitsDue ? `- habits done: ${n.habitsDone} of ${n.habitsDue}` : '- habits: none set',
    n.sleepNights ? `- sleep: average ${hrs(n.sleepAvg)} h over ${n.sleepNights} nights` : '- sleep: not logged',
    `- days with caffeine after the cutoff: ${n.lateCaf}`,
    n.dosesDue ? `- medicine doses ticked: ${n.dosesTaken} of ${n.dosesDue}` : '- medicines: none set',
  ].join('\n');
  return {
    contents: [{ role: 'user', parts: [{ text }] }],
    generationConfig: {
      temperature: 0.4,
      responseMimeType: 'application/json',
      responseSchema: { type: 'OBJECT', properties: { well: { type: 'STRING' }, slipped: { type: 'STRING' }, next: { type: 'STRING' } }, required: ['well', 'slipped', 'next'] },
    },
  };
}

const clean = (t: unknown) => String(t || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 160);

/** The AI's answer as three lines, or null when it is not usable. */
export function parseReview(text: string | null, nowMs: number): WeekReview | null {
  if (!text) return null;
  try {
    const m = /\{[\s\S]*\}/.exec(text);
    const j = JSON.parse(m ? m[0] : text) as Record<string, unknown>;
    const r = { well: clean(j.well), slipped: clean(j.slipped), next: clean(j.next) };
    if (!r.well || !r.slipped || !r.next) return null;
    return { ...r, ai: true, at: nowMs };
  } catch {
    return null;
  }
}

/** Three lines from the numbers alone (AI off or no answer), with Daily Log Next's rules. */
export function fallbackReview(n: WeekNumbers, target: number, t: TFunction, nowMs: number): WeekReview {
  const habitPct = n.habitsDue ? n.habitsDone / n.habitsDue : -1;
  const goodWater = !!n.days && n.goalDays / n.days >= 0.5;
  const sleep = String(hrs(n.sleepAvg));
  const well =
    n.goalDays >= 4 ? t('track.review.well.water', { count: n.goalDays })
      : habitPct >= 0.7 ? t('track.review.well.habits', { done: n.habitsDone, due: n.habitsDue })
        : n.todosDone >= 3 ? t('track.review.well.todos', { count: n.todosDone })
          : n.sleepNights >= 3 && n.sleepAvg >= 7 ? t('track.review.well.sleep', { h: sleep })
            : t('track.review.well.logging');
  const slipped =
    !goodWater ? t('track.review.slipped.water', { ml: target, count: n.days - n.goalDays })
      : n.lateCaf >= 2 ? t('track.review.slipped.caffeine', { count: n.lateCaf })
        : habitPct >= 0 && habitPct < 0.5 ? t('track.review.slipped.habits', { done: n.habitsDone, due: n.habitsDue })
          : n.sleepNights >= 3 && n.sleepAvg < 7 ? t('track.review.slipped.sleep', { h: sleep })
            : t('track.review.slipped.nothing');
  const next =
    !goodWater ? t('track.review.next.water')
      : n.lateCaf >= 2 ? t('track.review.next.caffeine')
        : n.sleepNights >= 3 && n.sleepAvg < 7 ? t('track.review.next.sleep')
          : t('track.review.next.habit');
  return { well, slipped, next, ai: false, at: nowMs };
}

// ---------- kept on the phone ----------

const storeKey = (userId: string) => `track.review:${userId}`;
type Store = Record<DayKey, WeekReview>;

async function readStore(db: Db, userId: string): Promise<Store> {
  try {
    const v = JSON.parse((await getSetting(db, storeKey(userId))) || '{}') as unknown;
    return v && typeof v === 'object' ? (v as Store) : {};
  } catch {
    return {};
  }
}

export async function reviewOf(db: Db, userId: string, monday: DayKey): Promise<WeekReview | null> {
  const r = (await readStore(db, userId))[monday];
  return r && r.well ? r : null;
}

/** Keeps this week's review and the last few. */
export async function reviewSave(db: Db, userId: string, monday: DayKey, r: WeekReview): Promise<void> {
  const all = { ...(await readStore(db, userId)), [monday]: r };
  const out: Store = {};
  for (const k of Object.keys(all).sort().reverse().slice(0, REVIEW_KEEP)) out[k] = all[k];
  await setSetting(db, storeKey(userId), JSON.stringify(out));
}

/** Reads the week from Parn's tables. */
export async function loadWeek(db: Db, userId: string, now: Date): Promise<{ input: WeekInput; target: number }> {
  const today = dayKey(now);
  const monday = mondayOf(today);
  const [data, profile, cutoff, habits, ticks, meds, todos] = await Promise.all([
    loadDiary(db, userId, monday, today),
    getProfile(db, userId),
    getCafCutoff(db, userId),
    listHabits(db, userId),
    habitTicksBetween(db, userId, monday, today),
    listMeds(db, userId),
    db.all<{ done: number; done_at: string | null }>('SELECT done, done_at FROM todos WHERE user_id = ? AND deleted_at IS NULL', [userId]),
  ]);
  const taken: Record<DayKey, ReadonlySet<string>> = {};
  for (let k = monday; k <= today; k = shiftDateKey(k, 1)) taken[k] = await takenDoses(db, userId, k);
  const target = profile?.daily_goal_ml || 2500;
  return {
    target,
    input: {
      data,
      target,
      cutoff,
      doneDays: todos.filter((x) => x.done && x.done_at).map((x) => dayKey(x.done_at as string)).filter((k) => k >= monday && k <= today),
      open: todos.filter((x) => !x.done).length,
      habits,
      ticks: new Set(ticks.map((x) => `${x.habit_id}:${x.day_key}`)),
      meds,
      taken,
    },
  };
}

/** This week's review: the kept one, or a new one (the AI's when AI is on and it answers, else from the numbers). */
export async function makeReview(db: Db, userId: string, now: Date, t: TFunction, language: string, invoke: Invoke | null): Promise<WeekReview> {
  const monday = mondayOf(dayKey(now));
  const kept = await reviewOf(db, userId, monday);
  if (kept) return kept;
  const { input, target } = await loadWeek(db, userId, now);
  const n = weekNumbers(input, now);
  let r: WeekReview | null = null;
  if (invoke && (await getAiOn(db, userId))) {
    const a = await callAi(invoke, reviewBody(n, target, language), REVIEW_TIMEOUT_MS);
    r = 'text' in a ? parseReview(a.text, now.getTime()) : null;
  }
  r ??= fallbackReview(n, target, t, now.getTime());
  await reviewSave(db, userId, monday, r);
  return r;
}
