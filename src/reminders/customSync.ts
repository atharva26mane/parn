import * as Notifications from 'expo-notifications';
import { getDb, listReminders } from '../db';
import i18n from '../i18n';
import { mirrorBuzzes, nextDaily } from './alarm';
import { getAlarmStyle } from './prefs';
import { CHANNEL_ID } from './expoApi';
import { CUSTOM_PREFIX, planCustom } from './custom';
import { loadMealCtx, saveMealTimes } from './mealCtx';
import { mealWhen } from '../add/describe';

// One run at a time, so quick saves never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the phone's scheduled custom reminders match the saved list. Safe to call often. */
export function resyncCustomReminders(userId: string): Promise<void> {
  const run = chain.then(() => doSync(userId), () => doSync(userId));
  chain = run.catch(() => undefined);
  return run;
}

async function doSync(userId: string): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const { ctx, times } = await loadMealCtx(db, userId, now);
  const plan = planCustom(await listReminders(db, userId), now, ctx);
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(CUSTOM_PREFIX));
  await Promise.all(existing.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  for (const p of plan) {
    // A meal-linked reminder says which meal it follows, and that it moved when a logged meal moved it.
    const body = p.kind === 'date' && p.reason ? i18n.t('reminders.meal.notify', { title: p.title, when: mealWhen(i18n.t, p.reason) }) : p.title;
    const content = { title: i18n.t('app.name'), body, data: { kind: 'custom' } };
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content,
      trigger: p.kind === 'daily'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: p.hour, minute: p.minute, channelId: CHANNEL_ID }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL_ID },
    });
  }
  const planned: Record<string, string> = {};
  for (const p of plan) if (p.kind === 'date' && p.reason) planned[p.id.slice(CUSTOM_PREFIX.length)] = p.at.toISOString();
  await saveMealTimes(db, userId, times, planned, now);
  mirrorBuzzes(CUSTOM_PREFIX, plan.map((p) => (p.kind === 'daily' ? { id: p.id, at: nextDaily(p.hour, p.minute, now), daily: true } : { id: p.id, at: p.at })), await getAlarmStyle(db, userId), now);
}
