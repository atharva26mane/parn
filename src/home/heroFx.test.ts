import { alternateAt, cssBezier, driftX, emberAt, ffAt, glowAt, keyframes, loopAt, pathCmds, scaledPath, smokeAt, twOpacity } from './heroFx';
import { pathPoints } from './hero';

describe('hero scene motion (DLN 14-home-hero-css.css)', () => {
  it('CSS ease-in-out is symmetric and ends at the stops', () => {
    expect(cssBezier(0.42, 0, 0.58, 1, 0)).toBe(0);
    expect(cssBezier(0.42, 0, 0.58, 1, 1)).toBe(1);
    expect(cssBezier(0.42, 0, 0.58, 1, 0.5)).toBeCloseTo(0.5, 3);
    expect(cssBezier(0.42, 0, 0.58, 1, 0.25)).toBeLessThan(0.25);
  });

  it('keyframes ease each segment', () => {
    expect(keyframes(0.5, [0, 0.5, 1], [0.25, 1, 0.25], 1)).toBeCloseTo(1, 5);
    expect(keyframes(0.25, [0, 0.5, 1], [0, 1, 0], 0)).toBeCloseTo(0.5, 5);
  });

  it('a negative delay starts the loop further in, like CSS', () => {
    expect(loopAt(0, 3.4, -1.7)).toBeCloseTo(0.5, 5);
    expect(twOpacity(0, -1.7)).toBeCloseTo(1, 4);
    expect(twOpacity(0, 0)).toBeCloseTo(0.25, 5);
  });

  it('mist and clouds go back and forth 24 px (alternate)', () => {
    expect(driftX(0, 26, 0)).toBe(-24);
    expect(driftX(26, 26, 0)).toBeCloseTo(24, 5);
    expect(driftX(52, 26, 0)).toBeCloseTo(-24, 5);
    expect(alternateAt(39, 26, 0)).toBeCloseTo(0.5, 5);
  });

  it('fireflies, glow, smoke and embers follow their keyframes', () => {
    const mid = ffAt(3, 0);
    expect(mid.dx).toBeCloseTo(6, 4);
    expect(mid.dy).toBeCloseTo(-8, 4);
    expect(mid.opacity).toBeCloseTo(0.9, 4);
    expect(glowAt(1.8, 0)).toEqual({ scale: expect.closeTo(1.06, 4), opacity: expect.closeTo(1, 4) });
    expect(smokeAt(0, 0)).toEqual({ dx: 0, dy: expect.closeTo(0, 6), scale: 0.6, opacity: 0 });
    expect(smokeAt(2.25, 0).opacity).toBeCloseTo(0.55, 4);
    expect(emberAt(0.75, 0).opacity).toBeCloseTo(1, 4);
    expect(emberAt(4.999, 0).dy).toBeLessThan(-59);
  });

  it('a lava path scales about its middle', () => {
    const d = 'M230 112 Q236 136 246 152';
    expect(pathCmds(d)).toEqual(['M', 'Q', '']);
    expect(scaledPath(pathPoints(d), pathCmds(d), 1)).toBe('M 230.00 112.00 Q 236.00 136.00 246.00 152.00');
    expect(scaledPath(pathPoints(d), pathCmds(d), 2)).toBe('M 222.00 92.00 Q 234.00 140.00 254.00 172.00');
  });
});
