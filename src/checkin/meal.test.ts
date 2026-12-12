import { mealForTime } from './meal';

const at = (h: number) => new Date(2026, 10, 10, h, 0);
describe('mealForTime', () => {
  it('picks the meal that fits the clock', () => {
    expect(mealForTime(at(8))).toBe('breakfast');
    expect(mealForTime(at(13))).toBe('lunch');
    expect(mealForTime(at(17))).toBe('snack');
    expect(mealForTime(at(21))).toBe('dinner');
    expect(mealForTime(at(2))).toBe('dinner');
  });
});
