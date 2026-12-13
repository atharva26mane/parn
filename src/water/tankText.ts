// The lines on the water tank, from Daily Log Next (src/lib/water/tank.ts and src/lib/forest/ghost.ts):
// "N ml to go of 2500", "Since last water 01:38:00" and the race against your best day of the last 30.
// Returns codes and numbers only; words come from i18n.

/** "01:23:45". */
export function hms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const p = (n: number) => String(n).padStart(2, '0');
  return p(Math.floor(s / 3600)) + ':' + p(Math.floor((s % 3600) / 60)) + ':' + p(s % 60);
}

/** Seconds since the last drink, or null when nothing was drunk yet today. A drink logged in the future gives -1. */
export function sinceLast(drinks: readonly { at: Date }[], now: Date): number | null {
  if (!drinks.length) return null;
  const last = Math.max(...drinks.map((d) => d.at.getTime()));
  const diff = (now.getTime() - last) / 1000;
  return diff < 0 ? -1 : diff;
}

/** Minutes into the day; 00:00 to 03:59 count after 23:59, so a day runs 4 AM to 4 AM. */
export function dayMin(d: Date): number {
  const m = d.getHours() * 60 + d.getMinutes();
  return m < 240 ? m + 1440 : m;
}

export type GhostPoint = { m: number; ml: number };
export type BestDay = { key: string; list: GhostPoint[]; tot: number; reach: number | null; score: number };

/**
 * Best of the given past days: reaching the goal earliest wins, else the biggest day. Days under 40% of the goal
 * never count.
 */
export function bestDay(days: readonly { key: string; drinks: readonly { at: Date; ml: number }[] }[], goal: number): BestDay | null {
  let best: BestDay | null = null;
  for (const d of days) {
    const list = d.drinks.filter((x) => x.ml > 0).map((x) => ({ m: dayMin(x.at), ml: x.ml })).sort((a, b) => a.m - b.m);
    if (!list.length) continue;
    let tot = 0;
    let reach: number | null = null;
    for (const x of list) {
      tot += x.ml;
      if (reach === null && tot >= goal) reach = x.m;
    }
    const score = reach !== null ? 100000 - reach : tot;
    if (tot >= goal * 0.4 && (!best || score > best.score)) best = { key: d.key, list, tot, reach, score };
  }
  return best;
}

export type Ghost =
  | { code: 'started'; min: number }
  | { code: 'doneAt'; min: number }
  | { code: 'doneHad'; ml: number }
  | { code: 'ahead'; ml: number }
  | { code: 'behind'; ml: number }
  | { code: 'even' };

/** The race line under the tank, or null when there is no best day. */
export function ghostLine(b: BestDay | null, nowMin: number, mine: number, goal: number): Ghost | null {
  if (!b) return null;
  let g = 0;
  for (const x of b.list) if (x.m <= nowMin) g += x.ml;
  const diff = mine - g;
  if (g <= 0) return { code: 'started', min: b.list[0]?.m ?? 0 };
  if (mine >= goal) return b.reach !== null ? { code: 'doneAt', min: b.reach } : { code: 'doneHad', ml: b.tot };
  if (diff >= 50) return { code: 'ahead', ml: diff };
  if (diff <= -50) return { code: 'behind', ml: g };
  return { code: 'even' };
}

/** "07:05" from minutes into the day (1440 and over wrap to the early hours). */
export function minClock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}
