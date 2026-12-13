// The "Your day" bar on the water plan card, from Daily Log Next's timelineModel (src/lib/waterPlan/v2/ui.ts):
// one block per plan slot from wake time to the last drinking time, a striped tail up to sleep, a now line and
// the meal marks. Positions are 0 to 100 (% of the bar). Codes only; words come from i18n.
import type { Sip } from '../plan';

export type SegState = 'done' | 'missed' | 'next' | 'plan' | 'none';
export type DaySeg = { state: SegState; meal: boolean; left: number; width: number };
export type MealId = 'breakfast' | 'lunch' | 'dinner';
export type DayBar = {
  segs: DaySeg[];
  sleepLeft: number;
  sleepWidth: number;
  nowAt: number | null;
  meals: { id: MealId; at: Date; left: number }[];
  wakeAt: Date;
  sleepAt: Date;
};

export type DayBarInput = {
  wakeAt: Date;
  cutoffAt: Date;
  sleepAt: Date;
  now: Date;
  slotMin: number;
  drinks: readonly { at: Date }[];
  sips: readonly Sip[];
  next: Sip | null;
  meals: readonly { id: MealId; at: Date }[];
};

const MIN = 60_000;

export function dayBar(i: DayBarInput): DayBar {
  const a = i.wakeAt.getTime();
  const b = Math.max(i.sleepAt.getTime(), a + 60 * MIN);
  const span = b - a;
  const x = (ms: number) => +Math.max(0, Math.min(100, ((ms - a) / span) * 100)).toFixed(2);
  const t = i.now.getTime();
  const step = Math.max(15, i.slotMin) * MIN;
  const cut = Math.min(Math.max(i.cutoffAt.getTime(), a), b);
  const inSlot = (ms: number, s: number, e: number) => ms >= s && ms < e;
  const segs: DaySeg[] = [];
  for (let s = a; s < cut; s += step) {
    const e = Math.min(s + step, cut);
    const drank = i.drinks.some((d) => inSlot(d.at.getTime(), s, e));
    const isNext = !!i.next && inSlot(i.next.at.getTime(), s, e);
    const planned = i.sips.some((p) => p.ml > 0 && inSlot(p.at.getTime(), s, e));
    let state: SegState;
    if (e <= t) state = drank ? 'done' : 'missed';
    else if (isNext) state = 'next';
    else if (drank) state = 'done';
    else state = planned ? 'plan' : 'none';
    segs.push({ state, meal: i.meals.some((m) => inSlot(m.at.getTime(), s, e)), left: x(s), width: +(x(e) - x(s)).toFixed(2) });
  }
  // A next sip after the last slot (a bottle step, say) still shows as the next block.
  if (i.next && i.next.at.getTime() >= cut && i.next.at.getTime() < b && !segs.some((g) => g.state === 'next')) {
    const s = i.next.at.getTime();
    segs.push({ state: 'next', meal: false, left: x(s), width: Math.max(1.2, +(x(s + step * 0.7) - x(s)).toFixed(2)) });
  }
  return {
    segs,
    sleepLeft: x(cut),
    sleepWidth: +(100 - x(cut)).toFixed(2),
    nowAt: t >= a && t <= b ? x(t) : null,
    meals: i.meals.filter((m) => m.at.getTime() >= a && m.at.getTime() <= b).map((m) => ({ id: m.id, at: m.at, left: x(m.at.getTime()) })),
    wakeAt: i.wakeAt,
    sleepAt: new Date(b),
  };
}

/** A clock time "HH:MM" on the day that starts at `base` (times before 4 AM are the next morning). */
export function clockOn(base: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  if (h < 4 && base.getHours() >= 4) d.setDate(d.getDate() + 1);
  return d;
}

/** Daily Log's cup words: the size of a sip in everyday words. */
export type CupCode = 'sip' | 'sips' | 'mouthfuls' | 'half' | 'small' | 'glass' | 'big';
export function cupCode(ml: number): CupCode | null {
  if (ml <= 0) return null;
  if (ml <= 20) return 'sip';
  if (ml <= 45) return 'sips';
  if (ml <= 80) return 'mouthfuls';
  if (ml <= 140) return 'half';
  if (ml <= 210) return 'small';
  if (ml <= 300) return 'glass';
  return 'big';
}

/** The meal a slot holds, for "around lunch" on a coming-up row. */
export function mealNear(at: Date, slotMin: number, meals: readonly { id: MealId; at: Date }[]): MealId | null {
  const s = at.getTime();
  const e = s + Math.max(15, slotMin) * MIN;
  return meals.find((m) => m.at.getTime() >= s && m.at.getTime() < e)?.id ?? null;
}
