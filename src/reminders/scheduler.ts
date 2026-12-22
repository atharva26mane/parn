import { REMINDER_PREFIX, SNOOZE_PREFIX, type Reminder } from './planner';

// Reconciles what is scheduled on the phone with what the plan wants. Works through a small interface, so it is testable without a phone.
export type ScheduledInfo = {
  id: string;
  at: number;
  ml: number;
  lang: string;
  /** What the alert shows (words and channel), when the phone can tell. A change re-sends it. */
  text?: string;
  /** A snooze: when the first alert of this sip was snoozed. */
  firstAt?: number;
};
export type Content = { title: string; body: string };

export type ScheduleItem = { id: string; at: Date; ml: number; lang: string; notAfter: Date; userId: string; slot: string; firstAt?: number } & Content;

export interface NotificationsApi {
  listScheduled(): Promise<ScheduledInfo[]>;
  /** Replaces any scheduled notification with the same id. */
  schedule(item: ScheduleItem): Promise<void>;
  cancel(ids: string[]): Promise<void>;
  /** The `text` that `listScheduled` would give for this alert; without it the words are not compared. */
  textOf?(at: Date, content: Content): string;
}

export type ReconcileOptions = {
  userId: string;
  lang: string;
  keepSnoozes: boolean;
  /** The words of one sip. The reminder carries its meal hour and the plan's reason. */
  content: (ml: number, r?: Reminder) => Content;
  /** A snooze that should go anyway (you drank since, or it is over an hour late). */
  dropSnooze?: (n: ScheduledInfo) => boolean;
};

/** Cancels reminders that should not exist, schedules missing or changed ones, leaves identical ones alone. */
export async function reconcile(api: NotificationsApi, desired: Reminder[], options: ReconcileOptions): Promise<void> {
  const existing = (await api.listScheduled()).filter((n) => n.id.startsWith(REMINDER_PREFIX));
  const wanted = new Map(desired.map((r) => [r.id, r]));

  const stale = existing
    .filter((n) => (n.id.startsWith(SNOOZE_PREFIX) ? !options.keepSnoozes || !!options.dropSnooze?.(n) : !wanted.has(n.id)))
    .map((n) => n.id);
  if (stale.length) await api.cancel(stale);

  const byId = new Map(existing.map((n) => [n.id, n]));
  for (const r of desired) {
    const have = byId.get(r.id);
    const content = options.content(r.ml, r);
    const sameText = !api.textOf || have?.text === undefined || have.text === api.textOf(r.at, content);
    if (have && have.at === r.at.getTime() && have.ml === r.ml && have.lang === options.lang && sameText) continue;
    await api.schedule({ id: r.id, at: r.at, ml: r.ml, lang: options.lang, notAfter: r.notAfter, userId: options.userId, slot: r.id, ...content });
  }
}

/** Switch off, or sign out: remove every water reminder, snoozes included. */
export async function cancelAllWaterReminders(api: NotificationsApi): Promise<void> {
  const ids = (await api.listScheduled()).filter((n) => n.id.startsWith(REMINDER_PREFIX)).map((n) => n.id);
  if (ids.length) await api.cancel(ids);
}
