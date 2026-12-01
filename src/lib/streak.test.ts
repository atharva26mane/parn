import { computeStreak, lastSevenDays } from './streak';

const GOAL = 2500;
const T = '2026-11-29';

describe('streak', () => {
  it('counts days the goal was met, back from today', () => {
    expect(computeStreak({ '2026-11-29': 2600, '2026-11-28': 2500, '2026-11-27': 3000, '2026-11-26': 100 }, GOAL, T)).toEqual({ current: 3, best: 3 });
  });
  it('today not met yet does not break the streak; it runs from yesterday', () => {
    expect(computeStreak({ '2026-11-29': 400, '2026-11-28': 2500, '2026-11-27': 2500 }, GOAL, T).current).toBe(2);
  });
  it('resets to 0 after a missed day, and keeps the best', () => {
    const totals = { '2026-11-20': 2500, '2026-11-21': 2500, '2026-11-22': 2500, '2026-11-23': 2500, '2026-11-24': 2500, '2026-11-27': 100 };
    expect(computeStreak(totals, GOAL, T)).toEqual({ current: 0, best: 5 });
  });
  it('is 0 with no logs', () => {
    expect(computeStreak({}, GOAL, T)).toEqual({ current: 0, best: 0 });
  });
  it('last seven days run oldest to today, each with ml and met', () => {
    const w = lastSevenDays({ '2026-11-29': 2500, '2026-11-26': 100 }, GOAL, T);
    expect(w).toHaveLength(7);
    expect(w[0].key).toBe('2026-11-23');
    expect(w[6]).toEqual({ key: T, ml: 2500, met: true });
    expect(w[3]).toEqual({ key: '2026-11-26', ml: 100, met: false });
  });
});
