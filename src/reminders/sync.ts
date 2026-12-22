import * as Notifications from 'expo-notifications';
import type { TFunction } from 'i18next';
import { channelAt, isQuietAt, loadQuiet } from './quiet';
import i18n from '../i18n';
import { cupCode } from '../water/dayBar';
import { urineWhy } from '../water/words';
import { refreshWidget } from '../widget/refresh';
import { getDb } from '../db';
import { dayKey } from '../lib/day';
import { loadPlanInputs } from '../lib/planData';
import { logWater } from '../lib/waterActions';
import { handleDone, handleSnooze, ACTION_DONE, ACTION_SNOOZE, type ActionDeps, type ReminderData } from './actions';
import { loadBottle } from '../water/bottleStore';
import { mirrorBuzzes } from './alarm';
import { getAlertStyle, getAlertStyles, styleAt } from './alerts';
import { callsAvailable, cancelCall, cancelCallPrefix, scheduleCall, scheduledCalls } from './call';
import { callWaterApi } from './callApi';
import { callLook, callSpec, type CallLook } from './callSpec';
import { ACTION_TODO_DONE, ACTION_TODO_SNOOZE, handleTodoDone, handleTodoSnooze, isTodoAlert, todoScheduler } from './todoAlerts';
import { BOTTLE_NOTE_PREFIX, BOTTLE_PREFIX, bottleQuietUntil, planBottleNote, planBottleReminders } from './bottle';
import { ACTION_BOTTLE_DONE, ACTION_BOTTLE_SNOOZE, BOTTLE_CATEGORY, BOTTLE_SNOOZE_PREFIX, handleBottleDone, handleBottleSnooze, isBottleStep, type BottleActionDeps, type BottleStepData } from './bottleActions';
import { CHANNEL_ID, TEST_ID, expoApi } from './expoApi';
import { getAlarmStyle, getRemindersEnabled } from './prefs';
import { LATE_SNOOZE_MS, REMINDER_PREFIX, SNOOZE_MINUTES, planReminders, type Reminder, type ReminderNote } from './planner';
import { guardWaterAndBottle, lastWaterAt } from './waterGuards';
import { cancelAllWaterReminders, reconcile, type Content, type NotificationsApi, type ScheduledInfo } from './scheduler';
import { setupChannelAndActions } from './setup';
import { ACTION_CUSTOM_DONE, ACTION_CUSTOM_SNOOZE, customDeps, handleCustomDone, handleCustomSnooze, isCustomAlert } from './customActions';
import { appLanguage } from './lang';

export { appLanguage };

const cap = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** "Morning check-in: goal +10% (2,750 ml)." or "Moved sooner: darker urine at 2:10 pm". */
function noteText(t: TFunction, note: ReminderNote): string {
  if (note.kind === 'urine') return `${urineWhy(t, note.nudge)}.`;
  return t('reminders.water.checkin', { pct: `${note.pct > 0 ? '+' : ''}${note.pct}`, ml: note.goalMl });
}

/**
 * The words of a sip alert, as Daily Log Next: title "Water: 250 ml"; body "A glass." with " Meal hour: sips only." in a
 * meal slot and the plan's reason on today's first one. Follows the app language, not the phone language.
 */
export function contentFor(lang: string, ml: number, r?: Pick<Reminder, 'meal' | 'note'>): Content {
  const t = i18n.getFixedT(lang);
  const code = cupCode(ml);
  const parts = [code ? t('reminders.water.sip', { what: cap(t(`waterScreen.cup.${code}`)) }) : ''];
  if (r?.meal) parts.push(t('reminders.water.meal'));
  if (r?.note) parts.push(noteText(t, r.note));
  return { title: t('reminders.water.title', { ml }), body: parts.filter(Boolean).join(' ') };
}

export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks Android once for notifications. After a "no", Android stops asking and this returns false at once. */
export async function askNotifications(): Promise<boolean> {
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * On each app open, as Daily Log Next: ask for notifications while they are not allowed and Android still shows the
 * question. Once Android stops asking, the Reminders sheet's "blocked" card points to Android settings instead.
 * 'granted' only when this ask turned them on (then the alerts are set again).
 */
export async function askNotificationsOnOpen(): Promise<'already' | 'granted' | 'no'> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return 'already';
  if (cur.canAskAgain === false) return 'no';
  return (await askNotifications()) ? 'granted' : 'no';
}

// One resync at a time, so two triggers close together can never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the scheduled reminders match the plan right now. Safe to call as often as needed. */
export function resyncReminders(userId: string, now: Date = new Date()): Promise<void> {
  const run = chain.then(() => doResync(userId, now), () => doResync(userId, now));
  chain = run.catch(() => undefined);
  return run;
}

/** A snooze goes when you drank since its first alert, or when it is over an hour late (Daily Log Next ReminderCore). */
export function snoozeDropped(firstAt: number | undefined, at: number, lastWater: Date | null, now: Date): boolean {
  if (at < now.getTime() - LATE_SNOOZE_MS) return true;
  return !!firstAt && !!lastWater && lastWater.getTime() > firstAt;
}

async function doResync(userId: string, now: Date): Promise<void> {
  const db = await getDb();
  const enabled = await getRemindersEnabled(db, userId);
  if (!(await notificationsAllowed())) {
    await cancelEverything();
    return;
  }
  const lang = await appLanguage(userId);
  // The channels are made even with water reminders off: your own reminders and to-dos use them too.
  await setupChannelAndActions(i18n.getFixedT(lang));
  if (!enabled) {
    await cancelEverything();
    return;
  }
  const { settings, logs, extras } = await loadPlanInputs(db, userId, dayKey(now));
  const bottle = await loadBottle(db, userId, now.getTime());
  const quietUntil = bottleQuietUntil(bottle.open, bottle.loggedMl);
  const planned = planReminders({ now, settings, logs, extras, enabled, quietUntil });
  const { keepSnoozes } = planned;
  const lastWater = lastWaterAt(logs, now);
  // Water and bottle alerts pass the last rules together: none at night, none within 20 minutes of a drink, 15 minutes apart.
  const kept = guardWaterAndBottle(planned.reminders, planBottleReminders(bottle.open, now.getTime(), bottle.loggedMl), { wake: settings.wake, sleep: settings.sleep, lastWaterAt: lastWater, now });
  const reminders = kept.water;
  // Each kind goes out the way Settings → Alerts says: call-like (native, full screen) or a normal notification.
  // getAlertStyles also reads Quiet for today: a quiet alert (before 4 AM) goes out normal and silent.
  const styles = await getAlertStyles(db, userId);
  const look = callsAvailable() ? await callLook(db, userId, lang) : null;
  const waterLook = look && styles.water === 'call' ? look : null;
  const bottleLook = look && styles.bottle === 'call' ? look : null;
  const opts = { userId, lang, keepSnoozes, content: (ml: number, r?: Reminder) => contentFor(lang, ml, r), dropSnooze: (n: ScheduledInfo) => snoozeDropped(n.firstAt, n.at, lastWater, now) };
  if (waterLook) {
    // Call-like sips go to the phone's call alarms; the ones inside today's quiet time stay plain, silent notifications.
    await reconcile(callWaterApi(waterLook), reminders.filter((r) => !isQuietAt(r.at, 'water')), opts);
    await reconcile(expoApi, reminders.filter((r) => isQuietAt(r.at, 'water')), opts);
  } else {
    // Switching style: clear the other way's water alerts first, so a sip never comes twice.
    cancelCallPrefix(REMINDER_PREFIX);
    await reconcile(expoApi, reminders, opts);
  }
  const bottles = await syncBottleReminders(userId, lang, now, bottleLook, kept.bottleIds, lastWater);
  const alarm = await getAlarmStyle(db, userId);
  // "Vibrate on silent" is for normal notifications only: a call-like alert vibrates on silent by itself.
  const water = (await expoApi.listScheduled()).map((n) => ({ id: n.id, at: new Date(n.at) }));
  // Quiet for today: no "vibrate on silent" buzz before 4 AM.
  mirrorBuzzes(REMINDER_PREFIX, water.filter((w) => !isQuietAt(w.at, 'water')), alarm, now);
  mirrorBuzzes(BOTTLE_PREFIX, bottleLook ? [] : bottles.filter((b) => !isQuietAt(b.at, 'bottle')), alarm, now);
}

/** Water alerts as the user set them: call-like (with the look) or normal. `at`: a quiet time makes it normal. */
export async function waterApiFor(db: Parameters<typeof getAlertStyle>[0], userId: string, lang: string, at?: Date): Promise<NotificationsApi> {
  if (!callsAvailable()) return expoApi;
  const style = await getAlertStyle(db, userId, 'water');
  if ((at ? styleAt(style, at, 'water') : style) !== 'call') return expoApi;
  return callWaterApi(await callLook(db, userId, lang));
}

/** Bottle steps as the user set them (each step still checks Quiet for today at its own time). */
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

/** "Drink to mark 3 (250 ml)", or "Drink 150 ml" for a catch-up step, which has no mark (Daily Log Next bottleAlertText). */
export function bottleBody(d: Pick<BottleStepData, 'lang' | 'ml' | 'mark' | 'catchUp'>): string {
  return i18n.getFixedT(d.lang)(d.catchUp ? 'reminders.bottle.drink' : 'reminders.bottle.mark', { ml: d.ml, mark: d.mark });
}

/** The notification for one bottle step: "Your water bottle" / "Drink to mark 3 (250 ml)", with Drank it and Snooze 10 min. */
function bottleContent(d: BottleStepData): Notifications.NotificationContentInput {
  const t = i18n.getFixedT(d.lang);
  return { title: t('reminders.bottle.title'), body: bottleBody(d), data: { ...d, go: 'water' }, categoryIdentifier: BOTTLE_CATEGORY };
}

export type BottleScheduler = (id: string, at: Date, d: BottleStepData) => Promise<void>;

async function scheduleBottle(id: string, at: Date, d: BottleStepData): Promise<void> {
  await Notifications.scheduleNotificationAsync({ identifier: id, content: bottleContent(d), trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, CHANNEL_ID, 'bottle') } });
}

/** A bottle step as a call-like alert, with the same words and buttons; inside today's quiet time a plain one. */
function bottleScheduler(look: CallLook | null): BottleScheduler {
  if (!look) return scheduleBottle;
  return async (id, at, d) => {
    if (isQuietAt(at, 'bottle')) return scheduleBottle(id, at, d);
    const t = i18n.getFixedT(d.lang);
    scheduleCall(id, at, false, callSpec(look, { title: t('reminders.bottle.title'), body: bottleBody(d), done: t('reminders.actions.drankIt'), snooze: t('reminders.actions.snoozeBottle'), kicker: t('glue.kicker.water') }, { ...d, go: 'water' }));
  };
}

/** The bottle's "Finished it? Tap to log it." nudge: a plain notification that opens the Water screen. */
async function scheduleBottleNote(id: string, at: Date, userId: string, lang: string): Promise<void> {
  const t = i18n.getFixedT(lang);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: t('reminders.bottle.title'), body: t('reminders.bottle.note'), data: { kind: 'bottlenote', userId, go: 'water' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, CHANNEL_ID, 'bottle') },
  });
}

const firstAtOf = (data: unknown) => {
  const v = (data as { firstAt?: unknown } | null)?.firstAt;
  return typeof v === 'number' ? v : undefined;
};

/**
 * Bottle step reminders: one for each step still ahead while a bottle is open, rebuilt each time the plan moves, and
 * the "Finished it?" nudge. A snoozed step stays unless its bottle is closed, you drank since, or it is over an hour
 * late. Returns the steps that were scheduled.
 */
async function syncBottleReminders(userId: string, lang: string, now: Date, look: CallLook | null = null, keep?: Set<string>, lastWater: Date | null = null): Promise<{ id: string; at: Date }[]> {
  await cancelBottleReminders();
  const { open, loggedMl } = await loadBottle(await getDb(), userId, now.getTime());
  const drop = (id: string, at: number, data: unknown) => !open || !id.startsWith(`${BOTTLE_SNOOZE_PREFIX}${open.start}:`) || snoozeDropped(firstAtOf(data), at, lastWater, now);
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(BOTTLE_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => drop(n.identifier, dateOf(n.trigger), n.content.data)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  scheduledCalls(BOTTLE_SNOOZE_PREFIX).filter((c) => drop(c.id, c.at, c.data)).forEach((c) => cancelCall(c.id));
  const plan = planBottleReminders(open, now.getTime(), loggedMl).filter((r) => !keep || keep.has(r.id));
  if (!open) return [];
  const schedule = bottleScheduler(look);
  for (const r of plan) {
    const d: BottleStepData = { kind: 'bottle', userId, start: open.start, step: r.mark - 1, mark: r.mark, ml: r.ml, last: r.last, lang };
    if (r.catchUp) d.catchUp = true;
    await schedule(r.id, r.at, d);
  }
  const note = planBottleNote(open, now.getTime());
  if (note) await scheduleBottleNote(note.id, note.at, userId, lang);
  return plan;
}

function dateOf(trigger: unknown): number {
  const t = trigger as { value?: number | string; date?: number | string } | null;
  const v = t?.value ?? t?.date;
  return typeof v === 'number' ? v : v ? new Date(v).getTime() : 0;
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
  if (callsAvailable() && styleAt(await getAlertStyle(db, userId, 'reminder'), Date.now() + 5000, 'reminder') === 'call') {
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

const WIDGET_LIMIT_MS = 15_000;

/** After a notification button logged something: the plan moves and the home screen widgets redraw at once (at most 15 s). */
export async function afterButton(userId: string): Promise<void> {
  await resyncReminders(userId).catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([refreshWidget(userId).catch(() => undefined), new Promise<void>((r) => { timer = setTimeout(r, WIDGET_LIMIT_MS); })]);
  if (timer) clearTimeout(timer);
}

export function deps(db: ActionDeps['db'], api: NotificationsApi = expoApi): ActionDeps {
  return { db, api, logWater, resync: afterButton, dismiss: (id) => Notifications.dismissNotificationAsync(id), content: (lang, ml) => contentFor(lang, ml), now: () => new Date() };
}

/** Times of the planned bottle step alerts (not snoozes or the nudge), normal or call-like. */
async function plannedBottleSteps(): Promise<number[]> {
  const isStep = (id: string) => id.startsWith(BOTTLE_PREFIX) && !id.startsWith(BOTTLE_NOTE_PREFIX);
  const expo = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => isStep(n.identifier)).map((n) => dateOf(n.trigger));
  return [...expo, ...scheduledCalls(BOTTLE_PREFIX).filter((c) => isStep(c.id)).map((c) => c.at)];
}

export function bottleDeps(db: BottleActionDeps['db'], schedule: BottleScheduler = scheduleBottle): BottleActionDeps {
  return {
    db,
    logWater,
    loadOpen: async (userId) => (await loadBottle(db, userId, Date.now())).open,
    schedule,
    resync: afterButton,
    dismiss: (id) => Notifications.dismissNotificationAsync(id),
    now: () => new Date(),
    plannedSteps: plannedBottleSteps,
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
    const tdeps = { db, schedule: await todoScheduler(db, raw.userId, raw.lang), dismiss: (n: string) => Notifications.dismissNotificationAsync(n), now: () => new Date(), after: afterButton };
    if (response.actionIdentifier === ACTION_TODO_DONE) await handleTodoDone(raw, id, tdeps);
    else if (response.actionIdentifier === ACTION_TODO_SNOOZE) await handleTodoSnooze(raw, id, tdeps);
    return;
  }
  if (isCustomAlert(raw)) {
    // Read Quiet for today first: a snooze that falls inside it comes silent.
    await loadQuiet(await getDb(), raw.userId).catch(() => 0);
    if (response.actionIdentifier === ACTION_CUSTOM_DONE) await handleCustomDone(raw, id, customDeps());
    else if (response.actionIdentifier === ACTION_CUSTOM_SNOOZE) await handleCustomSnooze(raw, id, customDeps());
    return;
  }
  const data = raw as Partial<ReminderData> | undefined;
  if (!data?.slot || !data.userId || typeof data.ml !== 'number') return;
  const full = data as ReminderData;
  const db = await getDb();
  if (response.actionIdentifier === ACTION_DONE) await handleDone(full, id, deps(db));
  else if (response.actionIdentifier === ACTION_SNOOZE) await handleSnooze(full, id, deps(db, await waterApiFor(db, full.userId, full.lang, new Date(Date.now() + SNOOZE_MINUTES * 60_000))));
}
