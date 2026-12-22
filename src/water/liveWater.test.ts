import { N, newSim, nextTilt, shakePush, simPlop, simRipple, simStep, tiltFromAccel } from './liveWater';

describe('live water (Daily Log Next liveWater.ts)', () => {
  it('has 45 columns and draws the water at the level it eases toward', () => {
    const s = newSim(() => 0.5);
    expect(s.h).toHaveLength(N + 1);
    const p = simStep(s, 1, 0, 300, 200, 0.5, 0);
    expect(s.level).toBe(0.5);
    expect(p.front.startsWith('M0 204')).toBe(true);
    expect(p.back).not.toBe('');
    expect(p.line.startsWith('M0 ')).toBe(true);
    // The level eases 5% a frame toward a new target.
    simStep(s, 1, 0.016, 300, 200, 0, 0);
    expect(s.level).toBeCloseTo(0.475);
  });

  it('draws nothing while the tank is empty (the water sits below it)', () => {
    const s = newSim();
    const p = simStep(s, 1, 0, 300, 200, 1.2, 0);
    expect(p.front).toBe('');
  });

  it('a tap ripples the columns under it and adds foam; a plop also throws drops', () => {
    const s = newSim();
    simRipple(s, 150, 300);
    expect(s.v[22]).toBeCloseTo(-7);
    expect(s.v[21]).toBeCloseTo(-2.8);
    expect(s.foam).toBeCloseTo(0.15);
    simPlop(s, 300);
    expect(s.drops.length).toBe(4);
  });

  it('a tilted phone slopes the water: the low side fills up', () => {
    const s = newSim();
    for (let i = 0; i < 400; i++) simStep(s, 1, i / 60, 300, 200, 0.5, 20);
    expect(s.h[0]).toBeLessThan(s.h[N]);
  });

  it('reads the tilt and shakes like DLN: 0.8 of the angle, ±24°, a push past 0.7 m/s²', () => {
    expect(tiltFromAccel(0)).toBe(0);
    expect(tiltFromAccel(-0.5)).toBeCloseTo(-24);
    expect(nextTilt(0, 40)).toBe(24);
    expect(nextTilt(10, 10.1)).toBeNull();
    expect(shakePush(null, 0, 1)).toBeNull();
    expect(shakePush({ x: 0, z: 1 }, 0.01, 1)).toBeNull();
    expect(shakePush({ x: 0, z: 1 }, 0.2, 1)).toEqual({ dx: expect.closeTo(-0.98, 2), dy: 0 });
  });
});
