// Insights and trends (FEATURES 18). No old test file covers these directly (signal-tests only checks that body
// signals leave streaks/insights alone); these are new cases from the old code.
// Deferred to Phase 4: the sheet, bar taps opening a day, the SVG drawing, clipboard.
import type { AllData, Entry } from '../storage/types';
import {
  computeStreaks,
  fmtSleep,
  heatMap,
  insightBars,
  insightStats,
  parseWeight,
  sleepHours,
  sleepView,
  stoolView,
  timesIn,
  weekCopyText,
  weekNote,
  weekStats,
  weightView,
} from '../insights';

const NOW = new Date(2026, 2, 10, 10, 0); // Tue 10 Mar 2026
let seq = 0;
const ent = (cat: string, text: string, time = '09:00'): Entry => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: seq,
});
const w = (ml: number) => ent('water', 'water ' + ml + 'ml');
const k = (d: number) => '2026-03-' + String(d).padStart(2, '0');
const c = (data: AllData) => ({ data, target: 2500 });

describe('streaks and stats', () => {
  it('today in progress does not break the streak; best run', () => {
    const data: AllData = {
      [k(1)]: [w(2600)],
      [k(2)]: [w(2600)],
      [k(3)]: [w(2600)],
      [k(4)]: [w(2600)],
      [k(7)]: [w(2500)],
      [k(8)]: [w(2500)],
      [k(9)]: [w(3000)],
      [k(10)]: [w(500)],
    };
    expect(computeStreaks(c(data), NOW)).toEqual({ cur: 3, best: 4 });
    data[k(10)] = [w(2500)];
    expect(computeStreaks(c(data), NOW)).toEqual({ cur: 4, best: 4 });
    expect(computeStreaks(c({}), NOW)).toEqual({ cur: 0, best: 0 });
  });
  it('7-day stats: average over logged days', () => {
    const data: AllData = { [k(9)]: [w(2000)], [k(8)]: [ent('food', 'poha')], [k(1)]: [w(9000)] };
    expect(insightStats(c(data), NOW)).toEqual({ cur: 0, best: 1, avg: 1000, logged: 2 });
  });
  it('bars scale to goal + 15% or the biggest day + 5%', () => {
    const b = insightBars(c({ [k(10)]: [w(2875)] }), NOW);
    expect(b.bars).toHaveLength(7);
    expect(b.bars[6]).toMatchObject({
      k: k(10),
      ml: 2875,
      h: Math.round((2875 / (2875 * 1.05)) * 112),
      met: true,
      today: true,
      day: 'Tue',
      label: 'Tue 2875 ml',
    });
    expect(b.goalBottom).toBe(24 + Math.round((2500 / (2875 * 1.05)) * 112));
    expect(insightBars(c({}), NOW).bars[0].h).toBe(0);
    expect(b.note).toBe('Dashed line is your goal (2500 ml). Tap a bar to open that day.');
    const big = insightBars(c({ [k(9)]: [w(5000)] }), NOW);
    expect(big.bars[5].h).toBe(Math.round((5000 / 5250) * 112));
  });
  it('heat map: 5 weeks Monday first, future days empty, levels', () => {
    const h = heatMap(c({ [k(9)]: [w(2600)], [k(8)]: [w(100)], [k(7)]: [ent('notes', 'x')] }), NOW);
    expect(h).toHaveLength(35);
    expect(h[0].k).toBe('2026-02-09'); // 4 weeks + this week's Monday
    expect(h.filter((x) => x.k === null)).toHaveLength(5);
    const lv = (d: string) => h.find((x) => x.k === d)?.lvl;
    expect([lv(k(9)), lv(k(8)), lv(k(7)), lv(k(6))]).toEqual([3, 2, 1, 0]);
    expect(h.find((x) => x.now)?.k).toBe(k(10));
    expect(h.find((x) => x.k === k(9))?.label).toBe('9 Mar 2026, 2600 ml');
  });
  it('week note and copy', () => {
    const data: AllData = { [k(9)]: [w(2600)], [k(8)]: [w(1000), ent('food', 'x')], [k(5)]: [ent('food', 'y')] };
    const st = weekStats(c(data), NOW);
    expect(weekNote(st)).toBe('3 of 7 days logged. Goal met on 1 day. Average 1800 ml on days with water.');
    expect(weekNote(weekStats(c({}), NOW))).toBe('Nothing logged in the last 7 days yet.');
    const txt = weekCopyText(st, 2500, c(data), (d) => '[' + d + ']');
    expect(txt?.split('\n')[1]).toBe(
      'Days logged: 3/7. Water goal 2500 ml met on 1 day(s). Average water on days with water: 1800 ml.',
    );
    expect(txt?.endsWith('\n\n[2026-03-05]\n\n[2026-03-08]\n\n[2026-03-09]')).toBe(true);
    expect(weekCopyText(weekStats(c({}), NOW), 2500, c({}), String)).toBeNull();
  });
});

describe('trends', () => {
  it('weight parse', () => {
    expect(parseWeight('weight 62.5 kg')).toBe(62.5);
    expect(parseWeight('weighed 71')).toBe(71);
    expect(parseWeight('10 kg')).toBeNaN();
    expect(parseWeight('nothing')).toBeNaN();
  });
  it('times in a text', () => {
    expect(timesIn('slept 11pm woke 6:30').map((t) => t.min)).toEqual([1380, 390]);
    expect(timesIn('12am 12pm 7 times')).toEqual([
      { at: 0, min: 0 },
      { at: 5, min: 720 },
    ]);
  });
  it('sleep hours', () => {
    const data: AllData = {
      [k(9)]: [ent('sleep', 'slept 11pm woke 6:30', '07:00')],
      [k(8)]: [ent('sleep', 'bed at 1am', '01:00'), ent('sleep', 'woke up at 4:00', '04:10')],
      [k(7)]: [ent('sleep', 'nap 2pm to 3pm', '15:00')],
    };
    expect(sleepHours(data, k(9))).toBe(7.5);
    expect(sleepHours(data, k(8))).toBe(3); // two entries: bed 1am, woke 4:00
    expect(sleepHours(data, k(7))).toBeNaN();
    expect(fmtSleep(7.5)).toBe('7h 30m');
  });
  it('weight view', () => {
    expect(weightView({}, NOW).empty).toBe('No weight yet. Log something like "weight 62.5 kg".');
    const v = weightView(
      {
        [k(1)]: [ent('weight', '63 kg')],
        [k(9)]: [ent('weight', '62 kg', '08:00'), ent('weight', '61.5 kg', '20:00')],
      },
      NOW,
    );
    expect(v.top).toBe('61.5 kg');
    expect(v.sub).toBe('-1.5 kg since 1 Mar 2026');
    expect(v.dots).toHaveLength(2);
    expect(v.line.startsWith('M')).toBe(true);
    expect(weightView({ [k(9)]: [ent('weight', '62 kg')] }, NOW).sub).toBe('first entry');
  });
  it('sleep and stool views', () => {
    expect(sleepView({}, NOW).empty).toBe('No sleep times yet. Log "slept 11pm" and "woke 6:30am".');
    const sv = sleepView({ [k(9)]: [ent('sleep', 'slept 11pm woke 6:30')] }, NOW);
    expect(sv.view?.top).toBe('7h 30m');
    expect(sv.view?.bars[12]).toMatchObject({ good: true, h: Math.max(3, (7.5 / 8.25) * 100) });
    expect(sv.view?.bars[0]).toEqual({ h: 2, good: false, title: '' });
    expect(sv.view?.days).toHaveLength(14);
    expect(stoolView({}, NOW).empty).toBe('No stool entries yet.');
    const st = stoolView({ [k(9)]: [ent('stool', 'a'), ent('stool', 'b')], [k(8)]: [ent('stool', 'c')] }, NOW);
    expect(st.view?.top).toBe('0.2/day'); // 3 entries over all 14 days
    expect(st.view?.bars.filter((b) => b.good)).toHaveLength(2);
  });
});
