import { bellAngleAt, bellRings, frames, hxPopScaleAt, listEnter, motion, pageEnter, pageEnterDelay, pageEnterSoft, popScaleAt } from './motion';

describe('motion tokens (Daily Log Next)', () => {
  test('sheet and toast timings', () => {
    expect(motion.sheetOpen.duration).toBe(340);
    expect(motion.sheetClose.duration).toBe(160);
    expect(motion.scrimOpen.duration).toBe(200);
    expect(motion.scrimClose.duration).toBe(140);
    expect([motion.toastIn, motion.toastOut, motion.toastMs, motion.toastActionMs]).toEqual([220, 160, 2600, 5000]);
    expect(motion.fillMs).toBe(1400);
  });
});

describe('keyframes', () => {
  test('frames draws straight lines between stops and carries on past the ends', () => {
    expect(frames(0, [0, 0.5, 1], [0, 10, 0])).toBe(0);
    expect(frames(0.25, [0, 0.5, 1], [0, 10, 0])).toBe(5);
    expect(frames(0.75, [0, 0.5, 1], [0, 10, 0])).toBe(5);
    expect(frames(1.1, [0, 0.5, 1], [0, 10, 0])).toBeCloseTo(-2);
  });
  test('pop: 1, 1.08 at 40%, back to 1', () => {
    expect(popScaleAt(0)).toBe(1);
    expect(popScaleAt(0.4)).toBeCloseTo(1.08);
    expect(popScaleAt(1)).toBe(1);
  });
  test('hx-pop: 1, 0.94, 1.04, 1', () => {
    expect(hxPopScaleAt(0.4)).toBeCloseTo(0.94);
    expect(hxPopScaleAt(0.75)).toBeCloseTo(1.04);
    expect(hxPopScaleAt(1)).toBe(1);
  });
  test('bell ring angles', () => {
    expect([0, 0.15, 0.3, 0.45, 0.6, 0.75, 1].map((p) => Math.round(bellAngleAt(p)))).toEqual([0, 14, -12, 8, -5, 2, 0]);
  });
  test('the bell rings only when the count goes up, never on first show', () => {
    expect(bellRings(-1, 3)).toBe(false);
    expect(bellRings(2, 3)).toBe(true);
    expect(bellRings(3, 3)).toBe(false);
    expect(bellRings(3, 1)).toBe(false);
  });
});

describe('page enter', () => {
  test('delays step 40 ms and stop at 160 ms', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(pageEnterDelay)).toEqual([0, 40, 80, 120, 160, 160, 160]);
  });
  test('nothing plays with motion off; the soft enter and list enter fade instead', () => {
    expect(pageEnter(0, false)).toBeUndefined();
    expect(pageEnter(0, true)?.().initialValues).toEqual({ opacity: 0, transform: [{ translateY: 10 }] });
    expect(pageEnterSoft(true)().initialValues).toEqual({ opacity: 0, transform: [{ translateY: 8 }] });
    expect(pageEnterSoft(false)().initialValues).toEqual({ opacity: 0 });
    expect(listEnter(2, false)().initialValues).toEqual({ opacity: 0 });
  });
});
