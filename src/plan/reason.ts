import type { Plan, PlanSettings } from './engine';

// Why the next sip changed. Compared with the previous snapshot for the same plan day.
export type ReasonCode =
  | 'onSchedule'
  | 'drankEarlier'
  | 'drankMore'
  | 'logRemoved'
  | 'settingsChanged'
  | 'goalReached'
  | 'noMoreTonight'
  | 'nothingPlanned'
  | 'beforeWake'
  | 'invalid';

export type PlanSnapshot = {
  dayKey: string;
  consumedMl: number;
  settingsKey: string;
  nextSipMl: number;
  reason: ReasonCode;
};

const STATE_REASON: Record<Exclude<Plan['state'], 'active'>, ReasonCode> = {
  invalid: 'invalid',
  beforeWake: 'beforeWake',
  afterCutoff: 'noMoreTonight',
  goalReached: 'goalReached',
  nothingPlanned: 'nothingPlanned',
};

const ACTIVE_REASONS: ReasonCode[] = ['onSchedule', 'drankEarlier', 'drankMore', 'logRemoved', 'settingsChanged'];

/** Reason and snapshot for a new plan. Pure; the caller decides where the snapshot is kept. */
export function snapshotFor(plan: Plan, settings: PlanSettings, prev: PlanSnapshot | null): PlanSnapshot {
  const settingsKey = JSON.stringify(settings);
  const base = { dayKey: plan.dayKey, consumedMl: plan.consumedMl, settingsKey, nextSipMl: plan.nextSip?.ml ?? 0 };
  if (plan.state !== 'active') return { ...base, reason: STATE_REASON[plan.state] };
  if (!prev || prev.dayKey !== plan.dayKey) return { ...base, reason: 'onSchedule' };
  if (prev.settingsKey !== settingsKey) return { ...base, reason: 'settingsChanged' };
  const delta = plan.consumedMl - prev.consumedMl;
  if (delta > 0) return { ...base, reason: delta > prev.nextSipMl ? 'drankMore' : 'drankEarlier' };
  if (delta < 0) return { ...base, reason: 'logRemoved' };
  return { ...base, reason: ACTIVE_REASONS.includes(prev.reason) ? prev.reason : 'onSchedule' };
}
