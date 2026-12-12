import * as Notifications from 'expo-notifications';
import i18n from '../i18n';
import { getDb, getSetting } from '../db';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { logWater } from '../lib/waterActions';
import { handleDone, handleSnooze, ACTION_DONE, ACTION_SNOOZE, type ActionDeps, type ReminderData } from './actions';
import { CHANNEL_ID, TEST_ID, expoApi } from './expoApi';
import { getRemindersEnabled } from './prefs';
import { planReminders } from './planner';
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
    await cancelAllWaterReminders(expoApi);
    return;
  }
  const lang = await appLanguage(userId);
  await setupChannelAndActions(i18n.getFixedT(lang));
  const { settings, logs, extras } = await loadPlanInputs(db, userId, dayKey(now));
  const { reminders, keepSnoozes } = planReminders({ now, settings, logs, extras, enabled });
  await reconcile(expoApi, reminders, { userId, lang, keepSnoozes, content: (ml) => contentFor(lang, ml) });
}

/** Called when the switch is turned off: every water reminder goes, including snoozed ones. */
export async function cancelWaterReminders(): Promise<void> {
  chain = chain.then(() => cancelAllWaterReminders(expoApi)).catch(() => undefined);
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
