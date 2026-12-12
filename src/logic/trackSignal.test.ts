import { answerCount, planSignals, signalTips, signalWords } from './trackSignal';
import { weekStrip } from './weekStrip';

const AT = new Date(2026, 11, 12, 10, 0);

describe('track signal', () => {
  it('counts answers and the note', () => {
    expect(answerCount({})).toBe(0);
    expect(answerCount({ thirst: 0, note: ' ate late ' })).toBe(2);
  });
  it('sends water signals to the plan', () => {
    const s = planSignals({ urine: 5, weak: 2, headache: 2, stress: 2 }, AT);
    expect(s.map((x) => [x.kind, x.level])).toEqual([
      ['urine', 3],
      ['headache', 1],
      ['tired', 1],
    ]);
  });
  it('lists words for the entry, skipping "no"', () => {
    expect(signalWords({ urine: 2, thirst: 0, sweet: 1, mood: 3 })).toEqual([
      { row: 'urine', level: 2 },
      { row: 'sweet', level: 1 },
      { row: 'mood', level: 3 },
    ]);
  });
  it('gives tips in order, with a doctor note for brown urine', () => {
    expect(signalTips({ urine: 7, headache: 2 }).map((t) => t.code)).toEqual(['urineBrown', 'headacheStrong']);
    expect(signalTips({ lips: 1 }).map((t) => t.code)).toEqual(['drinkNow']);
    expect(signalTips({ salty: 1, sweat: 2 }).map((t) => t.code)).toEqual(['sweat']);
    expect(signalTips({}).map((t) => t.code)).toEqual(['allFine']);
  });
});

describe('week strip', () => {
  it('fills rings toward the goal, Monday first', () => {
    const s = weekStrip('2026-12-12', { '2026-12-07': 2000, '2026-12-12': 500 }, 2000);
    expect(s).toHaveLength(7);
    expect(s[0]).toMatchObject({ key: '2026-12-07', weekday: 1, pct: 1, met: true });
    expect(s[5]).toMatchObject({ today: true, pct: 0.25 });
    expect(s[6].future).toBe(true);
  });
});
