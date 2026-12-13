import { DEFAULT_CATEGORIES, detectCategory, keywordMatches, localCat, matchedCats, type Category } from './parseCategories';

describe('keyword sorting', () => {
  it('matches word starts and short words exactly', () => {
    expect(keywordMatches('burning feet', 'burn')).toBe(true);
    expect(keywordMatches('vegetable soup', 'tab')).toBe(false);
    expect(keywordMatches('1 tab crocin', 'tab')).toBe(true);
    expect(keywordMatches('65kg today', 'kg')).toBe(true);
    expect(keywordMatches('kgf movie', 'kg')).toBe(false);
  });

  it('sorts lines', () => {
    expect(detectCategory('2 idli and sambar')).toBe('food');
    expect(detectCategory('vitamin d tablet')).toBe('medicines');
    expect(detectCategory('ice cream after dinner')).toBe('food');
    expect(detectCategory('250 ml water')).toBe('water');
    expect(detectCategory('walked 3 km')).toBe('activity');
    expect(detectCategory('something new')).toBe('food');
  });

  it('lists every match in order', () => {
    expect(matchedCats('headache after lunch')).toEqual(['symptoms', 'food']);
  });

  it('puts user categories first and skips hidden ones', () => {
    const cats: Category[] = [
      ...DEFAULT_CATEGORIES.map((c) => (c.id === 'food' ? { ...c, hidden: true } : c)),
      { id: 'fibre', keywords: ['isabgol', 'chia'], custom: true },
    ];
    expect(matchedCats('chia pudding with milk', cats)).toEqual(['fibre']);
  });

  it('only sorts locally when exactly one category matches', () => {
    expect(localCat('2 roti and dal')).toBe('food');
    expect(localCat('headache after lunch')).toBeNull();
    expect(localCat('felt tired')).toBeNull();
    expect(localCat('x'.repeat(161) + ' rice')).toBeNull();
  });
});
