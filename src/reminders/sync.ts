import * as Notifications from 'expo-notifications';
import i18n from '../i18n';
import { getDb, getSetting } from '../db';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { logWater } from '../lib/waterActions';
import { handleDone, handleSnooze, ACTION_DONE, ACTION_SNOOZE, type ActionDeps, type ReminderData } from './actions';
import { loadBottle } from '../water/bottleStore';
import { mirrorBuzzes } from './alarm';
import { BOTTLE_PREFIX, bottleQuietUntil, planBottleReminders } from './bottle';
import { CHANNEL_ID, TEST_ID, expoApi } from './expoApi';
import { getAlarmStyle, getRemindersEnabled } from './prefs';
import { REMINDER_PREFIX, planReminders } from './planner';
import { cancelAllWaterReminders, reconcile, type Content } from './scheduler';
import { setupChannelAndActions } from './setup';

const LANGS = ['en', 'hi', 'mr'];

async function appLanguage(userId: string): Promise<string> {
  const db = await getDb();
  const lang = await getSetting(db, `language:${userId}`);
  return lang && LANGS.includes(lang) ? lang : (i18n.language && LANGS.includes(i18n.language) ? i18n.language : 'en');
}

/** Notification text follows the app language, not the phone language. */
export function contentFor(lang: string, ml: number): Content {
  const t = i18n.getFixedT(lang);
  return { title: t('app.name'), body: t('reminders.notification.body', { ml }) };
}

export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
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
  const { reminders, keepSnoozes } = planReminders({ now, settings, logs, extras, enabled, quietUntil });
  await reconcile(expoApi, reminders, { userId, lang, keepSnoozes, content: (ml) => contentFor(lang, ml) });
  const bottles = await syncBottleReminders(userId, lang, now);
  const alarm = await getAlarmStyle(db, userId);
  const water = (await expoApi.listScheduled()).map((n) => ({ id: n.id, at: new Date(n.at) }));
  mirrorBuzzes(REMINDER_PREFIX, water, alarm, now);
  mirrorBuzzes(BOTTLE_PREFIX, bottles, alarm, now);
}

async function cancelBottleReminders(): Promise<void> {
  const ids = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(BOTTLE_PREFIX));
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

/** Bottle step reminders: one for each step still ahead while a bottle is open. Returns what was scheduled. */
async function syncBottleReminders(userId: string, lang: string, now: Date): Promise<{ id: string; at: Date }[]> {
  await cancelBottleReminders();
  const { open, loggedMl } = await loadBottle(await getDb(), userId, now.getTime());
  const plan = planBottleReminders(open, now.getTime(), loggedMl);
  const t = i18n.getFixedT(lang);
  for (const r of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: t('reminders.bottle.title'), body: t(r.last ? 'reminders.bottle.last' : 'reminders.bottle.mark', { ml: r.ml, mark: r.mark }), data: { kind: 'bottle' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL_ID },
    });
  }
  return plan;
}

async function cancelEverything(): Promise<void> {
  await cancelAllWaterReminders(expoApi);
  await cancelBottleReminders();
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
  await Notifications.scheduleNotificationAsync({
    identifier: TEST_ID,
    content: { title: t('app.name'), body: t('reminders.test.body') },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL_ID },
  });
  // With "Vibrate on silent" on, the test shows that too: put the phone on silent and wait.
  mirrorBuzzes(TEST_ID, [{ id: TEST_ID, at: new Date(Date.now() + 5000) }], await getAlarmStyle(await getDb(), userId));
}

function deps(db: ActionDeps['db']): ActionDeps {
  return { db, api: expoApi, logWater, resync: (userId) => resyncReminders(userId), dismiss: (id) => Notifications.dismissNotificationAsync(id), content: contentFor, now: () => new Date() };
}

/** Runs a notification button. Used by the background task and by the app when it is open. */
export async function handleReminderResponse(response: Notifications.NotificationResponse): Promise<void> {
  const data = response.notification.request.content.data as Partial<ReminderData> | undefined;
  if (!data?.slot || !data.userId || typeof data.ml !== 'number') return;
  const full = data as ReminderData;
  const db = await getDb();
  const id = response.notification.request.identifier;
  if (response.actionIdentifier === ACTION_DONE) await handleDone(full, id, deps(db));
  else if (response.actionIdentifier === ACTION_SNOOZE) await handleSnooze(full, id, deps(db));
}
