import * as Notifications from 'expo-notifications';
import { channelAt } from './quiet';
import type { Content, NotificationsApi, ScheduledInfo } from './scheduler';
import { REMINDER_PREFIX } from './planner';
import type { ReminderData } from './actions';

/**
 * Water sips and bottle steps: high importance, so they pop up (heads-up) like Daily Log Next's "Water plan".
 * Android can't raise an existing channel's importance, so this is a new id; the old 'water-plan' is removed.
 */
export const CHANNEL_ID = 'water-plan-v2';
/** Your own reminders, medicines and to-dos: their own high-importance channel, "Reminders and to-dos". */
export const REMINDERS_CHANNEL_ID = 'parn-reminders-v1';
/** Channels of older versions, removed when the new ones are made. */
export const OLD_CHANNEL_IDS: readonly string[] = ['water-plan'];
export const CATEGORY_ID = 'water-plan';
export const TEST_ID = 'test:water';

function dateOf(trigger: unknown): number {
  const t = trigger as { value?: number | string; date?: number | string } | null;
  const v = t?.value ?? t?.date;
  return typeof v === 'number' ? v : v ? new Date(v).getTime() : 0;
}

function channelOf(trigger: unknown): string {
  const t = trigger as { channelId?: string } | null;
  return t?.channelId ?? '';
}

const textOf = (at: Date | number, c: Content) => `${c.title}\n${c.body}\n${channelAt(at, CHANNEL_ID, 'water')}`;

/** The real phone implementation. Android only: inexact alarms that still fire in Doze, no exact-alarm permission. */
export const expoApi: NotificationsApi = {
  async listScheduled(): Promise<ScheduledInfo[]> {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all
      .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
      .map((n) => {
        const data = n.content.data as Partial<ReminderData>;
        return {
          id: n.identifier,
          at: dateOf(n.trigger),
          ml: data.ml ?? 0,
          lang: data.lang ?? '',
          text: `${n.content.title ?? ''}\n${n.content.body ?? ''}\n${channelOf(n.trigger)}`,
          firstAt: typeof data.firstAt === 'number' ? data.firstAt : undefined,
        };
      });
  },
  async schedule(item) {
    const data: ReminderData = { userId: item.userId, slot: item.slot, ml: item.ml, lang: item.lang, notAfter: item.notAfter.getTime(), go: 'water' };
    if (item.firstAt) data.firstAt = item.firstAt;
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: { title: item.title, body: item.body, data, categoryIdentifier: CATEGORY_ID },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: channelAt(item.at, CHANNEL_ID, 'water') },
    });
  },
  async cancel(ids) {
    await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
  },
  textOf: (at, c) => textOf(at, c),
};
