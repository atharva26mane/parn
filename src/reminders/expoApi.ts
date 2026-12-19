import * as Notifications from 'expo-notifications';
import { channelAt } from './quiet';
import type { NotificationsApi, ScheduledInfo } from './scheduler';
import { REMINDER_PREFIX } from './planner';
import type { ReminderData } from './actions';

export const CHANNEL_ID = 'water-plan';
export const CATEGORY_ID = 'water-plan';
export const TEST_ID = 'test:water';

function dateOf(trigger: unknown): number {
  const t = trigger as { value?: number | string; date?: number | string } | null;
  const v = t?.value ?? t?.date;
  return typeof v === 'number' ? v : v ? new Date(v).getTime() : 0;
}

/** The real phone implementation. Android only: inexact alarms that still fire in Doze, no exact-alarm permission. */
export const expoApi: NotificationsApi = {
  async listScheduled(): Promise<ScheduledInfo[]> {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all
      .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
      .map((n) => {
        const data = n.content.data as Partial<ReminderData>;
        return { id: n.identifier, at: dateOf(n.trigger), ml: data.ml ?? 0, lang: data.lang ?? '' };
      });
  },
  async schedule(item) {
    const data: ReminderData = { userId: item.userId, slot: item.slot, ml: item.ml, lang: item.lang, notAfter: item.notAfter.getTime() };
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: { title: item.title, body: item.body, data, categoryIdentifier: CATEGORY_ID },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: channelAt(item.at, CHANNEL_ID) },
    });
  },
  async cancel(ids) {
    await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  },
};
