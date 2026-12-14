import { cleanName, GOAL_MAX, GOAL_MIN, NAME_MAX, stepGoal } from './page';

describe('settings page rules', () => {
  test('a name is trimmed, single-spaced and kept to 24 letters', () => {
    expect(cleanName('  Asha   Rao ')).toBe('Asha Rao');
    expect(cleanName('x'.repeat(40))).toHaveLength(NAME_MAX);
    expect(cleanName('   ')).toBe('');
  });

  test('the goal moves by 250 and stays inside 500 to 6000', () => {
    expect(stepGoal(2500, 1)).toBe(2750);
    expect(stepGoal(2500, -1)).toBe(2250);
    expect(stepGoal(GOAL_MIN, -1)).toBe(GOAL_MIN);
    expect(stepGoal(GOAL_MAX, 1)).toBe(GOAL_MAX);
  });

  test('an odd goal snaps to the next 250 in the tapped direction', () => {
    expect(stepGoal(2600, 1)).toBe(2750);
    expect(stepGoal(2600, -1)).toBe(2500);
  });
});
