import { addLog, deleteLog, editLog, getDb, getSlowDownShownAt, recentTotalMl, saveSlowDownShownAt, type LogChanges, type WaterLog } from '../db';
import { emitWaterChanged } from './waterEvents';
import { HOUR_MS, shouldShowSlowDown } from './water';
import { answerQuickWater, loadBottle, quickWaterAdded } from '../water/bottleStore';
import { emitRemindersChanged } from '../reminders/events';

/** `bottle`: quick water while a bottle is open: 'ask' the first time (offer "Keep it apart"), 'apart' once kept apart. */
export type LoggedResult = { log: WaterLog; ml: number; slowDown: boolean; bottle?: 'ask' | 'apart' | null };

/** Writes one water log (local first, then queued for sync). Shows the slow-down line at most once an hour. */
export async function logWater(userId: string, ml: number, loggedAt?: Date, opts: { quick?: boolean } = {}): Promise<LoggedResult> {
  const db = await getDb();
  const now = new Date();
  const log = await addLog(db, userId, { drinkType: 'water', amountMl: ml, loggedAt }, now);
  // Quick water (not a bottle step) while a bottle is open: counted in it and asked once, or kept apart.
  let bottle: LoggedResult['bottle'] = null;
  if (opts.quick && !loggedAt) {
    const b = await loadBottle(db, userId, now.getTime());
    if (b.open) {
      const q = await quickWaterAdded(db, userId, b.open, log.id);
      bottle = q.ask ? 'ask' : q.apart ? 'apart' : null;
    }
  }
  emitWaterChanged();
  const recent = await recentTotalMl(db, userId, now, HOUR_MS);
  const lastShown = await getSlowDownShownAt(db, userId);
  const slowDown = shouldShowSlowDown(recent, lastShown, now.getTime());
  if (slowDown) await saveSlowDownShownAt(db, userId, now.getTime());
  return { log, ml, slowDown, bottle };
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

/** "Keep it apart": this water and the rest of this bottle's quick water stop counting toward the open bottle. */
export async function keepApart(userId: string, logId: string): Promise<void> {
  const db = await getDb();
  const b = await loadBottle(db, userId, Date.now());
  if (b.open) await answerQuickWater(db, userId, b.open, 'apart', logId);
  emitWaterChanged();
  emitRemindersChanged();
}
