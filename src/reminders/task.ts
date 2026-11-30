import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { handleReminderResponse } from './sync';

// Loaded from index.ts at start-up. On Android this task runs a Done/Snooze press even when the app is closed.
export const REMINDER_ACTION_TASK = 'parn-reminder-action';

TaskManager.defineTask<Notifications.NotificationTaskPayload>(REMINDER_ACTION_TASK, async ({ data }) => {
  if (data && 'actionIdentifier' in data) await handleReminderResponse(data as Notifications.NotificationResponse);
});

void Notifications.registerTaskAsync(REMINDER_ACTION_TASK);
