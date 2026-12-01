import { addFood, addNote, addSupplement, deleteFood, deleteNote, deleteSupplement, editFood, editNote, editSupplement, restoreFood, restoreNote, restoreSupplement } from '../db/dailyLogs';
import { restoreLog } from '../db/logs';
import { getDb } from '../db/expoDb';
import { removePreset, undoPresetUse } from '../db/presets';
import { addTodo, deleteTodo, editTodo, restoreTodo, setTodoDone } from '../db/todos';
import type { Meal, TodoDue } from '../db/types';
import { emitDataChanged } from './dataEvents';
import { createTapGuard } from './tapGuard';

export type LoggedKind = 'food' | 'supplement' | 'note' | 'todo' | 'water';
/** `action: 'deleted'` means the toast offers to bring a deleted entry back; otherwise it offers to take back a new one. */
export type LoggedItem = { kind: LoggedKind; id: string; action?: 'deleted' };

// A second tap on the same chip within 1 second is ignored. Two logs only if tapped twice on purpose.
const guard = createTapGuard(1000);
export const acceptTap = (key: string): boolean => guard(key);

export async function logFood(userId: string, input: { meal: Meal; late: boolean; text: string }): Promise<LoggedItem> {
  const row = await addFood(await getDb(), userId, input);
  emitDataChanged();
  return { kind: 'food', id: row.id };
}

export async function logSupplement(userId: string, input: { name: string; dose: string }): Promise<LoggedItem> {
  const row = await addSupplement(await getDb(), userId, input);
  emitDataChanged();
  return { kind: 'supplement', id: row.id };
}

export async function logNote(userId: string, text: string): Promise<LoggedItem> {
  const row = await addNote(await getDb(), userId, { text });
  emitDataChanged();
  return { kind: 'note', id: row.id };
}

export async function logTodo(userId: string, input: { title: string; due: TodoDue }): Promise<LoggedItem> {
  const row = await addTodo(await getDb(), userId, input);
  emitDataChanged();
  return { kind: 'todo', id: row.id };
}

/** Soft delete an entry (food, supplement, note, to-do) and let the caller offer the 5-second undo. */
export async function deleteEntry(userId: string, kind: Exclude<LoggedKind, 'water'>, id: string): Promise<LoggedItem> {
  const db = await getDb();
  if (kind === 'food') await deleteFood(db, userId, id);
  else if (kind === 'supplement') await deleteSupplement(db, userId, id);
  else if (kind === 'note') await deleteNote(db, userId, id);
  else await deleteTodo(db, userId, id);
  emitDataChanged();
  return { kind, id, action: 'deleted' };
}

/** The 5-second undo. For a new log it is a soft delete; for a deleted entry it brings it back. */
export async function undoLogged(userId: string, item: LoggedItem): Promise<void> {
  const db = await getDb();
  if (item.action === 'deleted') {
    if (item.kind === 'food') await restoreFood(db, userId, item.id);
    else if (item.kind === 'supplement') await restoreSupplement(db, userId, item.id);
    else if (item.kind === 'note') await restoreNote(db, userId, item.id);
    else if (item.kind === 'todo') await restoreTodo(db, userId, item.id);
    else await restoreLog(db, userId, item.id);
    emitDataChanged();
    return;
  }
  if (item.kind === 'food') {
    const row = await deleteFood(db, userId, item.id);
    await undoPresetUse(db, userId, { kind: 'food', meal: row.meal, text: row.text });
  } else if (item.kind === 'supplement') {
    const row = await deleteSupplement(db, userId, item.id);
    await undoPresetUse(db, userId, { kind: 'supplement', text: row.name, dose: row.dose });
  } else if (item.kind === 'note') await deleteNote(db, userId, item.id);
  else if (item.kind === 'todo') await deleteTodo(db, userId, item.id);
  emitDataChanged();
}

export async function removeSavedPreset(userId: string, id: string): Promise<void> {
  await removePreset(await getDb(), userId, id);
  emitDataChanged();
}

export type EntryEdit =
  | { kind: 'food'; id: string; meal: Meal; late: boolean; text: string }
  | { kind: 'supplement'; id: string; name: string; dose: string }
  | { kind: 'note'; id: string; text: string }
  | { kind: 'todo'; id: string; title: string; due: TodoDue };

/** Save changes to an entry (30-day rule is enforced in the data layer). */
export async function saveEntryEdit(userId: string, e: EntryEdit): Promise<void> {
  const db = await getDb();
  if (e.kind === 'food') await editFood(db, userId, e.id, { meal: e.meal, late: e.late, text: e.text });
  else if (e.kind === 'supplement') await editSupplement(db, userId, e.id, { name: e.name, dose: e.dose });
  else if (e.kind === 'note') await editNote(db, userId, e.id, { text: e.text });
  else await editTodo(db, userId, e.id, { title: e.title, due: e.due });
  emitDataChanged();
}

/** Tick or untick a to-do. */
export async function tickTodo(userId: string, id: string, done: boolean): Promise<void> {
  await setTodoDone(await getDb(), userId, id, done);
  emitDataChanged();
}
