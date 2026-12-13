// Small things Home remembers on this phone only (the settings table never syncs): which line of the day
// was shown, and which check-ins were answered or put away today.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { pickLine, rememberLine, type ShownLine } from '../logic/welcome';
import type { SlotId, SlotState } from '../logic/checkinSlots';
import type { Snooze } from '../checkin/deck';

const linesKey = (userId: string) => `welcome_lines:${userId}`;
const slotsKey = (userId: string, day: string) => `checkin_slots:${userId}:${day}`;

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Today's line, the same one all day; a line is not repeated within 30 days. */
export async function lineOfDay(db: Db, userId: string, today: string, count: number): Promise<number> {
  const shown = parse<ShownLine[]>(await getSetting(db, linesKey(userId)), []);
  const index = pickLine(today, shown, count);
  if (!shown.some((s) => s.key === today && s.index === index)) await setSetting(db, linesKey(userId), JSON.stringify(rememberLine(shown, today, index)));
  return index;
}

const offKey = (userId: string) => `checkin_off:${userId}`;
const snoozeKey = (userId: string) => `checkin_snooze:${userId}`;

/** Today's check-ins: which are done, what was answered (kept on this phone), and which are switched off. */
export async function getSlots(db: Db, userId: string, day: string): Promise<SlotState> {
  const [state, off] = await Promise.all([getSetting(db, slotsKey(userId, day)), getSetting(db, offKey(userId))]);
  const s = parse<SlotState>(state, { done: {} });
  return { ...s, off: parse<SlotState['off']>(off, {}) ?? {} };
}

/** Marks a check-in done for the day, with its answers when given. */
export async function markSlot(db: Db, userId: string, day: string, slot: SlotId, answers?: Record<string, unknown>): Promise<SlotState> {
  const cur = parse<SlotState>(await getSetting(db, slotsKey(userId, day)), { done: {} });
  const next: SlotState = { ...cur, done: { ...cur.done, [slot]: true }, ...(answers ? { answers: { ...cur.answers, [slot]: answers } } : {}) };
  delete next.off;
  await setSetting(db, slotsKey(userId, day), JSON.stringify(next));
  return getSlots(db, userId, day);
}

export async function getSlotsOff(db: Db, userId: string): Promise<NonNullable<SlotState['off']>> {
  return parse<SlotState['off']>(await getSetting(db, offKey(userId)), {}) ?? {};
}

/** Per check-in switches (Settings): a check-in switched off never pops up and has no Home card. */
export async function setSlotsOff(db: Db, userId: string, off: NonNullable<SlotState['off']>): Promise<void> {
  await setSetting(db, offKey(userId), JSON.stringify(off));
}

/** "Later" puts a check-in away for 45 minutes. */
export async function getSnooze(db: Db, userId: string): Promise<Snooze | null> {
  return parse<Snooze | null>(await getSetting(db, snoozeKey(userId)), null);
}
export async function setSnooze(db: Db, userId: string, z: Snooze | null): Promise<void> {
  await setSetting(db, snoozeKey(userId), JSON.stringify(z));
}
