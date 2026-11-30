import { addLog, deleteLog, editLog, getDb, getSlowDownShownAt, recentTotalMl, saveSlowDownShownAt, type LogChanges, type WaterLog } from '../db';
import { emitWaterChanged } from './waterEvents';
import { HOUR_MS, shouldShowSlowDown } from './water';

export type LoggedResult = { log: WaterLog; ml: number; slowDown: boolean };

/** Writes one water log (local first, then queued for sync). Shows the slow-down line at most once an hour. */
export async function logWater(userId: string, ml: number, loggedAt?: Date): Promise<LoggedResult> {
  const db = await getDb();
  const now = new Date();
  const log = await addLog(db, userId, { drinkType: 'water', amountMl: ml, loggedAt }, now);
  emitWaterChanged();
  const recent = await recentTotalMl(db, userId, now, HOUR_MS);
  const lastShown = await getSlowDownShownAt(db, userId);
  const slowDown = shouldShowSlowDown(recent, lastShown, now.getTime());
  if (slowDown) await saveSlowDownShownAt(db, userId, now.getTime());
  return { log, ml, slowDown };
}

export async function changeWater(userId: string, id: string, changes: LogChanges): Promise<WaterLog> {
  const db = await getDb();
  const log = await editLog(db, userId, id, changes);
  emitWaterChanged();
  return log;
}

/** Soft delete. Also used by the 5-second undo. */
export async function removeWater(userId: string, id: string): Promise<WaterLog> {
  const db = await getDb();
  const log = await deleteLog(db, userId, id);
  emitWaterChanged();
  return log;
}
