// AI help is off until the person turns it on after reading what it sends (docs/decisions.md: consent before any AI use).
// Kept on this phone only, in the settings table, which never syncs.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { toneOf, type ToneId } from '../dln/ai/tone';

const key = (userId: string) => `ai_on:${userId}`;

export async function getAiOn(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, key(userId))) === 'true';
}

export async function setAiOn(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, key(userId), on ? 'true' : 'false');
}

// The AI page (Settings → AI): personality and starter ideas, kept on this phone too.
const toneKey = (userId: string) => `ai_tone:${userId}`;
const startersKey = (userId: string) => `ai_starters:${userId}`;

export async function getAiTone(db: Db, userId: string): Promise<ToneId> {
  return toneOf(await getSetting(db, toneKey(userId)));
}

export async function setAiTone(db: Db, userId: string, tone: ToneId): Promise<void> {
  await setSetting(db, toneKey(userId), tone);
}

/** Starter ideas above the typing box when the chat is empty: on unless turned off. */
export async function getAiStarters(db: Db, userId: string): Promise<boolean> {
  return (await getSetting(db, startersKey(userId))) !== 'false';
}

export async function setAiStarters(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, startersKey(userId), on ? 'true' : 'false');
}
