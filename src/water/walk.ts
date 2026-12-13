// "Today's water walk" card and its full-day sheet, from Daily Log Next (src/lib/waterPlan/walk.ts):
// a walker whose pace shows how far ahead of or behind the plan you are. Parn has no hourly ideal plan, so the
// ideal is a straight ramp from wake time to the last drinking time (see docs/decisions.md). Codes and numbers
// only; words come from i18n.
import type { PlanState, Sip } from '../plan';
import type { MealId } from './dayBar';

/** Minutes behind or ahead of the ramp; MEAL_MIN is how long the walker sits and eats. Same as Daily Log Next. */
export const WALK_K = { SLOW: 25, TIRED: 70, AHEAD: -25, MEAL_MIN: 25 } as const;
const MIN = 60_000;

export type WalkKind = 'run' | 'walk' | 'slow' | 'tired' | 'done';
export type WalkLead = 'done' | 'closed' | 'behind' | 'ahead' | 'on';
export type WalkModel = {
  k: WalkKind;
  /** Minutes behind the ramp (negative = ahead). */
  lag: number;
  /** ml behind the ramp now, rounded to 10 (negative = ahead). */
  gap: number;
  /** The meal being eaten now, if any. */
  meal: MealId | null;
  lead: WalkLead;
  /** Where the walker stands, 0 to 1 from wake to sleep. */
  x: number;
};

export type WalkInput = {
  state: PlanState;
  wakeAt: Date;
  cutoffAt: Date;
  sleepAt: Date;
  goal: number;
  drunk: number;
  now: Date;
  meals: readonly { id: MealId; at: Date }[];
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** ml the ramp says by this time. */
export function idealAt(i: Pick<WalkInput, 'wakeAt' | 'cutoffAt' | 'goal'>, t: number): number {
  const a = i.wakeAt.getTime();
  const c = Math.max(i.cutoffAt.getTime(), a + MIN);
  return i.goal * clamp((t - a) / (c - a), 0, 1);
}

/** The time at which the ramp reaches ml. */
export function eqAt(i: Pick<WalkInput, 'wakeAt' | 'cutoffAt' | 'goal'>, ml: number): number {
  const a = i.wakeAt.getTime();
  const c = Math.max(i.cutoffAt.getTime(), a + MIN);
  if (i.goal <= 0) return a;
  return a + (c - a) * clamp(ml / i.goal, 0, 1);
}

export function walkModel(i: WalkInput): WalkModel {
  const t = i.now.getTime();
  const a = i.wakeAt.getTime();
  const b = Math.max(i.sleepAt.getTime(), a + MIN);
  let meal: MealId | null = null;
  for (const m of i.meals) {
    const at = m.at.getTime();
    if (t >= at && t < at + WALK_K.MEAL_MIN * MIN && t >= a && t <= b) meal = m.id;
  }
  let lag = 0;
  let k: WalkKind = 'walk';
  if (i.state === 'goalReached') k = 'done';
  else if (i.state === 'active') {
    lag = (t - eqAt(i, i.drunk)) / MIN;
    k = lag > WALK_K.TIRED ? 'tired' : lag > WALK_K.SLOW ? 'slow' : lag < WALK_K.AHEAD ? 'run' : 'walk';
  }
  const gap = Math.round((idealAt(i, t) - i.drunk) / 10) * 10;
  const lead: WalkLead =
    i.state === 'goalReached' ? 'done'
      : i.state === 'afterCutoff' || i.state === 'nothingPlanned' ? 'closed'
        : gap > 20 ? 'behind'
          : gap < -20 ? 'ahead'
            : 'on';
  return { k, lag, gap, meal, lead, x: clamp((t - a) / (b - a), 0, 1) };
}

export type WalkRowKind = 'mark' | 'done' | 'miss' | 'due' | 'next' | 'up';
export type WalkRow = {
  at: Date;
  kind: WalkRowKind;
  /** wake, sleep or a meal, for a mark row */
  mark?: 'wake' | 'sleep' | MealId;
  ml?: number;
  /** done: what the ramp planned for that hour; 0 means it was extra water */
  planned?: number;
};

/**
 * The full day, like Daily Log Next's sheet: wake, each hour that has passed (drunk or missed), the next sip,
 * the sips still planned, the meals and sleep, in time order.
 */
export function walkRows(i: WalkInput & { slotMin: number; drinks: readonly { at: Date; ml: number }[]; next: Sip | null; due: boolean; sips: readonly Sip[] }): WalkRow[] {
  const rows: WalkRow[] = [{ at: i.wakeAt, kind: 'mark', mark: 'wake' }];
  const a = i.wakeAt.getTime();
  const cut = Math.max(i.cutoffAt.getTime(), a);
  const step = Math.max(15, i.slotMin) * MIN;
  const t = i.now.getTime();
  for (let s = a; s < cut; s += step) {
    const e = Math.min(s + step, cut);
    if (e > t) break;
    const ml = i.drinks.filter((d) => d.at.getTime() >= s && d.at.getTime() < e).reduce((n, d) => n + d.ml, 0);
    const planned = Math.round((idealAt(i, e) - idealAt(i, s)) / 10) * 10;
    if (ml > 0) rows.push({ at: new Date(s), kind: 'done', ml, planned });
    else if (planned > 0) rows.push({ at: new Date(s), kind: 'miss', ml: planned });
  }
  if (i.next) rows.push({ at: i.next.at, kind: i.due ? 'due' : 'next', ml: i.next.ml });
  for (const s of i.sips) {
    if (s.ml <= 0 || (i.next && s.at.getTime() === i.next.at.getTime())) continue;
    if (s.at.getTime() > t) rows.push({ at: s.at, kind: 'up', ml: s.ml });
  }
  const sleep = Math.max(i.sleepAt.getTime(), a);
  for (const m of i.meals) if (m.at.getTime() >= a && m.at.getTime() <= sleep) rows.push({ at: new Date(m.at.getTime() + 1), kind: 'mark', mark: m.id });
  rows.push({ at: new Date(sleep), kind: 'mark', mark: 'sleep' });
  return rows.sort((p, q) => p.at.getTime() - q.at.getTime()).map((r) => (r.mark && r.mark !== 'wake' && r.mark !== 'sleep' ? { ...r, at: new Date(r.at.getTime() - 1) } : r));
}

export type Shell = { key: string; met: boolean; empty: boolean; today: boolean; ml: number; weekday: number };

/** The 7 shells on the shore: the last 7 days, oldest first, from Daily Log Next's shells(). */
export function shells(totals: Readonly<Record<string, number>>, todayKey: string, goal: number): Shell[] {
  const [y, m, d] = todayKey.split('-').map(Number);
  const out: Shell[] = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(y, m - 1, d - i, 12);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const ml = totals[key] ?? 0;
    out.push({ key, ml, met: goal > 0 && ml >= goal, empty: ml === 0, today: i === 0, weekday: day.getDay() });
  }
  return out;
}
