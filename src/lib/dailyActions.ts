import { addFood, addNote, addSupplement, deleteFood, deleteNote, deleteSupplement } from '../db/dailyLogs';
import { getDb } from '../db/expoDb';
import { removePreset, undoPresetUse } from '../db/presets';
import { addTodo, deleteTodo } from '../db/todos';
import type { Meal, TodoDue } from '../db/types';
import { emitDataChanged } from './dataEvents';
import { createTapGuard } from './tapGuard';

export type LoggedKind = 'food' | 'supplement' | 'note' | 'todo';
export type LoggedItem = { kind: LoggedKind; id: string };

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

/** The 5-second undo: a soft delete. */
export async function undoLogged(userId: string, item: LoggedItem): Promise<void> {
  const db = await getDb();
  if (item.kind === 'food') {
    const row = await deleteFood(db, userId, item.id);
    await undoPresetUse(db, userId, { kind: 'food', meal: row.meal, text: row.text });
  } else if (item.kind === 'supplement') {
    const row = await deleteSupplement(db, userId, item.id);
    await undoPresetUse(db, userId, { kind: 'supplement', text: row.name, dose: row.dose });
  } else if (item.kind === 'note') await deleteNote(db, userId, item.id);
  else await deleteTodo(db, userId, item.id);
  emitDataChanged();
}

export async function removeSavedPreset(userId: string, id: string): Promise<void> {
  await removePreset(await getDb(), userId, id);
  emitDataChanged();
}
