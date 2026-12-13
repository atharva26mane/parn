import {
  dateToKey,
  dayMinutes,
  formatDisplayDate,
  getTodayKey,
  keyToDate,
  mondayOf,
  shiftDateKey,
  shortDate,
  sortEntries,
  timeToSortMinutes,
  weekdayLong,
} from '../time/day';

describe('4 AM day rollover', () => {
  it('03:59 belongs to yesterday', () => {
    expect(getTodayKey(new Date(2026, 11, 12, 3, 59))).toBe('2026-12-11');
  });
  it('04:00 is today', () => {
    expect(getTodayKey(new Date(2026, 11, 12, 4, 0))).toBe('2026-12-12');
  });
  it('crosses month and year boundaries', () => {
    expect(getTodayKey(new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31');
  });
});

describe('date helpers', () => {
  it('round trips keys', () => {
    expect(dateToKey(keyToDate('2026-02-28'))).toBe('2026-02-28');
    expect(shiftDateKey('2026-02-28', 1)).toBe('2026-03-01');
    expect(shiftDateKey('2026-01-01', -1)).toBe('2025-12-31');
  });
  it('formats like the old app', () => {
    expect(shortDate('2026-12-12')).toBe('12 Dec 2026');
    expect(formatDisplayDate('2026-12-12')).toBe('12 Dec 2026 (Sat)');
    expect(weekdayLong('2026-12-12')).toBe('Saturday');
    expect(mondayOf('2026-12-12')).toBe('2026-12-07');
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');
  });
});

describe('sorting inside a day', () => {
  it('04:00 first, 03:59 last', () => {
    expect(timeToSortMinutes('04:00')).toBe(0);
    expect(timeToSortMinutes('03:59')).toBe(1439);
    const list = [
      { time: '01:00', createdAt: 1 },
      { time: '09:00', createdAt: 3 },
      { time: '09:00', createdAt: 2 },
      { time: '04:30', createdAt: 4 },
    ];
    expect(sortEntries(list).map((e) => e.createdAt)).toEqual([4, 2, 3, 1]);
  });
  it('day minutes push the small hours past midnight', () => {
    expect(dayMinutes('01:30')).toBe(1530);
    expect(dayMinutes('23:00')).toBe(1380);
  });
});
