import { autoMinutes, bottleState, bottleSteps, isOpen, setFinishBy, sips, splitDrink, startBottle, tickBottle, validSize } from './bottle';

const MIN = 60000;
const T0 = 1_000 * MIN;

describe('bottle', () => {
  it('checks sizes and the 8 hour window', () => {
    expect(validSize(675)).toBe(675);
    expect(validSize(50)).toBe(0);
    expect(isOpen({ start: T0 }, T0 + 7 * 60 * MIN)).toBe(true);
    expect(isOpen({ start: T0 }, T0 + 8 * 60 * MIN)).toBe(false);
  });
  it('paces the finish time from the plan', () => {
    expect(autoMinutes(500, 5)).toBe(105);
    expect(autoMinutes(500, 100)).toBe(45);
    expect(autoMinutes(1000, 1)).toBe(240);
    expect(autoMinutes(500, 0)).toBe(120);
  });
  it('makes steps that add up to the bottle', () => {
    const o = startBottle(750, T0, 0);
    const st = bottleSteps(o);
    expect(st.length).toBe(7);
    expect(st.reduce((a, s) => a + s.ml, 0)).toBe(750);
    expect(st[0].at).toBe(T0);
    expect(st[st.length - 1].at).toBe(o.by);
  });
  it('ticks every step that is due', () => {
    const o = startBottle(600, T0, 0);
    const later = T0 + 45 * MIN;
    expect(bottleState(o, later).dueCount).toBe(3);
    const t = tickBottle(o, later);
    expect(t.done).toBe(3);
    expect(bottleState(t, later).leftMl).toBe(600 - 3 * bottleSteps(o)[0].ml);
  });
  it('keeps a fixed finish time at least 15 minutes ahead', () => {
    const o = startBottle(500, T0, 0);
    const now = T0 + 100 * MIN;
    expect(setFinishBy(o, 60, now, 0).by).toBe(now + 15 * MIN);
    expect(setFinishBy(o, 'plan', now, 0).byAuto).toBe(true);
  });
  it('counts sips', () => {
    expect(sips(20)).toEqual({ lo: 1, hi: 2 });
    expect(sips(90)).toEqual({ lo: 3, hi: 4 });
  });
  it('splits a finished bottle into parts over the time', () => {
    const parts = splitDrink(500, T0, T0 + 100 * MIN, 0);
    expect(parts).toHaveLength(5);
    expect(parts.reduce((a, p) => a + p.ml, 0)).toBe(500);
    expect(parts[4].at).toBe(T0 + 100 * MIN);
    expect(splitDrink(100, T0, T0 + 100 * MIN, 0)).toEqual([{ ml: 100, at: T0 + 100 * MIN }]);
  });
});
