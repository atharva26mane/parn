import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

// "Animations and haptics" switch. On by default. Local setting, per user.
const key = (userId: string) => `feedback.enabled:${userId}`;

export async function getFeedbackEnabled(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) !== 'false';
}

export async function setFeedbackEnabled(db: Db, userId: string, enabled: boolean): Promise<void> {
  await setSetting(db, key(userId), String(enabled));
}
