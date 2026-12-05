import { waterStreak } from './streak';

const T = { '2026-12-01': 2500, '2026-12-02': 2600, '2026-12-03': 100, '2026-12-04': 2500, '2026-12-05': 3000 };
describe('waterStreak', () => {
  it('counts the current run and the best run', () => {
    expect(waterStreak(T, 2500, '2026-11-01', '2026-12-05')).toEqual({ current: 2, best: 2 });
  });
  it('does not break the streak while today is not finished', () => {
    expect(waterStreak({ ...T, '2026-12-05': 500 }, 2500, '2026-11-01', '2026-12-05')).toEqual({ current: 1, best: 2 });
  });
  it('is zero after a missed day', () => {
    expect(waterStreak({ '2026-12-03': 2500 }, 2500, '2026-11-01', '2026-12-05').current).toBe(0);
  });
});
