import { dayKey } from '../lib/day';
import type { PlanState } from '../plan';
import { SNOOZE_PREFIX, type Reminder } from './planner';
import type { ScheduledInfo } from './scheduler';

// Pure: compares what the phone has queued with what the plan says should be queued. No notification or screen code.
export type ListItem = { id: string; at: Date; ml: number; snoozed: boolean };
export type EmptyReason = 'off' | 'blocked' | 'goalReached' | 'nothingPlanned';

/** True when every planned reminder is queued with the same time and amount, and nothing else is queued. Snoozed ones are allowed when keepSnoozes. */
export function remindersMatchPlan(scheduled: ScheduledInfo[], planned: Reminder[], keepSnoozes: boolean): boolean {
  const normal = scheduled.filter((n) => !n.id.startsWith(SNOOZE_PREFIX));
  const snoozed = scheduled.filter((n) => n.id.startsWith(SNOOZE_PREFIX));
  if (snoozed.length > 0 && !keepSnoozes) return false;
  if (normal.length !== planned.length) return false;
  const have = new Map(normal.map((n) => [n.id, n]));
  return planned.every((r) => {
    const n = have.get(r.id);
    return !!n && n.at === r.at.getTime() && n.ml === r.ml;
  });
}

/** Today and Tomorrow lists (4 AM day rule), earliest first. Anything later or already past is left out. */
export function groupByDay(scheduled: ScheduledInfo[], now: Date): { today: ListItem[]; tomorrow: ListItem[] } {
  const todayKey = dayKey(now);
  const items = scheduled
    .map((n) => ({ id: n.id, at: new Date(n.at), ml: n.ml, snoozed: n.id.startsWith(SNOOZE_PREFIX) }))
    .filter((i) => i.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const today: ListItem[] = [];
  const tomorrow: ListItem[] = [];
  for (const item of items) {
    const key = dayKey(item.at);
    if (key === todayKey) today.push(item);
    else if (key > todayKey && dayKey(new Date(item.at.getTime() - 24 * 60 * 60 * 1000)) === todayKey) tomorrow.push(item);
  }
  return { today, tomorrow };
}

/** Why the list is empty, in the order a person would check: switch, phone permission, goal, otherwise nothing left. */
export function emptyReason(input: { enabled: boolean; allowed: boolean; planState: PlanState }): EmptyReason {
  if (!input.enabled) return 'off';
  if (!input.allowed) return 'blocked';
  if (input.planState === 'goalReached') return 'goalReached';
  return 'nothingPlanned';
}
