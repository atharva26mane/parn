import { getDb } from '../db';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { buildPlan } from '../plan';
import { expoApi } from './expoApi';
import { emptyReason, groupByDay, remindersMatchPlan, type EmptyReason, type ListItem } from './overview';
import { getRemindersEnabled } from './prefs';
import { planReminders } from './planner';
import { notificationsAllowed } from './sync';

export type RemindersOverview = {
  match: boolean;
  today: ListItem[];
  tomorrow: ListItem[];
  emptyReason: EmptyReason | null;
};

/** Read-only: looks at the queued reminders and the plan. Schedules and cancels nothing. */
export async function loadRemindersOverview(userId: string, now: Date = new Date()): Promise<RemindersOverview> {
  const db = await getDb();
  const enabled = await getRemindersEnabled(db, userId);
  const allowed = await notificationsAllowed();
  const scheduled = await expoApi.listScheduled();
  const { settings, logs, extras } = await loadPlanInputs(db, userId, dayKey(now));
  const live = enabled && allowed;
  const { reminders, keepSnoozes } = planReminders({ now, settings, logs, extras, enabled: live });
  const { today, tomorrow } = groupByDay(scheduled, now);
  const planState = buildPlan({ now, settings, logs, extras }).state;
  return {
    match: remindersMatchPlan(scheduled, reminders, keepSnoozes),
    today,
    tomorrow,
    emptyReason: today.length + tomorrow.length === 0 ? emptyReason({ enabled, allowed, planState }) : null,
  };
}
