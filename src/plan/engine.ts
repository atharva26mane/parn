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
  /** Reserved for later inputs (check-in answers, weather, activity). Not used yet. */
  extras?: Record<string, never>;
};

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

function emptyPlan(state: PlanState, key: string, consumedMl: number, goalMl: number, schedule: Schedule | null): Plan {
  return {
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
  const { now, settings, logs } = inputs;
  const key = dayKey(now);
  const consumedMl = logs.filter((log) => dayKey(log.loggedAt) === key).reduce((sum, log) => sum + log.ml, 0);
  const goalMl = settings.goalMl;

  const schedule = scheduleFor(now, settings);
  if (schedule.cutoffAt.getTime() < schedule.wakeAt.getTime()) return emptyPlan('invalid', key, consumedMl, goalMl, null);
  if (consumedMl >= goalMl) return emptyPlan('goalReached', key, consumedMl, goalMl, schedule);

  const totalSteps = Math.round((goalMl - consumedMl) / STEP_ML);
  if (totalSteps === 0) return emptyPlan('nothingPlanned', key, consumedMl, goalMl, schedule);

  const ahead = slotTimes(schedule, settings.slotMinutes).filter((t) => t.getTime() >= now.getTime());
  const n = ahead.length;
  const base = n > 0 ? Math.floor(totalSteps / n) : 0;
  const extra = n > 0 ? totalSteps % n : 0;

  const planned: { t: number; ml: number }[] = [];
  ahead.forEach((at, i) => {
    const wantMl = (base + (i < extra ? 1 : 0)) * STEP_ML;
    const t = at.getTime();
    const logged = sumLogs(logs, t - WINDOW_MS, t);
    const plannedInWindow = planned.filter((p) => p.t >= t - WINDOW_MS && p.t < t).reduce((sum, p) => sum + p.ml, 0);
    const room = Math.max(0, WINDOW_LIMIT_ML - logged - plannedInWindow);
    const ml = Math.floor(Math.min(wantMl, room) / STEP_ML) * STEP_ML;
    if (ml > 0) planned.push({ t, ml });
  });

  const slots: Sip[] = planned.map((p) => ({ at: new Date(p.t), ml: p.ml }));
  const nextSip = slots[0] ?? null;
  let state: PlanState = 'active';
  if (!nextSip) state = now.getTime() > schedule.cutoffAt.getTime() ? 'afterCutoff' : 'nothingPlanned';
  if (now.getTime() < schedule.wakeAt.getTime()) state = 'beforeWake';

  return { state, dayKey: key, consumedMl, goalMl, wakeAt: schedule.wakeAt, cutoffAt: schedule.cutoffAt, slots, nextSip };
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
