// The still parts of the shore picture, worked out once: the sand's ripples and grain, and each shell's outline.
// Shapes follow Daily Log Next's 3D scene (shore3d/scene.ts): the scallop is its `shellGeo()` seen by the 55 degree camera.
import { FLAT, HALF_W, project, RISE, type Cam } from './timeline';

const f1 = (n: number) => Math.round(n * 10) / 10;

/** A shell seen from the camera, in its own units times 100, hinge at 0,0. `turn` is DLN's lean.rotation.y. */
export function shellArt(turn: number): { outline: string; stripes: string; ears: string } {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const flat = (x: number, y: number, z: number) => {
    const rx = x * c + z * s;
    const rz = -x * s + z * c;
    return `${f1(rx * 100)} ${f1((rz * FLAT - y * RISE) * 100)}`;
  };
  // the rim: 13 ribs make the scalloped edge (DLN ph = (v + 1) / 2 * 13 pi, rib = |sin ph|)
  const at = (u: number, v: number) => {
    const ang = v * 1.12;
    const rib = Math.abs(Math.sin(((v + 1) / 2) * 13 * Math.PI));
    const R = 0.78 * u * (1 + 0.07 * rib * Math.max(0, (u - 0.85) / 0.15));
    const y = 0.24 * Math.pow(u, 0.7) * (1 - 0.45 * v * v) * (1 - 0.25 * u) + rib * 0.05 * Math.pow(u, 0.9) + 0.025;
    return flat(R * Math.sin(ang), y, -R * Math.cos(ang));
  };
  let outline = `M${flat(0, 0.025, 0)}`;
  for (let j = 0; j <= 52; j++) outline += `L${at(1, -1 + (2 * j) / 52)}`;
  outline += 'Z';
  // the darker bands between the ribs (DLN `cd` where rib < 0.55), wider toward the rim
  let stripes = '';
  for (let k = 0; k < 13; k++) {
    const v = -1 + (2 * (k + 0.5)) / 13;
    stripes += `M${at(0.3, v - 0.02)}L${at(1, v - 0.045)}L${at(1, v + 0.045)}L${at(0.3, v + 0.02)}Z`;
  }
  // the two ears beside the hinge (DLN earGeo)
  let ears = '';
  for (const e of [1, -1]) {
    ears += `M${flat(0, 0.04, 0)}L${flat(e * 0.42, 0.035, 0.02)}L${flat(e * 0.34, 0.07, -0.17)}L${flat(e * 0.12, 0.08, -0.2)}Z`;
  }
  return { outline, stripes, ears };
}

/** DLN lean.rotation.y for shell i: alternate sides, fanning out from the middle. */
export const shellTurn = (i: number) => (i % 2 ? 1 : -1) * 0.5 + (i - 3) * 0.12;

/** A fixed random, so the sand looks the same on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** The sand's ripples (DLN's ridges run across, bending with the noise), dark and light grains and soft darker patches. */
export function sandArt(cam: Cam): { ripples: string; dark: string; light: string; patches: { cx: number; cy: number; rx: number; ry: number }[] } {
  const rnd = seeded(7);
  let ripples = '';
  const rows = 16;
  for (let r = 0; r < rows; r++) {
    const z = cam.zTop + ((cam.zBot - cam.zTop) * (r + 0.5)) / rows;
    const ph = rnd() * 6;
    let d = '';
    for (let i = 0; i <= 24; i++) {
      const x = -9 + (18 * i) / 24;
      const q = project(cam, x, 0, z + 0.14 * Math.sin(x * 2.1 + ph) + 0.08 * Math.sin(x * 0.9 + ph * 2));
      d += `${i ? 'L' : 'M'}${f1(q.x)} ${f1(q.y)}`;
    }
    ripples += d;
  }
  let dark = '';
  let light = '';
  for (let i = 0; i < 160; i++) {
    const x = (rnd() * 2 - 1) * HALF_W * 1.5;
    const z = cam.zTop + (cam.zBot - cam.zTop) * rnd();
    const q = project(cam, x, 0, z);
    if (q.x < -4 || q.x > cam.w + 4) continue;
    const r = f1(0.02 * q.s * (0.6 + rnd() * 0.8));
    const dot = `M${f1(q.x - r)} ${f1(q.y)}a${r} ${r} 0 1 0 ${f1(r * 2)} 0a${r} ${r} 0 1 0 ${f1(-r * 2)} 0`;
    if (i % 3) dark += dot;
    else light += dot;
  }
  const patches = [];
  for (let i = 0; i < 9; i++) {
    const x = (rnd() * 2 - 1) * HALF_W;
    const z = cam.zTop + (cam.zBot - cam.zTop) * (0.25 + rnd() * 0.7);
    const q = project(cam, x, 0, z);
    const w = (0.8 + rnd() * 1.6) * q.s;
    patches.push({ cx: f1(q.x), cy: f1(q.y), rx: f1(w), ry: f1(w * FLAT * 0.5) });
  }
  return { ripples, dark, light, patches };
}
