// The water bottle, kept on this phone only (the settings table never syncs): its size, the bottle that is
// open now, and the last finished bottle so it can be undone. Water logged while a bottle is open counts
// toward it; Finish logs only what is still missing, as a few logs spread over the time, so the plan sees it
// drunk over time. Logic lives in src/logic/bottle.ts.
import { addLog, deleteLog, logsBetween } from '../db/logs';
import { getProfile, getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { dayBoundsUtc } from '../lib/day';
import { PLAN_DEFAULT_SLEEP, PLAN_DEFAULT_WAKE } from '../lib/planDefaults';
import { listUrineSince } from '../db/wellbeing';
import { urineGap } from '../logic/urine';
import { bottleRestToLog, bottleState, catchUp, countedMl, isOpen, quickWaterChoice, splitDrink, startBottle, tickBottle, setFinishBy, validSize, withMix, type BottleMix, type FinishChoice, type OpenBottle } from '../logic/bottle';

export const BOTTLE_SIZES = [330, 500, 650, 750, 1000, 1500] as const;
/** Undo stays on offer this long after a bottle was logged. */
export const BOTTLE_UNDO_MS = 15 * 60_000;

export type BottleLast = { day: string; ids: string[]; ml: number; parts: number; at: number };
/** `loggedMl` is the water logged since the open bottle was started. */
export type BottleData = { size: number; open: OpenBottle | null; last: BottleLast | null; loggedMl: number };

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

/** The first bedtime ('HH:MM', may be after midnight) after `fromMs`, in this phone's time. */
export function bedAfter(hhmm: string, fromMs: number): number {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(fromMs);
  d.setHours(h || 0, m || 0, 0, 0);
  if (d.getTime() <= fromMs) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Water (not other drinks) logged from the bottle's start until now. */
export async function bottleLoggedMl(db: Db, userId: string, open: OpenBottle, now: number): Promise<number> {
  const logs = await logsBetween(db, userId, open.start, now + 1);
  // Water the person kept apart from this bottle (asked once per bottle) never counts toward it.
  return countedMl(logs.filter((l) => l.drink_type === 'water').map((l) => ({ id: l.id, ml: l.amount_ml })), open);
}

/**
 * The answer to "does this quick water count in your bottle?", asked once per bottle. 'apart' keeps `logId` (and
 * every later quick water for this bottle) out of it. Returns the saved bottle.
 */
export async function answerQuickWater(db: Db, userId: string, open: OpenBottle, mix: BottleMix, logId?: string): Promise<OpenBottle> {
  const next = withMix(open, mix, logId);
  await saveOpen(db, userId, next);
  return next;
}

/**
 * Call after quick water was logged (`logId`) while a bottle is open. The first time for this bottle it counts in
 * and `ask` is true (offer "Keep it apart" once); after the person chose apart, it is kept out of the bottle too.
 */
export async function quickWaterAdded(db: Db, userId: string, open: OpenBottle | null, logId: string): Promise<{ open: OpenBottle | null; ask: boolean; apart: boolean }> {
  const c = quickWaterChoice(open);
  if (!open) return { open, ask: false, apart: false };
  if (c.apart) return { open: await answerQuickWater(db, userId, open, 'apart', logId), ask: false, apart: true };
  if (c.ask) return { open: await answerQuickWater(db, userId, open, 'in'), ask: true, apart: false };
  return { open, ask: false, apart: false };
}

/** What a finish should log: the ml drunk minus the water already logged for this bottle (never twice). */
export async function restToLog(db: Db, userId: string, open: OpenBottle | null, drankMl: number, now: number): Promise<number> {
  const had = open ? await bottleLoggedMl(db, userId, open, now) : 0;
  return bottleRestToLog(drankMl, had);
}

/**
 * Reads the bottle. When the open one is fully drunk it is closed, so the regular plan comes back. When
 * its next step is over 15 minutes late, what is left is spread again until its finish time or bedtime.
 */
export async function loadBottle(db: Db, userId: string, now: number): Promise<BottleData> {
  const [s, o, l] = await Promise.all([getSetting(db, sizeKey(userId)), getSetting(db, openKey(userId)), getSetting(db, lastKey(userId))]);
  const last = parse<BottleLast>(l);
  const size = validSize(s);
  let open = parse<OpenBottle>(o);
  if (!open || !isOpen(open, now)) return { size, open: null, last, loggedMl: 0 };
  const loggedMl = await bottleLoggedMl(db, userId, open, now);
  if (loggedMl >= open.size) {
    await saveOpen(db, userId, null);
    return { size, open: null, last, loggedMl: 0 };
  }
  if (bottleState(open, now, loggedMl).behind) {
    const { bed, gap } = await bottlePace(db, userId, open.start, now);
    open = catchUp(open, now, loggedMl, bed, gap);
    await saveOpen(db, userId, open);
  }
  return { size, open, last, loggedMl };
}

/**
 * Bedtime after the bottle's start, and the minutes between catch-up steps from today's urine: 15 after a dark colour
 * or few visits, 20 otherwise.
 */
export async function bottlePace(db: Db, userId: string, startMs: number, now: number): Promise<{ bed: number; gap: 15 | 20 }> {
  const profile = await getProfile(db, userId);
  const wake = wakeToday(profile?.wake_time ?? PLAN_DEFAULT_WAKE, now);
  const visits = await listUrineSince(db, userId, wake);
  return { bed: bedAfter(profile?.sleep_time ?? PLAN_DEFAULT_SLEEP, startMs), gap: urineGap(visits, new Date(now), wake).gap };
}

/** Today's wake time ('HH:MM') as a date: the latest one at or before now. */
export function wakeToday(hhmm: string, now: number): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h || 0, m || 0, 0, 0);
  if (d.getTime() > now) d.setDate(d.getDate() - 1);
  return d;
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
  const { bed, gap } = await bottlePace(db, userId, now, now);
  const open = startBottle(size, now, ratePerMin, { gap, bedMs: bed });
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

/**
 * Logs `ml` (what is still missing from the bottle) drunk from `startMs` to `endMs` as a few parts, closes the
 * open bottle and remembers it for undo. When nothing is missing it only closes the bottle and returns null.
 */
export async function finishBottle(db: Db, userId: string, input: { ml: number; startMs: number; endMs: number; day: string; now: Date }): Promise<BottleLast | null> {
  await saveOpen(db, userId, null);
  if (input.ml <= 0) return null;
  const dayStart = new Date(dayBoundsUtc(input.day).start).getTime();
  const parts = splitDrink(input.ml, input.startMs, input.endMs, dayStart);
  const ids: string[] = [];
  for (const p of parts) {
    const log = await addLog(db, userId, { drinkType: 'water', amountMl: p.ml, loggedAt: new Date(p.at) }, input.now);
    ids.push(log.id);
  }
  const last: BottleLast = { day: input.day, ids, ml: input.ml, parts: parts.length, at: input.now.getTime() };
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
