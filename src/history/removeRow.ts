// Delete one line of a day and give back its undo. The same steps as Home's logged list (home/LoggedCard.tsx), so a
// delete on History tells the same screens (water plan, bottle, day) and Undo puts the row back exactly.
import { deleteEntry, getDb, restoreEntry, restoreLog } from '../db';
import { removeWellbeing, restoreWellbeing } from '../db/wellbeing';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { removeWater } from '../lib/waterActions';
import type { LoggedRow } from '../home/LoggedCard';

export async function removeRow(userId: string, row: Pick<LoggedRow, 'table' | 'id'>): Promise<() => Promise<void>> {
  const db = await getDb();
  if (row.table === 'water_logs') {
    await removeWater(userId, row.id);
    return async () => { await restoreLog(db, userId, row.id); emitWaterChanged(); };
  }
  if (row.table === 'sleep_logs' || row.table === 'feel_logs') {
    const local = row.table;
    await removeWellbeing(db, userId, local, row.id);
    emitWaterChanged(); // sleep and How I feel change the water plan
    return async () => { await restoreWellbeing(db, userId, local, row.id); emitWaterChanged(); };
  }
  const table = row.table;
  // A urine visit changes the water plan and the bottle steps too.
  const changed = table === 'body_signals' ? () => { emitDayChanged(); emitWaterChanged(); } : emitDayChanged;
  await deleteEntry(db, userId, table, row.id);
  changed();
  return async () => { await restoreEntry(db, userId, table, row.id); changed(); };
}
