import { summarizeWeek, weekKeys, weeklyStoryDue } from './week';

describe('week summary', () => {
  it('builds 7 keys ending on the given day', () => {
    expect(weekKeys('2026-12-05')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  });
  it('counts only days up to today', () => {
    const keys = weekKeys('2026-12-07');
    const s = summarizeWeek(keys, { '2026-12-01': 2500, '2026-12-02': 1000, '2026-12-05': 3000 }, 2500, '2026-12-05');
    expect(s).toEqual({ days: 5, met: 2, totalMl: 6500, averageMl: 1300, best: { day: '2026-12-05', ml: 3000 } });
  });
  it('has no best day for an empty week', () => {
    expect(summarizeWeek(weekKeys('2026-12-05'), {}, 2500, '2026-12-05').best).toBeNull();
  });
});

describe('weeklyStoryDue', () => {
  it('shows on Sunday evening only, once', () => {
    const sunEve = new Date(2026, 11, 6, 19, 0);
    expect(weeklyStoryDue(sunEve, null, '2026-12-06')).toBe(true);
    expect(weeklyStoryDue(sunEve, '2026-12-06', '2026-12-06')).toBe(false);
    expect(weeklyStoryDue(new Date(2026, 11, 6, 10, 0), null, '2026-12-06')).toBe(false);
    expect(weeklyStoryDue(new Date(2026, 11, 5, 19, 0), null, '2026-12-05')).toBe(false);
  });
});
