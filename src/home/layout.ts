// Customise Home (Daily Log Next lib/home/layout.ts, PR 34): which Home cards show and in what order. The hero
// always stays on top. Parn adds its own cards (weekly review, plans, habits, medicines) to Daily Log Next's list.
// Kept per user on the phone.
import { getSetting, setSetting } from '../db/profile';
import type { Db } from '../db/types';

export const HOME_CARDS = ['today', 'week', 'shore', 'sleep', 'next', 'checkin', 'todos', 'review', 'friends', 'plans', 'habits', 'meds'] as const;
export type HomeCardId = (typeof HOME_CARDS)[number];

export interface HomeLayout {
  order: HomeCardId[];
  hidden: HomeCardId[];
}

const isCard = (x: unknown): x is HomeCardId => typeof x === 'string' && (HOME_CARDS as readonly string[]).includes(x);

/** The saved layout, cleaned: known cards only, no repeats, a card missing from the order added at its default place. */
export function homeLayout(raw: unknown): HomeLayout {
  const r = raw && typeof raw === 'object' ? (raw as { order?: unknown; hidden?: unknown }) : {};
  const order: HomeCardId[] = [];
  if (Array.isArray(r.order)) for (const x of r.order) if (isCard(x) && !order.includes(x)) order.push(x);
  HOME_CARDS.forEach((c, i) => {
    if (order.includes(c)) return;
    // after the card that comes before it by default (or first)
    const prev = HOME_CARDS.slice(0, i).reverse().find((p) => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, c);
  });
  const hidden: HomeCardId[] = [];
  if (Array.isArray(r.hidden)) for (const x of r.hidden) if (isCard(x) && !hidden.includes(x)) hidden.push(x);
  return { order, hidden };
}

/** The cards Home shows, in order. */
export const shownCards = (l: HomeLayout): HomeCardId[] => l.order.filter((c) => !l.hidden.includes(c));

/** Move a card one place up (-1) or down (+1). */
export function moveCard(l: HomeLayout, id: HomeCardId, dir: -1 | 1): HomeLayout {
  const i = l.order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= l.order.length) return l;
  const order = l.order.slice();
  [order[i], order[j]] = [order[j], order[i]];
  return { order, hidden: l.hidden.slice() };
}

export function showCard(l: HomeLayout, id: HomeCardId, on: boolean): HomeLayout {
  const hidden = l.hidden.filter((c) => c !== id);
  if (!on) hidden.push(id);
  return { order: l.order.slice(), hidden };
}

export const isDefaultLayout = (l: HomeLayout) => !l.hidden.length && l.order.every((c, i) => c === HOME_CARDS[i]);

const key = (userId: string) => `home.layout:${userId}`;

export async function loadHomeLayout(db: Db, userId: string): Promise<HomeLayout> {
  const v = await getSetting(db, key(userId));
  if (!v) return homeLayout(null);
  try {
    return homeLayout(JSON.parse(v));
  } catch {
    return homeLayout(null);
  }
}

export async function saveHomeLayout(db: Db, userId: string, l: HomeLayout): Promise<void> {
  await setSetting(db, key(userId), JSON.stringify({ order: l.order, hidden: l.hidden }));
}

/** The Today strip (Daily Log Next lib/home/todayStrip.ts): water as % of the goal, to-dos done of total, last night. */
export type TodayStrip = { pct: number; barPct: number; done: number; total: number; sleep: number | null };

export function todayStrip(input: { waterMl: number; goalMl: number; todos: { done: number | boolean }[]; sleepHours: number | null | undefined }): TodayStrip {
  const pct = Math.max(0, input.waterMl) / Math.max(1, input.goalMl);
  const h = input.sleepHours;
  return {
    pct: Math.round(pct * 100),
    barPct: Math.min(1, pct),
    done: input.todos.filter((x) => !!x.done).length,
    total: input.todos.length,
    sleep: h != null && Number.isFinite(h) && h > 0 ? h : null,
  };
}
