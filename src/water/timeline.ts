// The water timeline on the Water screen, from Daily Log's strip: a line from wake time to the last sip,
// a dot for every drink so far, a dot for every planned sip, the next sip marked, and a "now" line.
// Positions are 0 to 1 along the line. Returns codes and numbers only; words come from i18n.
import { SIGNAL_ML, type BodySignal, type Plan, type Sip } from '../plan';
import { STEP_MAX_ML, type BottleState } from '../logic/bottle';

export type StripPoint = { pos: number; ml: number; at: Date };
export type PaceStatus = 'before' | 'ahead' | 'onTrack' | 'behind' | 'done' | 'over';
export type WaterTimeline = {
  start: Date;
  end: Date;
  nowPos: number | null;
  drunk: StripPoint[];
  planned: StripPoint[];
  next: StripPoint | null;
  /** The next sip is due now (at or before a minute from now). */
  due: boolean;
  comingUp: Sip[];
  status: PaceStatus;
};

/** Ahead or behind by more than this counts; anything closer is on track. */
export const PACE_MARGIN_ML = 250;
const MIN = 60_000;

export function paceStatus(plan: Pick<Plan, 'state' | 'consumedMl' | 'goalMl'>, start: Date, cutoff: Date, now: Date): PaceStatus {
  if (plan.state === 'goalReached' || (plan.goalMl > 0 && plan.consumedMl >= plan.goalMl)) return 'done';
  if (plan.state === 'afterCutoff' || plan.state === 'nothingPlanned') return 'over';
  if (now.getTime() < start.getTime()) return 'before';
  const span = cutoff.getTime() - start.getTime();
  const part = span > 0 ? Math.min(1, Math.max(0, (now.getTime() - start.getTime()) / span)) : 1;
  const diff = plan.consumedMl - plan.goalMl * part;
  if (diff > PACE_MARGIN_ML) return 'ahead';
  if (diff < -PACE_MARGIN_ML) return 'behind';
  return 'onTrack';
}

/**
 * The timeline for the day. While a bottle is open, its steps take the place of the regular plan: the strip, the
 * next dot and the list show the bottle's steps only, so every screen points at the same next step.
 */
export function waterTimeline(plan: Plan, logs: { at: Date; ml: number }[], now: Date, bottle?: BottleState | null): WaterTimeline | null {
  if (!plan.wakeAt || !plan.cutoffAt || plan.state === 'invalid') return null;
  const start = plan.wakeAt;
  const lastSip = plan.slots.length ? plan.slots[plan.slots.length - 1].at : plan.cutoffAt;
  const end = new Date(Math.max(plan.cutoffAt.getTime(), lastSip.getTime(), start.getTime() + 60 * MIN));
  const span = end.getTime() - start.getTime();
  const pos = (d: Date) => Math.min(1, Math.max(0, (d.getTime() - start.getTime()) / span));
  const t = now.getTime();
  const drunk = logs.filter((l) => l.at.getTime() >= start.getTime() && l.at.getTime() <= end.getTime()).map((l) => ({ pos: pos(l.at), ml: l.ml, at: l.at }));
  if (bottle && bottle.target) {
    const ahead = bottle.steps.filter((x) => !x.done);
    const sips: Sip[] = ahead.map((x) => ({ at: new Date(x.at), ml: x.i === bottle.target?.i ? bottle.targetMl : Math.min(x.ml, STEP_MAX_ML) }));
    // The step to drink now leads; the steps it covers drop off the list.
    const fromTarget = sips.slice(ahead.findIndex((x) => x.i === bottle.target?.i));
    const pts = fromTarget.map((x) => ({ pos: pos(x.at), ml: x.ml, at: x.at }));
    return {
      start,
      end,
      nowPos: t >= start.getTime() && t <= end.getTime() ? pos(now) : null,
      drunk,
      planned: pts,
      next: pts[0] ?? null,
      due: bottle.target.at <= t + MIN,
      comingUp: fromTarget.slice(0, 3),
      status: paceStatus(plan, start, plan.cutoffAt, now),
    };
  }
  const planned = plan.slots.map((s) => ({ pos: pos(s.at), ml: s.ml, at: s.at }));
  return {
    start,
    end,
    nowPos: t >= start.getTime() && t <= end.getTime() ? pos(now) : null,
    drunk,
    planned,
    next: planned[0] ?? null,
    due: !!plan.nextSip && plan.nextSip.at.getTime() <= t + MIN,
    comingUp: plan.slots.slice(0, 3),
    status: paceStatus(plan, start, plan.cutoffAt, now),
  };
}

export type SignalCode = 'urineClear' | 'urineDark' | 'notThirsty' | 'thirsty' | 'lips' | 'headache' | 'tired' | 'sweat';

/** The fresh body signals that change the plan, as word codes with + (more water) or - (less). Newest first. */
export function signalEffects(signals: BodySignal[]): { code: SignalCode; more: boolean; at: Date }[] {
  const out: { code: SignalCode; more: boolean; at: Date }[] = [];
  for (const s of [...signals].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    const ml = SIGNAL_ML[s.kind]?.[s.level] ?? 0;
    if (!ml && !(s.kind === 'sweat' && s.level >= 2)) continue;
    const more = ml >= 0;
    const code: SignalCode =
      s.kind === 'urine' ? (more ? 'urineDark' : 'urineClear') : s.kind === 'thirst' ? (more ? 'thirsty' : 'notThirsty') : s.kind;
    out.push({ code, more, at: s.at });
  }
  return out;
}
