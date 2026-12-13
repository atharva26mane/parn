import { bestDay, dayMin, ghostLine, hms, minClock, sinceLast } from './tankText';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);

describe('tank lines', () => {
  it('formats hours, minutes and seconds', () => {
    expect(hms(0)).toBe('00:00:00');
    expect(hms(5880)).toBe('01:38:00');
    expect(hms(-4)).toBe('00:00:00');
  });

  it('counts seconds since the last drink', () => {
    expect(sinceLast([], at(10))).toBeNull();
    expect(sinceLast([{ at: at(8) }, { at: at(9, 30) }], at(10))).toBe(1800);
    expect(sinceLast([{ at: at(11) }], at(10))).toBe(-1);
  });

  it('counts the early hours as the end of the day', () => {
    expect(dayMin(at(7, 5))).toBe(425);
    expect(dayMin(at(1, 0))).toBe(1500);
    expect(minClock(1500)).toBe('01:00');
    expect(minClock(425)).toBe('07:05');
  });

  it('picks the day that reached the goal earliest, and skips small days', () => {
    const days = [
      { key: 'a', drinks: [{ at: at(8), ml: 1000 }, { at: at(14), ml: 1500 }] },
      { key: 'b', drinks: [{ at: at(9), ml: 1500 }, { at: at(12), ml: 1000 }] },
      { key: 'c', drinks: [{ at: at(9), ml: 300 }] },
    ];
    expect(bestDay(days, 2500)?.key).toBe('b');
    expect(bestDay([days[2]], 2500)).toBeNull();
  });

  it('races against the best day', () => {
    const b = bestDay([{ key: 'b', drinks: [{ at: at(9), ml: 750 }, { at: at(12), ml: 1750 }] }], 2500);
    expect(ghostLine(null, 600, 0, 2500)).toBeNull();
    expect(ghostLine(b, 500, 0, 2500)).toEqual({ code: 'started', min: 540 });
    expect(ghostLine(b, 600, 200, 2500)).toEqual({ code: 'behind', ml: 750 });
    expect(ghostLine(b, 600, 900, 2500)).toEqual({ code: 'ahead', ml: 150 });
    expect(ghostLine(b, 600, 760, 2500)).toEqual({ code: 'even' });
    expect(ghostLine(b, 800, 2600, 2500)).toEqual({ code: 'doneAt', min: 720 });
  });
});
