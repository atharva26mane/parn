import * as Notifications from 'expo-notifications';
import { QUIET_CHANNEL_ID } from './quiet';
import { AndroidImportance } from 'expo-notifications';
import type { TFunction } from 'i18next';
import { ACTION_DONE, ACTION_SNOOZE } from './actions';
import { ACTION_BOTTLE_DONE, ACTION_BOTTLE_SNOOZE, BOTTLE_CATEGORY } from './bottleActions';
import { CATEGORY_ID, CHANNEL_ID, OLD_CHANNEL_IDS, REMINDERS_CHANNEL_ID } from './expoApi';
import { setupCallChannels } from './call';
import { CUSTOM_CATEGORY, customCategory } from './customActions';
import { ACTION_TODO_DONE, ACTION_TODO_SNOOZE, TODO_CATEGORY } from './todoAlerts';

/**
 * Task decision: Done and Snooze try to run without opening the app (background task).
 * If that proves unreliable on a phone, set this to true: the buttons then open the app and the same handlers run there.
 */
export const ACTIONS_OPEN_APP = false;

// While the app is open the reminder still shows as a normal notification.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let oldChannelsGone = false;

/** Removes the channels of older versions once (Android can't change a channel's importance, so they were replaced). */
async function removeOldChannels(): Promise<void> {
  if (oldChannelsGone) return;
  oldChannelsGone = true;
  await Promise.all(OLD_CHANNEL_IDS.map((id) => Notifications.deleteNotificationChannelAsync(id).catch(() => undefined)));
}

/** Channel names and action labels follow the app language, so call this again when the language changes. */
export async function setupChannelAndActions(t: TFunction): Promise<void> {
  // Water sips and bottle steps pop up (high importance), as Daily Log Next's "Water plan" channel.
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t('reminders.channel.name'),
    description: t('reminders.channel.description'),
    importance: AndroidImportance.HIGH,
    enableVibrate: true,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
  });
  // Your own reminders, medicines and to-dos have their own channel, as Daily Log Next's "Reminders and to-dos".
  await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
    name: t('reminders.channel.remindersName'),
    description: t('reminders.channel.remindersDescription'),
    importance: AndroidImportance.HIGH,
    enableVibrate: true,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
  });
  // Quiet for today: the same alerts, with no sound and no vibration (until 4 AM).
  await Notifications.setNotificationChannelAsync(QUIET_CHANNEL_ID, {
    name: t('alerts.quiet.channel'),
    description: t('alerts.quiet.channelDesc'),
    importance: AndroidImportance.DEFAULT,
    enableVibrate: false,
    sound: null,
  });
  await removeOldChannels();
  await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
    { identifier: ACTION_DONE, buttonTitle: t('reminders.actions.drankIt'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
    { identifier: ACTION_SNOOZE, buttonTitle: t('reminders.actions.snooze10'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
  ]);
  await Notifications.setNotificationCategoryAsync(BOTTLE_CATEGORY, [
    { identifier: ACTION_BOTTLE_DONE, buttonTitle: t('reminders.actions.drankIt'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
    { identifier: ACTION_BOTTLE_SNOOZE, buttonTitle: t('reminders.actions.snoozeBottle'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
  ]);
  await Notifications.setNotificationCategoryAsync(TODO_CATEGORY, [
    { identifier: ACTION_TODO_DONE, buttonTitle: t('reminders.actions.done'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
    { identifier: ACTION_TODO_SNOOZE, buttonTitle: t('reminders.actions.snooze10'), options: { opensAppToForeground: ACTIONS_OPEN_APP } },
  ]);
  await Notifications.setNotificationCategoryAsync(CUSTOM_CATEGORY, customCategory(t, ACTIONS_OPEN_APP));
  // The call-like alert channels get their names in the app language too (Android settings shows them).
  setupCallChannels({ loud: t('alerts.channel.loud'), full: t('alerts.channel.full'), quiet: t('alerts.channel.quiet') });
}
