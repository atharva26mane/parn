// The maths behind Daily Log's mood shape (design/faces/mood-shape.js), unchanged:
// one outline that morphs from a heavy, drooping blob (1) to a round sun with soft rays (5),
// with a face drawn on top. Pure, so it is tested without drawing anything.

export const N = 120;
export const VIEWBOX = '-1.15 -1.15 2.3 2.3';
export const MOOD_STEPS = 5;

// Every function here is a worklet too, so the shape can morph on the UI thread (no React render per frame).
const lerp = (a: number, b: number, t: number) => {
  'worklet';
  return a + (b - a) * t;
};
const smooth = (e0: number, e1: number, x: number) => {
  'worklet';
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** 1..5 to 0..1. */
export function toT(value: number): number {
  'worklet';
  return Math.max(0, Math.min(1, (value - 1) / (MOOD_STEPS - 1)));
}

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb {
  'worklet';
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const toHex = (c: Rgb) => {
  'worklet';
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
};

/** Light mode lifts the stops 16% toward white, like the web version, so the shape is not too dark. */
export function liftStops(stops: string[], dark: boolean): string[] {
  if (dark) return stops;
  return stops.map((s) => toHex(parseHex(s).map((v) => v + (255 - v) * 0.16) as Rgb));
}

/** The colour at t (0..1), mixed straight between the stops. */
export function colorAt(stops: string[], t: number): string {
  'worklet';
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const a = parseHex(stops[i]);
  const b = parseHex(stops[i + 1]);
  const f = x - i;
  return toHex([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]);
}

/** How far the whole shape sits down; the face moves with it. */
export const liftAt = (t: number) => {
  'worklet';
  return lerp(0.1, -0.02, t);
};

/** The 120 outline points at t, with ph as the breathing phase. */
export function outline(t: number, ph: number): [number, number][] {
  'worklet';
  const sy = lerp(0.74, 1, smooth(0, 0.6, t));
  const droop = lerp(0.22, 0, smooth(0, 0.55, t));
  const cloud = 0.085 * Math.exp(-(((t - 0.27) / 0.16) ** 2));
  const rays = lerp(0, 0.095, smooth(0.62, 1, t));
  const lift = liftAt(t);
  const breathe = 1 + 0.012 * Math.sin(ph);
  const wide = lerp(1.12, 1, smooth(0, 0.6, t));
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    let r = 0.78 * (1 + droop * Math.max(0, s) * (0.6 + 0.4 * Math.abs(c)));
    if (s < 0.15) r *= 1 + cloud * Math.max(0, Math.cos(5 * a + 0.4));
    r *= 1 + rays * Math.cos(12 * a + ph * 0.15);
    r *= breathe;
    pts.push([c * r * wide, s * r * sy + lift]);
  }
  return pts;
}

const f3 = (n: number) => {
  'worklet';
  return Math.round(n * 10000) / 10000;
};

/** A closed Catmull-Rom curve through the points, as cubic Béziers. */
export function pathFrom(pts: [number, number][]): string {
  'worklet';
  const n = pts.length;
  let d = `M${f3(pts[0][0])} ${f3(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f3(c1x)} ${f3(c1y)} ${f3(c2x)} ${f3(c2y)} ${f3(p2[0])} ${f3(p2[1])}`;
  }
  return `${d}Z`;
}

export type FaceParts = {
  eyes: { cx: number; cy: number; rx: number; ry: number }[];
  eyeOpacity: number;
  arcs: string[];
  arcOpacity: number;
  brows: string[];
  mouth: string;
};

/** The face at t: heavy eyes and sad brows at 1, closed happy eyes and a wide smile at 5. */
export function face(t: number): FaceParts {
  'worklet';
  const lift = liftAt(t);
  const cy = lerp(0.02, -0.04, t) + lift * 0.6;
  const open = lerp(0.28, 1, smooth(0, 0.7, t));
  const happy = smooth(0.82, 1, t);
  const ex = 0.27;
  const ey = cy - 0.08;
  const er = 0.075;
  const brow = lerp(0.42, 0, smooth(0, 0.6, t));
  const browY = ey - 0.17 + lerp(0.04, 0, t);
  const mw = lerp(0.17, 0.24, t);
  const my = cy + 0.2;
  const curve = lerp(-0.12, 0.17, smooth(0, 1, t));
  const sides = [-1, 1];
  return {
    eyes: sides.map((s) => ({ cx: f3(s * ex), cy: f3(ey), rx: f3(er * 0.85), ry: f3(Math.max(0.006, er * open * (1 - happy))) })),
    eyeOpacity: f3(1 - happy),
    arcs: sides.map((s) => {
      const x = s * ex;
      return `M${f3(x - er)} ${f3(ey)} Q${f3(x)} ${f3(ey - er * 1.5 * happy)} ${f3(x + er)} ${f3(ey)}`;
    }),
    arcOpacity: f3(happy),
    brows: brow > 0.04 ? sides.map((s) => `M${f3(s * (ex + 0.1))} ${f3(browY)} L${f3(s * (ex - 0.07))} ${f3(browY - brow * 0.16)}`) : [],
    mouth: `M${f3(-mw)} ${f3(my)} Q0 ${f3(my + curve)} ${f3(mw)} ${f3(my)}`,
  };
}

/** One step closer to the target each frame, as on the web (22% of the gap). */
export function approach(shown: number, target: number): number {
  'worklet';
  const next = shown + (target - shown) * 0.22;
  return Math.abs(target - shown) > 0.002 ? next : target;
}
