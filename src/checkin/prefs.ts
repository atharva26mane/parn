import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

// "Daily check-in" switch. On by default. Local setting, per user.
const key = (userId: string) => `checkin.enabled:${userId}`;

export async function getCheckInEnabled(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) !== 'false';
}

export async function setCheckInEnabled(db: Db, userId: string, enabled: boolean): Promise<void> {
  await setSetting(db, key(userId), String(enabled));
}
