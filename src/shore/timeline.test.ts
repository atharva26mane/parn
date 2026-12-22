import { crabPaths } from './crab';
import {
  amp, bump, clawLift, crabAt, crabShadow, CYCLE, digPatch, edgeZ, exclaim, ez, FAR_V, frontZ, grainAt, GRAINS, HALF_W, HOME, level, loopP, makeCam,
  OUT, project, REST_V, restZ, shellCover, shellLook, shellRise, TIDE_MS, TIDE_V, wetZ, zs,
} from './timeline';

const cam = makeCam(360, 250);

describe('shore camera (DLN layout)', () => {
  it('shows 10 world units across the middle of the sand', () => {
    expect(project(cam, -HALF_W, 0, 0).x).toBeCloseTo(0, 5);
    expect(project(cam, HALF_W, 0, 0).x).toBeCloseTo(360, 5);
    expect(project(cam, 0, 0, 0).y).toBeCloseTo(125, 5);
  });

  it('puts the far edge of the sand near the top and the near edge near the bottom', () => {
    expect(project(cam, 0, 0, cam.zTop).y).toBeCloseTo(250 * 0.015, 3);
    expect(project(cam, 0, 0, cam.zBot).y).toBeCloseTo(250 * 0.985, 3);
    expect(zs(cam, 0)).toBe(cam.zTop);
    expect(zs(cam, 1)).toBeCloseTo(cam.zBot, 9);
    // nearer things are bigger
    expect(project(cam, 0, 0, cam.zBot).s).toBeGreaterThan(project(cam, 0, 0, cam.zTop).s);
  });
});

describe('the 15 s story (DLN scene.ts)', () => {
  it('eases in and out like DLN ez', () => {
    expect(ez(-1)).toBe(0);
    expect(ez(0.25)).toBeCloseTo(0.125);
    expect(ez(0.5)).toBeCloseTo(0.5);
    expect(ez(0.75)).toBeCloseTo(0.875);
    expect(ez(2)).toBe(1);
  });

  it('pulls the wave out from 1.5 to 4 s and brings it back from 11.2 to 13.4 s', () => {
    expect(level(0)).toBe(1);
    expect(level(1.49)).toBe(1);
    expect(level(2.75)).toBeCloseTo(0.5);
    expect(level(4)).toBe(0);
    expect(level(8)).toBe(0);
    expect(level(12.3)).toBeCloseTo(0.5);
    expect(level(13.4)).toBe(1);
    expect(level(14.9)).toBe(1);
  });

  it('wobbles the edge more while the wave runs', () => {
    expect(amp(0)).toBeCloseTo(0.3);
    expect(amp(1)).toBeCloseTo(0.3);
    expect(amp(0.5)).toBeCloseTo(1.15);
    // DLN edgeAt at x = 0, t = 0: 0.22 sin(1) on top of the front
    expect(edgeZ(2, 0.3, 0, 0)).toBeCloseTo(2 + 0.22 * Math.sin(1));
  });

  it('loops every 15 s', () => {
    expect(CYCLE).toBe(15);
    expect(loopP(16.5)).toBeCloseTo(1.5);
    expect(loopP(600)).toBe(0);
  });

  it('rests the sea higher as today\'s water grows, and runs the wave up to the far line', () => {
    expect(restZ(cam, 0)).toBeCloseTo(zs(cam, REST_V));
    expect(restZ(cam, 1)).toBeCloseTo(zs(cam, TIDE_V));
    expect(restZ(cam, 2)).toBeCloseTo(zs(cam, TIDE_V));
    const rest = restZ(cam, 0.5);
    expect(frontZ(cam, rest, 0)).toBeCloseTo(zs(cam, FAR_V));
    expect(frontZ(cam, rest, 8)).toBeCloseTo(rest);
  });

  it('eases the tide at DLN\'s 1.5 per second', () => {
    // out-exponential over TIDE_MS covers 1 - e^(-1.5 t): about 78% after 1 s
    const x = 1000 / TIDE_MS;
    expect(1 - Math.pow(2, -10 * x)).toBeCloseTo(1 - Math.exp(-1.5), 3);
  });

  it('leaves wet sand where the wave was and lets it dry back slowly', () => {
    const rest = restZ(cam, 0);
    const far = zs(cam, FAR_V);
    expect(wetZ(cam, rest, 1)).toBe(far);
    // while the wave is out, the wet line trails behind it and dries toward the rest line
    const a = wetZ(cam, rest, 5);
    const b = wetZ(cam, rest, 10);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(rest);
    expect(b - rest).toBeCloseTo((far - rest) * Math.exp(-0.13 * 8.5));
    // never further down the sand than the wave itself
    expect(wetZ(cam, rest, 2)).toBeLessThanOrEqual(frontZ(cam, rest, 2));
  });

  it('raises shell i from 3 + 0.4 i s over 0.8 s, and keeps them up once the wave is back', () => {
    expect(shellRise(2.9, 0)).toBe(0);
    expect(shellRise(3.4, 0)).toBeCloseTo(0.5);
    expect(shellRise(3.8, 0)).toBe(1);
    expect(shellRise(3.8, 6)).toBe(0);
    expect(shellRise(5.8, 6)).toBeCloseTo(0.5);
    expect(shellRise(6.2, 6)).toBe(1);
    expect(shellRise(14, 3)).toBe(1);
  });

  it('hides a shell under the sea and shows a missed day half see-through', () => {
    expect(shellCover(0, 5)).toBe(0); // the edge is nearer the camera than the shell: dry
    expect(shellCover(5, 0)).toBe(1); // well under the sea
    expect(shellCover(1, 1)).toBe(0.5);
    const up = shellLook(1, 0, 1);
    expect(up.opacity).toBe(1);
    expect(up.sink).toBeCloseTo(0);
    expect(up.scale).toBeCloseTo(0.68);
    expect(shellLook(1, 0, 0.5).opacity).toBe(0.5);
    const down = shellLook(0, 0, 1);
    expect(down.opacity).toBe(0);
    expect(down.sink).toBeCloseTo(-0.55);
    expect(down.scale).toBeCloseTo(0.6 * 0.68);
    expect(shellLook(1, 1, 1).opacity).toBe(0);
  });

  it('plays the crab: up 4.8 to 5.8, out to 7, dances to 9.5, scared to 10.2, home by 11.3, down by 12.2', () => {
    const hz = zs(cam, HOME.v);
    const oz = zs(cam, OUT.v);
    expect(crabAt(cam, 4, 4).vis).toBe(false);
    const up = crabAt(cam, 5.3, 5.3);
    expect(up.vis).toBe(true);
    expect(up.y).toBeCloseTo(-0.55);
    expect(up.x).toBe(HOME.x);
    const walk = crabAt(cam, 6.4, 6.4);
    expect(walk.swing).toBe(1);
    expect(walk.x).toBeCloseTo((HOME.x + OUT.x) / 2);
    expect(walk.z).toBeCloseTo((hz + oz) / 2);
    const dance = crabAt(cam, 8, 8);
    expect(dance.up).toBe(1);
    expect(dance.y).toBeCloseTo(Math.abs(Math.sin(6.5)) * 0.16);
    expect(dance.sway).toBeCloseTo(Math.sin(3.2) * 0.22);
    const scared = crabAt(cam, 9.8, 9.8);
    expect(scared.scared).toBe(true);
    expect(scared.y).toBeCloseTo(Math.abs(Math.sin(0.3 * 4.5)) * 0.55);
    expect(exclaim(scared, 9.8)).toBe(true);
    expect(exclaim(crabAt(cam, 10.25, 10.25), 10.25)).toBe(true);
    expect(exclaim(crabAt(cam, 10.35, 10.35), 10.35)).toBe(false);
    const run = crabAt(cam, 10.725, 10.725);
    expect(run.swing).toBe(1.6);
    expect(run.x).toBeCloseTo((HOME.x + OUT.x) / 2);
    const downHalf = crabAt(cam, 11.75, 11.75);
    expect(downHalf.y).toBeCloseTo(-0.55);
    expect(crabAt(cam, 12.3, 12.3).vis).toBe(false);
    expect(crabAt(cam, -1, 20).vis).toBe(false);
  });

  it('fades the crab\'s shadow as it sinks', () => {
    expect(crabShadow(0)).toBe(1);
    expect(crabShadow(-0.35)).toBeCloseTo(0.5);
    expect(crabShadow(-1.1)).toBe(0);
  });

  it('digs up a patch of sand and throws grains while the crab digs', () => {
    expect(bump(5, 4.7, 5.2, 6.6, 8.6)).toBeCloseTo(0.6);
    expect(digPatch(3)).toBe(0);
    expect(digPatch(6)).toBeCloseTo(0.7);
    expect(digPatch(11.45)).toBeCloseTo(0.35);
    expect(digPatch(14.9)).toBe(0);
    expect(GRAINS).toHaveLength(26);
    const flying = GRAINS.map((g) => grainAt(cam, g, 5.3)).filter(Boolean);
    expect(flying.length).toBeGreaterThan(0);
    expect(GRAINS.every((g) => grainAt(cam, g, 8) === null)).toBe(true);
    expect(GRAINS.map((g) => grainAt(cam, g, 11.6)).filter(Boolean).length).toBeGreaterThan(0);
  });

  it('swings the legs and lifts the claws only when DLN does', () => {
    expect(clawLift(1, 0, 1)).toEqual({ lift: 0, open: 0 });
    expect(clawLift(0, 1, 1).lift).toBeCloseTo(0.35);
    const still = crabPaths(1, 0, 0, 0, false);
    const moving = crabPaths(1.1, 0, 1, 0, false);
    expect(still.thigh).not.toBe(moving.thigh);
    expect(crabPaths(1, 0, 0, 0, false).thigh).toBe(crabPaths(1.1, 0, 0, 0, false).thigh);
    expect(crabPaths(1, 0, 0, 0, true).eye).not.toBe(still.eye);
    expect(still.eye.length).toBeGreaterThan(0);
  });
});
