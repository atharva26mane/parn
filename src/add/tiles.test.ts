import { createTestDb } from '../db/testDb';
import { isDefaultPlus, loadPlusLayout, movePlusTile, PLUS_TILES, plusLayout, plusSplit, savePlusLayout, showPlusTile } from './tiles';

describe('+ sheet tiles', () => {
  it('starts with Daily Log Next six and the rest under More', () => {
    const l = plusLayout(null);
    expect(plusSplit(l)).toEqual({ grid: ['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine'], more: ['meds', 'habits', 'weight', 'plans'] });
    expect(isDefaultPlus(l)).toBe(true);
  });

  it('cleans a saved layout: unknown and repeated tiles out, missing ones added at the end', () => {
    const l = plusLayout({ order: ['weight', 'nope', 'weight', 'water'], shown: ['weight', 'x'] });
    expect(l.order.slice(0, 2)).toEqual(['weight', 'water']);
    expect(l.order).toHaveLength(PLUS_TILES.length);
    expect(l.shown).toEqual(['weight']);
    expect(plusLayout('junk')).toEqual(plusLayout(null));
  });

  it('moves and shows tiles, keeping the shown ones in order', () => {
    let l = plusLayout(null);
    l = movePlusTile(l, 'entry', -1);
    expect(l.order.slice(0, 2)).toEqual(['entry', 'water']);
    expect(movePlusTile(l, 'entry', -1)).toBe(l);
    l = showPlusTile(l, 'plans', true);
    expect(plusSplit(l).grid).toContain('plans');
    l = showPlusTile(l, 'water', false);
    expect(plusSplit(l).more[0]).toBe('water');
    expect(isDefaultPlus(l)).toBe(false);
  });

  it('keeps the layout per user', async () => {
    const db = await createTestDb();
    const l = showPlusTile(plusLayout(null), 'weight', true);
    await savePlusLayout(db, 'u', l);
    expect(await loadPlusLayout(db, 'u')).toEqual(l);
    expect(await loadPlusLayout(db, 'v')).toEqual(plusLayout(null));
  });
});
