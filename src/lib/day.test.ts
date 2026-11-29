import { DAY_CHANGE_HOUR, dayBoundsUtc, dayKey } from './day';

// Build times from local components so the tests pass in any time zone.
const local = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min).toISOString();

describe('day grouping', () => {
  it('changes day at 4 AM, not midnight', () => {
    expect(DAY_CHANGE_HOUR).toBe(4);
    expect(dayKey(local(2026, 11, 29, 3, 59))).toBe('2026-11-28');
    expect(dayKey(local(2026, 11, 29, 4, 0))).toBe('2026-11-29');
    expect(dayKey(local(2026, 11, 29, 23, 30))).toBe('2026-11-29');
    expect(dayKey(local(2026, 11, 30, 0, 30))).toBe('2026-11-29');
  });

  it('crosses month and year boundaries', () => {
    expect(dayKey(local(2027, 1, 1, 2))).toBe('2026-12-31');
    expect(dayKey(local(2026, 3, 1, 1))).toBe('2026-02-28');
  });

  it('accepts a custom change hour', () => {
    expect(dayKey(local(2026, 11, 29, 3), 0)).toBe('2026-11-29');
  });

  it('rejects invalid times', () => {
    expect(() => dayKey('not a date')).toThrow(RangeError);
  });

  it('day bounds match dayKey', () => {
    const { start, end } = dayBoundsUtc('2026-11-29');
    expect(dayKey(start)).toBe('2026-11-29');
    expect(dayKey(end)).toBe('2026-11-30');
    expect(dayKey(new Date(new Date(end).getTime() - 1))).toBe('2026-11-29');
  });
});
