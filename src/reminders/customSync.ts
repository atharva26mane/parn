import * as Notifications from 'expo-notifications';
import { isQuietAt, quietDailyTimes } from './quiet';
import { getDb, listReminders } from '../db';
import i18n from '../i18n';
import { mirrorBuzzes, nextDaily } from './alarm';
import { getAlertStyle, reminderStyle, styleAt } from './alerts';
import { callsAvailable, cancelCall, cancelCallPrefix, scheduleCall, scheduledCalls } from './call';
import { callLook, callSpec, type CallLook } from './callSpec';
import { getAlarmStyle } from './prefs';
import { REMINDERS_CHANNEL_ID } from './expoApi';
import { CUSTOM_PREFIX, CUSTOM_SNOOZE_PREFIX, customSrc, planCustom, type CustomPlan } from './custom';
import { customContent, scheduleCustomNormal, type CustomAlertData } from './customActions';
import { appLanguage } from './lang';
import { loadMealCtx, saveMealTimes } from './mealCtx';
import { listMeds, takenDoses } from '../db/track';
import { dayKey } from '../lib/day';
import { clock } from '../track/text';
import { medSrc, nextDayKey, planMedAlerts } from './medAlerts';
import { doseWords, mealLine } from './words';

export { isCustomAlert, type CustomAlertData } from './customActions';

// One run at a time, so quick saves never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the phone's scheduled custom reminders match the saved list. Safe to call often. */
export function resyncCustomReminders(userId: string): Promise<void> {
  const run = chain.then(() => doSync(userId), () => doSync(userId));
  chain = run.catch(() => undefined);
  return run;
}

const nextAt = (p: CustomPlan, now: Date) => (p.kind === 'daily' ? nextDaily(p.hour, p.minute, now) : p.at);

/** A custom reminder as a call-like alert: its own title and words, Done and Snooze 10 min. */
export function scheduleCustomCall(look: CallLook, id: string, at: Date, daily: boolean, d: CustomAlertData): void {
  const t = i18n.getFixedT(d.lang);
  scheduleCall(id, at, daily, callSpec(look, { title: d.head ?? t('app.name'), body: d.title, done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10'), kicker: t('glue.kicker.reminder') }, d));
}

/**
 * The words of one alert, as Daily Log Next: title the reminder's label (or the medicine's name); body "Your reminder
 * for 9:00 AM", the meal reason ("Before lunch · moved to 13:52") for a meal-linked one, or the dose line.
 */
export function customWords(p: CustomPlan, lang: string): { head: string; body: string } {
  const t = i18n.getFixedT(lang);
  if (p.head !== undefined && p.body !== undefined) return { head: p.head, body: p.body };
  if (p.kind === 'date' && p.reason) return { head: p.title, body: mealLine(t, p.reason, p.reason) };
  return { head: p.title, body: t('reminders.own.body', { time: p.time ? clock(p.time) : '' }) };
}

/** Snoozes of reminders or medicines that went, were switched off or changed since (Daily Log Next drops them too). */
function staleSnooze(d: unknown, srcs: Map<string, Set<string>>): boolean {
  const x = d as Partial<CustomAlertData> | null;
  if (!x?.rid || !x.src) return false;
  return !srcs.get(x.rid)?.has(x.src);
}

async function doSync(userId: string): Promise<void> {
  const db = await getDb();
  const now = new Date();
  const lang = await appLanguage(userId);
  const t = i18n.getFixedT(lang);
  const { ctx, times } = await loadMealCtx(db, userId, now);
  const today = dayKey(now);
  const tomorrow = nextDayKey(today);
  const taken = { [today]: await takenDoses(db, userId, today), [tomorrow]: await takenDoses(db, userId, tomorrow) };
  const meds = await listMeds(db, userId);
  // Medicine doses ring with the person's own reminders, as in Daily Log Next.
  const doses = planMedAlerts(meds, taken, today, now, (m, time, low) => doseWords(t, m, clock(time), low));
  const rows = await listReminders(db, userId);
  const plan = [...planCustom(rows, now, ctx), ...doses];
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(CUSTOM_PREFIX));
  await Promise.all(existing.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  cancelCallPrefix(CUSTOM_PREFIX);
  // A snooze of a reminder or medicine that was deleted, switched off or changed goes too.
  const srcs = new Map<string, Set<string>>();
  const addSrc = (rid: string, src: string) => srcs.set(rid, (srcs.get(rid) ?? new Set()).add(src));
  for (const r of rows) if (!r.deleted_at) addSrc(r.id, customSrc(r));
  for (const m of meds) for (const time of m.times) addSrc(`m${m.id}`, medSrc(m, time));
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(CUSTOM_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => staleSnooze(n.content?.data, srcs)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  scheduledCalls(CUSTOM_SNOOZE_PREFIX).filter((c) => staleSnooze(c.data, srcs)).forEach((c) => cancelCall(c.id));
  // Also reads Quiet for today: an alert inside it goes out normal and silent.
  const global = await getAlertStyle(db, userId, 'reminder');
  const look = callsAvailable() ? await callLook(db, userId, lang) : null;
  const normal: CustomPlan[] = [];
  for (const p of plan) {
    const w = customWords(p, lang);
    const data: CustomAlertData = { kind: 'custom', userId, id: p.id, title: w.body, head: w.head, lang, go: p.go ?? 'reminders' };
    if (p.rid) data.rid = p.rid;
    if (p.src) data.src = p.src;
    const first = nextAt(p, now);
    // Each reminder goes out its own way; one without a choice follows Settings → Alerts → Reminders.
    const style = look ? reminderStyle(p.style, global) : 'normal';
    if (look && styleAt(style, first, 'reminder') === 'call') {
      scheduleCustomCall(look, p.id, first, p.kind === 'daily', data);
      continue;
    }
    // Quiet for today: a daily reminder due before 4 AM goes out silent today, then by date on the next days
    // (call-like ones go back to a daily call-like alert from tomorrow).
    const quietDays = p.kind === 'daily' ? quietDailyTimes(p.id, p.hour, p.minute, now, REMINDERS_CHANNEL_ID, 'reminder') : [];
    if (quietDays.length && look && style === 'call') {
      await scheduleCustomNormal(p.id, quietDays[0].at, data);
      scheduleCustomCall(look, p.id, quietDays[1].at, true, data);
      continue;
    }
    normal.push(p);
    if (quietDays.length) {
      for (const q of quietDays) {
        await Notifications.scheduleNotificationAsync({ identifier: q.id, content: customContent(data), trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: q.at, channelId: q.channel } });
      }
      continue;
    }
    if (p.kind === 'daily') {
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: customContent(data),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: p.hour, minute: p.minute, channelId: REMINDERS_CHANNEL_ID },
      });
    } else {
      await scheduleCustomNormal(p.id, p.at, data);
    }
  }
  const planned: Record<string, string> = {};
  for (const p of plan) if (p.kind === 'date' && p.reason) planned[p.id.slice(CUSTOM_PREFIX.length)] = p.at.toISOString();
  await saveMealTimes(db, userId, times, planned, now);
  // Quiet for today: no buzz before 4 AM; a quiet daily reminder buzzes by date on the next days instead.
  const buzzes = normal.flatMap((p) => {
    const q = p.kind === 'daily' ? quietDailyTimes(p.id, p.hour, p.minute, now, REMINDERS_CHANNEL_ID, 'reminder') : [];
    return q.length ? q.map((x) => ({ id: x.id, at: x.at })) : [{ id: p.id, at: nextAt(p, now), daily: p.kind === 'daily' }];
  });
  mirrorBuzzes(CUSTOM_PREFIX, buzzes.filter((b) => !isQuietAt(b.at, 'reminder')), await getAlarmStyle(db, userId), now);
}
