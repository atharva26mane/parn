// The tank's four quick buttons, from Daily Log Next (lib/water/quick.ts): tap adds water, hold 550 ms opens
// "Change this button". Kept per user on this phone (a phone setting, no database change), plus the one-time pour tip.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

export const DEF_Q: readonly number[] = [100, 200, 250, 500];
/** Presets in the "Change this button" sheet. */
export const QK_PRESETS: readonly number[] = [50, 100, 150, 200, 250, 300, 350, 400, 500, 750, 1000];
export const QUICK_MIN = 10;
export const QUICK_MAX = 2000;
/** Long press opens the sheet after 550 ms; moving more than 12 px cancels it. */
export const QUICK_LONG_PRESS_MS = 550;
export const QUICK_MOVE_CANCEL_PX = 12;
/** The one-time tip shows 3.5 s after the Water tab first opens. */
export const POUR_TIP_DELAY_MS = 3500;

const key = (userId: string) => `water.quick:${userId}`;
const TIP_KEY = 'water.tipPour';

/** The four buttons: the saved list when it is exactly 4 values of 10-2000, else the defaults. */
export function quickButtons(raw: unknown): number[] {
  let q: unknown = raw;
  if (typeof raw === 'string') {
    try { q = JSON.parse(raw); } catch { q = null; }
  }
  return Array.isArray(q) && q.length === 4 && q.every((x) => typeof x === 'number' && x >= QUICK_MIN && x <= QUICK_MAX) ? (q as number[]).slice() : DEF_Q.slice();
}

/** -/+ in the sheet: step 10 under 100 ml, else 50; kept in 10-2000. */
export function stepQuick(value: number, dir: '+' | '-'): number {
  const st = value < 100 ? 10 : 50;
  return Math.max(QUICK_MIN, Math.min(QUICK_MAX, value + (dir === '+' ? st : -st)));
}

/** One button changed: the new list. */
export function setQuickButton(list: readonly number[], index: number, value: number): number[] {
  const q = quickButtons(list.slice());
  q[index] = Math.max(QUICK_MIN, Math.min(QUICK_MAX, Math.round(value)));
  return q;
}

export async function loadQuickButtons(db: Db, userId: string): Promise<number[]> {
  return quickButtons(await getSetting(db, key(userId)));
}

export async function saveQuickButtons(db: Db, userId: string, list: readonly number[]): Promise<void> {
  await setSetting(db, key(userId), JSON.stringify(quickButtons(list.slice())));
}

/** True the first time only: the pour tip is shown once on this phone, ever. */
export async function takePourTip(db: Db): Promise<boolean> {
  if (await getSetting(db, TIP_KEY)) return false;
  await setSetting(db, TIP_KEY, '1');
  return true;
}
