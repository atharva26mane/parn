// "Today's water walk" card and its full-day sheet, from Daily Log Next (src/lib/waterPlan/walk.ts):
// a walker whose pace shows how far ahead of or behind the plan you are. Parn has no hourly ideal plan, so the
// ideal is a straight ramp from wake time to the last drinking time (see docs/decisions.md). Codes and numbers
// only; words come from i18n.
import type { PlanState, Sip } from '../plan';
import type { MealId } from './dayBar';
import { C } from '../dln/design/jsPalette';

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

// ---------- the scene's colours, from Daily Log Next (src/lib/waterPlan/walk.ts) ----------
// The scene keeps Daily Log Next's own colours in every theme: the sky follows the time of day.

/** [minute, top colour, bottom colour] */
export const SKY: readonly (readonly [number, string, string])[] = [
  [390, C.c_f4d3ae, C.c_fbebd6],
  [540, C.c_cde5ec, C.c_eef5ec],
  [780, C.c_bfdfea, C.c_eef6ee],
  [1020, C.c_f0d2a6, C.c_f8e9cf],
  [1170, C.c_9a97b5, C.c_e9bc9c],
  [1250, C.c_33415a, C.c_4e5874],
  [1320, C.c_1f2a3d, C.c_34405a],
];
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Blend two #rrggbb colours (f = 0..1). */
export function mix(a: string, b: string, f: number): string {
  const A = hex(a);
  const B = hex(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * f).toString(16).padStart(2, '0')).join('');
}
/** The sky's clock: after midnight is night, before 06:30 is dawn. `min` counts 00:00 to 03:59 as 1440 and up. */
export function skyT(min: number): number {
  return min >= 1440 ? 1330 : Math.max(390, min);
}
/** [top, bottom] sky colours at minute t. */
export function sky(t: number): [string, string] {
  for (let i = 1; i < SKY.length; i++)
    if (t <= SKY[i][0]) {
      const f = (t - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
      return [mix(SKY[i - 1][1], SKY[i][1], f), mix(SKY[i - 1][2], SKY[i][2], f)];
    }
  return [SKY[6][1], SKY[6][2]];
}
export const night = (t: number) => clamp((t - 1160) / 110, 0, 1);
/** Land darkens at night. */
export const land = (c: string, t: number) => mix(c, C.c_1f2a3d, night(t) * 0.55);
/** The path's height at x in the 340 x 150 scene. */
export const ground = (x: number) => 118 - 3.2 * Math.sin(x / 46) - 2 * Math.sin(x / 19 + 1);
export const SCENE = { W: 340, H: 150 } as const;
/** x on the path for a place 0 to 1 through the day (wake at 22, sleep at 318). */
export const sceneX = (f: number) => 22 + clamp(f, 0, 1) * 296;

// ---------- the walker's gait (DLN walkScene.svg.tsx POSES and WaterWalk.tsx loop) ----------

/** Steps per second of each gait (DLN RATE); eating is slow chewing. */
export const GAIT_RATE = { walk: 0.95, slow: 0.6, run: 1.7, tired: 0.45, eat: 0.42 } as const;
export type Gait = keyof typeof GAIT_RATE;
/** The walker is redrawn 24 times a second (DLN K.FPS). */
export const GAIT_FPS = 24;
/** Per gait: how far a foot swings, how high it lifts and how much the body bobs (px of the 40 x 72 walker), and the back arm's swing in degrees. */
export const GAIT_SHAPE: Record<Gait, { swing: number; lift: number; bob: number; arm: number }> = {
  walk: { swing: 7, lift: 3, bob: 1, arm: 22 },
  slow: { swing: 4, lift: 1.5, bob: 0.5, arm: 6 },
  run: { swing: 11, lift: 6, bob: 2, arm: 48 },
  tired: { swing: 0, lift: 0, bob: 0.6, arm: 0 },
  eat: { swing: 0, lift: 0, bob: 0, arm: 0 },
};
/** The gait the walker wants now: a meal wins, and a finished day walks on calmly (DLN: done walks). */
export function gaitOf(k: WalkKind, meal: boolean): Gait {
  if (meal) return 'eat';
  return k === 'done' ? 'walk' : k;
}

export type GaitState = { phase: number; w: Record<Gait, number> };
/** A gait state that has fully settled on one gait. */
export function gaitStart(g: Gait): GaitState {
  return { phase: Math.PI / 2, w: { walk: g === 'walk' ? 1 : 0, slow: g === 'slow' ? 1 : 0, run: g === 'run' ? 1 : 0, tired: g === 'tired' ? 1 : 0, eat: g === 'eat' ? 1 : 0 } };
}

/** One step of DLN's loop: each gait's weight moves toward the wanted one (4/s, eating 3/s) and the phase runs at the blended rate. */
export function gaitStep(s: GaitState, wanted: Gait, dt: number): void {
  'worklet';
  let rate = 0;
  const keys: Gait[] = ['walk', 'slow', 'run', 'tired', 'eat'];
  for (let i = 0; i < keys.length; i++) {
    const g = keys[i];
    const speed = g === 'eat' ? 3 : 4;
    s.w[g] += ((g === wanted ? 1 : 0) - s.w[g]) * Math.min(1, dt * speed);
    rate += GAIT_RATE[g] * s.w[g];
  }
  s.phase += dt * rate * Math.PI * 2;
}

/** The blended look of the walker at this moment: foot swing and lift, body bob and arm swing, from the gait weights. */
export function gaitPose(s: GaitState): { swing: number; lift: number; bob: number; arm: number; sin: number; cos: number } {
  'worklet';
  const keys: Gait[] = ['walk', 'slow', 'run', 'tired', 'eat'];
  let swing = 0;
  let lift = 0;
  let bob = 0;
  let arm = 0;
  let tot = 0;
  for (let i = 0; i < keys.length; i++) {
    const g = keys[i];
    const w = s.w[g];
    tot += w;
    swing += GAIT_SHAPE[g].swing * w;
    lift += GAIT_SHAPE[g].lift * w;
    bob += GAIT_SHAPE[g].bob * w;
    arm += GAIT_SHAPE[g].arm * w;
  }
  const k = tot > 0 ? 1 / tot : 0;
  return { swing: swing * k, lift: lift * k, bob: bob * k, arm: arm * k, sin: Math.sin(s.phase), cos: Math.cos(s.phase) };
}

/** A leg as a path from the hip (20, 40): `side` 1 or -1 swings it the other way; the foot lifts in its forward half. */
export function legPath(p: { swing: number; lift: number; sin: number; cos: number }, side: 1 | -1): { d: string; foot: { x: number; y: number } } {
  'worklet';
  const sw = p.swing * p.sin * side;
  const up = p.lift * Math.max(0, p.cos * side);
  const foot = { x: 20 + sw, y: 68 - up };
  const knee = { x: 20 + sw * 0.5 + up * 0.8 + (side === 1 ? -1 : 2), y: 54 - up * 0.5 };
  return { d: `M20 40 L${knee.x.toFixed(2)} ${knee.y.toFixed(2)} L${foot.x.toFixed(2)} ${foot.y.toFixed(2)}`, foot };
}

/** The back arm from the shoulder (17, 24), swung by `deg`: upper arm then forearm, as Parn's drawing. */
export function armPath(deg: number): string {
  'worklet';
  const a = (deg * Math.PI) / 180;
  const rot = (x: number, y: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const [ex, ey] = rot(-4, 9);
  const [hx, hy] = rot(2, 8);
  const e = { x: 17 + ex, y: 24 + ey };
  return `M17 24 L${e.x.toFixed(2)} ${e.y.toFixed(2)} L${(e.x + hx).toFixed(2)} ${(e.y + hy).toFixed(2)}`;
}
