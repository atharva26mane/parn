import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { SNOOZE_MINUTES, snoozeId } from './planner';
import type { Content, NotificationsApi } from './scheduler';

export const ACTION_DONE = 'water-done';
export const ACTION_SNOOZE = 'water-snooze';

/** What a reminder carries in its data. Stays on the phone. */
export type ReminderData = { userId: string; slot: string; ml: number; lang: string; notAfter: number };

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

/** Snooze: the same reminder again in 15 minutes, unless that would be after the cut-off. */
export async function handleSnooze(data: ReminderData, notificationId: string, deps: ActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId);
  if (await getSetting(deps.db, doneKey(data.slot))) return false;
  const at = new Date(deps.now().getTime() + SNOOZE_MINUTES * 60_000);
  if (at.getTime() > data.notAfter) return false;
  await deps.api.schedule({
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
