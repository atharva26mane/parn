// Which check-in is open now: after waking, before each meal, before sleep.
// Ported from Daily Log (windows / slotNow / nextSlot). Times are "day minutes": the day starts
// at 4 AM, so 1 AM is 1500, not 60.
import { toMinutes } from './dates';

export type MealTimes = { breakfast: string; lunch: string; dinner: string };
export const DEFAULT_MEALS: MealTimes = { breakfast: '08:30', lunch: '13:00', dinner: '20:30' };
export const DEFAULT_WAKE = '06:30';
export const DEFAULT_BED = '23:00';

export type SlotId = 'wake' | 'breakfast' | 'lunch' | 'dinner' | 'sleep';
export const SLOT_IDS: SlotId[] = ['wake', 'breakfast', 'lunch', 'dinner', 'sleep'];
export type SlotWindow = { id: SlotId; from: number; to: number };

const DAY_START = 240;

/** 'HH:MM' to day minutes (before 4 AM counts as late the same day). Null for bad input. */
export function dayMinutes(t: string | null | undefined): number | null {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t.trim())) return null;
  const m = toMinutes(t);
  return m < DAY_START ? m + 1440 : m;
}

export function nowDayMinutes(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < DAY_START ? m + 1440 : m;
}

export type Routine = { wake?: string | null; bed?: string | null; meals?: Partial<MealTimes> | null };

export function mealsOf(r: Routine): MealTimes {
  return { ...DEFAULT_MEALS, ...Object.fromEntries(Object.entries(r.meals ?? {}).filter(([, v]) => !!v)) } as MealTimes;
}

export function windows(r: Routine): SlotWindow[] {
  const m = mealsOf(r);
  const w = dayMinutes(r.wake) ?? dayMinutes(DEFAULT_WAKE)!;
  let b = dayMinutes(r.bed) ?? dayMinutes(DEFAULT_BED)!;
  if (b <= w) b += 1440;
  const B = dayMinutes(m.breakfast)!;
  const L = dayMinutes(m.lunch)!;
  const D = dayMinutes(m.dinner)!;
  return [
    { id: 'wake', from: w - 60, to: Math.max(w + 180, L - 45) },
    { id: 'breakfast', from: B - 50, to: B + 20 },
    { id: 'lunch', from: L - 50, to: L + 30 },
    { id: 'dinner', from: D - 50, to: D + 30 },
    { id: 'sleep', from: b - 100, to: b + 180 },
  ];
}

export type SlotState = { done: Partial<Record<SlotId, boolean>>; off?: Partial<Record<SlotId, boolean>>; answers?: Partial<Record<SlotId, Record<string, unknown>>> };

/** The check-in to show now, or null. The morning one wins when it overlaps another. */
export function slotNow(r: Routine, now: Date, s: SlotState): SlotId | null {
  const n = nowDayMinutes(now);
  const open = windows(r).filter((x) => n >= x.from && n <= x.to && !s.done[x.id] && !s.off?.[x.id]);
  if (!open.length) return null;
  return open.some((x) => x.id === 'wake') ? 'wake' : open[open.length - 1].id;
}

/** The next check-in later today that isn't done. */
export function nextSlot(r: Routine, now: Date, s: SlotState): SlotWindow | null {
  const n = nowDayMinutes(now);
  return windows(r).find((x) => x.from > n && !s.done[x.id] && !s.off?.[x.id]) ?? null;
}

/** Was this meal already logged? Food logged within 90 minutes of its usual time counts. */
export function mealEaten(meal: keyof MealTimes, r: Routine, foodTimes: string[]): boolean {
  const at = dayMinutes(mealsOf(r)[meal]);
  if (at == null) return false;
  return foodTimes.some((t) => {
    const x = dayMinutes(t);
    return x != null && Math.abs(x - at) <= 90;
  });
}

/** Urine chart: 8 shades from clear to brown map to the plan's 4 levels. */
export const URINE_SHADES = 8;
export const URINE_TO_PLAN = [0, 0, 1, 1, 2, 3, 3, 3] as const;
/** Shades 6 and 7 (honey, brown) come with a "see a doctor if it stays this dark" note. */
export const URINE_DOCTOR_FROM = 7;

/** The cards in each check-in, in order. */
export function cardsFor(slot: SlotId, opts: { prevMealEaten?: boolean; dinnerEaten?: boolean } = {}): string[] {
  if (slot === 'wake') return ['sleep', 'recovery', 'wakeups', 'urine', 'thirst', 'activity', 'meals', 'meds'];
  if (slot === 'sleep') return [...(opts.dinnerEaten ? [] : ['food_dinner']), 'dayface', 'tomorrow'];
  const prev = slot === 'lunch' ? 'breakfast' : slot === 'dinner' ? 'lunch' : null;
  return [...(prev && !opts.prevMealEaten ? [`food_${prev}`] : []), `time_${slot}`, 'signals'];
}
