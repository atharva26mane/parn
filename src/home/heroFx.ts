// The hero scene's motion, copied from Daily Log Next's 14-home-hero-css.css ("motion in the scene"):
// the @keyframes as plain functions of time, so HeroScene.tsx can run them on the UI thread.
// Each CSS keyframe segment uses the animation's timing function, as the browser does.

/** CSS cubic-bezier(x1, y1, x2, y2) at progress x (solved for t by bisection, then y). */
export function cssBezier(x1: number, y1: number, x2: number, y2: number, x: number): number {
  'worklet';
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 20; i++) {
    t = (lo + hi) / 2;
    const bx = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
    if (bx < x) lo = t;
    else hi = t;
  }
  return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
}

/** CSS `ease-in-out` and `ease-out`. */
export function easeInOut(x: number): number {
  'worklet';
  return cssBezier(0.42, 0, 0.58, 1, x);
}
export function easeOutCss(x: number): number {
  'worklet';
  return cssBezier(0, 0, 0.58, 1, x);
}

/**
 * A CSS @keyframes track at progress p (0 to 1): `at` are the stops, `v` the values, and each segment is eased
 * with `kind` (0 linear, 1 ease-in-out, 2 ease-out).
 */
export function keyframes(p: number, at: readonly number[], v: readonly number[], kind: number): number {
  'worklet';
  let i = 0;
  while (i < at.length - 2 && p > at[i + 1]) i++;
  const span = at[i + 1] - at[i];
  const f = span > 0 ? Math.min(1, Math.max(0, (p - at[i]) / span)) : 1;
  const e = kind === 1 ? easeInOut(f) : kind === 2 ? easeOutCss(f) : f;
  return v[i] + (v[i + 1] - v[i]) * e;
}

/** Progress (0 to 1) of a loop `period` seconds long, at time t seconds, with a CSS animation-delay (negative starts it further in). */
export function loopAt(t: number, period: number, delay: number): number {
  'worklet';
  const x = (t - delay) / period;
  return x - Math.floor(x);
}

/** `alternate` loops (mist, clouds): forward on even runs, backward on odd ones. */
export function alternateAt(t: number, period: number, delay: number): number {
  'worklet';
  const x = (t - delay) / period;
  const n = Math.floor(x);
  const f = x - n;
  return n % 2 === 0 ? f : 1 - f;
}

/** Loop lengths, in seconds. */
export const HERO_FX_PERIOD = { tw: 3.4, ff: 6, mist: 26, cloud: 40, glow: 3.6, smoke: 9, ember: 5 } as const;

/** hsTw: opacity .25 at 0 and 100%, 1 at 50%, ease-in-out. */
export function twOpacity(t: number, delay: number): number {
  'worklet';
  return keyframes(loopAt(t, 3.4, delay), [0, 0.5, 1], [0.25, 1, 0.25], 1);
}

/** hsFf: moves to (6, -8) at 50% and back; opacity .2, 1 at 30%, .9 at 50%, .3 at 80%, .2. Ease-in-out. */
export function ffAt(t: number, delay: number): { dx: number; dy: number; opacity: number } {
  'worklet';
  const p = loopAt(t, 6, delay);
  const m = keyframes(p, [0, 0.5, 1], [0, 1, 0], 1);
  return { dx: 6 * m, dy: -8 * m, opacity: keyframes(p, [0, 0.3, 0.5, 0.8, 1], [0.2, 1, 0.9, 0.3, 0.2], 1) };
}

/** hsDrift: translateX from -24 to 24, linear, alternate (mist 26 s, clouds 40 s). */
export function driftX(t: number, period: number, delay: number): number {
  'worklet';
  return -24 + 48 * alternateAt(t, period, delay);
}

/** hsGlow: opacity .55 and scale .94 at 0 and 100%, 1 and 1.06 at 50%, ease-in-out. Scales about its own middle. */
export function glowAt(t: number, delay: number): { scale: number; opacity: number } {
  'worklet';
  const p = loopAt(t, 3.6, delay);
  return { scale: keyframes(p, [0, 0.5, 1], [0.94, 1.06, 0.94], 1), opacity: keyframes(p, [0, 0.5, 1], [0.55, 1, 0.55], 1) };
}

/** hsSmoke: from (0,0) at scale .6 to (18,-70) at scale 1.6; opacity 0, .55 at 25%, 0. Ease-out, 9 s. */
export function smokeAt(t: number, delay: number): { dx: number; dy: number; scale: number; opacity: number } {
  'worklet';
  const p = loopAt(t, 9, delay);
  const m = keyframes(p, [0, 1], [0, 1], 2);
  return { dx: 18 * m, dy: -70 * m, scale: 0.6 + m, opacity: keyframes(p, [0, 0.25, 1], [0, 0.55, 0], 2) };
}

/** hsEmber: from (0,0) to (10,-60); opacity 0, 1 at 15%, 0. Ease-out, 5 s. */
export function emberAt(t: number, delay: number): { dx: number; dy: number; opacity: number } {
  'worklet';
  const p = loopAt(t, 5, delay);
  const m = keyframes(p, [0, 1], [0, 1], 2);
  return { dx: 10 * m, dy: -60 * m, opacity: keyframes(p, [0, 0.15, 1], [0, 1, 0], 2) };
}

/** A path's points scaled by s about the middle of their box, back as path data ("M x y Q x y x y ..."). */
export function scaledPath(pts: readonly number[], cmds: readonly string[], s: number): string {
  'worklet';
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    minX = Math.min(minX, pts[i]);
    maxX = Math.max(maxX, pts[i]);
    minY = Math.min(minY, pts[i + 1]);
    maxY = Math.max(maxY, pts[i + 1]);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let d = '';
  let j = 0;
  for (let i = 0; i < pts.length; i += 2) {
    const c = cmds[j];
    if (c) d += (d ? ' ' : '') + c;
    j++;
    d += ' ' + (cx + (pts[i] - cx) * s).toFixed(2) + ' ' + (cy + (pts[i + 1] - cy) * s).toFixed(2);
  }
  return d;
}

/** The command letter before each point of the lava paths ("M216 112 Q210 140 198 160 ..."): '' when it repeats. */
export function pathCmds(d: string): string[] {
  const out: string[] = [];
  const re = /([MLQTCZ])|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/gi;
  let cmd = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    if (m[1]) cmd = m[1];
    else {
      out.push(cmd);
      cmd = '';
    }
  }
  return out;
}
