// The shore's 15 second story and its camera, copied from Daily Log Next (features/today/shore3d/scene.ts, PR 42).
// Daily Log Next draws it with three.js; Parn draws the same story as a 2D picture, so this file keeps the scene's
// own numbers: world units (the strip is 10 wide), the camera (38 degree lens, 55 degree tilt), the wave, the shells
// and the crab. Every function is a worklet, so ShoreStrip runs it on the UI thread each frame.

/** One loop of the story, in seconds (DLN `C`). */
export const CYCLE = 15;
/** Half the strip's width in world units (DLN `halfW`). */
export const HALF_W = 5;
/** The clock DLN uses for the wave's wobble when nothing moves (`t = 20`). */
export const STILL_T = 20;
/** DLN eases the tide toward today's water at 1.5 per second (`tideNow += (tide - tideNow) * dt * 1.5`). */
export const TIDE_RATE = 1.5;
/**
 * The same approach as a single timing: an out-exponential curve over this many ms is 1 - e^(-1.5 t), which is
 * DLN's per-frame easing (2^(-10 x) = e^(-6.93 x), and 6.93 / 1.5 s = 4.62 s).
 */
export const TIDE_MS = Math.round((10 * Math.LN2 * 1000) / TIDE_RATE);

const TILT = (55 * Math.PI) / 180;
const FOV = (38 * Math.PI) / 180;
const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);

/** Where things sit, as DLN's `zs(v)`: v is 0 at the far (top) edge of the strip and 1 at the near (bottom) edge. */
export const REST_V = 0.94; // the sea's edge at low tide (zRest0)
export const TIDE_V = 0.86; // the sea's edge with today's water met (zTide)
export const FAR_V = 0.02; // how far up the wave runs (zFar)
export const SHELL_X = [-0.82, -0.52, -0.2, 0.12, 0.42, 0.7, 0.92] as const; // times HALF_W * 0.95
export const SHELL_V = [0.5, 0.58, 0.46, 0.56, 0.6, 0.48, 0.57] as const;
/** The crab's hole and the spot where it dances (DLN hx, hz and ox, oz). */
export const HOME = { x: HALF_W * 0.62, v: 0.8 } as const;
export const OUT = { x: HALF_W * 0.25, v: 0.84 } as const;

export type Cam = {
  /** The strip in px. */
  w: number;
  h: number;
  /** Camera distance from the middle of the sand, in world units. */
  d: number;
  /** tan of half the lens angle. */
  tan: number;
  /** z of the strip's top and bottom edge on the sand. */
  zTop: number;
  zBot: number;
};

/** DLN `layout()`: the camera backs off until the strip shows exactly 10 world units across the middle. */
export function makeCam(w: number, h: number): Cam {
  'worklet';
  const asp = w / h;
  const tan = Math.tan(FOV / 2);
  const d = HALF_W / (tan * asp);
  // DLN zAt(ny): where a ray through screen height ny meets the sand; ny = 0.97 at the top, -0.97 at the bottom.
  const zAt = (ny: number) => (ny * tan * d) / (ny * tan * COS - SIN);
  return { w, h, d, tan, zTop: zAt(0.97), zBot: zAt(-0.97) };
}

/** DLN `zs(v)`. */
export function zs(cam: Cam, v: number): number {
  'worklet';
  return cam.zTop + (cam.zBot - cam.zTop) * v;
}

/** A world point (x right, y up, z toward the camera) on the screen in px, and how many px one world unit is there. */
export function project(cam: Cam, x: number, y: number, z: number): { x: number; y: number; s: number } {
  'worklet';
  const depth = cam.d - y * SIN - z * COS;
  const s = cam.h / (2 * depth * cam.tan);
  return { x: cam.w / 2 + x * s, y: cam.h / 2 - (y * COS - z * SIN) * s, s };
}

/** How far a height y shows on screen per world unit (a thing that rises 1 unit moves up cos(55) units). */
export const RISE = COS;
/** How deep a flat thing looks per world unit (a circle on the sand shows sin(55) as tall as it is wide). */
export const FLAT = SIN;

/** DLN `ez`: ease in-out quad, clamped. */
export function ez(x: number): number {
  'worklet';
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/** DLN `Lv(p)`: 1 while the wave is in (0 to 1.5 s and from 13.4 s), out from 4 to 11.2 s. */
export function level(p: number): number {
  'worklet';
  if (p < 1.5) return 1;
  if (p < 4) return 1 - ez((p - 1.5) / 2.5);
  if (p < 11.2) return 0;
  if (p < 13.4) return ez((p - 11.2) / 2.2);
  return 1;
}

/** The wave's wobble: bigger while it runs up the sand (DLN `uAmp`). */
export function amp(lv: number): number {
  'worklet';
  return 0.3 + 0.85 * Math.sin(Math.PI * lv);
}

/** The sea's edge at x (DLN `edgeAt`): the front plus three sines and a slow swell. */
export function edgeZ(front: number, a: number, x: number, t: number): number {
  'worklet';
  const w = 1.7 * Math.sin(x * 0.45 + t * 0.3);
  return (
    front +
    a * (0.55 * Math.sin(x * 0.9 + t * 0.6 + w) + 0.3 * Math.sin(x * 2.1 - t * 1 + w * 0.5) + 0.15 * Math.sin(x * 4.3 + t * 1.6)) +
    0.22 * Math.sin(x * 0.35 + t * 0.25 + 1)
  );
}

/** Where the sea's edge rests for a tide of 0..1 (DLN `zRest`). */
export function restZ(cam: Cam, tide: number): number {
  'worklet';
  const lo = zs(cam, REST_V);
  return lo + (zs(cam, TIDE_V) - lo) * Math.max(0, Math.min(1, tide));
}

/** The wave's front for time p in the loop. */
export function frontZ(cam: Cam, rest: number, p: number): number {
  'worklet';
  return rest + (zs(cam, FAR_V) - rest) * level(p);
}

/**
 * The wet sand's line (DLN `uWet`). DLN keeps it at the furthest the wave reached and lets it dry back toward the
 * rest line at 0.13 per second; that is the same as this, worked out from p (the wave sits at the far line until 1.5 s).
 */
export function wetZ(cam: Cam, rest: number, p: number): number {
  'worklet';
  const far = zs(cam, FAR_V);
  const front = frontZ(cam, rest, p);
  if (p < 1.5) return far;
  const dried = rest + (far - rest) * Math.exp(-0.13 * (p - 1.5));
  return Math.min(front, dried);
}

/** Shell i rises from 3 + 0.4 i s over 0.8 s, and is up while the wave is in (DLN `rise`). */
export function shellRise(p: number, i: number): number {
  'worklet';
  if (p >= 13.4) return 1;
  if (p < 3) return 0;
  return ez((p - (3 + i * 0.4)) / 0.8);
}

/** How much of a shell the sea covers, 0..1 (DLN `cover`). */
export function shellCover(z: number, edge: number): number {
  'worklet';
  return Math.max(0, Math.min(1, (z - edge) / 0.35 + 0.5));
}

export type ShellLook = { opacity: number; sink: number; scale: number; shadow: number; label: number };

/** A shell's look from its rise, how covered it is and its cap (1 on a day the goal was met, else 0.5). */
export function shellLook(rise: number, cover: number, cap: number): ShellLook {
  'worklet';
  const vis = rise * (1 - cover);
  return {
    opacity: vis > 0.01 ? Math.min(1, vis * 1.5) * cap : 0,
    sink: -0.55 * (1 - rise),
    scale: (0.6 + 0.4 * rise) * 0.68,
    shadow: vis > 0.01 ? vis * 0.8 : 0,
    label: vis > 0.01 ? Math.max(0, Math.min(1, vis * 1.3 - 0.3)) : 0,
  };
}

export type Crab = {
  vis: boolean;
  /** World position: x across, z toward the camera, y up (below 0 is under the sand). */
  x: number;
  z: number;
  y: number;
  /** Body sway, leg swing, claws up, and the scared look. */
  sway: number;
  swing: number;
  up: number;
  scared: boolean;
};

const lerp = (a: number, b: number, k: number) => {
  'worklet';
  return a + (b - a) * k;
};

/**
 * DLN's crab: digs up 4.8 to 5.8 s, walks out to 7, dances to 9.5, is scared to 10.2 (jitter and a jump), runs home
 * to 11.3 and digs back down by 12.2. Hidden the rest of the loop.
 */
export function crabAt(cam: Cam, p: number, t: number): Crab {
  'worklet';
  const hx = HOME.x;
  const hz = zs(cam, HOME.v);
  const ox = OUT.x;
  const oz = zs(cam, OUT.v);
  const c: Crab = { vis: false, x: hx, z: hz, y: -1.1, sway: 0, swing: 0, up: 0, scared: false };
  if (p >= 4.8 && p < 5.8) {
    c.vis = true;
    c.y = lerp(-1.1, 0, ez((p - 4.8) / 1));
    c.sway = Math.sin(t * 20) * 0.08;
    c.up = 0.4;
  } else if (p >= 5.8 && p < 7) {
    const k = ez((p - 5.8) / 1.2);
    c.vis = true;
    c.x = lerp(hx, ox, k);
    c.z = lerp(hz, oz, k);
    c.y = 0;
    c.swing = 1;
  } else if (p >= 7 && p < 9.5) {
    const q = p - 7;
    c.vis = true;
    c.x = ox + Math.sin(q * 2.2) * 0.45;
    c.z = oz;
    c.y = Math.abs(Math.sin(q * 6.5)) * 0.16;
    c.sway = Math.sin(q * 3.2) * 0.22;
    c.up = 1;
  } else if (p >= 9.5 && p < 10.2) {
    const q = p - 9.5;
    c.vis = true;
    c.scared = true;
    c.x = ox + Math.sin(q * 45) * 0.03;
    c.z = oz;
    c.y = Math.abs(Math.sin(q * 4.5)) * 0.55;
    c.up = 1.6;
    c.sway = Math.sin(q * 30) * 0.1;
  } else if (p >= 10.2 && p < 11.3) {
    const k = ez((p - 10.2) / 1.05);
    c.vis = true;
    c.scared = true;
    c.x = lerp(ox, hx, k);
    c.z = lerp(oz, hz, k);
    c.y = 0;
    c.swing = 1.6;
    c.up = 1.2;
  } else if (p >= 11.3 && p < 12.2) {
    c.vis = true;
    c.y = lerp(0, -1.1, ez((p - 11.3) / 0.9));
    c.up = 0.4;
    c.sway = Math.sin(t * 22) * 0.08;
  }
  return c;
}

/** The "!" over the crab shows for its first 0.8 s of fright (DLN `ex.visible`). */
export function exclaim(c: Crab, p: number): boolean {
  'worklet';
  return c.vis && c.scared && p < 10.3;
}

/** The crab's shadow fades as it sinks into the sand. */
export function crabShadow(y: number): number {
  'worklet';
  return Math.max(0, Math.min(1, (y + 0.7) / 0.7));
}

/** DLN `bump`: 0 outside a..d, up from a to b, 1 to c, down to d. */
export function bump(v: number, a: number, b: number, c: number, d: number): number {
  'worklet';
  return v < a || v > d ? 0 : v < b ? (v - a) / (b - a) : v < c ? 1 : (d - v) / (d - c);
}

/** The dug-up patch of sand around the hole (DLN `dig.material.opacity`). */
export function digPatch(p: number): number {
  'worklet';
  return 0.7 * Math.max(bump(p, 4.7, 5.2, 6.6, 8.6), bump(p, 11.2, 11.7, 13.2, 14.9));
}

/** One grain of thrown sand: direction, speed out, speed up, delay, size and whether it is the darker colour. */
export type Grain = { a: number; v: number; u: number; d: number; r: number; dark: boolean };

/** DLN throws 26 grains with Math.random; Parn uses a fixed seed so the picture is the same each time. */
export const GRAINS: readonly Grain[] = (() => {
  let s = 42;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const out: Grain[] = [];
  for (let q = 0; q < 26; q++) {
    const r = 0.07 + rnd() * 0.05;
    out.push({ a: rnd() * Math.PI * 2, v: 0.6 + rnd() * 1.4, u: 1.2 + rnd() * 1.6, d: rnd() * 0.25, r, dark: q % 3 === 0 });
  }
  return out;
})();

/** Where grain g is at time p (world), or null while it is not in the air: thrown at 4.8 s and 11.3 s, 1.5 s each. */
export function grainAt(cam: Cam, g: Grain, p: number): { x: number; y: number; z: number } | null {
  'worklet';
  const t1 = p - 4.8 - g.d;
  const t2 = p - 11.3 - g.d;
  const e = t1 >= 0 && t1 < 1.5 ? t1 : t2 >= 0 && t2 < 1.5 ? t2 : -1;
  if (e < 0) return null;
  const y = g.u * e * 0.9 - 2.3 * e * e;
  if (y < 0) return null;
  return { x: HOME.x + Math.cos(g.a) * g.v * e * 0.9, y, z: zs(cam, HOME.v) + Math.sin(g.a) * g.v * e * 0.6 };
}

/** Leg phase for leg k on side s (DLN `ph`). */
export function legPhase(t: number, k: number, side: number): number {
  'worklet';
  return Math.sin(t * 16 + k * 1.7 + (side > 0 ? 0 : Math.PI));
}

/** How high a claw lifts (DLN `lift`) and how far its pincer opens (DLN `op`). */
export function clawLift(t: number, up: number, side: number): { lift: number; open: number } {
  'worklet';
  if (!up) return { lift: 0, open: 0 };
  return {
    lift: (0.35 + 0.55 * Math.sin(t * 8 + (side > 0 ? 0 : 2))) * Math.min(up, 1.5),
    open: (0.5 + 0.5 * Math.sin(t * 12 + (side > 0 ? 1 : 0))) * 0.35,
  };
}

/** The loop's time for a clock in seconds. */
export function loopP(t: number): number {
  'worklet';
  return ((t % CYCLE) + CYCLE) % CYCLE;
}
