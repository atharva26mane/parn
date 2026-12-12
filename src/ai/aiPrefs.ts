// AI help is off until the person turns it on after reading what it sends (docs/decisions.md: consent before any AI use).
// Kept on this phone only, in the settings table, which never syncs.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

const key = (userId: string) => `ai_on:${userId}`;

export async function getAiOn(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) === 'true';
}

export async function setAiOn(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, key(userId), on ? 'true' : 'false');
}
