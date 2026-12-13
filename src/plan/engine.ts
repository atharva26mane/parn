import { NUDGE_MS, urineNudge, type UrineNudge, type UrineVisit } from '../logic/urine';
import { DAY_CHANGE_HOUR, dayKey } from '../lib/day';

// Pure water-plan engine. No screen, storage or i18n code in this file.
export const STEP_ML = 50;
export const WINDOW_LIMIT_ML = 500; // planning limit per 60 minutes, not a medical limit
export const WINDOW_MS = 60 * 60 * 1000;
export const SLOT_OPTIONS = [30, 45, 60] as const;
export type SlotMinutes = (typeof SLOT_OPTIONS)[number];
export const STOP_HOURS_MIN = 1;
export const STOP_HOURS_MAX = 4;

export type PlanSettings = {
  /** 'HH:MM' local */
  wake: string;
  /** 'HH:MM' local; may be after midnight */
  sleep: string;
  goalMl: number;
  slotMinutes: SlotMinutes;
  stopHours: number;
};

export type PlanLog = { loggedAt: Date; ml: number };

export type PlanInputs = {
  now: Date;
  settings: PlanSettings;
  /** Logs from at least one hour before the day starts, so the 60-minute window is correct. */
  logs: PlanLog[];
  /** Optional inputs from check-ins, body signals and meal times. Without them the plan is the plain one. */
  extras?: PlanExtras;
};

/** Morning check-in answers that change today's goal (levels as in src/logic/waterSignals.ts). */
export type CheckinAnswers = { sleep?: number | null; urine?: number | null; thirst?: number | null; activity?: number | null };
export type SignalKind = 'urine' | 'lips' | 'thirst' | 'headache' | 'tired' | 'sweat';
export type BodySignal = { kind: SignalKind; level: number; at: Date };

export type PlanExtras = {
  checkin?: CheckinAnswers | null;
  /** Fresh signals (last 3 hours) change the next sip. */
  signals?: BodySignal[];
  /** 'HH:MM' meal times. A slot that holds a meal plans small sips only. */
  meals?: string[];
  /** Bathroom visits with their colour: dark moves the next sip sooner, very light and frequent spaces it out. */
  urine?: UrineVisit[];
};

// Ported from Daily Log's dynamic plan (WP2). Planning limits, not medical advice.
export const MEAL_SLOT_CAP_ML = 150;
export const SIGNAL_TTL_MS = 3 * 60 * 60 * 1000;
export const CHECKIN_CLAMP_PCT = 20;
export const SIGNAL_MAX_UP_ML = 150;
export const SIGNAL_MAX_DOWN_ML = 100;
/** A dark colour logged in the last hours raises today's goal by this much (within the check-in limit). */
export const URINE_DARK_GOAL_PCT = 5;
/** Check-in answer level -> % change of the day's goal. */
export const CHECKIN_PCT: Record<keyof CheckinAnswers, number[]> = {
  sleep: [0, 0, 5],
  urine: [-5, 0, 5, 10],
  thirst: [0, 5, 10],
  activity: [0, 5, 10],
};
/** Signal level -> ml added to (or taken from) the next sip. */
export const SIGNAL_ML: Record<SignalKind, number[]> = {
  urine: [-50, 0, 30, 50],
  lips: [0, 50],
  thirst: [-50, 30, 50],
  headache: [0, 50],
  tired: [0, 50],
  sweat: [0, 0, 100],
};
/** Heavy sweat also adds to the sip after the next one. */
export const SWEAT_NEXT2_ML = [0, 0, 50];

/** Today's goal change from the morning check-in, in %, within +/-20. */
export function checkinPct(ci: CheckinAnswers | null | undefined): number {
  if (!ci) return 0;
  let sum = 0;
  for (const k of Object.keys(CHECKIN_PCT) as (keyof CheckinAnswers)[]) {
    const v = ci[k];
    if (v != null && CHECKIN_PCT[k][v] != null) sum += CHECKIN_PCT[k][v];
  }
  return Math.max(-CHECKIN_CLAMP_PCT, Math.min(CHECKIN_CLAMP_PCT, sum));
}

/** Newest answer per signal, still fresh at `now`. */
export function freshSignals(signals: BodySignal[] | undefined, now: Date): BodySignal[] {
  const by = new Map<SignalKind, BodySignal>();
  for (const sig of signals ?? []) {
    const table = SIGNAL_ML[sig?.kind];
    if (!table || table[sig.level] == null) continue;
    const age = now.getTime() - sig.at.getTime();
    if (age < 0 || age > SIGNAL_TTL_MS) continue;
    const prev = by.get(sig.kind);
    if (!prev || sig.at.getTime() >= prev.at.getTime()) by.set(sig.kind, sig);
  }
  return [...by.values()];
}

export type PlanState = 'invalid' | 'beforeWake' | 'active' | 'afterCutoff' | 'goalReached' | 'nothingPlanned';
export type Sip = { at: Date; ml: number };

export type Plan = {
  state: PlanState;
  dayKey: string;
  consumedMl: number;
  goalMl: number;
  wakeAt: Date | null;
  cutoffAt: Date | null;
  /** Planned sips still ahead with ml > 0, in time order. */
  slots: Sip[];
  nextSip: Sip | null;
  /** The goal before the check-in changed it. */
  baseGoalMl: number;
  /** % the morning check-in changed the goal by. */
  goalPct: number;
  /** ml the body signals added to (or took from) the next sip; 0 if none. */
  signalMl: number;
  /** Signals that changed the next sip, biggest first. */
  signalKinds: SignalKind[];
  /** The signals wanted more than the hourly limit allows. */
  signalLimited: boolean;
  /** 500 ml or more in the last hour: nothing is planned until this time. */
  slowUntil: Date | null;
  /** The latest urine colour moved the next sip (and a dark one raised today's goal a little). */
  urine?: UrineNudge | null;
};

export type Schedule = { dayKey: string; wakeAt: Date; sleepAt: Date; cutoffAt: Date };

function clock(hhmm: string): { h: number; m: number; min: number } {
  const [h, m] = hhmm.split(':').map(Number);
  return { h, m, min: h * 60 + m };
}

/** Wake, sleep and cut-off as real local times for the plan day. Sleep after midnight rolls to the next day. */
export function scheduleFor(now: Date, settings: PlanSettings): Schedule {
  const key = dayKey(now);
  const [y, mo, d] = key.split('-').map(Number);
  const wake = clock(settings.wake);
  const sleep = clock(settings.sleep);
  // Wake times before the 4 AM day change belong to the next calendar date within the same plan day.
  const wakeOffset = wake.min < DAY_CHANGE_HOUR * 60 ? 1 : 0;
  const wakeAt = new Date(y, mo - 1, d + wakeOffset, wake.h, wake.m);
  let sleepAt = new Date(y, mo - 1, d + wakeOffset, sleep.h, sleep.m);
  if (sleepAt.getTime() <= wakeAt.getTime()) sleepAt = new Date(y, mo - 1, d + wakeOffset + 1, sleep.h, sleep.m);
  const cutoffAt = new Date(sleepAt.getTime() - settings.stopHours * 60 * 60 * 1000);
  return { dayKey: key, wakeAt, sleepAt, cutoffAt };
}

function slotTimes(schedule: Schedule, slotMinutes: number): Date[] {
  const out: Date[] = [];
  const stepMs = slotMinutes * 60 * 1000;
  for (let t = schedule.wakeAt.getTime(); t <= schedule.cutoffAt.getTime(); t += stepMs) out.push(new Date(t));
  return out;
}

function sumLogs(logs: PlanLog[], fromMs: number, toMs: number): number {
  let total = 0;
  for (const log of logs) {
    const t = log.loggedAt.getTime();
    if (t >= fromMs && t <= toMs) total += log.ml;
  }
  return total;
}

type Adjust = Pick<Plan, 'baseGoalMl' | 'goalPct' | 'signalMl' | 'signalKinds' | 'signalLimited' | 'slowUntil' | 'urine'>;
const noAdjust = (goalMl: number): Adjust => ({ baseGoalMl: goalMl, goalPct: 0, signalMl: 0, signalKinds: [], signalLimited: false, slowUntil: null, urine: null });

function emptyPlan(state: PlanState, key: string, consumedMl: number, goalMl: number, schedule: Schedule | null, adjust: Adjust = noAdjust(goalMl)): Plan {
  return {
    ...adjust,
    state,
    dayKey: key,
    consumedMl,
    goalMl,
    wakeAt: schedule?.wakeAt ?? null,
    cutoffAt: schedule?.cutoffAt ?? null,
    slots: [],
    nextSip: null,
  };
}

/**
 * Today's plan. Pure: the same inputs always give the same plan.
 *
 * 1. remaining = goal - everything logged today (any drink, any time).
 * 2. total steps = round(remaining / 50 ml). Missed amounts are not added back.
 * 3. Steps are spread evenly over the slots still ahead (slot time >= now); extra steps go to the earliest slots.
 * 4. Each slot is capped so that any 60-minute span (logs plus planned sips, inclusive) stays within 500 ml.
 *    Whatever does not fit is dropped, never moved to later slots.
 * 5. Amounts are whole 50 ml steps. Slots with zero steps are skipped.
 */
export function buildPlan(inputs: PlanInputs): Plan {
  const { now, settings, logs, extras } = inputs;
  const key = dayKey(now);
  const consumedMl = logs.filter((log) => dayKey(log.loggedAt) === key).reduce((sum, log) => sum + log.ml, 0);
  const baseGoalMl = settings.goalMl;
  const urine = extras?.urine?.length ? urineNudge(extras.urine, now) : null;
  const goalPct = Math.max(-CHECKIN_CLAMP_PCT, Math.min(CHECKIN_CLAMP_PCT, checkinPct(extras?.checkin) + (urine?.dir === 'sooner' ? URINE_DARK_GOAL_PCT : 0)));
  // The check-in moves the goal by whole 50 ml steps.
  const goalMl = goalPct ? Math.round((baseGoalMl * (1 + goalPct / 100)) / STEP_ML) * STEP_ML : baseGoalMl;
  const nowMs = now.getTime();

  // Slow down: 500 ml or more in the last hour. Nothing is planned until enough of it is an hour old.
  const recent = logs
    .filter((l) => l.loggedAt.getTime() > nowMs - WINDOW_MS && l.loggedAt.getTime() <= nowMs)
    .sort((a, b) => a.loggedAt.getTime() - b.loggedAt.getTime());
  const recentMl = recent.reduce((sum, l) => sum + l.ml, 0);
  let slowUntil: Date | null = null;
  if (recentMl >= WINDOW_LIMIT_ML) {
    let left = recentMl;
    let until = nowMs;
    for (const l of recent) {
      if (left < WINDOW_LIMIT_ML) break;
      left -= l.ml;
      until = l.loggedAt.getTime() + WINDOW_MS;
    }
    slowUntil = new Date(until);
  }
  const adjust: Adjust = { ...noAdjust(baseGoalMl), goalPct, slowUntil, urine };

  const schedule = scheduleFor(now, settings);
  if (schedule.cutoffAt.getTime() < schedule.wakeAt.getTime()) return emptyPlan('invalid', key, consumedMl, goalMl, null, adjust);
  if (consumedMl >= goalMl) return emptyPlan('goalReached', key, consumedMl, goalMl, schedule, adjust);

  const totalSteps = Math.round((goalMl - consumedMl) / STEP_ML);
  if (totalSteps === 0) return emptyPlan('nothingPlanned', key, consumedMl, goalMl, schedule, adjust);

  const slotMs = settings.slotMinutes * 60 * 1000;
  const mealMs = (extras?.meals ?? [])
    .filter((m) => /^\d{1,2}:\d{2}$/.test(m))
    .map((m) => {
      const c = clock(m);
      const d = new Date(schedule.wakeAt.getFullYear(), schedule.wakeAt.getMonth(), schedule.wakeAt.getDate(), c.h, c.m);
      if (d.getTime() < schedule.wakeAt.getTime()) d.setDate(d.getDate() + 1);
      return d.getTime();
    });
  const capFor = (t: number) => (mealMs.some((m) => m >= t && m < t + slotMs) ? MEAL_SLOT_CAP_ML : WINDOW_LIMIT_ML);

  const ahead = slotTimes(schedule, settings.slotMinutes).filter((t) => t.getTime() >= nowMs);
  const n = ahead.length;
  const base = n > 0 ? Math.floor(totalSteps / n) : 0;
  const extra = n > 0 ? totalSteps % n : 0;

  const planned: { t: number; ml: number; cap: number }[] = [];
  const roomAt = (t: number, skip?: { t: number }) => {
    const logged = sumLogs(logs, t - WINDOW_MS, t);
    const plannedInWindow = planned.filter((p) => p !== skip && p.t >= t - WINDOW_MS && p.t < t).reduce((sum, p) => sum + p.ml, 0);
    return Math.max(0, WINDOW_LIMIT_ML - logged - plannedInWindow);
  };
  ahead.forEach((at, i) => {
    const wantMl = Math.min((base + (i < extra ? 1 : 0)) * STEP_ML, capFor(at.getTime()));
    const t = at.getTime();
    const ml = Math.floor(Math.min(wantMl, roomAt(t)) / STEP_ML) * STEP_ML;
    if (ml > 0) planned.push({ t, ml, cap: capFor(t) });
  });

  // Body signals: plain rules that change the next sip, never beyond the hourly or meal limit.
  const fresh = freshSignals(extras?.signals, now);
  let delta = 0;
  const parts: { kind: SignalKind; ml: number }[] = [];
  let sweatLevel = 0;
  for (const sig of fresh) {
    const ml = SIGNAL_ML[sig.kind][sig.level];
    if (sig.kind === 'sweat') sweatLevel = sig.level;
    if (ml) {
      parts.push({ kind: sig.kind, ml });
      delta += ml;
    }
  }
  if (delta) {
    delta = Math.max(-SIGNAL_MAX_DOWN_ML, Math.min(SIGNAL_MAX_UP_ML, delta));
    delta = Math.round(delta / STEP_ML) * STEP_ML;
    let target = planned[0];
    if (!target && delta > 0) {
      const t = ahead.find((a) => roomAt(a.getTime()) >= STEP_ML)?.getTime();
      if (t != null) {
        target = { t, ml: 0, cap: capFor(t) };
        planned.push(target);
      }
    }
    if (target) {
      const room = Math.floor(Math.min(target.cap, roomAt(target.t, target)) / STEP_ML) * STEP_ML;
      const want = target.ml + delta;
      const got = Math.max(0, Math.min(want, room));
      adjust.signalLimited = delta > 0 && want > room;
      adjust.signalMl = got - target.ml;
      target.ml = got;
    }
    if (adjust.signalMl || adjust.signalLimited) {
      const ORDER: SignalKind[] = ['urine', 'lips', 'thirst', 'sweat', 'headache', 'tired'];
      adjust.signalKinds = parts
        .sort((a, b) => Math.abs(b.ml) - Math.abs(a.ml) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
        .slice(0, 2)
        .map((p) => p.kind);
    }
  }
  if (sweatLevel && SWEAT_NEXT2_ML[sweatLevel]) {
    const second = planned.filter((p) => p.ml > 0)[1];
    if (second) {
      const room = Math.floor(Math.min(second.cap, roomAt(second.t, second)) / STEP_ML) * STEP_ML;
      second.ml = Math.min(second.ml + SWEAT_NEXT2_ML[sweatLevel], room);
    }
  }

  // Urine: a dark colour brings the next sip up to 15 minutes sooner (never before now, never past the hourly limit);
  // very light with frequent visits moves it up to 15 minutes later (never past the next sip or the cut-off).
  if (urine) {
    const live = planned.filter((p) => p.ml > 0).sort((a, b) => a.t - b.t);
    const first = live[0];
    let moved = false;
    if (first && urine.dir === 'sooner') {
      const t = Math.max(nowMs, first.t - NUDGE_MS);
      if (t < first.t && roomAt(t, first) >= first.ml) {
        first.t = Math.round(t / 60_000) * 60_000;
        moved = true;
      }
    } else if (first && urine.dir === 'later') {
      const limit = Math.min(schedule.cutoffAt.getTime(), live[1] ? live[1].t - 60_000 : Infinity);
      const t = Math.min(first.t + NUDGE_MS, limit);
      if (t > first.t) {
        first.t = t;
        moved = true;
      }
    }
    if (!moved) adjust.urine = null;
  }

  const slots: Sip[] = planned
    .filter((p) => p.ml > 0)
    .sort((a, b) => a.t - b.t)
    .map((p) => ({ at: new Date(p.t), ml: p.ml }));
  const nextSip = slots[0] ?? null;
  let state: PlanState = 'active';
  if (!nextSip) state = nowMs > schedule.cutoffAt.getTime() ? 'afterCutoff' : 'nothingPlanned';
  if (nowMs < schedule.wakeAt.getTime()) state = 'beforeWake';

  return { ...adjust, state, dayKey: key, consumedMl, goalMl, wakeAt: schedule.wakeAt, cutoffAt: schedule.cutoffAt, slots, nextSip };
}

/**
 * The same plan as seen at `now`: sips already in the past are dropped and the state follows the time.
 * Used by Home between loads, so the card never shows a sip whose time has passed.
 */
export function planAt(plan: Plan, now: Date): Plan {
  if (plan.state === 'invalid' || plan.state === 'goalReached') return plan;
  const slots = plan.slots.filter((s) => s.at.getTime() >= now.getTime());
  const nextSip = slots[0] ?? null;
  const beforeWake = plan.wakeAt !== null && now.getTime() < plan.wakeAt.getTime();
  let state: PlanState;
  if (beforeWake) state = 'beforeWake';
  else if (nextSip) state = 'active';
  else if (plan.cutoffAt && now.getTime() > plan.cutoffAt.getTime()) state = 'afterCutoff';
  else state = 'nothingPlanned';
  return { ...plan, state, slots, nextSip };
}
