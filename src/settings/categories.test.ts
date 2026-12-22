import { createTestDb } from '../db/testDb';
import { categoryState, NEW_USER_PREFS, visibleCategories, type CategoryPrefs } from '../logic/categories';
import { addCat, CUSTOM_COLORS, customCount, deleteCat, getCategoryPrefs, MAX_CUSTOM, onCategoriesChanged, parsePrefs, planHidden, renameCat, saveCategoryPrefs, setCatHidden } from './categories';

jest.mock('../db/expoDb', () => ({ getDb: async () => { throw new Error('not used'); }, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const empty: CategoryPrefs = { names: {}, hidden: [], custom: [] };

describe('your categories (phone only)', () => {
  test('nothing saved or a broken value gives the new-user defaults', () => {
    expect(parsePrefs(null)).toEqual(NEW_USER_PREFS);
    expect(parsePrefs('{oops')).toEqual(NEW_USER_PREFS);
    expect(parsePrefs(JSON.stringify({ names: { food: 'Meals', bad: 3 }, hidden: ['stool', 4], custom: [{ id: 'c_x1', name: 'X', keywords: ['x'] }, { id: 2 }] }))).toEqual({ names: {}, hidden: ['stool'], custom: [{ id: 'c_x1', name: 'X', keywords: ['x'] }] });
  });

  test('hides and shows a category, but water is always on', () => {
    const p = setCatHidden(empty, 'sleep', false);
    expect(p.hidden).toEqual(['sleep']);
    expect(visibleCategories(categoryState(p)).some((c) => c.id === 'sleep')).toBe(false);
    expect(setCatHidden(p, 'sleep', true).hidden).toEqual([]);
    expect(setCatHidden(empty, 'water', false)).toBe(empty);
  });

  test('renames with trimming and 24 letters, and an empty name goes back to the built-in one', () => {
    const p = renameCat(empty, 'food', '  My   meals ');
    expect(p.names.food).toBe('My meals');
    expect(renameCat(empty, 'food', 'x'.repeat(40)).names.food).toHaveLength(24);
    expect(renameCat(p, 'food', '   ').names.food).toBeUndefined();
    expect(categoryState(p).categories.find((c) => c.id === 'food')?.name).toBe('My meals');
  });

  test('adds your own with words, refuses an empty or taken name, and stops at 12', () => {
    expect(addCat(empty, '  ', '', CUSTOM_COLORS[0], [])).toEqual({ ok: false, reason: 'noName' });
    expect(addCat(empty, 'water', '', CUSTOM_COLORS[0], ['Water'])).toEqual({ ok: false, reason: 'exists' });
    const r = addCat(empty, 'Coffee', ' Coffee, chai ,, ', CUSTOM_COLORS[1], ['Water'], () => 0);
    if (!r.ok) throw new Error('not added');
    expect(r.prefs.custom).toEqual([{ id: 'c_coffee100', name: 'Coffee', color: CUSTOM_COLORS[1], keywords: ['coffee', 'chai'] }]);
    expect(categoryState(r.prefs).priority[0]).toBe('c_coffee100');
    const bare = addCat(empty, 'Walk', '', CUSTOM_COLORS[0], [], () => 0);
    expect(bare.ok && bare.prefs.custom[0].keywords).toEqual(['walk']);
    let p = empty;
    for (let i = 0; i < MAX_CUSTOM; i++) {
      const x = addCat(p, `Cat ${i}`, '', CUSTOM_COLORS[0], [], () => i / 1000);
      if (x.ok) p = x.prefs;
    }
    expect(customCount(p)).toBe(MAX_CUSTOM);
    expect(addCat(p, 'One more', '', CUSTOM_COLORS[0], [])).toEqual({ ok: false, reason: 'full' });
  });

  test('two of your own never get the same id', () => {
    const a = addCat(empty, 'Tea', '', CUSTOM_COLORS[0], [], () => 0);
    if (!a.ok) throw new Error('not added');
    let n = 0;
    const b = addCat(a.prefs, 'Tea!', '', CUSTOM_COLORS[0], ['Tea'], () => (n++ === 0 ? 0 : 0.5));
    expect(b.ok && b.prefs.custom.map((c) => c.id)).toEqual(['c_tea100', 'c_tea550']);
  });

  test('deletes only your own, with its name and hidden mark', () => {
    const a = addCat(empty, 'Tea', '', CUSTOM_COLORS[0], [], () => 0);
    if (!a.ok) throw new Error('not added');
    const p = setCatHidden(renameCat(a.prefs, 'c_tea100', 'Green tea'), 'c_tea100', false);
    expect(deleteCat(p, 'c_tea100')).toEqual(empty);
    expect(deleteCat(empty, 'food')).toBe(empty);
  });

  test('saves on this phone and tells listeners', async () => {
    const db = await createTestDb();
    expect(await getCategoryPrefs(db, 'u1')).toEqual(NEW_USER_PREFS);
    const heard = jest.fn();
    const off = onCategoriesChanged(heard);
    const p = setCatHidden(empty, 'notes', false);
    await saveCategoryPrefs(db, 'u1', p);
    off();
    expect(heard).toHaveBeenCalledWith('u1', p);
    expect(await getCategoryPrefs(db, 'u1')).toEqual(p);
    expect(await getCategoryPrefs(db, 'u2')).toEqual(NEW_USER_PREFS);
  });

  test("onboarding's plan switches become the show switches, keeping gudlax and your own", () => {
    const p: CategoryPrefs = { names: { food: 'Meals' }, hidden: ['gudlax', 'sleep', 'c_tea123'], custom: [{ id: 'c_tea123', name: 'Tea', keywords: ['tea'] }] };
    const out = planHidden(p, ['water', 'food', 'sleep', 'notes']);
    expect(out.hidden).toEqual(['fibre', 'gudlax', 'stool', 'medicines', 'symptoms', 'weight', 'c_tea123']);
    expect(out.names).toEqual({ food: 'Meals' });
    expect(out.custom).toBe(p.custom);
    expect(planHidden(empty, []).hidden).not.toContain('gudlax');
    expect(planHidden(empty, []).hidden).not.toContain('water');
  });
});
