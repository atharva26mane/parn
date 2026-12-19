import * as Notifications from 'expo-notifications';
import { channelAt, isQuietAt, quietDailyTimes } from './quiet';
import { getDb, listReminders } from '../db';
import i18n from '../i18n';
import { mirrorBuzzes, nextDaily } from './alarm';
import { getAlertStyle, reminderStyle } from './alerts';
import { callsAvailable, cancelCallPrefix, scheduleCall } from './call';
import { callLook, callSpec, type CallLook } from './callSpec';
import { getAlarmStyle } from './prefs';
import { CHANNEL_ID } from './expoApi';
import { CUSTOM_PREFIX, planCustom, type CustomPlan } from './custom';
import { appLanguage } from './lang';
import { loadMealCtx, saveMealTimes } from './mealCtx';
import { mealWhen } from '../add/describe';
import { listMeds, takenDoses } from '../db/track';
import { dayKey } from '../lib/day';
import { doseText } from '../dln/track/meds';
import { clock } from '../track/text';
import { nextDayKey, planMedAlerts } from './medAlerts';

/** What a call-like custom reminder carries, so Snooze can bring it back. */
export type CustomAlertData = { kind: 'custom'; userId: string; id: string; title: string; lang: string };

export const isCustomAlert = (x: unknown): x is CustomAlertData => {
  const d = x as Partial<CustomAlertData> | null;
  return !!d && d.kind === 'custom' && typeof d.userId === 'string' && typeof d.id === 'string';
};

// One run at a time, so quick saves never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the phone's scheduled custom reminders match the saved list. Safe to call often. */
export function resyncCustomReminders(userId: string): Promise<void> {
  const run = chain.then(() => doSync(userId), () => doSync(userId));
  chain = run.catch(() => undefined);
  return run;
}

const nextAt = (p: CustomPlan, now: Date) => (p.kind === 'daily' ? nextDaily(p.hour, p.minute, now) : p.at);

/** A custom reminder as a call-like alert: its own words, Done and Snooze 10 min. */
export function scheduleCustomCall(look: CallLook, id: string, at: Date, daily: boolean, d: CustomAlertData): void {
  const t = i18n.getFixedT(d.lang);
  scheduleCall(id, at, daily, callSpec(look, { title: t('app.name'), body: d.title, done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10') }, d));
}

async function doSync(userId: string): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const { ctx, times } = await loadMealCtx(db, userId, now);
  const today = dayKey(now);
  const tomorrow = nextDayKey(today);
  const taken = { [today]: await takenDoses(db, userId, today), [tomorrow]: await takenDoses(db, userId, tomorrow) };
  // Medicine doses ring with the person's own reminders, as in Daily Log Next.
  const doses = planMedAlerts(await listMeds(db, userId), taken, today, now, (m, time, low) =>
    i18n.t(low ? 'track.meds.alertLow' : 'track.meds.alert', { what: doseText(m), time: clock(time), count: m.stock ?? 0 }));
  const plan = [...planCustom(await listReminders(db, userId), now, ctx), ...doses];
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(CUSTOM_PREFIX));
  await Promise.all(existing.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  cancelCallPrefix(CUSTOM_PREFIX);
  const global = await getAlertStyle(db, userId, 'reminder');
  const lang = await appLanguage(userId);
  const look = callsAvailable() ? await callLook(db, userId, lang) : null;
  const normal: CustomPlan[] = [];
  for (const p of plan) {
    // A meal-linked reminder says which meal it follows, and that it moved when a logged meal moved it.
    const body = p.kind === 'date' && p.reason ? i18n.t('reminders.meal.notify', { title: p.title, when: mealWhen(i18n.t, p.reason) }) : p.title;
    // Each reminder goes out its own way; one without a choice follows Settings → Alerts → Reminders.
    if (look && reminderStyle(p.style, global) === 'call') {
      scheduleCustomCall(look, p.id, nextAt(p, now), p.kind === 'daily', { kind: 'custom', userId, id: p.id, title: body, lang });
      continue;
    }
    normal.push(p);
    const content = { title: i18n.t('app.name'), body, data: { kind: 'custom' } };
    // Quiet for today: a daily reminder due before 4 AM goes out silent today, then by date on the next days.
    const quietDays = p.kind === 'daily' ? quietDailyTimes(p.id, p.hour, p.minute, now, CHANNEL_ID) : [];
    if (quietDays.length) {
      for (const q of quietDays) {
        await Notifications.scheduleNotificationAsync({ identifier: q.id, content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: q.at, channelId: q.channel } });
      }
      continue;
    }
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content,
      trigger: p.kind === 'daily'
        ? { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: p.hour, minute: p.minute, channelId: CHANNEL_ID }
        : { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: channelAt(p.at, CHANNEL_ID) },
    });
  }
  const planned: Record<string, string> = {};
  for (const p of plan) if (p.kind === 'date' && p.reason) planned[p.id.slice(CUSTOM_PREFIX.length)] = p.at.toISOString();
  await saveMealTimes(db, userId, times, planned, now);
  // Quiet for today: no buzz before 4 AM; a quiet daily reminder buzzes by date on the next days instead.
  const buzzes = normal.flatMap((p) => {
    const q = p.kind === 'daily' ? quietDailyTimes(p.id, p.hour, p.minute, now, CHANNEL_ID) : [];
    return q.length ? q.map((x) => ({ id: x.id, at: x.at })) : [{ id: p.id, at: nextAt(p, now), daily: p.kind === 'daily' }];
  });
  mirrorBuzzes(CUSTOM_PREFIX, buzzes.filter((b) => !isQuietAt(b.at)), await getAlarmStyle(db, userId), now);
}
