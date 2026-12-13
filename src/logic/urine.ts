// Bathroom visits and their colour (0 very light, 1 light, 2 dark, 3 very dark: the same 4 levels the plan uses).
// They set how far apart bottle catch-up steps are, and gently move the next sip. Planning help, not medical advice.

export type UrineLevel = 0 | 1 | 2 | 3;
export type UrineVisit = { level: number; at: Date };
export const URINE_LEVELS: readonly UrineLevel[] = [0, 1, 2, 3];

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Visits within this window count as frequent once there are this many. */
export const FREQUENT_WINDOW_MS = 2 * HOUR;
export const FREQUENT_COUNT = 3;
/** Fewer visits than one in this long, once awake this long, counts as few. */
export const FEW_EVERY_MS = 4 * HOUR;
/** The latest visit still moves the next sip for this long. */
export const URINE_FRESH_MS = 3 * HOUR;
/** How far the next sip moves. */
export const NUDGE_MS = 15 * MIN;

const isDark = (v: UrineVisit) => v.level >= 2;

function today(visits: UrineVisit[], now: Date, since: Date | null): UrineVisit[] {
  return visits
    .filter((v) => v.at.getTime() <= now.getTime() && (!since || v.at.getTime() >= since.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type GapWhy = 'none' | 'dark' | 'frequent' | 'few' | 'light';

/**
 * Minutes between bottle catch-up steps: 15 when the latest colour is dark or there were few visits, 20 when it is
 * light or visits are frequent. 20 when there is nothing logged today.
 */
export function urineGap(visits: UrineVisit[], now: Date, wakeAt: Date | null): { gap: 15 | 20; why: GapWhy } {
  const list = today(visits, now, wakeAt);
  if (!list.length) return { gap: 20, why: 'none' };
  const last = list[list.length - 1];
  if (isDark(last)) return { gap: 15, why: 'dark' };
  const recent = list.filter((v) => v.at.getTime() > now.getTime() - FREQUENT_WINDOW_MS);
  if (recent.length >= FREQUENT_COUNT) return { gap: 20, why: 'frequent' };
  const awake = wakeAt ? now.getTime() - wakeAt.getTime() : 0;
  if (awake >= FEW_EVERY_MS && list.length < awake / FEW_EVERY_MS) return { gap: 15, why: 'few' };
  return { gap: 20, why: 'light' };
}

/** How the latest visits move the next sip: sooner after a dark colour, later after very light and frequent visits. */
export type UrineNudge = { dir: 'sooner'; at: Date } | { dir: 'later'; at: Date; count: number };

export function urineNudge(visits: UrineVisit[], now: Date): UrineNudge | null {
  const list = today(visits, now, new Date(now.getTime() - URINE_FRESH_MS));
  const last = list[list.length - 1];
  if (!last) return null;
  if (isDark(last)) return { dir: 'sooner', at: last.at };
  const recent = list.filter((v) => v.at.getTime() > now.getTime() - FREQUENT_WINDOW_MS);
  if (last.level === 0 && recent.length >= FREQUENT_COUNT) return { dir: 'later', at: last.at, count: recent.length };
  return null;
}
