// Done and Snooze 10 min on your own reminders and medicine doses when they come as normal notifications, as in
// Daily Log Next (ReminderCore: "Done" closes the alert, "Snooze 10 min" brings it back). Call-like ones get the same
// two buttons on the call screen (callPresses.ts).
import * as Notifications from 'expo-notifications';
import type { TFunction } from 'i18next';
import i18n from '../i18n';
import type { AlertGo } from './actions';
import { CUSTOM_SNOOZE_MINUTES, CUSTOM_SNOOZE_PREFIX } from './custom';
import { REMINDERS_CHANNEL_ID } from './expoApi';
import { channelAt } from './quiet';

export const CUSTOM_CATEGORY = 'parn-custom';
export const ACTION_CUSTOM_DONE = 'custom-done';
export const ACTION_CUSTOM_SNOOZE = 'custom-snooze';

/**
 * What a custom reminder or medicine alert carries, so Snooze can bring it back. `title` is the alert's main line (the
 * body; kept under this name for presses saved by older versions), `head` its title. `rid` and `src` say which reminder
 * or medicine it is and how it was set, so a snooze of one that changed or went is dropped.
 */
export type CustomAlertData = { kind: 'custom'; userId: string; id: string; title: string; lang: string; head?: string; go?: AlertGo; rid?: string; src?: string };

export const isCustomAlert = (x: unknown): x is CustomAlertData => {
  const d = x as Partial<CustomAlertData> | null;
  return !!d && d.kind === 'custom' && typeof d.userId === 'string' && typeof d.id === 'string';
};

/** The buttons, in the app language. Set up with the other categories (setup.ts). */
export function customCategory(t: TFunction, opensApp: boolean): Notifications.NotificationAction[] {
  return [
    { identifier: ACTION_CUSTOM_DONE, buttonTitle: t('reminders.actions.done'), options: { opensAppToForeground: opensApp } },
    { identifier: ACTION_CUSTOM_SNOOZE, buttonTitle: t('reminders.actions.snooze10'), options: { opensAppToForeground: opensApp } },
  ];
}

/** The notification of one custom alert: its own title and words, Done and Snooze 10 min. */
export function customContent(d: CustomAlertData): Notifications.NotificationContentInput {
  return { title: d.head ?? i18n.getFixedT(d.lang)('app.name'), body: d.title, data: d, categoryIdentifier: CUSTOM_CATEGORY };
}

export type CustomScheduler = (id: string, at: Date, d: CustomAlertData) => Promise<void>;

/** A custom alert as a normal notification on the "Reminders and to-dos" channel (silent while Quiet for today). */
export const scheduleCustomNormal: CustomScheduler = async (id, at, d) => {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: customContent(d),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: channelAt(at, REMINDERS_CHANNEL_ID, 'reminder') },
  });
};

export type CustomActionDeps = {
  schedule: CustomScheduler;
  dismiss: (notificationId: string) => Promise<void>;
  now: () => Date;
};

/** Done: the reminder was seen; the alert goes. */
export async function handleCustomDone(_d: CustomAlertData, notificationId: string, deps: CustomActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId).catch(() => undefined);
  return true;
}

/** Snooze 10 min: the same alert again in 10 minutes. */
export async function handleCustomSnooze(d: CustomAlertData, notificationId: string, deps: CustomActionDeps): Promise<boolean> {
  await deps.dismiss(notificationId).catch(() => undefined);
  await deps.schedule(`${CUSTOM_SNOOZE_PREFIX}${d.id}`, new Date(deps.now().getTime() + CUSTOM_SNOOZE_MINUTES * 60_000), d);
  return true;
}

export function customDeps(schedule: CustomScheduler = scheduleCustomNormal): CustomActionDeps {
  return { schedule, dismiss: (id) => Notifications.dismissNotificationAsync(id), now: () => new Date() };
}
