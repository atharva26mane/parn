// Once a week the app keeps a backup file in its own folder on this phone and keeps the newest 4 (Daily Log Next weekly.ts).
import { dayKey } from '../lib/day';
import type { Db } from '../db/types';
import { backupDue, backupText, buildBackup, rowCount, toPrune, weeklyName } from './backup';
import { listWeekly, removeWeekly, saveWeekly } from './files';

export type WeeklyResult = 'saved' | 'notDue' | 'failed';

/** `force` is "Back up now". Never throws: a failed weekly copy must not stop the app. */
export async function runWeeklyBackup(db: Db, userId: string, now: Date = new Date(), force = false): Promise<WeeklyResult> {
  try {
    const file = await buildBackup(db, userId, now);
    const today = dayKey(now);
    const list = await listWeekly();
    if (!force && !backupDue(list, today, rowCount(file) > 0)) return 'notDue';
    await saveWeekly(weeklyName(today), backupText(file));
    await removeWeekly(toPrune([...list.filter((b) => b.name !== weeklyName(today)), { name: weeklyName(today) }]));
    return 'saved';
  } catch {
    return 'failed';
  }
}
