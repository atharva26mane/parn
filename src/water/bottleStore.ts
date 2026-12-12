// The water bottle, kept on this phone only (the settings table never syncs): its size, the bottle that is
// open now, and the last finished bottle so it can be undone. Finishing logs it as a few water logs spread
// from the start to the finish, so the plan sees it drunk over time. Logic lives in src/logic/bottle.ts.
import { addLog, deleteLog } from '../db/logs';
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { dayBoundsUtc } from '../lib/day';
import { isOpen, splitDrink, startBottle, tickBottle, setFinishBy, validSize, type FinishChoice, type OpenBottle } from '../logic/bottle';

export const BOTTLE_SIZES = [330, 500, 650, 750, 1000, 1500] as const;
/** Undo stays on offer this long after a bottle was logged. */
export const BOTTLE_UNDO_MS = 15 * 60_000;

export type BottleLast = { day: string; ids: string[]; ml: number; parts: number; at: number };
export type BottleData = { size: number; open: OpenBottle | null; last: BottleLast | null };

const sizeKey = (u: string) => `bottle_size:${u}`;
const openKey = (u: string) => `bottle_open:${u}`;
const lastKey = (u: string) => `bottle_last:${u}`;

function parse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function loadBottle(db: Db, userId: string, now: number): Promise<BottleData> {
  const [s, o, l] = await Promise.all([getSetting(db, sizeKey(userId)), getSetting(db, openKey(userId)), getSetting(db, lastKey(userId))]);
  const open = parse<OpenBottle>(o);
  return { size: validSize(s), open: open && isOpen(open, now) ? open : null, last: parse<BottleLast>(l) };
}

/** Saves the size; an open bottle takes the new size too. Returns the saved size, or 0 if it was not 100 to 5000 ml. */
export async function saveBottleSize(db: Db, userId: string, size: number, open: OpenBottle | null): Promise<number> {
  const v = validSize(size);
  if (!v) return 0;
  await setSetting(db, sizeKey(userId), String(v));
  if (open) await saveOpen(db, userId, { ...open, size: v });
  return v;
}

export async function saveOpen(db: Db, userId: string, open: OpenBottle | null): Promise<void> {
  await setSetting(db, openKey(userId), open ? JSON.stringify(open) : '');
}

export async function startBottleNow(db: Db, userId: string, size: number, now: number, ratePerMin: number): Promise<OpenBottle> {
  const open = startBottle(size, now, ratePerMin);
  await saveOpen(db, userId, open);
  await setSetting(db, lastKey(userId), '');
  return open;
}

export async function tickOpen(db: Db, userId: string, open: OpenBottle, now: number): Promise<OpenBottle> {
  const next = tickBottle(open, now);
  await saveOpen(db, userId, next);
  return next;
}

export async function finishIn(db: Db, userId: string, open: OpenBottle, choice: FinishChoice, now: number, ratePerMin: number): Promise<OpenBottle> {
  const next = setFinishBy(open, choice, now, ratePerMin);
  await saveOpen(db, userId, next);
  return next;
}

/** Logs `ml` drunk from `startMs` to `endMs` as a few parts, closes the open bottle and remembers it for undo. */
export async function finishBottle(db: Db, userId: string, input: { ml: number; startMs: number; endMs: number; day: string; now: Date }): Promise<BottleLast> {
  const dayStart = new Date(dayBoundsUtc(input.day).start).getTime();
  const parts = splitDrink(input.ml, input.startMs, input.endMs, dayStart);
  const ids: string[] = [];
  for (const p of parts) {
    const log = await addLog(db, userId, { drinkType: 'water', amountMl: p.ml, loggedAt: new Date(p.at) }, input.now);
    ids.push(log.id);
  }
  const last: BottleLast = { day: input.day, ids, ml: input.ml, parts: parts.length, at: input.now.getTime() };
  await saveOpen(db, userId, null);
  await setSetting(db, lastKey(userId), JSON.stringify(last));
  return last;
}

/** Removes the logs of the last finished bottle. */
export async function undoBottle(db: Db, userId: string, last: BottleLast): Promise<void> {
  for (const id of last.ids) {
    try {
      await deleteLog(db, userId, id);
    } catch {
      // Already removed by hand: nothing to undo for that part.
    }
  }
  await setSetting(db, lastKey(userId), '');
}

/** Undo is on offer for 15 minutes on the same day. */
export function canUndoBottle(last: BottleLast | null, day: string, now: number): last is BottleLast {
  return !!last && last.day === day && now - last.at < BOTTLE_UNDO_MS;
}

/** The plan's pace in ml per minute: what is left over the time left before the last sip. */
export function planRate(goalMl: number, consumedMl: number, cutoffAt: Date | null, now: number): number {
  if (!cutoffAt) return 0;
  const mins = (cutoffAt.getTime() - now) / 60_000;
  const left = goalMl - consumedMl;
  return mins > 0 && left > 0 ? left / mins : 0;
}
