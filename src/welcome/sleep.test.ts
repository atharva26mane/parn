import { cleanTime, planSleepLevel, qualityFromTen } from './sleep';

describe('welcome sleep helpers', () => {
  it('maps quality 1 to 5 to the plan level', () => {
    expect([null, 5, 4, 3, 2, 1].map(planSleepLevel)).toEqual([null, 0, 0, 1, 2, 2]);
  });
  it('turns an older 0 to 10 answer into 1 to 5', () => {
    expect([0, 3, 5, 8, 10, null].map(qualityFromTen)).toEqual([1, 2, 3, 4, 5, null]);
  });
  it('cleans typed times and refuses others', () => {
    expect(cleanTime('7:05')).toBe('07:05');
    expect(cleanTime('23.30')).toBe('23:30');
    expect(cleanTime('25:00')).toBeNull();
    expect(cleanTime('soon')).toBeNull();
  });
});
