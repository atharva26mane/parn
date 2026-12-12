import { addMonths, hhmmOf, monthGrid, monthOf, timeOnDay } from './calendar';

describe('History calendar', () => {
  it('lays out March 2026 from Monday, with blanks before the 1st (a Sunday)', () => {
    const weeks = monthGrid({ year: 2026, month0: 2 });
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2026-03-01']);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });

  it('moves between months across the year end', () => {
    expect(addMonths(monthOf('2026-01-15'), -1)).toEqual({ year: 2025, month0: 11 });
    expect(addMonths({ year: 2026, month0: 11 }, 1)).toEqual({ year: 2027, month0: 0 });
  });

  it('puts a time before 4 AM on the night after the day', () => {
    expect(timeOnDay('2026-11-10', '23:30')).toEqual(new Date(2026, 10, 10, 23, 30));
    expect(timeOnDay('2026-11-10', '01:15')).toEqual(new Date(2026, 10, 11, 1, 15));
    expect(hhmmOf(new Date(2026, 10, 10, 7, 5).toISOString())).toBe('07:05');
  });
});
