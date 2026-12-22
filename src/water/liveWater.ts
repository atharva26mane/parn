// The tank's live water, from Daily Log Next (features/water/liveWater.ts, old SIM): a row of 44 springy columns
// that follow the level, two idle sines, the phone's tilt, foam, up to 14 rising bubbles and up to 40 splash drops.
// Pure worklet functions on one state object, so they run on the UI thread each frame (LiveWater.tsx) and in tests.

export const N = 44;
const MAX_DROPS = 40;
const MAX_BUBBLES = 14;

export type SimDrop = { x: number; y: number; vx: number; vy: number; r: number; fresh: boolean; i: number };
export type SimBubble = { x: number; y: number; vy: number; r: number; ph: number };
export type SimState = {
  h: number[];
  v: number[];
  /** 0 (full) to 1.2 (below the tank), eased toward the target 5% a frame; -1 until the first frame. */
  level: number;
  foam: number;
  drops: SimDrop[];
  bubs: SimBubble[];
  fpool: { k: number; r: number; o: number }[];
};

export type SimPaths = {
  back: string;
  front: string;
  line: string;
  foam: string;
  foamA: number;
  band: string;
  bandA: number;
  bubbles: string;
  drops: string;
};

export const EMPTY_PATHS: SimPaths = { back: '', front: '', line: '', foam: '', foamA: 0, band: '', bandA: 0, bubbles: '', drops: '' };

export function newSim(rand: () => number = Math.random): SimState {
  const h: number[] = [];
  const v: number[] = [];
  for (let i = 0; i <= N; i++) { h.push(0); v.push(0); }
  const fpool: SimState['fpool'] = [];
  for (let f = 0; f < 26; f++) fpool.push({ k: rand() * N, r: 2 + rand() * 3.5, o: rand() * 6.3 });
  return { h, v, level: -1, foam: 0, drops: [], bubs: [], fpool };
}

function splash(s: SimState, n: number, W: number) {
  'worklet';
  for (let k = 0; k < n && s.drops.length < MAX_DROPS; k++) {
    const i = Math.floor(Math.random() * N);
    s.drops.push({ x: (i / N) * W, y: 0, vx: (Math.random() - 0.5) * 2.5 + s.v[i] * 0.4, vy: -(1.5 + Math.random() * 2.6), r: 1.5 + Math.random() * 2.2, fresh: true, i });
  }
}

/** A push at x px: the column under it and three on each side dip, and the foam grows. */
export function simRipple(s: SimState, px: number, W: number) {
  'worklet';
  const c = Math.round((px / (W || 1)) * N);
  for (let i = -3; i <= 3; i++) {
    const j = c + i;
    if (j >= 0 && j <= N) s.v[j] += (i === 0 ? 5 : 3 - Math.abs(i)) * -1.4;
  }
  s.foam = Math.min(1, s.foam + 0.15);
}

/** Water logged: a ripple somewhere in the middle and 4 drops (DLN SIM.plop). */
export function simPlop(s: SimState, W: number) {
  'worklet';
  simRipple(s, W * (0.2 + Math.random() * 0.6), W);
  splash(s, 4, W);
}

/** A shake of the phone pushes the whole surface (DLN SIM.push). */
export function simPush(s: SimState, dx: number, dy: number, W: number) {
  'worklet';
  for (let i = 0; i <= N; i++) {
    const x = i / N - 0.5;
    s.v[i] += dx * x * 2.2 + dy * (Math.sin(i * 0.9) * 0.4);
  }
  splash(s, Math.min(6, Math.abs(dx) * 2 + Math.abs(dy) * 2), W);
}

const f1 = (n: number) => {
  'worklet';
  return Math.round(n * 10) / 10;
};
const circle = (x: number, y: number, r: number) => {
  'worklet';
  return `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-2 * r)} 0Z`;
};

/**
 * One frame. `dt` is in 60 fps frames (capped at 2.2), `t` in seconds, `target` the level to reach (DLN --drop / 100),
 * `tilt` the phone's tilt in degrees. Returns the shapes to draw.
 */
export function simStep(s: SimState, dt: number, t: number, W: number, H: number, target: number, tilt: number): SimPaths {
  'worklet';
  const tg = Math.max(0, Math.min(1.2, target));
  if (s.level < 0) s.level = tg;
  s.level += (tg - s.level) * 0.05 * dt;
  const baseY = s.level * H;
  const slope = Math.tan((Math.max(-26, Math.min(26, tilt)) * Math.PI) / 180) * 0.9;
  const h = s.h;
  const v = s.v;
  let mean = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i <= N; i++) {
      const x = (i / N - 0.5) * W;
      const eq = slope * x + Math.sin(t * 1.3 + i * 0.35) * 1.6 + Math.sin(t * 0.8 - i * 0.2) * 1.1;
      const l = h[i === 0 ? 0 : i - 1];
      const r = h[i === N ? N : i + 1];
      v[i] += ((eq - h[i]) * 0.022 + (l + r - 2 * h[i]) * 0.2) * dt * 0.5;
      v[i] *= 0.985;
    }
    for (let j = 0; j <= N; j++) {
      h[j] += v[j] * dt * 0.5;
      mean += h[j];
    }
  }
  mean /= 2 * (N + 1);
  let energy = 0;
  for (let m = 0; m <= N; m++) {
    h[m] -= mean * 0.5;
    if (h[m] > 70) h[m] = 70;
    if (h[m] < -70) h[m] = -70;
    energy += Math.abs(v[m]);
  }
  if (energy / N > 0.9 && Math.random() < 0.5) splash(s, 1, W);
  s.foam = Math.min(1, s.foam + Math.min(0.06, (energy / N) * 0.02));
  s.foam *= 0.992;
  if (Math.random() < 0.05 && s.level < 1.1 && s.bubs.length < MAX_BUBBLES) {
    s.bubs.push({ x: Math.random() * W, y: H, vy: 0.5 + Math.random() * 0.9, r: 1 + Math.random() * 2, ph: Math.random() * 6 });
  }
  if (s.level >= 1.15) return { back: '', front: '', line: '', foam: '', foamA: 0, band: '', bandA: 0, bubbles: '', drops: '' };

  const body = (off: number, amp: number) => {
    let d = `M0 ${f1(H + 4)}`;
    for (let i = 0; i <= N; i++) d += `L${f1((i / N) * W)} ${f1(baseY + h[i] * amp + off)}`;
    return `${d}L${f1(W)} ${f1(H + 4)}Z`;
  };
  let line = '';
  for (let q = 0; q <= N; q++) line += `${q === 0 ? 'M' : 'L'}${f1((q / N) * W)} ${f1(baseY + h[q] - 1)}`;
  let foam = '';
  if (s.foam > 0.04) {
    for (let k = 0; k < s.fpool.length; k++) {
      const fp = s.fpool[k];
      const fk = Math.max(0, Math.min(N, Math.round(fp.k + Math.sin(t * 0.7 + fp.o) * 2)));
      foam += circle((fk / N) * W, baseY + h[fk] + 3 + Math.sin(t + fp.o) * 2, fp.r * (0.5 + s.foam));
    }
  }
  let bubbles = '';
  for (let b = s.bubs.length - 1; b >= 0; b--) {
    const bb = s.bubs[b];
    bb.y -= bb.vy * dt;
    bb.x += Math.sin(t * 2 + bb.ph) * 0.3;
    const sy = baseY + h[Math.max(0, Math.min(N, Math.round((bb.x / W) * N)))];
    if (bb.y < sy + 4) { s.bubs.splice(b, 1); continue; }
    bubbles += circle(bb.x, bb.y, bb.r);
  }
  let drops = '';
  for (let d = s.drops.length - 1; d >= 0; d--) {
    const p = s.drops[d];
    if (p.fresh) { p.y = baseY + h[p.i] - 2; p.fresh = false; }
    p.vy += 0.16 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const si = Math.max(0, Math.min(N, Math.round((p.x / W) * N)));
    if (p.y > baseY + h[si] && p.vy > 0) { v[si] += 0.8; s.drops.splice(d, 1); continue; }
    if (p.x < 0 || p.x > W) { s.drops.splice(d, 1); continue; }
    drops += circle(p.x, p.y, p.r);
  }
  const foamOn = s.foam > 0.04;
  return {
    back: body(-5, 1.12),
    front: body(0, 1),
    line,
    foam,
    foamA: foamOn ? 0.5 * s.foam : 0,
    band: foamOn ? body(6, 1) : '',
    bandA: foamOn ? 0.18 * s.foam : 0,
    bubbles,
    drops,
  };
}

/** DLN onMotion: the tilt in degrees from the accelerometer's sideways pull (in g), 0.8 of the real angle. */
export function tiltFromAccel(x: number): number {
  return ((Math.asin(Math.max(-1, Math.min(1, x))) * 180) / Math.PI) * 0.8;
}
/** DLN setTilt: kept within ±24°, and changes under 0.15° are ignored. Returns null when nothing changes. */
export function nextTilt(cur: number, raw: number): number | null {
  const t = Math.max(-24, Math.min(24, raw));
  return Math.abs(t - cur) < 0.15 ? null : t;
}
/** DLN shake: a change over 0.7 m/s² between readings pushes the water (readings here are in g). */
export function shakePush(last: { x: number; z: number } | null, x: number, z: number): { dx: number; dy: number } | null {
  if (!last) return null;
  const d = (x - last.x) * 9.81;
  const dz = (z - last.z) * 9.81;
  if (Math.abs(d) <= 0.7 && Math.abs(dz) <= 0.7) return null;
  return { dx: Math.max(-3, Math.min(3, d * -0.5)), dy: Math.max(-3, Math.min(3, dz * 0.4)) };
}
