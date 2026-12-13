// Changing a past food, medicine, activity, note or sleep entry, with a 5-second undo.
import { editEntry, editLine, moveEntry } from '../db/dailyLogs';
import type { ActivityKind, Db, Meal } from '../db/types';
import { updateSleepRecord } from '../db/wellbeing';
import type { LoggedRow } from '../home/LoggedCard';
import { cleanTime } from '../welcome/sleep';
import { hhmmOf, timeOnDay } from './calendar';

export type Draft =
  | { table: 'food_logs'; meal: Meal; text: string; time: string }
  | { table: 'supplement_logs'; name: string; dose: string; time: string }
  | { table: 'activity_logs'; kind: ActivityKind; minutes: number; time: string }
  | { table: 'notes'; text: string; time: string }
  | { table: 'entries'; text: string; time: string }
  | { table: 'sleep_logs'; bed: string; wake: string; quality: number };

/** The row as it is now, as a form to change. Null for rows that are not changed here. */
export function draftOf(row: LoggedRow): Draft | null {
  if (row.food) return { table: 'food_logs', meal: row.food.meal, text: row.food.text, time: hhmmOf(row.food.logged_at) };
  if (row.med) return { table: 'supplement_logs', name: row.med.name, dose: row.med.dose ?? '', time: hhmmOf(row.med.logged_at) };
  if (row.activity) return { table: 'activity_logs', kind: row.activity.kind, minutes: row.activity.minutes, time: hhmmOf(row.activity.logged_at) };
  if (row.entry) return { table: 'entries', text: row.entry.text, time: row.entry.time };
  if (row.note) return { table: 'notes', text: row.note.text, time: hhmmOf(row.note.logged_at) };
  if (row.sleep && !row.sleep.skipped) return { table: 'sleep_logs', bed: row.sleep.bed ?? '', wake: row.sleep.wake ?? '', quality: row.sleep.quality ?? 3 };
  if (row.sleep) return { table: 'sleep_logs', bed: '', wake: '', quality: 3 };
  return null;
}

export type DraftError = 'required' | 'time';

/** What is wrong with the form, if anything. */
export function checkDraft(d: Draft): DraftError | null {
  if (d.table === 'sleep_logs') return cleanTime(d.bed) && cleanTime(d.wake) ? null : 'time';
  if (!cleanTime(d.time)) return 'time';
  if (d.table === 'food_logs' || d.table === 'notes' || d.table === 'entries') return d.text.trim() ? null : 'required';
  if (d.table === 'supplement_logs') return d.name.trim() ? null : 'required';
  return null;
}

/**
 * Saves the form over the entry. `fromTime` is the time the entry has now, so the entry only moves when the time changed.
 * Throws the database's error when the entry is older than 30 days or the new time is in the future.
 */
export async function applyDraft(db: Db, userId: string, id: string, day: string, d: Draft, fromTime: string | null, now: Date = new Date()): Promise<void> {
  if (d.table === 'sleep_logs') {
    await updateSleepRecord(db, userId, id, { bed: cleanTime(d.bed), wake: cleanTime(d.wake), quality: d.quality, skipped: false }, now);
    return;
  }
  const time = cleanTime(d.time) as string;
  if (d.table === 'entries') {
    await editLine(db, userId, id, { text: d.text, time }, now);
    return;
  }
  if (fromTime !== time) await moveEntry(db, userId, d.table, id, timeOnDay(day, time), now);
  if (d.table === 'food_logs') await editEntry(db, userId, id, { table: d.table, meal: d.meal, text: d.text }, now);
  else if (d.table === 'supplement_logs') await editEntry(db, userId, id, { table: d.table, name: d.name, dose: d.dose }, now);
  else if (d.table === 'notes') await editEntry(db, userId, id, { table: d.table, text: d.text }, now);
  else await editEntry(db, userId, id, { table: d.table, kind: d.kind, minutes: d.minutes }, now);
}

/** Saves the change and gives back the undo, which puts the old values back. */
export async function saveEdit(db: Db, userId: string, row: LoggedRow, day: string, next: Draft, clock: () => Date = () => new Date()): Promise<() => Promise<void>> {
  const old = draftOf(row);
  if (!old || old.table !== next.table) throw new Error('mismatch');
  const oldTime = 'time' in old ? old.time : null;
  await applyDraft(db, userId, row.id, day, next, oldTime, clock());
  const newTime = 'time' in next ? cleanTime(next.time) : null;
  if (old.table === 'sleep_logs' && row.sleep?.skipped) {
    return async () => { await updateSleepRecord(db, userId, row.id, { skipped: true }, clock()); };
  }
  return async () => { await applyDraft(db, userId, row.id, day, old, newTime, clock()); };
}
