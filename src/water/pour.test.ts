import { fillLevel, pourCommits, pourMl, pourTicked } from './pour';

describe('pour', () => {
  it('turns an upward drag into ml in 10 ml steps', () => {
    expect(pourMl(0, 400)).toBe(0);
    expect(pourMl(-50, 400)).toBe(0);
    expect(pourMl(80, 400)).toBe(250);
    expect(pourMl(81, 400)).toBe(250);
    expect(pourMl(320, 400)).toBe(1000);
    expect(pourMl(999, 400)).toBe(1000);
    expect(pourMl(50, 0)).toBe(0);
  });
  it('ticks once per 50 ml step', () => {
    expect(pourTicked(40, 50)).toBe(true);
    expect(pourTicked(50, 90)).toBe(false);
    expect(pourTicked(100, 40)).toBe(true);
  });
  it('logs only 10 ml or more', () => {
    expect(pourCommits(0)).toBe(false);
    expect(pourCommits(10)).toBe(true);
  });
  it('fills up to the goal and no further', () => {
    expect(fillLevel(1000, 250, 2500)).toBeCloseTo(0.5);
    expect(fillLevel(2400, 500, 2500)).toBe(1);
    expect(fillLevel(100, 0, 0)).toBe(0);
  });
});
