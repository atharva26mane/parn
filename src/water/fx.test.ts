import { countUpMs, dropPct, fireflies, fireflyAt, shouldCelebrate, splashDrops, GOAL_DROPS, POUR_DROPS } from './fx';

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('water effects (Daily Log Next fx.ts)', () => {
  it('fills from 120% (below the tank) to 0 at the goal, pouring included', () => {
    expect(dropPct(0, 0, 2500)).toBe(120);
    expect(dropPct(1250, 0, 2500)).toBe(50);
    expect(dropPct(1000, 250, 2500)).toBe(50);
    expect(dropPct(3000, 0, 2500)).toBe(0);
    expect(dropPct(100, 0, 0)).toBe(120);
  });

  it('counts up in 0.3 s plus 1 s per 900 ml, at most 0.9 s', () => {
    expect(countUpMs(0, 90)).toBeCloseTo(400);
    expect(countUpMs(500, 0)).toBeCloseTo(855.6, 1);
    expect(countUpMs(0, 5000)).toBe(900);
  });

  it('a quick amount throws 7 drops up from the button', () => {
    const d = splashDrops(7, POUR_DROPS, seq(0.5));
    expect(d).toHaveLength(7);
    // rand 0.5: straight up, 50 + 45 px, then 20 px of fall
    expect(d[0].dx).toBeCloseTo(0);
    expect(d[0].dy).toBeCloseTo(-95 + 20);
    expect(d[0].dur).toBe(700);
    expect(d[0].fadeAt).toBeCloseTo(525);
    expect(d.every((x) => !x.warm)).toBe(true);
  });

  it('the goal throws 22 drops, every third one warm', () => {
    const d = splashDrops(22, GOAL_DROPS, seq(0.1, 0.9));
    expect(d.filter((x) => x.warm)).toHaveLength(8);
    expect(d[0].warm && d[3].warm && !d[1].warm).toBe(true);
  });

  it('30 fireflies rise 160-420 px over 2.2-3.6 s, keyframed like DLN', () => {
    const f = fireflies(30, seq(0));
    expect(f).toHaveLength(30);
    expect(f[0]).toMatchObject({ rise: 160, dur: 2200, delay: 0 });
    const one = { dx: 100, rise: 300, wob: 40 };
    expect(fireflyAt(one, 0)).toEqual({ x: 0, y: 0, scale: 0.4, opacity: 0 });
    expect(fireflyAt(one, 0.2)).toEqual({ x: 60, y: -90, scale: 1, opacity: 1 });
    expect(fireflyAt(one, 0.6)).toMatchObject({ x: 140, scale: 0.9, opacity: 0.9 });
    expect(fireflyAt(one, 1)).toMatchObject({ x: 80, y: -300, scale: 0.5, opacity: 0 });
  });

  it('celebrates only when the goal is just crossed, once a day', () => {
    expect(shouldCelebrate(false, true, null, '2026-12-22')).toBe(true);
    expect(shouldCelebrate(false, true, '2026-12-21', '2026-12-22')).toBe(true);
    expect(shouldCelebrate(false, true, '2026-12-22', '2026-12-22')).toBe(false);
    expect(shouldCelebrate(null, true, null, '2026-12-22')).toBe(false);
    expect(shouldCelebrate(true, true, null, '2026-12-22')).toBe(false);
    expect(shouldCelebrate(false, false, null, '2026-12-22')).toBe(false);
  });
});
