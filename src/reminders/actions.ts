import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { MERGE_MINUTES, SNOOZE_MINUTES, SNOOZE_PREFIX, snoozeId } from './planner';
import type { Content, NotificationsApi } from './scheduler';

export const ACTION_DONE = 'water-done';
export const ACTION_SNOOZE = 'water-snooze';

/** Which screen a tap on an alert opens (Daily Log Next's `go`): Water, the to-do list, Reminders or Meds. */
export type AlertGo = 'water' | 'todo' | 'reminders' | 'meds';

/**
 * What a reminder carries in its data. Stays on the phone. `firstAt` (snoozes): when the first alert of this sip was
 * snoozed; water logged after it drops the snooze.
 */
export type ReminderData = { userId: string; slot: string; ml: number; lang: string; notAfter: number; firstAt?: number; go?: AlertGo };

export type ActionDeps = {
  db: Db;
  api: NotificationsApi;
  logWater: (userId: string, ml: number) => Promise<unknown>;
  resync: (userId: string) => Promise<void>;
  dismiss: (notificationId: string) => Promise<void>;
  content: (lang: string, ml: number) => Content;
  now: () => Date;
};

const inFlight = new Set<string>();
const doneKey = (slot: string) => `reminder.done:${slot}`;

/** Done: logs the planned amount once. A second tap, or Done on an old copy of the same reminder, does nothing. */
export async function handleDone(data: ReminderData, notificationId: string, deps: ActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId);
  if (inFlight.has(data.slot)) return false;
  inFlight.add(data.slot);
  try {
    if (await getSetting(deps.db, doneKey(data.slot))) return false;
    await setSetting(deps.db, doneKey(data.slot), String(deps.now().getTime()));
    try {
      await deps.logWater(data.userId, data.ml);
    } catch (e) {
      // Nothing was saved: free this sip so the next tap can try again instead of being blocked for good.
      await setSetting(deps.db, doneKey(data.slot), '').catch(() => undefined);
      throw e;
    }
    await deps.resync(data.userId).catch(() => undefined);
    return true;
  } finally {
    inFlight.delete(data.slot);
  }
}

/**
 * Snooze: the same reminder again in 10 minutes, unless that would be after the cut-off, or the next planned sip comes
 * within 5 minutes of it (that one alert is enough).
 */
export async function handleSnooze(data: ReminderData, notificationId: string, deps: ActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId);
  if (await getSetting(deps.db, doneKey(data.slot))) return false;
  const now = deps.now().getTime();
  const at = new Date(now + SNOOZE_MINUTES * 60_000);
  if (at.getTime() > data.notAfter) return false;
  const planned = await deps.api.listScheduled().catch(() => []);
  if (planned.some((n) => !n.id.startsWith(SNOOZE_PREFIX) && n.id !== data.slot && Math.abs(n.at - at.getTime()) <= MERGE_MINUTES * 60_000)) return false;
  await deps.api.schedule({
    firstAt: data.firstAt ?? now,
    id: snoozeId(data.slot),
    at,
    ml: data.ml,
    lang: data.lang,
    notAfter: new Date(data.notAfter),
    userId: data.userId,
    slot: data.slot,
    ...deps.content(data.lang, data.ml),
  });
  return true;
}
