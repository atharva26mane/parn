import { newId } from '../lib/id';
import { addLog } from './logs';
import { getSetting, setSetting } from './profile';
import type { Db, WaterLog } from './types';

const key = (name: string, userId: string) => `onboarding.${name}:${userId}`;
const firstLogInFlight = new Map<string, Promise<WaterLog>>();

export async function getOnboardingStep(db: Db, userId: string): Promise<number | null> {
  if (await getSetting(db, key('done', userId)) === 'true') return null;
  const value = await getSetting(db, key('step', userId));
  const step = Number(value ?? 0);
  return Number.isInteger(step) && step >= 0 && step < 8 ? step : 0;
}

export function saveOnboardingStep(db: Db, userId: string, step: number): Promise<void> {
  return setSetting(db, key('step', userId), String(step));
}

export function completeOnboarding(db: Db, userId: string): Promise<void> {
  return setSetting(db, key('done', userId), 'true');
}

/** Adds the onboarding glass once, including if the user taps twice or the app restarts mid-write. */
export function addFirstWaterLog(db: Db, userId: string, now: Date = new Date()): Promise<WaterLog> {
  const requestKey = key('firstLog', userId);
  const active = firstLogInFlight.get(requestKey);
  if (active) return active;
  const request = (async () => {
    let id = await getSetting(db, requestKey);
    if (!id) {
      id = newId();
      await setSetting(db, requestKey, id);
    }
    try {
      return await addLog(db, userId, { id, drinkType: 'water', amountMl: 250, loggedAt: now }, now);
    } catch (error) {
      const existing = await db.first<WaterLog>('SELECT * FROM water_logs WHERE id = ? AND user_id = ?', [id, userId]);
      if (existing) return existing;
      throw error;
    }
  })();
  firstLogInFlight.set(requestKey, request);
  void request.finally(() => firstLogInFlight.delete(requestKey));
  return request;
}
