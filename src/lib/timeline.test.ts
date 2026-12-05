import { buildTimeline } from './timeline';

const at = (h: number, m = 0) => new Date(2026, 10, 10, h, m);
const log = (id: string, h: number, ml: number) => ({ id, amount_ml: ml, logged_at: at(h).toISOString() });

describe('buildTimeline', () => {
  it('lists what you drank first, then the next sip, then later sips', () => {
    const rows = buildTimeline(
      [log('b', 10, 200), log('a', 8, 250)],
      { state: 'active', nextSip: { at: at(12), ml: 200 }, slots: [{ at: at(12), ml: 200 }, { at: at(14), ml: 300 }] },
    );
    expect(rows.map((r) => [r.status, r.ml])).toEqual([['done', 250], ['done', 200], ['next', 200], ['upcoming', 300]]);
  });
  it('shows no planned sips when the goal is done or the plan is closed', () => {
    const rows = buildTimeline([log('a', 8, 250)], { state: 'goalReached', nextSip: null, slots: [] });
    expect(rows).toHaveLength(1);
    expect(buildTimeline([], { state: 'afterCutoff', nextSip: { at: at(23), ml: 100 }, slots: [] })).toEqual([]);
  });
});
