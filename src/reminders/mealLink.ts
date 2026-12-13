// Reminders tied to a meal: "after lunch", "before dinner". Pure: finds the meal in typed words and works out
// when the reminder fires on a day from the meal's real time (a logged meal) or the usual time from Settings.

export type LinkMeal = 'breakfast' | 'lunch' | 'dinner';
export type MealSide = 'before' | 'after';
export type MealLink = { meal: LinkMeal; side: MealSide; gap: number };

export const LINK_MEALS: readonly LinkMeal[] = ['breakfast', 'lunch', 'dinner'];
/** Gap choices in minutes; the first number in each list is not the default, see DEFAULT_GAP. */
export const GAPS: Record<MealSide, readonly number[]> = { after: [15, 20, 30], before: [15, 30, 45] };
export const DEFAULT_GAP: Record<MealSide, number> = { after: 20, before: 30 };
/** Usual meal times when Settings has none. */
export const DEFAULT_MEAL_TIMES: Record<LinkMeal, string> = { breakfast: '08:30', lunch: '13:15', dinner: '20:30' };
/** A logged meal counts as over this long after it was logged. */
export const MEAL_OVER_MS = 30 * 60_000;

const MIN = 60_000;

const MEAL_WORDS: Record<LinkMeal, RegExp> = {
  breakfast: /\b(breakfast|nashta|nashte|naashta|naashte)\b|नाश्त|न्याहारी|सकाळच्या जेवण|सुबह के खान/i,
  lunch: /\b(lunch|dopahar|dupahar)\b|दोपहर|दुपार/i,
  dinner: /\b(dinner|supper|raat)\b|रात के खान|रात्रीच्या जेवण|रात्री/i,
};
const AFTER = /\b(after|post|baad|nantar)\b|के बाद|नंतर|ानंतर/i;
const BEFORE = /\b(before|pre|pehle|pahle|aadhi|adhi)\b|से पहले|के पहले|पहले|आधी|ाआधी|पूर्वी/i;
/** Words for "a meal" with no meal named: khana, jevan. */
const ANY_MEAL = /\b(meal|meals|khana|khane|khaane|jevan|jevna|jevana)\b|खान|जेवण/i;

/** The meal the clock points to, for "after food" with no meal named: the next one, or the one just eaten. */
export function mealNear(now: Date): LinkMeal {
  const h = now.getHours();
  if (h < 11) return 'breakfast';
  if (h < 17) return 'lunch';
  return 'dinner';
}

/**
 * Finds "before/after <meal>" in typed text (English, Hindi and Marathi, in Latin or Devanagari letters).
 * With no meal named ("khane ke baad") the meal is the one nearest the clock. Returns the default gap.
 */
export function detectMealLink(text: string, now: Date): MealLink | null {
  const after = AFTER.test(text);
  const before = BEFORE.test(text);
  if (after === before) return null;
  const side: MealSide = after ? 'after' : 'before';
  const named = LINK_MEALS.filter((m) => MEAL_WORDS[m].test(text));
  let meal: LinkMeal | null = named.length === 1 ? named[0] : null;
  if (!meal && named.length === 0 && ANY_MEAL.test(text)) meal = mealNear(now);
  if (!meal) return null;
  return { meal, side, gap: DEFAULT_GAP[side] };
}

/** True when the gap is one of the choices for that side. */
export function validLink(l: Partial<MealLink> | null | undefined): l is MealLink {
  return !!l && !!l.meal && LINK_MEALS.includes(l.meal) && (l.side === 'before' || l.side === 'after') && GAPS[l.side].includes(Number(l.gap));
}

/** 'HH:MM' on the calendar day of `day`. */
export function atTime(hhmm: string, day: Date): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(day);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}

/** The time stored with the reminder for older app builds: the usual meal time plus or minus the gap, as 'HH:MM'. */
export function plainTime(link: MealLink, usual: string): string {
  const base = atTime(usual, new Date(2000, 0, 1, 12));
  const at = new Date(base.getTime() + (link.side === 'after' ? 1 : -1) * link.gap * MIN);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

export type MealFire =
  /** Fire at `at`. `moved` is true when a logged meal moved it off the usual time. */
  | { kind: 'at'; at: Date; moved: boolean }
  /** The meal was logged before a "before" reminder fired: fire now. */
  | { kind: 'now'; at: Date; moved: true }
  /** The meal was logged and is over before a "before" reminder fired: nothing today. */
  | { kind: 'skip' };

/**
 * When a meal reminder fires on one day.
 * After: the logged meal's time plus the gap, or the usual time plus the gap if the meal is not logged.
 * Before: the usual time minus the gap. If the meal is logged before that, fire now, or skip it if the meal is
 * already over (30 minutes after it was logged) or the reminder already fired.
 */
export function mealFire(input: { link: MealLink; usual: string; day: Date; loggedAt: Date | null; now: Date; fired: boolean }): MealFire {
  const { link, usual, day, loggedAt, now, fired } = input;
  const usualAt = atTime(usual, day);
  if (link.side === 'after') {
    const base = loggedAt ?? usualAt;
    return { kind: 'at', at: new Date(base.getTime() + link.gap * MIN), moved: !!loggedAt && loggedAt.getTime() !== usualAt.getTime() };
  }
  const at = new Date(usualAt.getTime() - link.gap * MIN);
  if (!loggedAt || loggedAt.getTime() >= at.getTime()) return { kind: 'at', at, moved: false };
  if (fired || now.getTime() >= loggedAt.getTime() + MEAL_OVER_MS) return { kind: 'skip' };
  return { kind: 'now', at: now, moved: true };
}

/** The meal link saved on a reminder row, or null for a plain reminder (or a row with a bad link). */
export function reminderLink(r: { meal?: string | null; meal_side?: string | null; meal_gap_min?: number | null }): MealLink | null {
  const l = { meal: r.meal as LinkMeal, side: r.meal_side as MealSide, gap: Number(r.meal_gap_min) };
  return validLink(l) ? l : null;
}

export type UsualMeals = Record<LinkMeal, string>;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The usual meal times from the profile, with the defaults for any that are not set. */
export function usualMeals(p: { breakfast_time?: string | null; lunch_time?: string | null; dinner_time?: string | null } | null | undefined): UsualMeals {
  const pick = (v: string | null | undefined, d: string) => (v && HHMM.test(v) ? v : d);
  return {
    breakfast: pick(p?.breakfast_time, DEFAULT_MEAL_TIMES.breakfast),
    lunch: pick(p?.lunch_time, DEFAULT_MEAL_TIMES.lunch),
    dinner: pick(p?.dinner_time, DEFAULT_MEAL_TIMES.dinner),
  };
}

/** When each meal was first logged on a day, from that day's food logs (snacks do not count). */
export function mealTimesFrom(foods: { meal: string; logged_at: string; deleted_at?: string | null }[]): Partial<Record<LinkMeal, Date>> {
  const out: Partial<Record<LinkMeal, Date>> = {};
  for (const f of foods) {
    if (f.deleted_at || !LINK_MEALS.includes(f.meal as LinkMeal)) continue;
    const at = new Date(f.logged_at);
    const m = f.meal as LinkMeal;
    if (!Number.isNaN(at.getTime()) && (!out[m] || at.getTime() < (out[m] as Date).getTime())) out[m] = at;
  }
  return out;
}

export type MealReason = { meal: LinkMeal; side: MealSide; gap: number; moved: boolean; skipped: boolean; at: Date | null };

/** Today's fire time and the small reason line for a meal reminder, from the day's logged meals and the usual times. */
export function mealReminderDay(input: { link: MealLink; usual: UsualMeals; day: Date; logged: Partial<Record<LinkMeal, Date>>; now: Date; fired: boolean }): MealReason {
  const { link } = input;
  const f = mealFire({ link, usual: input.usual[link.meal], day: input.day, loggedAt: input.logged[link.meal] ?? null, now: input.now, fired: input.fired });
  if (f.kind === 'skip') return { meal: link.meal, side: link.side, gap: link.gap, moved: true, skipped: true, at: null };
  return { meal: link.meal, side: link.side, gap: link.gap, moved: f.moved, skipped: false, at: f.at };
}

export const hhmmOf = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
