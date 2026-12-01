import { dayKey } from '../lib/day';
import { cleanText, checkTime, deleteRow, editRow, insertRow, listRowsBetween, restoreRow } from './dailyCore';
import { touchPreset } from './presets';
import { LogError } from './logs';
import type { Db, FoodLog, Meal, Note, SupplementLog } from './types';

export const MEALS: readonly Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const LIMITS = { food: 500, note: 500, supplementName: 80, dose: 40, todo: 120 } as const;

function checkMeal(m: string): void {
  if (!(MEALS as readonly string[]).includes(m)) throw new LogError('invalidMeal');
}

export async function addFood(db: Db, userId: string, input: { meal: Meal; late?: boolean; text: string; loggedAt?: Date }, now: Date = new Date()): Promise<FoodLog> {
  checkMeal(input.meal);
  const text = cleanText(input.text, LIMITS.food) as string;
  const at = input.loggedAt ?? now;
  checkTime(at);
  return db.transaction(async (tx) => {
    const row = await insertRow<FoodLog>(tx, 'food_logs', userId, dayKey(at), { meal: input.meal, late: input.late ? 1 : 0, text, logged_at: at.toISOString() }, now);
    await touchPreset(tx, userId, { kind: 'food', meal: input.meal, text }, now);
    return row;
  });
}

export async function addSupplement(db: Db, userId: string, input: { name: string; dose?: string | null; loggedAt?: Date }, now: Date = new Date()): Promise<SupplementLog> {
  const name = cleanText(input.name, LIMITS.supplementName) as string;
  const dose = cleanText(input.dose, LIMITS.dose, true);
  const at = input.loggedAt ?? now;
  checkTime(at);
  return db.transaction(async (tx) => {
    const row = await insertRow<SupplementLog>(tx, 'supplement_logs', userId, dayKey(at), { name, dose, logged_at: at.toISOString() }, now);
    await touchPreset(tx, userId, { kind: 'supplement', text: name, dose }, now);
    return row;
  });
}

export async function addNote(db: Db, userId: string, input: { text: string; loggedAt?: Date }, now: Date = new Date()): Promise<Note> {
  const text = cleanText(input.text, LIMITS.note) as string;
  const at = input.loggedAt ?? now;
  checkTime(at);
  return db.transaction((tx) => insertRow<Note>(tx, 'notes', userId, dayKey(at), { text, logged_at: at.toISOString() }, now));
}

export function editFood(db: Db, userId: string, id: string, c: { meal?: Meal; late?: boolean; text?: string; loggedAt?: Date }, now: Date = new Date()): Promise<FoodLog> {
  const changes: Record<string, string | number | null> = {};
  if (c.meal !== undefined) { checkMeal(c.meal); changes.meal = c.meal; }
  if (c.late !== undefined) changes.late = c.late ? 1 : 0;
  if (c.text !== undefined) changes.text = cleanText(c.text, LIMITS.food);
  if (c.loggedAt !== undefined) { checkTime(c.loggedAt); changes.logged_at = c.loggedAt.toISOString(); }
  return editRow<FoodLog>(db, 'food_logs', userId, id, changes, now);
}
export function editSupplement(db: Db, userId: string, id: string, c: { name?: string; dose?: string | null; loggedAt?: Date }, now: Date = new Date()): Promise<SupplementLog> {
  const changes: Record<string, string | number | null> = {};
  if (c.name !== undefined) changes.name = cleanText(c.name, LIMITS.supplementName);
  if (c.dose !== undefined) changes.dose = cleanText(c.dose, LIMITS.dose, true);
  if (c.loggedAt !== undefined) { checkTime(c.loggedAt); changes.logged_at = c.loggedAt.toISOString(); }
  return editRow<SupplementLog>(db, 'supplement_logs', userId, id, changes, now);
}
export function editNote(db: Db, userId: string, id: string, c: { text?: string; loggedAt?: Date }, now: Date = new Date()): Promise<Note> {
  const changes: Record<string, string | number | null> = {};
  if (c.text !== undefined) changes.text = cleanText(c.text, LIMITS.note);
  if (c.loggedAt !== undefined) { checkTime(c.loggedAt); changes.logged_at = c.loggedAt.toISOString(); }
  return editRow<Note>(db, 'notes', userId, id, changes, now);
}

export const deleteFood = (db: Db, u: string, id: string, now?: Date) => deleteRow<FoodLog>(db, 'food_logs', u, id, now);
export const restoreFood = (db: Db, u: string, id: string, now?: Date) => restoreRow<FoodLog>(db, 'food_logs', u, id, now);
export const deleteSupplement = (db: Db, u: string, id: string, now?: Date) => deleteRow<SupplementLog>(db, 'supplement_logs', u, id, now);
export const restoreSupplement = (db: Db, u: string, id: string, now?: Date) => restoreRow<SupplementLog>(db, 'supplement_logs', u, id, now);
export const deleteNote = (db: Db, u: string, id: string, now?: Date) => deleteRow<Note>(db, 'notes', u, id, now);
export const restoreNote = (db: Db, u: string, id: string, now?: Date) => restoreRow<Note>(db, 'notes', u, id, now);

export const listFoodBetween = (db: Db, u: string, from: string, to: string) => listRowsBetween<FoodLog>(db, 'food_logs', u, from, to);
export const listSupplementsBetween = (db: Db, u: string, from: string, to: string) => listRowsBetween<SupplementLog>(db, 'supplement_logs', u, from, to);
export const listNotesBetween = (db: Db, u: string, from: string, to: string) => listRowsBetween<Note>(db, 'notes', u, from, to);
