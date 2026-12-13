import { clockOn, cupCode, dayBar, mealNear } from './dayBar';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);

describe('your day bar', () => {
  const base = {
    wakeAt: at(6, 30),
    cutoffAt: at(20, 30),
    sleepAt: at(22, 30),
    now: at(10, 15),
    slotMin: 60,
    meals: [{ id: 'breakfast' as const, at: at(8, 30) }, { id: 'lunch' as const, at: at(13) }],
  };

  it('marks drunk, missed, next and planned hours, the sleep tail, now and meals', () => {
    const bar = dayBar({
      ...base,
      drinks: [{ at: at(6, 40) }, { at: at(8, 45) }],
      sips: [{ at: at(10, 18), ml: 190 }, { at: at(11), ml: 190 }],
      next: { at: at(10, 18), ml: 190 },
    });
    expect(bar.segs.map((s) => s.state).slice(0, 6)).toEqual(['done', 'missed', 'done', 'next', 'plan', 'none']);
    expect(bar.segs).toHaveLength(14);
    expect(bar.segs[2].meal).toBe(true);
    expect(bar.segs[0].left).toBe(0);
    expect(bar.sleepLeft).toBe(87.5);
    expect(bar.sleepWidth).toBe(12.5);
    expect(bar.nowAt).toBeCloseTo(23.44, 1);
    expect(bar.meals.map((m) => m.id)).toEqual(['breakfast', 'lunch']);
  });

  it('hides the now line outside the day', () => {
    expect(dayBar({ ...base, now: at(23, 30), drinks: [], sips: [], next: null }).nowAt).toBeNull();
  });

  it('reads clock times on the day, early hours next morning', () => {
    expect(clockOn(at(6, 30), '22:30').getDate()).toBe(13);
    expect(clockOn(at(6, 30), '01:00').getDate()).toBe(14);
  });

  it('names cup sizes and the meal near a sip', () => {
    expect([10, 40, 70, 120, 190, 250, 400, 0].map(cupCode)).toEqual(['sip', 'sips', 'mouthfuls', 'half', 'small', 'glass', 'big', null]);
    expect(mealNear(at(12, 30), 60, base.meals)).toBe('lunch');
    expect(mealNear(at(10), 60, base.meals)).toBeNull();
  });
});
