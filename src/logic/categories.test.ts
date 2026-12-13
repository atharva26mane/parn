import { categoryState, detectCategory, keywordMatches, localCat, matchedCats, visibleCategories, NEW_USER_PREFS } from './categories';

const all = categoryState({ names: {}, hidden: [], custom: [] });

describe('categories (Daily Log Next)', () => {
  it('matches word starts and short words exactly', () => {
    expect(keywordMatches('burning feet', 'burn')).toBe(true);
    expect(keywordMatches('vegetable soup', 'tab')).toBe(false);
    expect(keywordMatches('1 tab crocin', 'tab')).toBe(true);
    expect(keywordMatches('65kg today', 'kg')).toBe(true);
    expect(keywordMatches('kgf movie', 'kg')).toBe(false);
  });

  it('sorts lines in Daily Log Next priority', () => {
    expect(detectCategory('idli 3 sambar', all)).toBe('food');
    expect(detectCategory('vitamin d tablet', all)).toBe('medicines');
    expect(detectCategory('ice cream after dinner', all)).toBe('food');
    expect(detectCategory('water 300', all)).toBe('water');
    expect(detectCategory('isabgol in water', all)).toBe('fibre');
    expect(detectCategory('slept 11pm woke 6:30am', all)).toBe('sleep');
    expect(detectCategory('something new', all)).toBe('food');
    expect(matchedCats('headache after lunch', all)).toEqual(['symptoms', 'food']);
  });

  it('hides gudlax, fibre and stool for someone new, and never picks a hidden one', () => {
    const st = categoryState(NEW_USER_PREFS);
    expect(visibleCategories(st).map((c) => c.id)).toEqual(['water', 'food', 'medicines', 'symptoms', 'sleep', 'weight', 'notes']);
    expect(detectCategory('isabgol in water', st)).toBe('water');
    expect(detectCategory('cough syrup', st)).toBe('food');
  });

  it('keeps water visible, uses your names, and tries your own categories first', () => {
    const st = categoryState({ names: { food: 'Meals' }, hidden: ['water'], custom: [{ id: 'c1', name: 'Coffee', keywords: ['coffee', 'latte'] }] });
    expect(st.categories.find((c) => c.id === 'water')?.hidden).toBe(false);
    expect(st.categories.find((c) => c.id === 'food')?.name).toBe('Meals');
    expect(st.priority[0]).toBe('c1');
    expect(detectCategory('coffee with milk', st)).toBe('c1');
  });

  it('sorts locally only when exactly one category matches a short plain line', () => {
    expect(localCat('2 roti and dal', all)).toBe('food');
    expect(localCat('headache and rice', all)).toBeNull();
    expect(localCat('felt tired', all)).toBeNull();
    expect(localCat('x'.repeat(161) + ' rice', all)).toBeNull();
  });
});
