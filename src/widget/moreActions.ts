// Taps on the Quick water and Body signals widgets, run in the background without opening the app (task.tsx).
import { addBodySignals, addLog, deleteEntry, deleteLog, getDb } from '../db';
import { emitWaterChanged } from '../lib/waterEvents';
import { isWidgetSignal, WIDGET_UNDO_GRACE_MS, WIDGET_UNDO_MS, type WidgetSignal } from './MoreWidgets';
import { readSnapshot } from './store';

export type QuickLogged = { id: string; userId: string; ml: number; at: number };
export type SignalLogged = { id: string; userId: string; signal: WidgetSignal; level: number; at: number };

/** Amounts the quick widget may log: the same limits as a typed amount in the app. */
const okMl = (ml: unknown): ml is number => typeof ml === 'number' && Number.isInteger(ml) && ml >= 10 && ml <= 2000;

/** Logs one quick water for the signed-in user. Null when nobody is signed in or the amount is out of range. */
export async function logQuickFromWidget(ml: unknown, now: Date = new Date()): Promise<QuickLogged | null> {
  if (!okMl(ml)) return null;
  const snap = await readSnapshot();
  if (!snap) return null;
  const log = await addLog(await getDb(), snap.u, { drinkType: 'water', amountMl: ml }, now);
  emitWaterChanged();
  return { id: log.id, userId: snap.u, ml, at: now.getTime() };
}

/** Logs one body signal (urine colour, lips or sweat). Null when nobody is signed in or the answer is not one of the widget's. */
export async function logSignalFromWidget(signal: unknown, level: unknown, now: Date = new Date()): Promise<SignalLogged | null> {
  if (!isWidgetSignal(signal, level)) return null;
  const snap = await readSnapshot();
  if (!snap) return null;
  const [row] = await addBodySignals(await getDb(), snap.u, { [signal]: level }, now);
  return { id: row.id, userId: snap.u, signal, level: level as number, at: now.getTime() };
}

const inUndo = (at: unknown, now: Date) => typeof at === 'number' && now.getTime() - at >= 0 && now.getTime() - at <= WIDGET_UNDO_MS + WIDGET_UNDO_GRACE_MS;

/** Takes back a quick water, only within the 5 seconds of Undo. */
export async function undoQuickFromWidget(id: unknown, at: unknown, now: Date = new Date()): Promise<boolean> {
  if (typeof id !== 'string' || !inUndo(at, now)) return false;
  const snap = await readSnapshot();
  if (!snap) return false;
  await deleteLog(await getDb(), snap.u, id, now);
  emitWaterChanged();
  return true;
}

/** Takes back a body signal, only within the 5 seconds of Undo. */
export async function undoSignalFromWidget(id: unknown, at: unknown, now: Date = new Date()): Promise<boolean> {
  if (typeof id !== 'string' || !inUndo(at, now)) return false;
  const snap = await readSnapshot();
  if (!snap) return false;
  await deleteEntry(await getDb(), snap.u, 'body_signals', id, now);
  return true;
}
