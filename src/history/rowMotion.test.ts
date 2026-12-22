import { rowEnters } from './rowMotion';

const none = new Set<string>();

describe('rowEnters', () => {
  it('staggers every line when a day is picked or History first loads', () => {
    expect(rowEnters({ day: 'a', ready: true, keys: ['x'] }, 'b', true, ['y', 'z'], none)).toEqual({ y: 'stagger', z: 'stagger' });
    expect(rowEnters({ day: 'a', ready: false, keys: [] }, 'a', true, ['x'], none)).toEqual({ x: 'stagger' });
  });
  it('flashes up to 3 new lines on the same day, and shows more than 3 plainly', () => {
    expect(rowEnters({ day: 'a', ready: true, keys: ['x'] }, 'a', true, ['x', 'n'], none)).toEqual({ x: 'none', n: 'flash' });
    expect(rowEnters({ day: 'a', ready: true, keys: [] }, 'a', true, ['1', '2', '3', '4'], none)).toEqual({ 1: 'none', 2: 'none', 3: 'none', 4: 'none' });
  });
  it('lets a line that Undo brought back rise in', () => {
    expect(rowEnters({ day: 'a', ready: true, keys: ['x'] }, 'a', true, ['x', 'u'], new Set(['u']))).toEqual({ x: 'none', u: 'rise' });
  });
});
