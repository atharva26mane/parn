import * as Notifications from 'expo-notifications';
import { channelAt, isQuietAt } from './quiet';
import i18n from '../i18n';
import { getDb } from '../db';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { logWater } from '../lib/waterActions';
import { handleDone, handleSnooze, ACTION_DONE, ACTION_SNOOZE, type ActionDeps, type ReminderData } from './actions';
import { loadBottle } from '../water/bottleStore';
import { mirrorBuzzes } from './alarm';
import { getAlertStyle, getAlertStyles } from './alerts';
import { callsAvailable, cancelCall, cancelCallPrefix, scheduleCall, scheduledCalls } from './call';
import { callWaterApi } from './callApi';
import { callLook, callSpec, type CallLook } from './callSpec';
import { ACTION_TODO_DONE, ACTION_TODO_SNOOZE, handleTodoDone, handleTodoSnooze, isTodoAlert, todoScheduler } from './todoAlerts';
import { BOTTLE_PREFIX, bottleQuietUntil, planBottleReminders } from './bottle';
import { ACTION_BOTTLE_DONE, ACTION_BOTTLE_SNOOZE, BOTTLE_CATEGORY, BOTTLE_SNOOZE_PREFIX, handleBottleDone, handleBottleSnooze, isBottleStep, type BottleActionDeps, type BottleStepData } from './bottleActions';
import { CHANNEL_ID, TEST_ID, expoApi } from './expoApi';
import { getAlarmStyle, getRemindersEnabled } from './prefs';
import { REMINDER_PREFIX, planReminders } from './planner';
import { guardWaterAndBottle, lastWaterAt } from './waterGuards';
import { cancelAllWaterReminders, reconcile, type Content, type NotificationsApi } from './scheduler';
import { setupChannelAndActions } from './setup';
import { appLanguage } from './lang';

export { appLanguage };

/** Notification text follows the app language, not the phone language. */
export function contentFor(lang: string, ml: number): Content {
  const t = i18n.getFixedT(lang);
  return { title: t('app.name'), body: t('reminders.notification.body', { ml }) };
}

export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks Android once for notifications. After a "no", Android stops asking and this returns false at once. */
export async function askNotifications(): Promise<boolean> {
  return (await Notifications.requestPermissionsAsync()).granted;
}

// One resync at a time, so two triggers close together can never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the scheduled reminders match the plan right now. Safe to call as often as needed. */
export function resyncReminders(userId: string, now: Date = new Date()): Promise<void> {
  const run = chain.then(() => doResync(userId, now), () => doResync(userId, now));
  chain = run.catch(() => undefined);
  return run;
}

async function doResync(userId: string, now: Date): Promise<void> {
  const db = await getDb();
  const enabled = await getRemindersEnabled(db, userId);
  if (!enabled || !(await notificationsAllowed())) {
    await cancelEverything();
    return;
  }
  const lang = await appLanguage(userId);
  await setupChannelAndActions(i18n.getFixedT(lang));
  const { settings, logs, extras } = await loadPlanInputs(db, userId, dayKey(now));
  const bottle = await loadBottle(db, userId, now.getTime());
  const quietUntil = bottleQuietUntil(bottle.open, bottle.loggedMl);
  const planned = planReminders({ now, settings, logs, extras, enabled, quietUntil });
  const { keepSnoozes } = planned;
  // Water and bottle alerts pass the last rules together: none at night, none within 20 minutes of a drink, 15 minutes apart.
  const kept = guardWaterAndBottle(planned.reminders, planBottleReminders(bottle.open, now.getTime(), bottle.loggedMl), { wake: settings.wake, sleep: settings.sleep, lastWaterAt: lastWaterAt(logs, now), now });
  const reminders = kept.water;
  // Each kind goes out the way Settings → Alerts says: call-like (native, full screen) or a normal notification.
  const styles = await getAlertStyles(db, userId);
  const look = callsAvailable() ? await callLook(db, userId, lang) : null;
  const waterLook = look && styles.water === 'call' ? look : null;
  const bottleLook = look && styles.bottle === 'call' ? look : null;
  // Switching style: clear the other way's water alerts first, so a sip never comes twice.
  if (waterLook) await cancelAllWaterReminders(expoApi);
  else cancelCallPrefix(REMINDER_PREFIX);
  await reconcile(waterLook ? callWaterApi(waterLook) : expoApi, reminders, { userId, lang, keepSnoozes, content: (ml) => contentFor(lang, ml) });
  const bottles = await syncBottleReminders(userId, lang, now, bottleLook, kept.bottleIds);
  const alarm = await getAlarmStyle(db, userId);
  // "Vibrate on silent" is for normal notifications only: a call-like alert vibrates on silent by itself.
  const water = (await expoApi.listScheduled()).map((n) => ({ id: n.id, at: new Date(n.at) }));
  // Quiet for today: no "vibrate on silent" buzz before 4 AM.
  mirrorBuzzes(REMINDER_PREFIX, water.filter((w) => !isQuietAt(w.at)), alarm, now);
  mirrorBuzzes(BOTTLE_PREFIX, bottleLook ? [] : bottles.filter((b) => !isQuietAt(b.at)), alarm, now);
}

/** Water alerts as the user set them: call-like (with the look) or normal. */
export async function waterApiFor(db: Parameters<typeof getAlertStyle>[0], userId: string, lang: string): Promise<NotificationsApi> {
  if (!callsAvailable() || (await getAlertStyle(db, userId, 'water')) !== 'call') return expoApi;
  return callWaterApi(await callLook(db, userId, lang));
}

/** Bottle steps as the user set them. */
export async function bottleSchedulerFor(db: Parameters<typeof getAlertStyle>[0], userId: string, lang: string): Promise<BottleScheduler> {
  if (!callsAvailable() || (await getAlertStyle(db, userId, 'bottle')) !== 'call') return scheduleBottle;
  return bottleScheduler(await callLook(db, userId, lang));
}

async function cancelBottleReminders(withSnoozes = false): Promise<void> {
  const ids = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(BOTTLE_PREFIX) || (withSnoozes && id.startsWith(BOTTLE_SNOOZE_PREFIX)));
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  cancelCallPrefix(BOTTLE_PREFIX);
  if (withSnoozes) cancelCallPrefix(BOTTLE_SNOOZE_PREFIX);
}

function bottleBody(d: BottleStepData): string {
  return i18n.getFixedT(d.lang)(d.last ? 'reminders.bottle.last' : 'reminders.bottle.mark', { ml: d.ml, mark: d.mark });
}

/** The notification for one bottle step: "Drink to mark 3 (250 ml)", with Drank it and Snooze 10 min. */
function bottleContent(d: BottleStepData): Notifications.NotificationContentInput {
  const t = i18n.getFixedT(d.lang);
  return { title: t('reminders.bottle.title'), body: bottleBody(d), data: d, categoryIdentifier: BOTTLE_CATEGORY };
}

export type BottleScheduler = (id: string, at: Date, d: BottleStepData) => Promise<void>;

async function scheduleBottle(id: string, at: Date, d: BottleStepData): Promise<void> {
  await Notifications.scheduleNotificationAsync({ identifier: id, content: bottleContent(d), trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, CHANNEL_ID) } });
}

/** A bottle step as a call-like alert, with the same words and buttons. */
function bottleScheduler(look: CallLook | null): BottleScheduler {
  if (!look) return scheduleBottle;
  return async (id, at, d) => {
    const t = i18n.getFixedT(d.lang);
    scheduleCall(id, at, false, callSpec(look, { title: t('reminders.bottle.title'), body: bottleBody(d), done: t('reminders.actions.drankIt'), snooze: t('reminders.actions.snoozeBottle') }, d));
  };
}

/**
 * Bottle step reminders: one for each step still ahead while a bottle is open, rebuilt each time the plan moves.
 * A snoozed step stays unless its bottle is closed. Returns what was scheduled.
 */
async function syncBottleReminders(userId: string, lang: string, now: Date, look: CallLook | null = null, keep?: Set<string>): Promise<{ id: string; at: Date }[]> {
  await cancelBottleReminders();
  const { open, loggedMl } = await loadBottle(await getDb(), userId, now.getTime());
  const otherBottle = (id: string) => !open || !id.startsWith(`${BOTTLE_SNOOZE_PREFIX}${open.start}:`);
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(BOTTLE_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => otherBottle(n.identifier)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  scheduledCalls(BOTTLE_SNOOZE_PREFIX).filter((c) => otherBottle(c.id)).forEach((c) => cancelCall(c.id));
  const plan = planBottleReminders(open, now.getTime(), loggedMl).filter((r) => !keep || keep.has(r.id));
  if (!open) return [];
  const schedule = bottleScheduler(look);
  for (const r of plan) await schedule(r.id, r.at, { kind: 'bottle', userId, start: open.start, step: r.mark - 1, mark: r.mark, ml: r.ml, last: r.last, lang });
  return plan;
}

async function cancelEverything(): Promise<void> {
  await cancelAllWaterReminders(expoApi);
  cancelCallPrefix(REMINDER_PREFIX);
  await cancelBottleReminders(true);
  mirrorBuzzes(REMINDER_PREFIX, [], false);
  mirrorBuzzes(BOTTLE_PREFIX, [], false);
}

/** Called when the switch is turned off: every water and bottle reminder goes, including snoozed ones. */
export async function cancelWaterReminders(): Promise<void> {
  chain = chain.then(() => cancelEverything()).catch(() => undefined);
  await chain;
}

/** "Send test reminder": a notification in about 5 seconds, in the app language. */
export async function sendTestReminder(userId: string): Promise<void> {
  const lang = await appLanguage(userId);
  await setupChannelAndActions(i18n.getFixedT(lang));
  const t = i18n.getFixedT(lang);
  const db = await getDb();
  // The test follows Settings → Alerts → Reminders, so a call-like test shows the full-screen alert: lock the phone and wait.
  if (callsAvailable() && (await getAlertStyle(db, userId, 'reminder')) === 'call') {
    scheduleCall(TEST_ID, new Date(Date.now() + 5000), false, callSpec(await callLook(db, userId, lang), { title: t('app.name'), body: t('reminders.test.body'), done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10') }, { kind: 'test' }));
    return;
  }
  await Notifications.scheduleNotificationAsync({
    identifier: TEST_ID,
    content: { title: t('app.name'), body: t('reminders.test.body') },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL_ID },
  });
  // With "Vibrate on silent" on, the test shows that too: put the phone on silent and wait.
  mirrorBuzzes(TEST_ID, [{ id: TEST_ID, at: new Date(Date.now() + 5000) }], await getAlarmStyle(db, userId));
}

export function deps(db: ActionDeps['db'], api: NotificationsApi = expoApi): ActionDeps {
  return { db, api, logWater, resync: (userId) => resyncReminders(userId), dismiss: (id) => Notifications.dismissNotificationAsync(id), content: contentFor, now: () => new Date() };
}

export function bottleDeps(db: BottleActionDeps['db'], schedule: BottleScheduler = scheduleBottle): BottleActionDeps {
  return {
    db,
    logWater,
    loadOpen: async (userId) => (await loadBottle(db, userId, Date.now())).open,
    schedule,
    resync: (userId) => resyncReminders(userId),
    dismiss: (id) => Notifications.dismissNotificationAsync(id),
    now: () => new Date(),
  };
}

/** Runs a notification button. Used by the background task and by the app when it is open. */
export async function handleReminderResponse(response: Notifications.NotificationResponse): Promise<void> {
  const raw = response.notification.request.content.data;
  const id = response.notification.request.identifier;
  if (isBottleStep(raw)) {
    const db = await getDb();
    if (response.actionIdentifier === ACTION_BOTTLE_DONE) await handleBottleDone(raw, id, bottleDeps(db));
    else if (response.actionIdentifier === ACTION_BOTTLE_SNOOZE) await handleBottleSnooze(raw, id, bottleDeps(db, await bottleSchedulerFor(db, raw.userId, raw.lang)));
    return;
  }
  if (isTodoAlert(raw)) {
    const db = await getDb();
    const tdeps = { db, schedule: await todoScheduler(db, raw.userId, raw.lang), dismiss: (n: string) => Notifications.dismissNotificationAsync(n), now: () => new Date() };
    if (response.actionIdentifier === ACTION_TODO_DONE) await handleTodoDone(raw, id, tdeps);
    else if (response.actionIdentifier === ACTION_TODO_SNOOZE) await handleTodoSnooze(raw, id, tdeps);
    return;
  }
  const data = raw as Partial<ReminderData> | undefined;
  if (!data?.slot || !data.userId || typeof data.ml !== 'number') return;
  const full = data as ReminderData;
  const db = await getDb();
  if (response.actionIdentifier === ACTION_DONE) await handleDone(full, id, deps(db));
  else if (response.actionIdentifier === ACTION_SNOOZE) await handleSnooze(full, id, deps(db, await waterApiFor(db, full.userId, full.lang)));
}
