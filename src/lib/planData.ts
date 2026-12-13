import { dayBoundsUtc, dayKey } from './day';
import { getPlanPrefs, getProfile, logsBetween, type Db } from '../db';
import { buildPlan, type Plan, type PlanExtras, type PlanLog, type PlanSettings } from '../plan/engine';
import { getCheckIn } from '../db/checkins';
import { getSlots } from '../home/prefs';
import { planWake } from '../logic/welcome';
import { planSignals } from '../logic/trackSignal';
import { getSleepRecord, listFeelSince, listUrineSince } from '../db/wellbeing';
import { planSleepLevel, qualityFromTen } from '../welcome/sleep';
import { snapshotFor } from '../plan/reason';
import { getSnapshot, setSnapshot } from '../plan/snapshotStore';
import type { ReasonCode } from '../plan/reason';
import { DEFAULT_GOAL_ML } from './water';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from './planDefaults';

const HOUR_MS = 60 * 60 * 1000;
export { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from './planDefaults';

export type PlanBundle = { settings: PlanSettings; plan: Plan; reason: ReasonCode };

/**
 * Reads the plan settings and the logs the plan needs (from one hour before the day starts). No side effects.
 * Today's wake time from the morning welcome moves today's plan; today's sleep answer can raise today's goal.
 */
export async function loadPlanInputs(db: Db, userId: string, dayKeyValue: string): Promise<{ settings: PlanSettings; logs: PlanLog[]; extras: PlanExtras }> {
  const profile = await getProfile(db, userId);
  const prefs = await getPlanPrefs(db, userId);
  const [sleep, checkin, slots] = await Promise.all([getSleepRecord(db, userId, dayKeyValue), getCheckIn(db, userId, dayKeyValue), getSlots(db, userId, dayKeyValue)]);
  const woke = sleep?.wake ? { key: sleep.dayKey, wake: sleep.wake } : null;
  const settings: PlanSettings = {
    wake: planWake(profile?.wake_time ?? PLAN_DEFAULT_WAKE, woke, dayKeyValue),
    sleep: profile?.sleep_time ?? PLAN_DEFAULT_SLEEP,
    goalMl: profile?.daily_goal_ml ?? DEFAULT_GOAL_ML,
    slotMinutes: prefs.slotMinutes as PlanSettings['slotMinutes'],
    stopHours: prefs.stopHours,
  };
  const { start, end } = dayBoundsUtc(dayKeyValue);
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const logs = await logsBetween(db, userId, startMs - HOUR_MS, endMs);
  // The sleep record wins; older check-ins answered 0 to 10 instead.
  const quality = sleep ? sleep.quality : checkin?.status === 'skipped' ? null : qualityFromTen(checkin?.sleep_quality);
  const level = planSleepLevel(quality);
  // How I feel answers from the last hours change the next sip (the plan keeps only fresh ones).
  const feel = await listFeelSince(db, userId, new Date(startMs - 3 * HOUR_MS));
  const signals = feel.flatMap((f) => planSignals(f.answers, f.at));
  const extras: PlanExtras = {};
  // The morning check-in cards' thirst and plans for the day (kept on this phone) move today's goal, as in Daily Log Next.
  const wake = slots.answers?.wake ?? {};
  const pick = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  const thirst = pick(wake.thirst, 2);
  const activity = pick(wake.activity, 2);
  if (level != null || thirst != null || activity != null) {
    extras.checkin = {};
    if (level != null) extras.checkin.sleep = level;
    if (thirst != null) extras.checkin.thirst = thirst;
    if (activity != null) extras.checkin.activity = activity;
  }
  if (signals.length) extras.signals = signals;
  // Today's bathroom visits: their colour can move the next sip.
  const urine = await listUrineSince(db, userId, new Date(startMs));
  if (urine.length) extras.urine = urine;
  return { settings, logs: logs.map((l) => ({ loggedAt: new Date(l.logged_at), ml: l.amount_ml })), extras };
}

/** Reads settings and today's logs, then builds the plan. Also records the change reason for this user. */
export async function loadPlan(db: Db, userId: string, now: Date, dayKeyValue: string = dayKey(now)): Promise<PlanBundle> {
  const { settings, logs, extras } = await loadPlanInputs(db, userId, dayKeyValue);
  const plan = buildPlan({ now, settings, logs, extras });
  const snapshot = snapshotFor(plan, settings, getSnapshot(userId));
  setSnapshot(userId, snapshot);
  return { settings, plan, reason: snapshot.reason };
}
