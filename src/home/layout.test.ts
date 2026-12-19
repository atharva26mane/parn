import { createTestDb } from '../db/testDb';
import { HOME_CARDS, homeLayout, isDefaultLayout, loadHomeLayout, moveCard, saveHomeLayout, showCard, shownCards, todayStrip } from './layout';

describe('Customise Home', () => {
  it('starts with every card in the default order', () => {
    const l = homeLayout(null);
    expect(l.order).toEqual([...HOME_CARDS]);
    expect(isDefaultLayout(l)).toBe(true);
  });

  it('cleans a saved layout and puts a missing card back at its default place', () => {
    const l = homeLayout({ order: ['next', 'today', 'x', 'today'], hidden: ['week', 'nope'] });
    expect(l.order[0]).toBe('next');
    expect(l.order[l.order.indexOf('today') + 1]).toBe('week');
    expect(l.order).toHaveLength(HOME_CARDS.length);
    expect(l.hidden).toEqual(['week']);
    expect(shownCards(l)).not.toContain('week');
    expect(homeLayout('junk')).toEqual(homeLayout(null));
  });

  it('moves, hides and shows cards, kept per user', async () => {
    let l = moveCard(homeLayout(null), 'next', -1);
    expect(l.order.slice(2, 4)).toEqual(['next', 'sleep']);
    expect(moveCard(l, 'today', -1)).toBe(l);
    l = showCard(l, 'habits', false);
    expect(shownCards(l)).not.toContain('habits');
    l = showCard(l, 'habits', true);
    expect(l.hidden).toEqual([]);
    const db = await createTestDb();
    await saveHomeLayout(db, 'u', l);
    expect(await loadHomeLayout(db, 'u')).toEqual(l);
    expect(await loadHomeLayout(db, 'v')).toEqual(homeLayout(null));
  });
});

describe('Today strip', () => {
  it('shows water as a share of the goal, to-dos done and last night', () => {
    expect(todayStrip({ waterMl: 1875, goalMl: 2500, todos: [{ done: 1 }, { done: 0 }, { done: true }], sleepHours: 7.25 })).toEqual({ pct: 75, barPct: 0.75, done: 2, total: 3, sleep: 7.25 });
    expect(todayStrip({ waterMl: 3000, goalMl: 2500, todos: [], sleepHours: null })).toEqual({ pct: 120, barPct: 1, done: 0, total: 0, sleep: null });
  });
});
