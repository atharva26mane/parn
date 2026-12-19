// The + sheet's Quick tiles, ported from Daily Log Next lib/plus/tiles.ts (PR 36): the user picks which tiles show
// and their order (Edit); the rest sit under a "More" row. Parn adds Plans. Kept per user on the phone.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

export const PLUS_TILES = ['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine', 'meds', 'habits', 'weight', 'plans'] as const;
export type PlusTileId = (typeof PLUS_TILES)[number];

/** Shown by default: Daily Log Next's two rows of three. The rest start under More. */
export const PLUS_DEFAULT_SHOWN: readonly PlusTileId[] = ['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine'];

export interface PlusLayout {
  /** All tiles, in the user's order. */
  order: PlusTileId[];
  /** The tiles in the grid; the others go under More. */
  shown: PlusTileId[];
}

const isTile = (x: unknown): x is PlusTileId => typeof x === 'string' && (PLUS_TILES as readonly string[]).includes(x);

/** The saved layout, cleaned: known tiles only, no repeats, missing ones added at the end of the order. */
export function plusLayout(raw: unknown): PlusLayout {
  const r = raw && typeof raw === 'object' ? (raw as { order?: unknown; shown?: unknown }) : null;
  const order: PlusTileId[] = [];
  if (r && Array.isArray(r.order)) for (const x of r.order) if (isTile(x) && !order.includes(x)) order.push(x);
  for (const t of PLUS_TILES) if (!order.includes(t)) order.push(t);
  const shown = r && Array.isArray(r.shown)
    ? order.filter((t) => (r.shown as unknown[]).includes(t))
    : order.filter((t) => PLUS_DEFAULT_SHOWN.includes(t));
  return { order, shown };
}

/** Tiles in the grid, in order, and those under More, in order. */
export function plusSplit(l: PlusLayout): { grid: PlusTileId[]; more: PlusTileId[] } {
  return { grid: l.order.filter((t) => l.shown.includes(t)), more: l.order.filter((t) => !l.shown.includes(t)) };
}

export function movePlusTile(l: PlusLayout, id: PlusTileId, dir: -1 | 1): PlusLayout {
  const i = l.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = l.order.slice();
  [order[i], order[j]] = [order[j], order[i]];
  return { order, shown: order.filter((t) => l.shown.includes(t)) };
}

export function showPlusTile(l: PlusLayout, id: PlusTileId, on: boolean): PlusLayout {
  const set = new Set(l.shown);
  if (on) set.add(id);
  else set.delete(id);
  return { order: l.order.slice(), shown: l.order.filter((t) => set.has(t)) };
}

export function isDefaultPlus(l: PlusLayout): boolean {
  const d = plusLayout(null);
  return l.order.join() === d.order.join() && l.shown.join() === d.shown.join();
}

const key = (userId: string) => `plus.tiles:${userId}`;

export async function loadPlusLayout(db: Db, userId: string): Promise<PlusLayout> {
  const v = await getSetting(db, key(userId));
  if (!v) return plusLayout(null);
  try {
    return plusLayout(JSON.parse(v));
  } catch {
    return plusLayout(null);
  }
}

export async function savePlusLayout(db: Db, userId: string, l: PlusLayout): Promise<void> {
  await setSetting(db, key(userId), JSON.stringify({ order: l.order, shown: l.shown }));
}
