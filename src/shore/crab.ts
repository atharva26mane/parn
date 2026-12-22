// The crab's legs, claws and eyes, worked out from Daily Log Next's 3D crab (shore3d/scene.ts) and drawn flat.
// Units: the crab's own world units times 100, before its 0.72 size. Screen x is x, screen y is how the 55 degree
// camera sees it (z * sin - y * cos). The body and hump stay still; these parts move each frame.
import { clawLift, FLAT, legPhase, RISE } from './timeline';

type V = [number, number, number];

function rotZ(v: V, a: number): V {
  'worklet';
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}
function rotY(v: V, a: number): V {
  'worklet';
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
}
function add(a: V, b: V): V {
  'worklet';
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
/** A crab point on the flat picture (the body turns by `turn` around its up axis, DLN rotation.y = sway * 0.8). */
function flat(v: V, turn: number): [number, number] {
  'worklet';
  const r = rotY(v, turn);
  return [r[0] * 100, (r[2] * FLAT - r[1] * RISE) * 100];
}
const f1 = (n: number) => {
  'worklet';
  return Math.round(n * 10) / 10;
};
const pt = (p: [number, number]) => {
  'worklet';
  return `${f1(p[0])} ${f1(p[1])}`;
};
const dot = (p: [number, number], r: number) => {
  'worklet';
  return `M${f1(p[0] - r)} ${f1(p[1])}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
};

export type CrabPaths = { thigh: string; shin: string; knee: string; upper: string; fore: string; palm: string; finger: string; stalk: string; eye: string; shine: string };

/** Every moving part of the crab for one frame. */
export function crabPaths(t: number, sway: number, swing: number, up: number, scared: boolean): CrabPaths {
  'worklet';
  const turn = sway * 0.8;
  let thigh = '';
  let shin = '';
  let knee = '';
  let upper = '';
  let fore = '';
  let palm = '';
  let finger = '';
  let stalk = '';
  let eye = '';
  let shine = '';
  for (let si = 0; si < 2; si++) {
    const s = si === 0 ? -1 : 1;
    // four legs a side: hip, a thigh out and up, a shin down to the sand
    for (let k = 0; k < 4; k++) {
      const by = -s * (k - 1.5) * 0.24;
      const bz = s * (0.5 - k * 0.04);
      const ph = legPhase(t, k, s);
      const ry = by + ph * 0.22 * swing;
      const rz = bz + Math.max(0, ph) * 0.18 * swing;
      const hip: V = [s * 0.56, 0.3, -0.28 + k * 0.2];
      const kn = add(hip, rotY(rotZ([s * 0.42, 0, 0], rz), ry));
      const tipLocal = add([s * 0.42, 0, 0], rotZ([s * 0.585, 0, 0], -s * 1.85));
      const tip = add(hip, rotY(rotZ(tipLocal, rz), ry));
      const H = flat(hip, turn);
      const K = flat(kn, turn);
      const T = flat(tip, turn);
      thigh += `M${pt(H)}L${pt(K)}`;
      shin += `M${pt(K)}L${pt(T)}`;
      knee += dot(K, 4.5);
    }
    // the claw: shoulder, elbow, a round palm and two pincer fingers
    const { lift, open } = clawLift(t, up, s);
    const a = s * (0.35 + lift * 0.8);
    const b = -s * (1.25 - lift * 0.4);
    const S: V = [s * 0.58, 0.36, 0.28];
    const E = add(S, rotZ([s * 0.34, 0, 0], a));
    const fromElbow = (v: V) => add(E, rotZ(rotY(v, b), a));
    const C = fromElbow([s * 0.32, 0, 0]);
    const P = fromElbow([s * 0.42, 0, 0]);
    upper += `M${pt(flat(S, turn))}L${pt(flat(E, turn))}`;
    fore += `M${pt(flat(E, turn))}L${pt(flat(C, turn))}`;
    palm += dot(flat(P, turn), 17);
    knee += dot(flat(E, turn), 5);
    for (let q = 0; q < 2; q++) {
      const side = q ? -1 : 1;
      const base: V = [s * 0.52, 0, side * 0.05];
      const tipF = add(base, rotY([s * 0.3, 0, 0], side * open));
      finger += `M${pt(flat(fromElbow(base), turn))}L${pt(flat(fromElbow(tipF), turn))}`;
    }
    // eyes on stalks, wider when scared (DLN scale 1.25, 1.5)
    const eyeBase: V = [s * 0.2, 0.5, 0.4];
    const tall = scared ? 1.5 : 1;
    const wide = scared ? 1.25 : 1;
    const top = add(eyeBase, rotZ([0, 0.2 * tall, 0], -s * 0.22));
    const ball = add(eyeBase, rotZ([0, 0.22 * tall, 0], -s * 0.22));
    stalk += `M${pt(flat(eyeBase, turn))}L${pt(flat(top, turn))}`;
    const B = flat(ball, turn);
    eye += dot(B, 8 * wide);
    shine += dot([B[0] - 2.5 * wide, B[1] - 3 * wide], 2 * wide);
  }
  return { thigh, shin, knee, upper, fore, palm, finger, stalk, eye, shine };
}

/** The still parts, as the camera sees them: the shell (an ellipsoid 1.38 x 0.5 x 1 of radius 0.5, at height 0.3) and the hump. */
export const BODY = {
  cy: -0.3 * RISE * 100,
  rx: 0.69 * 100,
  ry: Math.sqrt((0.5 * FLAT) ** 2 + (0.25 * RISE) ** 2) * 100,
} as const;
export const HUMP = {
  cy: (-0.02 * FLAT - 0.5 * RISE) * 100,
  rx: 0.408 * 100,
  ry: Math.sqrt((0.272 * FLAT) ** 2 + (0.1156 * RISE) ** 2) * 100,
} as const;
/** The crab picture's box in its own units: wide enough for the legs, tall enough for the eyes and the claws. */
export const CRAB_BOX = { x: -150, y: -90, w: 300, h: 150 } as const;
/** The crab's size on the shore (DLN crab.scale). */
export const CRAB_SCALE = 0.72;
