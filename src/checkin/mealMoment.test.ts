import { mealDue, mealInWindow, parsePrompt, formatPrompt } from './mealMoment';

const at = (h: number, m = 0) => new Date(2026, 10, 10, h, m);
const none = () => ({ count: 0, lastAt: null });

describe('meal moment', () => {
  it('finds the meal window', () => {
    expect(mealInWindow(at(8))).toBe('breakfast');
    expect(mealInWindow(at(13))).toBe('lunch');
    expect(mealInWindow(at(20))).toBe('dinner');
    expect(mealInWindow(at(17))).toBeNull();
  });
  it('is off unless switched on, and skips meals already logged', () => {
    expect(mealDue({ now: at(13), enabled: false, loggedMeals: [], prompt: none })).toBeNull();
    expect(mealDue({ now: at(13), enabled: true, loggedMeals: ['lunch'], prompt: none })).toBeNull();
    expect(mealDue({ now: at(13), enabled: true, loggedMeals: ['breakfast'], prompt: none })).toBe('lunch');
  });
  it('asks at most twice, the second time 30 minutes later', () => {
    const first = at(13).getTime();
    expect(mealDue({ now: at(13, 10), enabled: true, loggedMeals: [], prompt: () => ({ count: 1, lastAt: first }) })).toBeNull();
    expect(mealDue({ now: at(13, 30), enabled: true, loggedMeals: [], prompt: () => ({ count: 1, lastAt: first }) })).toBe('lunch');
    expect(mealDue({ now: at(14), enabled: true, loggedMeals: [], prompt: () => ({ count: 2, lastAt: first }) })).toBeNull();
  });
  it('round-trips the stored prompt state', () => {
    expect(parsePrompt(formatPrompt({ count: 1, lastAt: 5 }))).toEqual({ count: 1, lastAt: 5 });
    expect(parsePrompt(null)).toEqual({ count: 0, lastAt: null });
  });
});
