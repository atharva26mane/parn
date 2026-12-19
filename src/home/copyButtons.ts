// Daily Log Next's "Show copy buttons" (lib/settings copyButtonOn): off unless turned on. A phone setting per user.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';
import { loadDiary } from '../db/diary';
import { shiftKey } from '../logic/dates';
import { copyDeps } from '../history/dayCopy';
import { formatDayForCopy, last3DaysText } from '../dln/copy/dayCopy';
import { getTodayKey } from '../dln/time/day';

const key = (userId: string) => `copy.buttons:${userId}`;

export const copyButtonOn = (stored: string | null) => stored === 'on';

export async function getCopyButtons(db: Db, userId: string): Promise<boolean> {
  return copyButtonOn(await getSetting(db, key(userId)));
}

export async function setCopyButtons(db: Db, userId: string, on: boolean): Promise<void> {
  await setSetting(db, key(userId), on ? 'on' : 'off');
}

/** Today's text, as Daily Log Next's "Copy today". */
export async function todayCopy(db: Db, userId: string, goal: number, now: Date = new Date()): Promise<string> {
  const today = getTodayKey(now);
  const data = await loadDiary(db, userId, shiftKey(today, -1), today);
  return formatDayForCopy(data, today, now, copyDeps(goal));
}

/** "Last 3 days": null when nothing was logged in them. */
export async function last3Copy(db: Db, userId: string, goal: number, now: Date = new Date()): Promise<{ text: string; days: number } | null> {
  const today = getTodayKey(now);
  const data = await loadDiary(db, userId, shiftKey(today, -3), today);
  return last3DaysText(data, now, copyDeps(goal));
}

// Home and Settings share the switch: Settings tells Home when it changes.
type Listener = (on: boolean) => void;
const listeners = new Set<Listener>();
export function onCopyButtons(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function emitCopyButtons(on: boolean): void {
  listeners.forEach((fn) => fn(on));
}
