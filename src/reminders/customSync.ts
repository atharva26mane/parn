import * as Notifications from 'expo-notifications';
import { getDb, listReminders } from '../db';
import i18n from '../i18n';
import { mirrorBuzzes, nextDaily } from './alarm';
import { getAlarmStyle } from './prefs';
import { CHANNEL_ID } from './expoApi';
import { CUSTOM_PREFIX, planCustom } from './custom';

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
  const plan = planCustom(await listReminders(db, userId), now);
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(CUSTOM_PREFIX));
  await Promise.all(existing.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  for (const p of plan) {
    const content = { title: i18n.t('app.name'), body: p.title, data: { kind: 'custom' } };
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content,
      trigger: p.kind === 'daily'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: p.hour, minute: p.minute, channelId: CHANNEL_ID }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: CHANNEL_ID },
    });
  }
  mirrorBuzzes(CUSTOM_PREFIX, plan.map((p) => (p.kind === 'daily' ? { id: p.id, at: nextDaily(p.hour, p.minute, now), daily: true } : { id: p.id, at: p.at })), await getAlarmStyle(db, userId), now);
}
