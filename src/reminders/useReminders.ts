import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useTodayKey } from '../lib/useTodayKey';
import { onWaterChanged } from '../lib/waterEvents';
import { onDayChanged } from '../lib/dayEvents';
import type { AlertGo } from './actions';
import { handleCallPresses } from './callPresses';
import { resyncTodoAlerts } from './todoAlerts';
import { emitRemindersChanged, onRemindersChanged } from './events';
import { ACTIONS_OPEN_APP } from './setup';
import { resyncCustomReminders } from './customSync';
import { askNotificationsOnOpen, handleReminderResponse, resyncReminders } from './sync';

/** Where a tap on an alert goes: its screen (Daily Log Next's `go`), or Home for one without (the test alert). */
export type AlertTarget = AlertGo | 'home';
const GO: readonly string[] = ['water', 'todo', 'reminders', 'meds'];

/** The screen a notification's data asks for. */
export function alertTarget(data: unknown): AlertTarget {
  const go = (data as { go?: unknown } | null)?.go;
  return typeof go === 'string' && GO.includes(go) ? (go as AlertGo) : 'home';
}

/** Daily Log Next asks a moment after the app opens, so the first screen is up first. */
const ASK_DELAY_MS = 2500;

/**
 * Keeps scheduled reminders in step with the plan while the app is mounted.
 * Resyncs on: a log add/edit/delete/undo, any settings change, app open or foreground, the 4 AM day change,
 * a language change, and a phone time-zone change. To-do alerts also follow any to-do change.
 * A tap on an alert opens its screen through `onTap`.
 */
export function useReminders(userId: string, language: string, onTap: (target: AlertTarget) => void): void {
  const todayKey = useTodayKey();

  useEffect(() => {
    const run = () => {
      void resyncReminders(userId).catch(() => undefined);
      // The person's own reminders (from + or the chat) are scheduled here too.
      void resyncCustomReminders(userId).catch(() => undefined);
      // To-dos with a time get an alert.
      void resyncTodoAlerts(userId).catch(() => undefined);
    };
    // A call-like alert's button pressed while the background task could not run is handled here.
    const presses = () => void handleCallPresses().catch(() => undefined);
    run();
    presses();
    const offWater = onWaterChanged(run);
    const offSettings = onRemindersChanged(run);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') { presses(); run(); }
    });
    // A time-zone or clock change shows up as a different UTC offset.
    let offset = new Date().getTimezoneOffset();
    const timer = setInterval(() => {
      const next = new Date().getTimezoneOffset();
      if (next !== offset) {
        offset = next;
        run();
      }
    }, 60_000);
    // A logged or removed meal moves meal-linked reminders; a changed to-do moves its alert.
    const offDay = onDayChanged(() => {
      void resyncCustomReminders(userId).catch(() => undefined);
      void resyncTodoAlerts(userId).catch(() => undefined);
    });
    return () => {
      offDay();
      offWater();
      offSettings();
      app.remove();
      clearInterval(timer);
    };
  }, [userId, language, todayKey]);

  // Each time the app opens: ask for notifications while they are off and Android still asks (Daily Log Next).
  useEffect(() => {
    const t = setTimeout(() => {
      void askNotificationsOnOpen().then((r) => { if (r === 'granted') emitRemindersChanged(); }).catch(() => undefined);
    }, ASK_DELAY_MS);
    return () => clearTimeout(t);
  }, [userId]);

  useEffect(() => {
    const onResponse = (response: Notifications.NotificationResponse) => {
      if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) onTap(alertTarget(response.notification.request.content.data));
      else void handleReminderResponse(response).catch(() => undefined);
    };
    const sub = Notifications.addNotificationResponseReceivedListener(onResponse);
    // App opened from a notification (cold start). Button presses are only replayed when buttons are set to open the app.
    const last = Notifications.getLastNotificationResponse();
    if (last && (last.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER || ACTIONS_OPEN_APP)) {
      onResponse(last);
      Notifications.clearLastNotificationResponse();
    }
    return () => sub.remove();
  }, [onTap]);
}
