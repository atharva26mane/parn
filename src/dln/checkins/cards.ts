// The cards of each check-in (data only). Ports `URINE`, `URINE_TO_PLAN`, `BATT`, `FACE5`, `SIGS`, `recent`,
// `FOOD_DEF`, `foods`, `todayRems`, `cards`, `eaten`, `needsNext`, `answered` (index.html ~11821-11902).
// The morning sleep card is left out when today's morning welcome was answered (old PR #11, `welcomeSleep`).
// Icons are named (sun, moon, ...) instead of SVG; the screens draw them.
import { C } from '../design/jsPalette';
import type { AllData, CustomReminder, Settings } from '../storage/types';
import { getTodayKey, shiftDateKey } from '../time/day';
import { welcomeAnswered } from '../welcome/state';
import { ckDay, ckMeals, type Meal, type Slot } from './slots';
import { ckToMin, fix, fmtT } from './time';

/** 8 urine shades: colour, name, advice. */
export const URINE: readonly (readonly [string, string, string])[] = [
  [C.c_f4f6f1, 'Clear', 'Very well hydrated. You can ease off a little.'],
  [C.c_f6f0c4, 'Pale straw', 'Well hydrated. Keep going as planned.'],
  [C.c_f1e38a, 'Light yellow', 'Good. Keep sipping through the day.'],
  [C.c_ecd25a, 'Yellow', 'A little low. Have a glass soon.'],
  [C.c_e2b93a, 'Dark yellow', 'Low. Drink a glass now, the plan adds water.'],
  [C.c_d39a24, 'Amber', 'Quite low. Drink 300 to 500 ml over the next hour.'],
  [C.c_b8761d, 'Honey', 'Very low. Drink now and keep sipping.'],
  [C.c_8a5418, 'Brown', 'Very dark. Drink water, and if it stays this dark, check with a doctor.'],
];
/** urine shade -> the water plan's 4 levels */
export const URINE_TO_PLAN = [0, 0, 1, 1, 2, 3, 3, 3] as const;
export const BATT: readonly (readonly [string, string])[] = [
  ['Drained', C.c_e05a47],
  ['Low', C.c_f2994a],
  ['Half', C.c_f2c94c],
  ['Good', C.c_8ccf5e],
  ['Full', C.c_3fb56f],
];
export const FACE5 = ['Great', 'Good', 'Okay', 'Poor', 'Bad'] as const;
/** body signals: kind, plan value, label, icon */
export const SIGS: readonly (readonly [string, number, string, string])[] = [
  ['thirst', 2, 'Thirsty', 'drop'],
  ['headache', 1, 'Headache', 'bolt'],
  ['tired', 1, 'Tired or weak', 'bed'],
  ['lips', 1, 'Dry lips', 'drop'],
  ['sweat', 2, 'Sweaty', 'fire'],
];
export const FOOD_DEF: Record<Meal, readonly string[]> = {
  breakfast: ['poha', 'eggs', 'upma', 'paratha', 'idli', 'toast', 'fruit', 'tea'],
  lunch: ['dal rice', 'roti sabzi', 'salad', 'curd', 'chicken', 'paneer'],
  dinner: ['roti sabzi', 'dal rice', 'khichdi', 'soup', 'salad', 'paneer'],
};
export const MEALTIME_OPTS: readonly (readonly [string, number | 'skip'])[] = [
  ['On time', 0],
  ['15 min later', 15],
  ['30 min later', 30],
  ['An hour later', 60],
  ['Earlier', -30],
  ['Skipping it', 'skip'],
];
export const QTY: readonly (readonly [string, string])[] = [
  ['light', 'Light'],
  ['normal', 'Normal'],
  ['full', 'Full'],
  ['skipped', 'Skipped'],
];

/** Things eaten / taken in the last 21 days (split on ",", " and ", " + "), most used first. */
export function recent(data: AllData, cat: string, now: Date, n = 8): string[] {
  const c: Record<string, number> = {};
  const k = getTodayKey(now);
  for (let i = 0; i < 21; i++) {
    const key = shiftDateKey(k, -i);
    const es = Array.isArray(data[key]) ? data[key] : [];
    es.forEach((e) => {
      if (!e || e.cat !== cat) return;
      String(e.text || '')
        .split(/,| and | \+ /)
        .forEach((w) => {
          w = w
            .replace(/\(.*?\)|·.*$/g, '')
            .trim()
            .toLowerCase();
          if (w.length < 2 || w.length > 28) return;
          c[w] = (c[w] || 0) + 1;
        });
    });
  }
  return Object.keys(c)
    .sort((a, b) => c[b] - c[a])
    .slice(0, n || 8);
}

/** Food chips: recent foods, topped up with the defaults for that meal, max 9. */
export function foods(data: AllData, meal: Meal, now: Date): string[] {
  const r = recent(data, 'food', now, 8);
  FOOD_DEF[meal].forEach((f) => {
    if (r.length < 9 && r.indexOf(f) < 0) r.push(f);
  });
  return r.slice(0, 9);
}

/** Reminders that ring today (on, and today's weekday or every day), by time. */
export function todayRems(settings: Settings, now: Date): CustomReminder[] {
  const r = (settings.reminders || {}).custom || [];
  const d = now.getDay();
  return r
    .filter((x) => x && x.on !== false && (!x.days || !x.days.length || x.days.indexOf(d) >= 0))
    .sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/** Was this meal eaten today: answered in a later check-in, or a food entry within 90 min of the meal time. */
export function eaten(meal: Meal, settings: Settings, data: AllData, now: Date): boolean {
  const key = getTodayKey(now);
  const a = ckDay(settings, key)[meal === 'dinner' ? 'sleep' : meal === 'breakfast' ? 'lunch' : 'dinner'];
  if (a && a['food_' + meal]) return true;
  const B = fix(ckToMin(ckMeals(settings)[meal]));
  const es = Array.isArray(data[key]) ? data[key] : [];
  return es.some((e) => {
    const t = fix(ckToMin(e.time));
    return e.cat === 'food' && t != null && Math.abs(t - (B as number)) <= 90;
  });
}

export type CardType =
  | 'faces'
  | 'battery'
  | 'stepper'
  | 'swatch'
  | 'choice'
  | 'meals'
  | 'meds'
  | 'food'
  | 'mealtime'
  | 'signals'
  | 'tomorrow';

export interface Card {
  id: string;
  t: CardType;
  /** icon name */
  ic: string;
  /** eyebrow */
  eb: string;
  q: string;
  sub?: string;
  /** choice options: label, small text, icon */
  o?: readonly (readonly [string, string, string?])[];
  meal?: Meal;
}

const NM: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' };

export function cards(slot: Slot, settings: Settings, data: AllData, now: Date): Card[] {
  const m = ckMeals(settings);
  const C: Card[] = [];
  if (slot === 'wake') {
    // answered in the morning welcome: not asked twice (a skipped welcome still gets the card)
    if (!welcomeAnswered(data, settings, getTodayKey(now)))
      C.push({
        id: 'sleep',
        t: 'faces',
        ic: 'moon',
        eb: 'Sleep',
        q: 'How did you sleep?',
        sub: 'Poor sleep makes you thirstier, so the plan adds a little water.',
      });
    C.push({
      id: 'recovery',
      t: 'battery',
      ic: 'bolt',
      eb: 'Recovery',
      q: 'How recovered do you feel?',
      sub: 'Tap the battery to match your energy.',
    });
    C.push({
      id: 'wakeups',
      t: 'stepper',
      ic: 'eye',
      eb: 'Night',
      q: 'How many times did you wake up?',
      sub: 'Count the times you got up or lay awake.',
    });
    C.push({
      id: 'urine',
      t: 'swatch',
      ic: 'drop',
      eb: 'Urine colour',
      q: 'What colour was your first pee?',
      sub: 'The easiest sign of how much water you need.',
    });
    C.push({
      id: 'thirst',
      t: 'choice',
      ic: 'drop',
      eb: 'Thirst',
      q: 'How thirsty are you now?',
      o: [
        ['Not thirsty', ''],
        ['A little thirsty', ''],
        ['Very thirsty', ''],
      ],
    });
    C.push({
      id: 'activity',
      t: 'choice',
      ic: 'run',
      eb: 'Today',
      q: 'What is planned today?',
      o: [
        ['Rest day', 'Mostly sitting', 'sofa'],
        ['Light activity', 'Walking, chores', 'walk'],
        ['Hard activity', 'Workout, heat, long walk', 'fire'],
      ],
    });
    C.push({
      id: 'meals',
      t: 'meals',
      ic: 'clock',
      eb: 'Meal times',
      q: 'When will you eat today?',
      sub: 'Your water plan moves around these times.',
    });
    C.push({
      id: 'meds',
      t: 'meds',
      ic: 'pill',
      eb: 'Medicines and reminders',
      q: 'Anything to take today?',
      sub: 'Tick what you have taken. Your reminders for today are below.',
    });
  } else if (slot === 'breakfast' || slot === 'lunch' || slot === 'dinner') {
    const prev: Meal | null = slot === 'lunch' ? 'breakfast' : slot === 'dinner' ? 'lunch' : null;
    if (prev && !eaten(prev, settings, data, now))
      C.push({
        id: 'food_' + prev,
        t: 'food',
        meal: prev,
        ic: 'plate',
        eb: NM[prev],
        q: 'What did you have for ' + prev + '?',
        sub: 'Tap what you ate, or type it.',
      });
    C.push({
      id: 'time_' + slot,
      t: 'mealtime',
      meal: slot,
      ic: 'clock',
      eb: NM[slot],
      q: NM[slot] + ' at ' + fmtT(m[slot]) + '?',
      sub: 'The water plan keeps sips small around meals.',
    });
    C.push({
      id: 'signals',
      t: 'signals',
      ic: 'heart',
      eb: 'Right now',
      q: 'How do you feel?',
      sub: 'Pick any that fit. The next sip changes to match.',
    });
  } else if (slot === 'sleep') {
    if (!eaten('dinner', settings, data, now))
      C.push({
        id: 'food_dinner',
        t: 'food',
        meal: 'dinner',
        ic: 'plate',
        eb: 'Dinner',
        q: 'What did you have for dinner?',
        sub: 'Tap what you ate, or type it.',
      });
    C.push({
      id: 'dayface',
      t: 'faces',
      ic: 'heart',
      eb: 'Your day',
      q: 'How was today?',
      sub: 'One tap. It helps you spot good and bad days later.',
    });
    C.push({
      id: 'tomorrow',
      t: 'tomorrow',
      ic: 'list',
      eb: 'Tomorrow',
      q: 'Anything for tomorrow?',
      sub: 'Add it now and it will be on your to-do list in the morning.',
    });
  }
  return C;
}

/** Cards that move on only with Next (no one-tap answer). */
export function needsNext(c: Card): boolean {
  return (
    c.t === 'stepper' || c.t === 'meals' || c.t === 'meds' || c.t === 'food' || c.t === 'signals' || c.t === 'tomorrow'
  );
}

/** Is Next enabled for this card with answer `a`. */
export function answered(c: Card, a: unknown): boolean {
  if (c.t === 'stepper' || c.t === 'meals') return true;
  if (c.t === 'meds' || c.t === 'signals' || c.t === 'tomorrow') return true;
  if (c.t === 'food') {
    const f = a as FoodAnswer | undefined;
    return !!(f && ((f.items && f.items.length) || f.qty === 'skipped'));
  }
  return a != null;
}

export interface FoodAnswer {
  items: string[];
  qty: 'light' | 'normal' | 'full' | 'skipped' | string;
}
