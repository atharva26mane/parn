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
import { ACTION_BOTTLE_DONE, ACTION_BOTTLE_SNOOZE, BOTTLE_CATEGORY, BOTTLE_SNOOZE_PREFIX, handleBottleDone, handleBottleSnooze, isBottleStep, type BottleActionDeps, type BottleStepData } from './bottleActions';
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

async function cancelBottleReminders(withSnoozes = false): Promise<void> {
  const ids = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(BOTTLE_PREFIX) || (withSnoozes && id.startsWith(BOTTLE_SNOOZE_PREFIX)));
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
}

/** The notification for one bottle step: "Drink to mark 3 (250 ml)", with Drank it and Snooze 10 min. */
function bottleContent(d: BottleStepData): Notifications.NotificationContentInput {
  const t = i18n.getFixedT(d.lang);
  return { title: t('reminders.bottle.title'), body: t(d.last ? 'reminders.bottle.last' : 'reminders.bottle.mark', { ml: d.ml, mark: d.mark }), data: d, categoryIdentifier: BOTTLE_CATEGORY };
}

async function scheduleBottle(id: string, at: Date, d: BottleStepData): Promise<void> {
  await Notifications.scheduleNotificationAsync({ identifier: id, content: bottleContent(d), trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL_ID } });
}

/**
 * Bottle step reminders: one for each step still ahead while a bottle is open, rebuilt each time the plan moves.
 * A snoozed step stays unless its bottle is closed. Returns what was scheduled.
 */
async function syncBottleReminders(userId: string, lang: string, now: Date): Promise<{ id: string; at: Date }[]> {
  await cancelBottleReminders();
  const { open, loggedMl } = await loadBottle(await getDb(), userId, now.getTime());
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(BOTTLE_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => !open || !n.identifier.startsWith(`${BOTTLE_SNOOZE_PREFIX}${open.start}:`)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const plan = planBottleReminders(open, now.getTime(), loggedMl);
  if (!open) return [];
  for (const r of plan) await scheduleBottle(r.id, r.at, { kind: 'bottle', userId, start: open.start, step: r.mark - 1, mark: r.mark, ml: r.ml, last: r.last, lang });
  return plan;
}

async function cancelEverything(): Promise<void> {
  await cancelAllWaterReminders(expoApi);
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
function bottleDeps(db: BottleActionDeps['db']): BottleActionDeps {
  return {
    db,
    logWater,
    loadOpen: async (userId) => (await loadBottle(db, userId, Date.now())).open,
    schedule: scheduleBottle,
    resync: (userId) => resyncReminders(userId),
    dismiss: (id) => Notifications.dismissNotificationAsync(id),
    now: () => new Date(),
  };
}

export async function handleReminderResponse(response: Notifications.NotificationResponse): Promise<void> {
  const raw = response.notification.request.content.data;
  if (isBottleStep(raw)) {
    const db = await getDb();
    const id = response.notification.request.identifier;
    if (response.actionIdentifier === ACTION_BOTTLE_DONE) await handleBottleDone(raw, id, bottleDeps(db));
    else if (response.actionIdentifier === ACTION_BOTTLE_SNOOZE) await handleBottleSnooze(raw, id, bottleDeps(db));
    return;
  }
  const data = raw as Partial<ReminderData> | undefined;
  if (!data?.slot || !data.userId || typeof data.ml !== 'number') return;
  const full = data as ReminderData;
  const db = await getDb();
  const id = response.notification.request.identifier;
  if (response.actionIdentifier === ACTION_DONE) await handleDone(full, id, deps(db));
  else if (response.actionIdentifier === ACTION_SNOOZE) await handleSnooze(full, id, deps(db));
}
