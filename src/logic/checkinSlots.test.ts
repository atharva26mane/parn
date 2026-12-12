import { cardsFor, dayMinutes, mealEaten, nextSlot, slotNow, windows } from './checkinSlots';

const r = { wake: '07:00', bed: '23:00' };
const at = (hh: number, mm = 0) => new Date(2026, 11, 12, hh, mm);

describe('check-in slots', () => {
  it('counts after-midnight times as late in the day', () => {
    expect(dayMinutes('01:00')).toBe(1500);
    expect(dayMinutes('07:00')).toBe(420);
    expect(dayMinutes('bad')).toBeNull();
  });

  it('builds windows from wake, meals and bed', () => {
    expect(windows(r)).toEqual([
      { id: 'wake', from: 360, to: 735 },
      { id: 'breakfast', from: 460, to: 530 },
      { id: 'lunch', from: 730, to: 810 },
      { id: 'dinner', from: 1180, to: 1260 },
      { id: 'sleep', from: 1280, to: 1560 },
    ]);
  });

  it('opens the right slot', () => {
    expect(slotNow(r, at(8, 0), { done: {} })).toBe('wake');
    expect(slotNow(r, at(8, 0), { done: { wake: true } })).toBe('breakfast');
    expect(slotNow(r, at(12, 30), { done: { wake: true } })).toBe('lunch');
    expect(slotNow(r, at(16, 0), { done: { wake: true } })).toBeNull();
    expect(slotNow(r, at(1, 0), { done: {} })).toBe('sleep');
    expect(slotNow(r, at(22, 0), { done: {}, off: { sleep: true } })).toBeNull();
    expect(nextSlot(r, at(16, 0), { done: {} })?.id).toBe('dinner');
  });

  it('knows when a meal was logged', () => {
    expect(mealEaten('lunch', r, ['14:15'])).toBe(true);
    expect(mealEaten('lunch', r, ['15:00'])).toBe(false);
  });

  it('lists the cards', () => {
    expect(cardsFor('lunch')).toEqual(['food_breakfast', 'time_lunch', 'signals']);
    expect(cardsFor('lunch', { prevMealEaten: true })).toEqual(['time_lunch', 'signals']);
    expect(cardsFor('sleep', { dinnerEaten: true })).toEqual(['dayface', 'tomorrow']);
  });
});
