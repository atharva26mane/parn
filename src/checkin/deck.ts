// The check-in cards (after waking, before each meal, before sleep), as Daily Log Next's swipe deck draws them.
// Pure: which cards a check-in has, and what a finished check-in saves. The words live in i18n (checkin.deck.*);
// a card carries the keys. Ported from Daily Log Next src/lib/checkins (cards, finish, doneCard) onto Parn's
// records: food, medicines, How I feel, sleep, the check-in row and the profile's meal times (see docs/decisions.md).
import type { IconName } from '../components/kit';
import type { SaveOp } from '../home/cardSave';
import { minutesToDate } from '../home/model';
import { dayMinutes, mealsOf, nextSlot, nowDayMinutes, slotNow, windows, type MealTimes, type Routine, type SlotId, type SlotState } from '../logic/checkinSlots';
import type { SignalAnswers } from '../logic/trackSignal';
import { hm } from '../dln/checkins/time';
import { clockText } from '../welcome/rules';

export type Meal3 = keyof MealTimes;
export const MEALS3: Meal3[] = ['breakfast', 'lunch', 'dinner'];
export type CardType = 'faces' | 'battery' | 'stepper' | 'swatch' | 'choice' | 'meals' | 'meds' | 'food' | 'mealtime' | 'signals' | 'tomorrow';

/**
 * One card. `key` names its words (checkin.deck.card.<key>.eb / .q / .sub). The shape matches Daily Log Next's
 * Card, so its answer helpers (answered, goNext, isOneTap, ...) work on it unchanged.
 */
export type DeckCard = {
  id: string;
  t: CardType;
  ic: IconName;
  key: string;
  eb: string;
  q: string;
  sub?: string;
  /** choice options: label key, small text key ('' for none), icon */
  o?: readonly (readonly [string, string, IconName?])[];
  meal?: Meal3;
};

const card = (id: string, t: CardType, ic: IconName, key: string = id, extra: Partial<DeckCard> = {}): DeckCard => ({
  id,
  t,
  ic,
  key,
  eb: `checkin.deck.card.${key}.eb`,
  q: `checkin.deck.card.${key}.q`,
  sub: `checkin.deck.card.${key}.sub`,
  ...extra,
});

/** The pill icon of each check-in, and the Home card's. */
export const SLOT_ICON: Record<SlotId, IconName> = { wake: 'sun', breakfast: 'food', lunch: 'food', dinner: 'food', sleep: 'moon' };
export const HOME_ICON: Record<SlotId, 'sun' | 'bowl' | 'moon'> = { wake: 'sun', breakfast: 'bowl', lunch: 'bowl', dinner: 'bowl', sleep: 'moon' };
export const MEAL_ICON: Record<Meal3, IconName> = { breakfast: 'sun', lunch: 'food', dinner: 'moon' };

/** Daily Log Next's 8 urine shades (colour key in jsPalette) and the 5 battery levels. */
export const URINE_COLS = ['c_f4f6f1', 'c_f6f0c4', 'c_f1e38a', 'c_ecd25a', 'c_e2b93a', 'c_d39a24', 'c_b8761d', 'c_8a5418'] as const;
export const BATT_COLS = ['c_e05a47', 'c_f2994a', 'c_f2c94c', 'c_8ccf5e', 'c_3fb56f'] as const;
export const FACE_COLS = ['c_3fb56f', 'c_8ccf5e', 'c_f2c94c', 'c_f2994a', 'c_e05a47'] as const;
/** body signals: kind, the value How I feel saves, icon */
export const SIGS: readonly (readonly [keyof SignalAnswers & string, number, IconName])[] = [
  ['thirst', 2, 'drop'],
  ['headache', 1, 'lightning'],
  ['tired', 1, 'moon'],
  ['lips', 1, 'drop'],
  ['sweat', 2, 'flame'],
];
/** the meal time chips: minutes later, or skip */
export const MEALTIME_OPTS: readonly (number | 'skip')[] = [0, 15, 30, 60, -30, 'skip'];
export const MEALTIME_KEYS = ['onTime', 'later15', 'later30', 'later60', 'earlier', 'skipping'] as const;
export const QTY = ['light', 'normal', 'full', 'skipped'] as const;
export const FOOD_DEF: Record<Meal3, readonly string[]> = {
  breakfast: ['poha', 'eggs', 'upma', 'paratha', 'idli', 'toast', 'fruit', 'tea'],
  lunch: ['dal rice', 'roti sabzi', 'salad', 'curd', 'chicken', 'paneer'],
  dinner: ['roti sabzi', 'dal rice', 'khichdi', 'soup', 'salad', 'paneer'],
};

export type FoodLike = { meal: string; at: Date };

/** Was this meal eaten today: a food log for that meal, or any food within 90 minutes of its usual time. */
export function eatenMeal(meal: Meal3, r: Routine, food: FoodLike[]): boolean {
  const at = dayMinutes(mealsOf(r)[meal]);
  return food.some((f) => {
    if (f.meal === meal) return true;
    const t = dayMinutes(`${String(f.at.getHours()).padStart(2, '0')}:${String(f.at.getMinutes()).padStart(2, '0')}`);
    return at != null && t != null && Math.abs(t - at) <= 90;
  });
}

/** Words split out of recent logs, most used first (Daily Log Next `recent`). */
export function recentWords(texts: string[], n = 8): string[] {
  const c: Record<string, number> = {};
  texts.forEach((text) =>
    String(text || '')
      .split(/,| and | \+ /)
      .forEach((w) => {
        const v = w.replace(/\(.*?\)|·.*$/g, '').trim().toLowerCase();
        if (v.length < 2 || v.length > 28) return;
        c[v] = (c[v] || 0) + 1;
      }),
  );
  return Object.keys(c)
    .sort((a, b) => c[b] - c[a])
    .slice(0, n);
}

/** Food chips: recent foods, topped up with that meal's defaults, at most 9. */
export function foodChips(recentFoods: string[], meal: Meal3): string[] {
  const r = recentFoods.slice(0, 8);
  FOOD_DEF[meal].forEach((f) => {
    if (r.length < 9 && !r.includes(f)) r.push(f);
  });
  return r.slice(0, 9);
}

/** Reminders that ring today (daily ones, and one-off ones for today's date), by time. */
export function remindersToday<R extends { time: string; repeat: string; once_day_key: string | null }>(list: R[], now: Date): R[] {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return list.filter((r) => r.repeat === 'daily' || r.once_day_key === d).sort((x, y) => x.time.localeCompare(y.time));
}

export type CardsContext = { welcomeAnswered: boolean; eaten: (m: Meal3) => boolean };

/** The cards of a check-in, as in Daily Log Next. The sleep card is left out when the morning welcome was answered. */
export function deckCards(slot: SlotId, ctx: CardsContext): DeckCard[] {
  const C: DeckCard[] = [];
  if (slot === 'wake') {
    if (!ctx.welcomeAnswered) C.push(card('sleep', 'faces', 'moon'));
    C.push(card('recovery', 'battery', 'lightning'));
    C.push(card('wakeups', 'stepper', 'moon'));
    C.push(card('urine', 'swatch', 'drop'));
    C.push(card('thirst', 'choice', 'drop', 'thirst', { sub: undefined, o: [['notThirsty', ''], ['littleThirsty', ''], ['veryThirsty', '']] }));
    C.push(
      card('activity', 'choice', 'walk', 'activity', {
        sub: undefined,
        o: [
          ['rest', 'restSub', 'home'],
          ['light', 'lightSub', 'walk'],
          ['hard', 'hardSub', 'flame'],
        ],
      }),
    );
    C.push(card('meals', 'meals', 'clock'));
    C.push(card('meds', 'meds', 'pill'));
  } else if (slot === 'breakfast' || slot === 'lunch' || slot === 'dinner') {
    const prev: Meal3 | null = slot === 'lunch' ? 'breakfast' : slot === 'dinner' ? 'lunch' : null;
    if (prev && !ctx.eaten(prev)) C.push(card('food_' + prev, 'food', 'food', 'food', { meal: prev }));
    C.push(card('time_' + slot, 'mealtime', 'clock', 'time', { meal: slot }));
    C.push(card('signals', 'signals', 'heart'));
  } else {
    if (!ctx.eaten('dinner')) C.push(card('food_dinner', 'food', 'food', 'food', { meal: 'dinner' }));
    C.push(card('dayface', 'faces', 'heart'));
    C.push(card('tomorrow', 'tomorrow', 'list'));
  }
  return C;
}

/** Which check-in to open. Forced (by hand) with nothing open now: the next one, or wake when not done, else sleep. */
export function pickDeckSlot(r: Routine, s: SlotState, now: Date, force: boolean, slot?: SlotId | null): SlotId | null {
  let sl = slot || slotNow(r, now, s);
  if (!sl && force) {
    const nx = nextSlot(r, now, { done: s.done });
    sl = s.done.wake ? (nx ? nx.id : 'sleep') : 'wake';
  }
  return sl || null;
}

export type FoodAnswer = { items: string[]; qty: string };
export type MedsAnswer = { took: string[] };
export type Line = { key: string; params?: Record<string, string | number> };

export type FinishInput = {
  slot: SlotId;
  /** answers by card id */
  a: Record<string, unknown>;
  /** cards answered with Next (not skipped) */
  done: Record<string, boolean>;
  routine: Routine;
  dayKey: string;
  now: Date;
  /** the words for a portion ("light"), added to the food text as Daily Log Next does */
  qtyWord: (q: string) => string;
};

export type FinishResult = {
  /** records to save (food, medicines, How I feel, sleep) */
  ops: SaveOp[];
  /** new meal times for the profile, or null when unchanged */
  meals: MealTimes | null;
  /** today's check-in row: energy 0 to 10 and night wake-ups 0 to 4 */
  checkin: { energy?: number; night_wakeups?: number; sleep_quality?: number } | null;
  /** marks for the slots, with what is kept on this phone */
  marks: [SlotId, Record<string, unknown>][];
  lines: Line[];
};

const SHIFT: readonly (number | 'skip')[] = MEALTIME_OPTS;

/** A meal time earlier today as a moment, or null (now) when it is still to come. */
function mealAt(t: string, now: Date): Date | null {
  const m = dayMinutes(t);
  if (m == null || m > nowDayMinutes(now)) return null;
  return minutesToDate(m, now);
}

/** Daily Log Next `finishCheckin` on Parn's records. */
export function finishDeck(i: FinishInput): FinishResult {
  const { a, slot, now } = i;
  const out: Record<string, unknown> = { ...a };
  const ops: SaveOp[] = [];
  const lines: Line[] = [];
  const marks: [SlotId, Record<string, unknown>][] = [];
  let meals: MealTimes | null = null;
  let checkin: FinishResult['checkin'] = null;
  const curMeals = (): MealTimes => meals ?? mealsOf(i.routine);

  if (slot === 'wake') {
    const ci: NonNullable<FinishResult['checkin']> = {};
    if (typeof a.sleep === 'number') {
      // face 0 (great) .. 4 (bad) is the welcome's quality 5 .. 1; the synced check-in keeps it as 0 to 10, as the welcome does
      ops.push({ table: 'sleep', dayKey: i.dayKey, bed: null, wake: null, quality: 5 - a.sleep, src: 'welcome' });
      ci.sleep_quality = Math.round((4 - a.sleep) * 2.5);
    }
    if (typeof a.recovery === 'number') ci.energy = Math.round(a.recovery * 2.5);
    if (typeof a.wakeups === 'number') ci.night_wakeups = Math.min(4, a.wakeups);
    if (Object.keys(ci).length) checkin = ci;
    const ml = a.meals as MealTimes | undefined;
    if (i.done.meals && ml) {
      meals = { ...mealsOf(i.routine), ...ml };
      lines.push({ key: 'checkin.deck.line.meals', params: { b: clockText(ml.breakfast), l: clockText(ml.lunch), d: clockText(ml.dinner) } });
    }
    if (typeof a.urine === 'number') {
      ops.push({ table: 'feel', answers: { urine: a.urine }, at: null });
      if (a.urine >= 4) lines.push({ key: `checkin.deck.urine.tip.${a.urine}` });
    }
    const md = a.meds as MedsAnswer | undefined;
    if (md?.took?.length) {
      md.took.forEach((name) => ops.push({ table: 'supplement', name, at: null }));
      lines.push({ key: 'checkin.deck.line.logged', params: { list: md.took.join(', ') } });
    }
    // the morning check-in near breakfast stands in for the breakfast one
    const nm = nowDayMinutes(now);
    const bw = windows({ ...i.routine, meals: curMeals() })[1];
    if (nm >= bw.from - 30 && nm <= bw.to) {
      out._merged = 1;
      marks.push(['breakfast', { merged: 1 }]);
    }
  } else {
    Object.keys(a).forEach((k) => {
      if (k.startsWith('food_')) {
        const f = a[k] as FoodAnswer;
        const meal = k.slice(5) as Meal3;
        if (f.qty === 'skipped') lines.push({ key: 'checkin.deck.line.skippedMeal', params: { meal } });
        else if (f.items.length) {
          ops.push({ table: 'food', meal, text: f.items.join(', ') + (f.qty !== 'normal' ? ` (${i.qtyWord(f.qty)})` : ''), at: mealAt(curMeals()[meal], now) });
          lines.push({ key: 'checkin.deck.line.mealLogged', params: { meal, list: f.items.join(', ') } });
        }
      }
      if (k.startsWith('time_')) {
        const o = SHIFT[a[k] as number];
        const meal = k.slice(5) as Meal3;
        if (typeof o === 'number' && o !== 0) {
          const mt = { ...curMeals() };
          mt[meal] = hm((dayMinutes(mt[meal]) ?? 0) + o);
          meals = mt;
          lines.push({ key: 'checkin.deck.line.moved', params: { meal, time: clockText(mt[meal]) } });
        } else if (o === 'skip') lines.push({ key: 'checkin.deck.line.noMeal', params: { meal } });
      }
    });
    const sg = a.signals as Record<string, boolean | number> | undefined;
    if (sg) {
      const answers: SignalAnswers = {};
      SIGS.forEach(([kind, v]) => {
        if (sg[kind]) (answers as Record<string, number>)[kind] = v;
      });
      if (Object.keys(answers).length) {
        ops.push({ table: 'feel', answers, at: null });
        lines.push({ key: 'checkin.deck.line.sip' });
      }
    }
    if (typeof a.dayface === 'number') ops.push({ table: 'feel', answers: { mood: 4 - a.dayface }, at: null });
    const tm = a.tomorrow as string[] | undefined;
    if (tm?.length) lines.push({ key: 'checkin.deck.line.todos', params: { count: tm.length } });
  }
  marks.push([slot, out]);
  return { ops, meals, checkin, marks, lines };
}

export type DoneCard = { head: string; name: string; lines: Line[]; next: { slot: SlotId; time: string } | null };

/** The last card: a head for the check-in, the lines, and when the next check-in comes (not after the evening one). */
export function doneCard(slot: SlotId, lines: Line[], r: Routine, after: SlotState, name: string | null, now: Date): DoneCard {
  const first = (name || '').trim().split(' ')[0];
  const nx = slot === 'sleep' ? null : nextSlot(r, now, after);
  return {
    head: `checkin.deck.doneCard.${slot}${first && (slot === 'wake' || slot === 'sleep') ? 'Name' : ''}`,
    name: first,
    lines,
    next: nx ? { slot: nx.id, time: hm(nx.from + 20) } : null,
  };
}

/** Home's card while a check-in is open now: its slot and how many cards it has. */
export function homeCheckin(r: Routine, s: SlotState, now: Date, enabled: boolean, ctx: CardsContext): { slot: SlotId; count: number } | null {
  if (!enabled) return null;
  const slot = slotNow(r, now, s);
  if (!slot) return null;
  return { slot, count: deckCards(slot, ctx).length };
}

/** Daily Log Next's timings: first look 2.6 s after start, 0.9 s after coming back, then every 5 minutes. */
export const AUTO_FIRST_MS = 2600;
export const AUTO_RESUME_MS = 900;
export const AUTO_EVERY_MS = 5 * 60000;
/** after the morning welcome closes */
export const AFTER_WELCOME_MS = 400;
/** "Later" with cards left snoozes that check-in for 45 minutes. */
export const SNOOZE_MS = 45 * 60000;
export type Snooze = { day: string; slot: SlotId; until: number };
export function laterSnooze(slot: SlotId, cardsLeft: boolean, day: string, now: Date): Snooze | null {
  return cardsLeft ? { day, slot, until: now.getTime() + SNOOZE_MS } : null;
}
export function isSnoozed(z: Snooze | null, slot: SlotId, day: string, now: Date): boolean {
  return !!z && z.day === day && z.slot === slot && now.getTime() < z.until;
}
