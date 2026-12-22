import { clampCups, drinkOf, drinkText, drinkTitle } from './drink';

describe('drink cards', () => {
  it('reads the drink and its cups', () => {
    expect(drinkOf('chai')).toEqual({ name: 'chai', cups: 1, caf: 'chai' });
    expect(drinkOf('2 cups coffee')).toEqual({ name: 'coffee', cups: 2, caf: 'coffee' });
    expect(drinkOf('a cup of adrak chai')).toEqual({ name: 'adrak chai', cups: 1, caf: 'chai' });
    expect(drinkOf('coffee x3')).toMatchObject({ name: 'coffee', cups: 3 });
  });

  it('is not a drink card for food, herbal tea or a meal with a drink', () => {
    expect(drinkOf('poha')).toBeNull();
    expect(drinkOf('green tea free')).toBeNull();
    expect(drinkOf('chamomile tea')).toBeNull();
    expect(drinkOf('tea and toast')).toBeNull();
  });

  it('keeps 1 to 9 cups and writes the saved words', () => {
    expect(clampCups(0)).toBe(1);
    expect(clampCups(12)).toBe(9);
    expect(drinkText('chai', 1)).toBe('1 cup chai');
    expect(drinkText('coffee', 2)).toBe('2 cups coffee');
    expect(drinkOf(drinkText('coffee', 4))).toMatchObject({ name: 'coffee', cups: 4 });
    expect(drinkTitle('adrak chai')).toBe('Adrak chai');
  });
});
