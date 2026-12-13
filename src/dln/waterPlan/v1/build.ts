// Water plan v1: build the day's drinks (pure) and work out the live state (done, due, amounts).
// Ports from old index.html: build (~9096-9154), live (~9158-9189).
// Note: like the old code, live() writes its live fields (nextAt, amt, skip, done, past) onto the
// slots of the plan it is given; always call it on a freshly built plan.
import { GAPS, r10 } from './util';
import type { PlanMeal , UrineState } from './diary';

export interface BuildMeal {
  k?: string;
  name: string;
  at: number | null;
  src?: 'logged' | 'usual';
}
export interface BuildAct {
  label?: string;
  at: number | null;
  dur: number;
  type: string;
}
export interface BuildInput {
  wake: number;
  bed: number;
  goal: number;
  gap: number;
  meals: readonly BuildMeal[];
  acts: readonly BuildAct[];
  gut?: boolean;
}

export type SlotKind = 'morning' | 'pre' | 'post' | 'wpre' | 'wdur' | 'wpost' | 'before' | 'after' | 'sip';

export interface WpSlot {
  at: number;
  ml: number;
  kind: SlotKind;
  label: string;
  meal?: BuildMeal;
  act?: string;
  also?: WpSlot[];
  base: number;
  i: number;
  last?: true;
  // set by live()
  nextAt?: number;
  amt?: number;
  skip?: boolean;
  done?: boolean;
  past?: boolean;
}

export interface Quiet {
  from: number;
  to: number;
  meal: BuildMeal;
}
export interface Block {
  from: number;
  to: number;
  label: string;
  busy?: true;
}
export interface WpPlan {
  slots: WpSlot[];
  quiet: Quiet[];
  blocks: Block[];
  meals: BuildMeal[];
  acts: { label: string; at: number; dur: number; type: string }[];
  wake: number;
  bed: number;
  end: number;
  gap: number;
  goal: number;
  gut: boolean;
}

/** Build the day's drinks. Same input, same plan. */
export function build(o: BuildInput): WpPlan {
  const wake = o.wake;
  let bed = o.bed;
  const gap = GAPS.indexOf(+o.gap) >= 0 ? +o.gap : 20;
  const goal = Math.max(500, +o.goal || 2500);
  if (bed <= wake) bed += 1440;
  let end = bed - 60;
  if (end - wake < 120) end = Math.min(bed - 15, wake + 120);
  const t0 = wake + 15;
  let sp: Omit<WpSlot, 'base' | 'i'>[] = [];
  const quiet: Quiet[] = [];
  const blocks: Block[] = [];
  const meals: BuildMeal[] = [];
  const acts: WpPlan['acts'] = [];
  sp.push({ at: t0, ml: o.gut ? 300 : 250, kind: 'morning', label: 'After waking' });
  (Array.isArray(o.meals) ? o.meals : []).forEach((m) => {
    if (m.at == null || m.at < wake || m.at > bed) return;
    meals.push(m);
    quiet.push({ from: m.at - 30, to: m.at + 30, meal: m });
    if (m.at - 30 > t0 + 20)
      sp.push({ at: m.at - 30, ml: 150, kind: 'pre', label: 'Before ' + m.name.toLowerCase(), meal: m });
    sp.push({ at: m.at + 30, ml: 200, kind: 'post', label: 'After ' + m.name.toLowerCase(), meal: m });
  });
  (Array.isArray(o.acts) ? o.acts : []).forEach((a) => {
    if (a.at == null || !(a.dur > 0)) return;
    const s = a.at < wake - 60 ? a.at + 1440 : a.at;
    const e = s + a.dur;
    const label = String(a.label || (a.type === 'busy' ? 'Busy' : 'Workout'));
    acts.push({ label, at: s, dur: a.dur, type: a.type });
    if (a.type === 'busy') {
      blocks.push({ from: s, to: e, label, busy: true });
      if (a.dur >= 45) {
        sp.push({ at: s - 10, ml: 150, kind: 'before', label: 'Before ' + label, act: label });
        sp.push({ at: e + 5, ml: 150, kind: 'after', label: 'After ' + label, act: label });
      }
    } else {
      blocks.push({ from: s - 30, to: e + 15, label });
      sp.push({ at: s - 30, ml: 200, kind: 'wpre', label: 'Before ' + label, act: label });
      const step = Math.max(15, gap);
      for (let t = s + step; t < e - 5; t += step)
        sp.push({ at: t, ml: 100, kind: 'wdur', label: 'During ' + label, act: label });
      sp.push({ at: e + 15, ml: 300, kind: 'wpost', label: 'After ' + label, act: label });
    }
  });
  // keep drinks inside the day; nothing while you cannot drink
  sp = sp
    .filter((s) => {
      if (s.at < wake) return false;
      if (s.at > (s.kind === 'wpost' ? bed - 20 : end)) return false;
      return !blocks.some((b) => b.busy && s.kind !== 'before' && s.kind !== 'after' && s.at > b.from && s.at < b.to);
    })
    .sort((a, b) => a.at - b.at);
  // two drinks within 10 minutes become one
  const merged: typeof sp = [];
  sp.forEach((s) => {
    const p = merged[merged.length - 1];
    if (p && s.at - p.at < 10) {
      p.ml = Math.min(350, p.ml + s.ml);
      p.also = (p.also || []).concat([s as WpSlot]);
    } else merged.push(s);
  });
  sp = merged;
  const near = Math.max(8, gap * 0.6);
  const regs: Omit<WpSlot, 'base' | 'i'>[] = [];
  for (let t = t0 + gap; t <= end + 0.01; t += gap) {
    if (quiet.some((q) => t > q.from && t < q.to)) continue;
    if (blocks.some((b) => t > b.from && t < b.to)) continue;
    if (sp.some((s) => Math.abs(s.at - t) < near)) continue;
    regs.push({ at: t, ml: 0, kind: 'sip', label: 'Sip' });
  }
  // amounts: special drinks first (max 60% of the goal), the rest spread evenly
  let S = sp.reduce((a, s) => a + s.ml, 0);
  if (regs.length) {
    if (S > goal * 0.6) {
      const k = (goal * 0.6) / S;
      sp.forEach((s) => {
        s.ml *= k;
      });
      S = goal * 0.6;
    }
    const each = (goal - S) / regs.length;
    regs.forEach((r) => {
      r.ml = each;
    });
  } else if (S > 0) {
    const k2 = goal / S;
    sp.forEach((s) => {
      s.ml *= k2;
    });
  }
  const slots = sp.concat(regs).sort((a, b) => a.at - b.at) as WpSlot[];
  slots.forEach((s, i) => {
    s.base = s.ml;
    s.i = i;
  });
  if (slots.length) slots[slots.length - 1].last = true;
  return { slots, quiet, blocks, meals, acts, wake, bed, end, gap, goal, gut: !!o.gut };
}

export interface LiveInput {
  /** day minutes */
  now: number;
  drunk: number;
  /** day minutes of each water entry */
  waters: readonly number[];
  urine: UrineState | null;
}

export type LiveStatus = 'done' | 'before' | 'over' | 'behind' | 'ahead' | 'ok';

export interface Live {
  next: WpSlot | null;
  due: WpSlot | null;
  upcoming: WpSlot[];
  remaining: number;
  plannedNow: number;
  diff: number;
  left: number;
  status: LiveStatus;
  cover: number;
  urine: UrineState | null;
  boost: boolean;
}

/** The plan right now: which slots are done, what is due, how much each next drink is. */
export function live(p: WpPlan, c: LiveInput): Live {
  const gap = p.gap;
  const cover = Math.max(5, Math.min(20, gap / 2));
  const n = p.slots.length;
  const now = c.now;
  const remaining = Math.max(0, p.goal - c.drunk);
  let plannedNow = 0;
  let due: WpSlot | null = null;
  p.slots.forEach((s, i) => {
    const nextAt = i < n - 1 ? p.slots[i + 1].at : s.at + gap;
    s.nextAt = nextAt;
    s.amt = 0;
    s.skip = false;
    s.done = c.waters.some((w) => w >= s.at - cover && w < nextAt);
    s.past = s.at <= now && !(now < nextAt && !s.done);
    if (s.at <= now) plannedNow += s.base;
    if (s.at <= now && now < nextAt && !s.done) due = s;
  });
  const U = p.slots.filter((s) => !s.done && (s.at > now || s === due));
  const boost = !!(c.urine && !c.urine.old && c.urine.s === 'dark');
  let w = U.map((s, j) => s.base * (boost && j < 3 && s.at <= now + 90 ? 1.4 : 1));
  let B = w.reduce((a, x) => a + x, 0);
  let given = 0;
  if (remaining > 0 && U.length && B > 0) {
    const avg = remaining / U.length;
    let pick = U;
    if (avg < 30) {
      const step = Math.ceil(30 / avg);
      pick = U.filter((_s, j) => j % step === 0);
      U.forEach((s) => {
        if (pick.indexOf(s) < 0) s.skip = true;
      });
      w = pick.map((s) => s.base);
      B = w.reduce((a, x) => a + x, 0);
    }
    const f = remaining / B;
    pick.forEach((s, j) => {
      const cap = Math.min(350, Math.max(60, s.base * 2.5));
      s.amt = r10(Math.min(cap, w[j] * f));
      given += s.amt;
    });
  } else
    U.forEach((s) => {
      s.skip = true;
    });
  const next = U.filter((s) => (s.amt as number) > 0)[0] || null;
  const dueSlot = due as WpSlot | null;
  const status: LiveStatus =
    c.drunk >= p.goal
      ? 'done'
      : now < p.wake
        ? 'before'
        : now > p.end && !dueSlot
          ? 'over'
          : c.drunk - plannedNow < -150
            ? 'behind'
            : c.drunk - plannedNow > 300
              ? 'ahead'
              : 'ok';
  return {
    next,
    due: dueSlot && (dueSlot.amt as number) > 0 ? dueSlot : null,
    upcoming: U,
    remaining,
    plannedNow,
    diff: Math.round(c.drunk - plannedNow),
    left: Math.max(0, Math.round(remaining - given)),
    status,
    cover,
    urine: c.urine,
    boost,
  };
}

export type { PlanMeal };
