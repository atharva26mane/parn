import { defaultMeal } from './meals';

const at = (h: number) => new Date(2026, 10, 29, h, 0);

describe('defaultMeal', () => {
  it('picks a sensible meal for the time of day', () => {
    expect(defaultMeal(at(8))).toBe('breakfast');
    expect(defaultMeal(at(13))).toBe('lunch');
    expect(defaultMeal(at(17))).toBe('snack');
    expect(defaultMeal(at(21))).toBe('dinner');
    expect(defaultMeal(at(2))).toBe('dinner'); // after midnight is still last night's day
  });
});
