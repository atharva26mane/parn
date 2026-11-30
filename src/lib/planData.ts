import { dayBoundsUtc, dayKey } from './day';
import { getPlanPrefs, getProfile, logsBetween, type Db } from '../db';
import { buildPlan, type Plan, type PlanLog, type PlanSettings } from '../plan/engine';
import { snapshotFor } from '../plan/reason';
import { getSnapshot, setSnapshot } from '../plan/snapshotStore';
import type { ReasonCode } from '../plan/reason';
import { DEFAULT_GOAL_ML } from './water';

const HOUR_MS = 60 * 60 * 1000;
export const PLAN_DEFAULT_WAKE = '06:30';
export const PLAN_DEFAULT_SLEEP = '23:00';

export type PlanBundle = { settings: PlanSettings; plan: Plan; reason: ReasonCode };

/** Reads the plan settings and the logs the plan needs (from one hour before the day starts). No side effects. */
export async function loadPlanInputs(db: Db, userId: string, dayKeyValue: string): Promise<{ settings: PlanSettings; logs: PlanLog[] }> {
  const profile = await getProfile(db, userId);
  const prefs = await getPlanPrefs(db, userId);
  const settings: PlanSettings = {
    wake: profile?.wake_time ?? PLAN_DEFAULT_WAKE,
    sleep: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP,
    goalMl: profile?.daily_goal_ml ?? DEFAULT_GOAL_ML,
    slotMinutes: prefs.slotMinutes as PlanSettings['slotMinutes'],
    stopHours: prefs.stopHours,
  };
  const { start, end } = dayBoundsUtc(dayKeyValue);
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const logs = await logsBetween(db, userId, startMs - HOUR_MS, endMs);
  return { settings, logs: logs.map((l) => ({ loggedAt: new Date(l.logged_at), ml: l.amount_ml })) };
}

/** Reads settings and today's logs, then builds the plan. Also records the change reason for this user. */
export async function loadPlan(db: Db, userId: string, now: Date, dayKeyValue: string = dayKey(now)): Promise<PlanBundle> {
  const { settings, logs } = await loadPlanInputs(db, userId, dayKeyValue);
  const plan = buildPlan({ now, settings, logs });
  const snapshot = snapshotFor(plan, settings, getSnapshot(userId));
  setSnapshot(userId, snapshot);
  return { settings, plan, reason: snapshot.reason };
}
