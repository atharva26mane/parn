// Water effects, from Daily Log Next (features/water/fx.ts and lib/water/tank.ts): splash drops, fireflies, the
// once-a-day goal celebration, the tank fill level and the count-up time. Numbers only; the drawing is in WaterFx.tsx.

export type Rand = () => number;

/** DLN tankView().drop / pourDrop(): where the water's top sits, in % of the tank from the top. Empty is 120 (below the tank). */
export function dropPct(total: number, pouring: number, goal: number): number {
  if (!(goal > 0)) return 120;
  const pct = Math.max(0, Math.min(100, ((total + pouring) / goal) * 100));
  return pct === 0 ? 120 : 100 - pct;
}

/** DLN countUp(): the shown number tweens over 0.3 s plus 1 s per 900 ml, at most 0.9 s. */
export function countUpMs(from: number, to: number): number {
  return Math.min(900, 300 + (Math.abs(to - from) / 900) * 1000);
}

export type SplashDrop = { dx: number; dy: number; scale: number; rot: number; dur: number; fadeAt: number; warm: boolean };
export type DropOpts = { spread?: number; min?: number; max?: number; fall?: number; warm?: boolean };

/**
 * DLN drops(): n drops fly up and out from a point. Angle spread·(rand−½)·π − ½π, distance min..min+max, a fall
 * added to y, scale 0.4 to 0.9-1.3, a turn of ±40°, 550-850 ms; each fades out over 250 ms from 400-650 ms.
 */
export function splashDrops(n: number, o: DropOpts = {}, rand: Rand = Math.random): SplashDrop[] {
  const out: SplashDrop[] = [];
  for (let i = 0; i < n; i++) {
    const ang = (o.spread ?? 1) * (rand() - 0.5) * Math.PI - Math.PI / 2;
    const dist = (o.min || 40) + rand() * (o.max || 80);
    out.push({
      dx: Math.cos(ang) * dist,
      dy: Math.sin(ang) * dist + (o.fall || 0),
      scale: 0.9 + rand() * 0.4,
      rot: (rand() - 0.5) * 80,
      dur: 550 + rand() * 300,
      fadeAt: 400 + rand() * 250,
      warm: !!o.warm && i % 3 === 0,
    });
  }
  return out;
}
/** A quick amount: 7 drops from the button (spread 0.9, 50-140 px, fall 20). */
export const POUR_DROPS: DropOpts = { spread: 0.9, min: 50, max: 90, fall: 20 };
/** The goal: 22 drops from the number, every third warm (spread 2, 70-200 px, fall 40). */
export const GOAL_DROPS: DropOpts = { spread: 2, min: 70, max: 130, fall: 40, warm: true };

export type Firefly = { x: number; y: number; dx: number; rise: number; wob: number; dur: number; delay: number };

/** DLN fireflies(): 30 glowing dots rise 160-420 px from the tank number with a wobble, 2.2-3.6 s each. */
export function fireflies(n = 30, rand: Rand = Math.random): Firefly[] {
  const out: Firefly[] = [];
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const d = 40 + rand() * 90;
    out.push({
      dx: Math.cos(a) * d,
      rise: 160 + rand() * 260,
      wob: (rand() - 0.5) * 80,
      dur: 2200 + rand() * 1400,
      x: (rand() - 0.5) * 40,
      y: (rand() - 0.5) * 20,
      delay: rand() * 300,
    });
  }
  return out;
}
/** The fireflies' layer goes away after 4.2 s. */
export const FIREFLY_LIFE_MS = 4200;
/** The celebration starts 350 ms after the log that reached the goal. */
export const CELEBRATE_DELAY_MS = 350;

/** One firefly at progress p (0 to 1): DLN's four keyframes, straight lines between them. */
export function fireflyAt(f: Pick<Firefly, 'dx' | 'rise' | 'wob'>, p: number): { x: number; y: number; scale: number; opacity: number } {
  'worklet';
  const k = [
    { at: 0, x: 0, y: 0, s: 0.4, o: 0 },
    { at: 0.2, x: f.dx * 0.6, y: -f.rise * 0.3, s: 1, o: 1 },
    { at: 0.6, x: f.dx + f.wob, y: -f.rise * 0.7, s: 0.9, o: 0.9 },
    { at: 1, x: f.dx - f.wob * 0.5, y: -f.rise, s: 0.5, o: 0 },
  ];
  const q = Math.max(0, Math.min(1, p));
  let i = 0;
  while (i < k.length - 2 && q > k[i + 1].at) i++;
  const a = k[i];
  const b = k[i + 1];
  const t = (q - a.at) / (b.at - a.at);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, scale: a.s + (b.s - a.s) * t, opacity: a.o + (b.o - a.o) * t };
}

/**
 * DLN shouldCelebrate(): the goal was just crossed today (it was not done at the last look), and not yet
 * celebrated today (`seenKey` is the day last celebrated).
 */
export function shouldCelebrate(lastDone: boolean | null, done: boolean, seenKey: string | null, key: string): boolean {
  return done && lastDone === false && seenKey !== key;
}
