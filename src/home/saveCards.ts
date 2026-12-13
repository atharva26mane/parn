// Writes what saveOp planned, and takes it back again for the 5-second undo.
import { addActivity, addEntry, addFood, addNote, addReminder, addSupplement, addTodo, deleteEntry, getDb, type DailyLogTable } from '../db';
import { emitDayChanged } from '../lib/dayEvents';
import { emitWaterChanged } from '../lib/waterEvents';
import { logWater, removeWater } from '../lib/waterActions';
import { emitRemindersChanged } from '../reminders/events';
import { addFeel, removeWellbeing, saveSleepRecord } from '../db/wellbeing';
import type { SaveOp } from './cardSave';

export type Saved = { table: DailyLogTable | 'water_logs' | 'sleep_logs' | 'feel_logs'; id: string };

export async function saveOps(userId: string, ops: SaveOp[], now: Date = new Date()): Promise<Saved[]> {
  const db = await getDb();
  const out: Saved[] = [];
  for (const op of ops) {
    const loggedAt = 'at' in op && op.at ? op.at : undefined;
    if (op.table === 'water') {
      const r = await logWater(userId, op.ml, loggedAt);
      out.push({ table: 'water_logs', id: r.log.id });
    } else if (op.table === 'food') out.push({ table: 'food_logs', id: (await addFood(db, userId, { meal: op.meal, text: op.text, loggedAt }, now)).id });
    else if (op.table === 'supplement') out.push({ table: 'supplement_logs', id: (await addSupplement(db, userId, { name: op.name, dose: op.dose, loggedAt }, now)).id });
    else if (op.table === 'activity') out.push({ table: 'activity_logs', id: (await addActivity(db, userId, { kind: op.kind, minutes: op.minutes, loggedAt }, now)).id });
    else if (op.table === 'sleep') out.push({ table: 'sleep_logs', id: (await saveSleepRecord(db, userId, op, now)).id });
    else if (op.table === 'feel') out.push({ table: 'feel_logs', id: (await addFeel(db, userId, op.answers, op.at, now)).id });
    else if (op.table === 'note') out.push({ table: 'notes', id: (await addNote(db, userId, { text: op.text, loggedAt }, now)).id });
    else if (op.table === 'entry') out.push({ table: 'entries', id: (await addEntry(db, userId, { cat: op.cat, text: op.text, at: loggedAt }, now)).id });
    else if (op.table === 'todo') out.push({ table: 'todos', id: (await addTodo(db, userId, { title: op.title, due: op.due }, now)).id });
    else out.push({ table: 'reminders', id: (await addReminder(db, userId, { title: op.title, time: op.time, repeat: op.repeat, link: op.link ?? null }, now)).id });
  }
  announce(out);
  return out;
}

export async function undoSaved(userId: string, saved: Saved[]): Promise<void> {
  const db = await getDb();
  for (const s of [...saved].reverse()) {
    if (s.table === 'water_logs') await removeWater(userId, s.id);
    else if (s.table === 'sleep_logs' || s.table === 'feel_logs') await removeWellbeing(db, userId, s.table, s.id);
    else await deleteEntry(db, userId, s.table, s.id);
  }
  announce(saved);
}

function announce(saved: Saved[]) {
  if (saved.some((s) => s.table !== 'water_logs')) emitDayChanged();
  // Sleep and How I feel change the water plan, so the plan views refresh too.
  if (saved.some((s) => s.table === 'sleep_logs' || s.table === 'feel_logs')) emitWaterChanged();
  if (saved.some((s) => s.table === 'reminders')) emitRemindersChanged();
}
