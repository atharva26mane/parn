import { getSetting, setSetting } from './profile';
import { logsBetween } from './logs';
import type { Db, WaterLog } from './types';

// Slot length and stop-before-bed live in local settings (not synced). Wake, sleep and goal live in the profile.
const SLOT_KEY = (userId: string) => `plan.slotMinutes:${userId}`;
const STOP_KEY = (userId: string) => `plan.stopHours:${userId}`;

export async function getPlanPrefs(db: Db, userId: string): Promise<{ slotMinutes: number; stopHours: number }> {
  const slot = Number(await getSetting(db, SLOT_KEY(userId)));
  const stop = Number(await getSetting(db, STOP_KEY(userId)));
  return {
    slotMinutes: [30, 45, 60].includes(slot) ? slot : 60,
    stopHours: Number.isInteger(stop) && stop >= 1 && stop <= 4 ? stop : 2,
  };
}

export async function savePlanPrefs(db: Db, userId: string, prefs: { slotMinutes: number; stopHours: number }): Promise<void> {
  await setSetting(db, SLOT_KEY(userId), String(prefs.slotMinutes));
  await setSetting(db, STOP_KEY(userId), String(prefs.stopHours));
}

/** Live logs from one hour before the day starts, through the end of the day, for the plan's 60-minute window. */
export function logsForPlan(db: Db, userId: string, fromMs: number, toMs: number): Promise<WaterLog[]> {
  return logsBetween(db, userId, fromMs, toMs);
}
