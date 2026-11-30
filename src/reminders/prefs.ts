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
