// The urine widget's taps, run in the background without opening the app (the widget task in task.tsx).
import { addBodySignals, deleteEntry, getDb } from '../db';
import type { UrineLevel } from '../logic/urine';
import { readSnapshot } from './store';
import { URINE_UNDO_GRACE_MS, URINE_UNDO_MS } from './UrineWidget';

export type UrineLogged = { id: string; userId: string; level: UrineLevel; at: number };

const isLevel = (x: unknown): x is UrineLevel => x === 0 || x === 1 || x === 2 || x === 3;

/** Logs one visit for the signed-in user. Null when nobody is signed in or the level is not 0 to 3. */
export async function logUrineFromWidget(level: unknown, now: Date = new Date()): Promise<UrineLogged | null> {
  if (!isLevel(level)) return null;
  const snap = await readSnapshot();
  if (!snap) return null;
  const db = await getDb();
  const [row] = await addBodySignals(db, snap.u, { urine: level }, now);
  return { id: row.id, userId: snap.u, level, at: now.getTime() };
}

/** Takes back a visit logged from the widget, only within the 5 seconds of Undo. */
export async function undoUrineFromWidget(id: unknown, at: unknown, now: Date = new Date()): Promise<boolean> {
  if (typeof id !== 'string' || typeof at !== 'number') return false;
  const age = now.getTime() - at;
  if (age < 0 || age > URINE_UNDO_MS + URINE_UNDO_GRACE_MS) return false;
  const snap = await readSnapshot();
  if (!snap) return false;
  await deleteEntry(await getDb(), snap.u, 'body_signals', id, now);
  return true;
}
