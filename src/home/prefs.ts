// Small things Home remembers on this phone only (the settings table never syncs): which line of the day
// was shown, and which check-ins were answered or put away today.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { pickLine, rememberLine, type ShownLine } from '../logic/welcome';
import type { SlotId, SlotState } from '../logic/checkinSlots';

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

export async function getSlots(db: Db, userId: string, day: string): Promise<SlotState> {
  return parse<SlotState>(await getSetting(db, slotsKey(userId, day)), { done: {} });
}

export async function markSlot(db: Db, userId: string, day: string, slot: SlotId): Promise<SlotState> {
  const cur = await getSlots(db, userId, day);
  const next = { ...cur, done: { ...cur.done, [slot]: true } };
  await setSetting(db, slotsKey(userId, day), JSON.stringify(next));
  return next;
}
