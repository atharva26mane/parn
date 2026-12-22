import * as Notifications from 'expo-notifications';
import { channelAt } from './quiet';
import i18n from '../i18n';
import { getDb, getProfile, setTodoDone } from '../db';
import type { Db, Todo } from '../db/types';
import { DAY_CHANGE_HOUR, dayKey } from '../lib/day';
import { PLAN_DEFAULT_WAKE } from '../lib/planDefaults';
import { getAlertStyle, styleAt } from './alerts';
import { callsAvailable, cancelCall, cancelCallPrefix, scheduleCall, scheduledCalls } from './call';
import { callLook, callSpec } from './callSpec';
import { REMINDERS_CHANNEL_ID } from './expoApi';
import { appLanguage } from './lang';

// To-dos with a time get an alert at that time: call-like or normal, as Settings → Alerts says.
// Done marks the to-do done; Snooze 10 min brings the alert back.
export const TODO_PREFIX = 'todo:';
export const TODO_SNOOZE_PREFIX = 'todosnooze:';
export const TODO_CATEGORY = 'parn-todo';
export const ACTION_TODO_DONE = 'todo-done';
export const ACTION_TODO_SNOOZE = 'todo-snooze';
export const TODO_SNOOZE_MINUTES = 10;
/** Alerts are set up to a week ahead; the rest come as the days go by. */
const AHEAD_MS = 8 * 24 * 60 * 60 * 1000;

/** The morning and evening nudges about open to-dos (Daily Log Next schedule.ts: "todo-am", "todo-pm"). */
export const TODO_NUDGE_PREFIX = 'todo:nudge:';
/** The morning nudge comes this long after wake time; the evening one at 18:30. */
export const NUDGE_AFTER_WAKE_MIN = 45;
export const NUDGE_EVENING = { hour: 18, minute: 30 };

export type TodoAlertData = { kind: 'todo'; userId: string; todoId: string; title: string; lang: string; go?: 'todo' };
export type TodoAlert = { id: string; at: Date; todoId: string; title: string };

export const isTodoAlert = (x: unknown): x is TodoAlertData => {
  const d = x as Partial<TodoAlertData> | null;
  return !!d && d.kind === 'todo' && typeof d.userId === 'string' && typeof d.todoId === 'string';
};

/** When a to-do's time falls: its due day at that time. A time before 4 AM belongs to the next calendar day (the 4 AM rule). */
export function todoAt(dueDayKey: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDayKey) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [y, m, d] = dueDayKey.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d + (h < DAY_CHANGE_HOUR ? 1 : 0), h, min, 0, 0);
}

/** Pure: an alert for each open to-do with a time still ahead (within about a week). */
export function planTodoAlerts(rows: Todo[], now: Date): TodoAlert[] {
  const out: TodoAlert[] = [];
  for (const r of rows) {
    if (r.deleted_at || r.done || !r.time) continue;
    const at = todoAt(r.due_day_key, r.time);
    if (!at || at.getTime() <= now.getTime() || at.getTime() > now.getTime() + AHEAD_MS) continue;
    out.push({ id: `${TODO_PREFIX}${r.id}`, at, todoId: r.id, title: r.title });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type TodoNudge = { id: string; at: Date; kind: 'am' | 'pm' | 'next'; count: number };

/** 'HH:MM' plus minutes, on a day key's date. */
function atOn(key: string, hhmm: string, plusMin = 0): Date {
  const [y, m, d] = key.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min + plusMin, 0, 0);
}

function nextKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + 1, 12));
}

/**
 * Pure: the morning and evening nudges (Daily Log Next): wake + 45 min "Your to-do today" and 18:30 "Still to do
 * today" while to-dos for today (or older) are open, and tomorrow's wake + 45 min when to-dos are planned for tomorrow.
 */
export function planTodoNudges(rows: readonly Pick<Todo, 'due_day_key' | 'done' | 'deleted_at'>[], now: Date, wake: string): TodoNudge[] {
  const today = dayKey(now);
  const tomorrow = nextKey(today);
  const open = rows.filter((r) => !r.deleted_at && !r.done);
  const nToday = open.filter((r) => r.due_day_key <= today).length;
  const nTomorrow = open.filter((r) => r.due_day_key === tomorrow).length;
  const soon = now.getTime() + 60_000;
  const wakeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(wake) ? wake : PLAN_DEFAULT_WAKE;
  const out: TodoNudge[] = [];
  const am = atOn(today, wakeOk, NUDGE_AFTER_WAKE_MIN);
  const pm = atOn(today, `${NUDGE_EVENING.hour}:${NUDGE_EVENING.minute}`);
  if (nToday && am.getTime() > soon) out.push({ id: `${TODO_NUDGE_PREFIX}am`, at: am, kind: 'am', count: nToday });
  if (nToday && pm.getTime() > soon) out.push({ id: `${TODO_NUDGE_PREFIX}pm`, at: pm, kind: 'pm', count: nToday });
  if (nTomorrow) out.push({ id: `${TODO_NUDGE_PREFIX}next`, at: atOn(tomorrow, wakeOk, NUDGE_AFTER_WAKE_MIN), kind: 'next', count: nTomorrow });
  return out;
}

/** The words of a nudge, in the app language. */
export function nudgeWords(lang: string, n: Pick<TodoNudge, 'kind' | 'count'>): { title: string; body: string } {
  const t = i18n.getFixedT(lang);
  if (n.kind === 'pm') return { title: t('reminders.todo.pmTitle'), body: t('reminders.todo.pmBody', { count: n.count }) };
  return { title: t('reminders.todo.amTitle'), body: t(n.kind === 'am' ? 'reminders.todo.amBody' : 'reminders.todo.nextBody', { count: n.count }) };
}

export type TodoScheduler = (id: string, at: Date, d: TodoAlertData) => Promise<void>;

async function scheduleNormal(id: string, at: Date, d: TodoAlertData): Promise<void> {
  const t = i18n.getFixedT(d.lang);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: t('reminders.todo.title'), body: d.title, data: { ...d, go: 'todo' }, categoryIdentifier: TODO_CATEGORY },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, REMINDERS_CHANNEL_ID, 'todo') },
  });
}

/** Schedules a to-do alert the way the user set to-dos: call-like or normal (normal and silent inside today's quiet time). */
export async function todoScheduler(db: Db, userId: string, lang: string): Promise<TodoScheduler> {
  const style = callsAvailable() ? await getAlertStyle(db, userId, 'todo') : 'normal';
  if (style !== 'call') return scheduleNormal;
  const look = await callLook(db, userId, lang);
  const t = i18n.getFixedT(lang);
  return async (id, at, d) => {
    if (styleAt(style, at, 'todo') !== 'call') return scheduleNormal(id, at, d);
    scheduleCall(id, at, false, callSpec(look, { title: t('reminders.todo.title'), body: d.title, done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10'), kicker: t('glue.kicker.reminder') }, { ...d, go: 'todo' }));
  };
}

async function cancelTodoAlerts(): Promise<void> {
  const ids = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(TODO_PREFIX));
  await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  cancelCallPrefix(TODO_PREFIX);
}

// One run at a time, so quick changes never leave a duplicate.
let chain: Promise<unknown> = Promise.resolve();

/** Makes the to-do alerts match the open to-dos. Safe to call often. */
export function resyncTodoAlerts(userId: string, now: Date = new Date()): Promise<void> {
  const run = chain.then(() => doSync(userId, now), () => doSync(userId, now));
  chain = run.catch(() => undefined);
  return run;
}

async function doSync(userId: string, now: Date): Promise<void> {
  const db = await getDb();
  const all = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND done = 0', [userId]);
  const rows = all.filter((r) => !!r.time);
  const plan = planTodoAlerts(rows, now);
  await cancelTodoAlerts();
  const lang = await appLanguage(userId);
  // Quiet for today is read here too, so a nudge before 4 AM comes silent.
  const schedule = await todoScheduler(db, userId, lang);
  const wake = (await getProfile(db, userId))?.wake_time ?? PLAN_DEFAULT_WAKE;
  for (const n of planTodoNudges(all, now, wake)) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { ...nudgeWords(lang, n), data: { kind: 'todonudge', userId, go: 'todo' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: channelAt(n.at, REMINDERS_CHANNEL_ID, 'todo') },
    });
  }
  // A snoozed alert for a to-do that is done or gone is dropped.
  const open = new Set(rows.map((r) => r.id));
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(TODO_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => !open.has(n.identifier.slice(TODO_SNOOZE_PREFIX.length))).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  scheduledCalls(TODO_SNOOZE_PREFIX).filter((c) => !open.has(c.id.slice(TODO_SNOOZE_PREFIX.length))).forEach((c) => cancelCall(c.id));
  for (const a of plan) await schedule(a.id, a.at, { kind: 'todo', userId, todoId: a.todoId, title: a.title, lang });
}

export type TodoActionDeps = {
  db: Db;
  schedule: TodoScheduler;
  dismiss: (notificationId: string) => Promise<void>;
  now: () => Date;
  /** Marks the to-do done. Tests pass a fake. */
  markDone?: (userId: string, todoId: string) => Promise<unknown>;
  /** After Done: alerts and home screen widgets follow (the Today widget counts to-dos). */
  after?: (userId: string) => Promise<void>;
};

const inFlight = new Set<string>();

/** Done: marks the to-do done. Done on a to-do already ticked off, or a second quick press, does nothing. */
export async function handleTodoDone(d: TodoAlertData, notificationId: string, deps: TodoActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId).catch(() => undefined);
  if (inFlight.has(d.todoId)) return false;
  inFlight.add(d.todoId);
  try {
    const cur = await deps.db.first<Todo>('SELECT * FROM todos WHERE id = ? AND user_id = ?', [d.todoId, d.userId]);
    if (!cur || cur.deleted_at || cur.done) return false;
    await (deps.markDone ?? ((u, id) => setTodoDone(deps.db, u, id, true, deps.now())))(d.userId, d.todoId);
    await deps.after?.(d.userId).catch(() => undefined);
    return true;
  } finally {
    inFlight.delete(d.todoId);
  }
}

/** Snooze 10 min: the same alert again in 10 minutes, while the to-do is still open. */
export async function handleTodoSnooze(d: TodoAlertData, notificationId: string, deps: TodoActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId).catch(() => undefined);
  const cur = await deps.db.first<Todo>('SELECT * FROM todos WHERE id = ? AND user_id = ?', [d.todoId, d.userId]);
  if (!cur || cur.deleted_at || cur.done) return false;
  await deps.schedule(`${TODO_SNOOZE_PREFIX}${d.todoId}`, new Date(deps.now().getTime() + TODO_SNOOZE_MINUTES * 60_000), d);
  return true;
}
