import * as Notifications from 'expo-notifications';
import { channelAt } from './quiet';
import i18n from '../i18n';
import { getDb, setTodoDone } from '../db';
import type { Db, Todo } from '../db/types';
import { DAY_CHANGE_HOUR } from '../lib/day';
import { getAlertStyle } from './alerts';
import { callsAvailable, cancelCall, cancelCallPrefix, scheduleCall, scheduledCalls } from './call';
import { callLook, callSpec } from './callSpec';
import { CHANNEL_ID } from './expoApi';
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

export type TodoAlertData = { kind: 'todo'; userId: string; todoId: string; title: string; lang: string };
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

export type TodoScheduler = (id: string, at: Date, d: TodoAlertData) => Promise<void>;

async function scheduleNormal(id: string, at: Date, d: TodoAlertData): Promise<void> {
  const t = i18n.getFixedT(d.lang);
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title: t('reminders.todo.title'), body: d.title, data: d, categoryIdentifier: TODO_CATEGORY },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, CHANNEL_ID) },
  });
}

/** Schedules a to-do alert the way the user set to-dos: call-like or normal. */
export async function todoScheduler(db: Db, userId: string, lang: string): Promise<TodoScheduler> {
  if (!callsAvailable() || (await getAlertStyle(db, userId, 'todo')) !== 'call') return scheduleNormal;
  const look = await callLook(db, userId, lang);
  const t = i18n.getFixedT(lang);
  return async (id, at, d) => {
    scheduleCall(id, at, false, callSpec(look, { title: t('reminders.todo.title'), body: d.title, done: t('reminders.actions.done'), snooze: t('reminders.actions.snooze10') }, d));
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
  const rows = await db.all<Todo>('SELECT * FROM todos WHERE user_id = ? AND deleted_at IS NULL AND done = 0 AND time IS NOT NULL', [userId]);
  const plan = planTodoAlerts(rows, now);
  await cancelTodoAlerts();
  // A snoozed alert for a to-do that is done or gone is dropped.
  const open = new Set(rows.map((r) => r.id));
  const snoozed = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(TODO_SNOOZE_PREFIX));
  await Promise.all(snoozed.filter((n) => !open.has(n.identifier.slice(TODO_SNOOZE_PREFIX.length))).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  scheduledCalls(TODO_SNOOZE_PREFIX).filter((c) => !open.has(c.id.slice(TODO_SNOOZE_PREFIX.length))).forEach((c) => cancelCall(c.id));
  if (!plan.length) return;
  const lang = await appLanguage(userId);
  const schedule = await todoScheduler(db, userId, lang);
  for (const a of plan) await schedule(a.id, a.at, { kind: 'todo', userId, todoId: a.todoId, title: a.title, lang });
}

export type TodoActionDeps = {
  db: Db;
  schedule: TodoScheduler;
  dismiss: (notificationId: string) => Promise<void>;
  now: () => Date;
  /** Marks the to-do done. Tests pass a fake. */
  markDone?: (userId: string, todoId: string) => Promise<unknown>;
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
