import { urineGap, urineNudge, type UrineVisit } from './urine';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);
const v = (h: number, m: number, level: number): UrineVisit => ({ level, at: at(h, m) });
const wake = at(7);

describe('urine gap for bottle steps', () => {
  it('is 20 minutes with no visits today', () => {
    expect(urineGap([], at(12), wake)).toEqual({ gap: 20, why: 'none' });
    // Yesterday's visit does not count.
    expect(urineGap([{ level: 3, at: new Date(2026, 11, 12, 22) }], at(12), wake)).toEqual({ gap: 20, why: 'none' });
  });
  it('is 15 minutes after a dark colour', () => {
    expect(urineGap([v(9, 0, 0), v(11, 0, 2)], at(12), wake)).toEqual({ gap: 15, why: 'dark' });
  });
  it('is 20 minutes when visits are frequent', () => {
    expect(urineGap([v(10, 30, 1), v(11, 10, 0), v(11, 50, 1)], at(12), wake)).toEqual({ gap: 20, why: 'frequent' });
  });
  it('is 15 minutes with few visits for the time awake', () => {
    expect(urineGap([v(8, 0, 1)], at(16), wake)).toEqual({ gap: 15, why: 'few' });
  });
  it('is 20 minutes when light and normal', () => {
    expect(urineGap([v(9, 0, 1), v(12, 0, 1)], at(13), wake)).toEqual({ gap: 20, why: 'light' });
  });
});

describe('urine nudge on the next sip', () => {
  it('brings it sooner after a dark colour', () => {
    expect(urineNudge([v(14, 10, 2)], at(14, 15))).toEqual({ dir: 'sooner', at: at(14, 10) });
  });
  it('spaces it out after very light and 3 visits in 2 hours', () => {
    expect(urineNudge([v(12, 30, 1), v(13, 15, 0), v(14, 0, 0)], at(14, 5))).toEqual({ dir: 'later', at: at(14), count: 3 });
  });
  it('does nothing for light alone, or for old visits', () => {
    expect(urineNudge([v(14, 0, 0)], at(14, 5))).toBeNull();
    expect(urineNudge([v(9, 0, 3)], at(14, 5))).toBeNull();
  });
});
