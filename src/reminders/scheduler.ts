import { REMINDER_PREFIX, SNOOZE_PREFIX, type Reminder } from './planner';

// Reconciles what is scheduled on the phone with what the plan wants. Works through a small interface, so it is testable without a phone.
export type ScheduledInfo = { id: string; at: number; ml: number; lang: string };
export type Content = { title: string; body: string };

export interface NotificationsApi {
  listScheduled(): Promise<ScheduledInfo[]>;
  /** Replaces any scheduled notification with the same id. */
  schedule(item: { id: string; at: Date; ml: number; lang: string; notAfter: Date; userId: string; slot: string } & Content): Promise<void>;
  cancel(ids: string[]): Promise<void>;
}

export type ReconcileOptions = {
  userId: string;
  lang: string;
  keepSnoozes: boolean;
  content: (ml: number) => Content;
};

/** Cancels reminders that should not exist, schedules missing or changed ones, leaves identical ones alone. */
export async function reconcile(api: NotificationsApi, desired: Reminder[], options: ReconcileOptions): Promise<void> {
  const existing = (await api.listScheduled()).filter((n) => n.id.startsWith(REMINDER_PREFIX));
  const wanted = new Map(desired.map((r) => [r.id, r]));

  const stale = existing
    .filter((n) => (n.id.startsWith(SNOOZE_PREFIX) ? !options.keepSnoozes : !wanted.has(n.id)))
    .map((n) => n.id);
  if (stale.length) await api.cancel(stale);

  const byId = new Map(existing.map((n) => [n.id, n]));
  for (const r of desired) {
    const have = byId.get(r.id);
    if (have && have.at === r.at.getTime() && have.ml === r.ml && have.lang === options.lang) continue;
    await api.schedule({ id: r.id, at: r.at, ml: r.ml, lang: options.lang, notAfter: r.notAfter, userId: options.userId, slot: r.id, ...options.content(r.ml) });
  }
}

/** Switch off, or sign out: remove every water reminder, snoozes included. */
export async function cancelAllWaterReminders(api: NotificationsApi): Promise<void> {
  const ids = (await api.listScheduled()).filter((n) => n.id.startsWith(REMINDER_PREFIX)).map((n) => n.id);
  if (ids.length) await api.cancel(ids);
}
