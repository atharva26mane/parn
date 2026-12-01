import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

// "Show Copy today" switch. Off by default. Local setting, per user.
const key = (userId: string) => `copyToday.enabled:${userId}`;

export async function getCopyTodayEnabled(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) === 'true';
}

export async function setCopyTodayEnabled(db: Db, userId: string, enabled: boolean): Promise<void> {
  await setSetting(db, key(userId), String(enabled));
}
