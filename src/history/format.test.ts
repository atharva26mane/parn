import { dateYear, dayMonth, longDay, shortDay, shortDayYear } from './format';

describe('History dates', () => {
  it('reads like Daily Log Next', () => {
    expect(longDay('en', '2026-12-12')).toBe('Saturday 12 Dec 2026');
    expect(shortDayYear('en', '2026-12-08')).toBe('Tue 8 Dec 2026');
    expect(shortDay('en', '2026-12-07')).toBe('Mon 7 Dec');
    expect(dayMonth('en', '2026-11-26')).toBe('Thursday 26 Nov');
    expect(dateYear('en', '2026-11-27')).toBe('27 Nov 2026');
  });
});
