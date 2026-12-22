import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

// "Water reminders" switch. On by default. Local setting, per user.
const key = (userId: string) => `reminders.water:${userId}`;

export async function getRemindersEnabled(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) !== 'false';
}

export async function setRemindersEnabled(db: Db, userId: string, enabled: boolean): Promise<void> {
  await setSetting(db, key(userId), String(enabled));
}

// "Vibrate on silent" switch (alarm style). On by default, as Daily Log Next always does it (22 Dec); turning it off
// is kept. Local setting, per user.
const alarmKey = (userId: string) => `reminders.alarm:${userId}`;

export async function getAlarmStyle(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, alarmKey(userId))) !== 'false';
}

export async function setAlarmStyle(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, alarmKey(userId), String(on));
}
