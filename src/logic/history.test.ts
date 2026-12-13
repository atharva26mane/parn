import {
  bestWorst, canEdit, computeBadges, doneCount, mergeBadges, rangeKeys, scoreDay, searchEntries, syncDoneLog,
  waterStreak, weekKeys, weeklyDue, weeklySummary, type DayStats, type SearchEntry,
} from './history';

const TODAY = '2026-12-12'; // a Saturday
const day = (key: string, ml: number, entries = 1, todosDone = 0): DayStats => ({ key, ml, entries, todosDone });

describe('canEdit', () => {
  it('allows today and 30 days back only', () => {
    expect(canEdit(TODAY, TODAY)).toBe(true);
    expect(canEdit('2026-11-12', TODAY)).toBe(true);
    expect(canEdit('2026-11-11', TODAY)).toBe(false);
    expect(canEdit('2026-12-13', TODAY)).toBe(false);
    expect(canEdit('nope', TODAY)).toBe(false);
  });
});

describe('scoreDay and bestWorst', () => {
  it('scores water, logs and to-dos with caps', () => {
    expect(scoreDay(day('a', 2000, 3, 1), 2000).score).toBe(50 + 6 + 5);
    expect(scoreDay(day('a', 1000, 20, 9), 2000).score).toBe(20 + 30 + 20);
  });
  it('needs two days and leaves today out', () => {
    expect(bestWorst([day('2026-12-10', 500), day(TODAY, 3000)], 2000, TODAY).enough).toBe(false);
    const r = bestWorst([day('2026-12-09', 500), day('2026-12-10', 2500), day('2026-12-11', 0, 0)], 2000, TODAY);
    expect(r.best?.key).toBe('2026-12-10');
    expect(r.worst?.key).toBe('2026-12-09');
  });
  it('breaks ties: best goes to the later day, worst to the earlier', () => {
    const r = bestWorst([day('2026-12-09', 500), day('2026-12-10', 500)], 2000, TODAY);
    expect(r.best?.key).toBe('2026-12-10');
    expect(r.worst?.key).toBe('2026-12-09');
  });
});

describe('ranges', () => {
  it('runs weeks Monday to Sunday', () => {
    expect(weekKeys(TODAY)[0]).toBe('2026-12-07');
    expect(weekKeys(TODAY)[6]).toBe('2026-12-13');
    expect(weekKeys('2026-12-13', -1)[0]).toBe('2026-11-30');
  });
  it('gives months', () => {
    expect(rangeKeys('month', TODAY)).toHaveLength(31);
    expect(rangeKeys('lastmonth', TODAY)[29]).toBe('2026-11-30');
  });
});

describe('searchEntries', () => {
  const e = (id: string, text: string, time: string | null, cat = 'food', createdAt = 0): SearchEntry => ({ id, text, time, cat, createdAt });
  const data = {
    '2026-12-10': [e('a', 'Dal rice', '13:00'), e('b', 'Water 300ml', '14:00', 'water')],
    '2026-12-11': [e('c', 'Rice and curd', '01:00'), e('d', 'Rice bowl', '22:00')],
  };
  it('matches every word, newest first, late night after evening', () => {
    expect(searchEntries(data, { q: 'rice' }).map((h) => h.entry.id)).toEqual(['c', 'd', 'a']);
    expect(searchEntries(data, { q: 'rice curd' }).map((h) => h.entry.id)).toEqual(['c']);
  });
  it('filters by category and swaps a reversed range', () => {
    expect(searchEntries(data, { cat: 'water' }).map((h) => h.entry.id)).toEqual(['b']);
    expect(searchEntries(data, { from: '2026-12-10', to: '2026-12-01' }).map((h) => h.key)).toEqual(['2026-12-10', '2026-12-10']);
  });
});

describe('streak and badges', () => {
  it('counts the streak, with an unfinished today not breaking it', () => {
    const totals = { '2026-12-10': 2000, '2026-12-11': 2100, [TODAY]: 100 };
    expect(waterStreak(totals, 2000, '2026-12-01', TODAY)).toEqual({ current: 2, best: 2 });
  });
  it('earns first, 7-day streak and comeback', () => {
    const days = [
      ...Array.from({ length: 7 }, (_, i) => day(`2026-11-0${i + 1}`, 2000)),
      day('2026-11-12', 100),
      day('2026-11-20', 100),
    ];
    const b = computeBadges(days, 2000);
    expect(b).toEqual([
      { id: 'first', at: '2026-11-01', count: 1 },
      { id: 'streak7', at: '2026-11-07', count: 1 },
      { id: 'comeback', at: '2026-11-12', count: 2 },
    ]);
  });
  it('merges keeping the earliest day', () => {
    const m = mergeBadges([{ id: 'first', at: '2026-11-05', count: 1 }], [{ id: 'first', at: '2026-11-01', count: 1 }]);
    expect(m).toEqual([{ id: 'first', at: '2026-11-01', count: 1 }]);
  });
});

describe('weekly summary', () => {
  it('averages only days since the first log', () => {
    const s = weeklySummary([day('2026-12-11', 2000, 2, 1), day(TODAY, 1000)], 2000, TODAY, '2026-12-11', []);
    expect(s.averageMl).toBe(1500);
    expect(s.goalDays).toBe(1);
    expect(s.loggedDays).toBe(2);
    expect(s.todosDone).toBe(1);
    expect(s.best?.key).toBe('2026-12-11');
  });
  it('sums up last week when asked', () => {
    const s = weeklySummary([day('2026-12-01', 2000, 3), day('2026-12-03', 1000, 1), day(TODAY, 2000)], 2000, TODAY, '2026-11-01', [], -1);
    expect(s.keys[0]).toBe('2026-11-30');
    expect(s.keys[6]).toBe('2026-12-06');
    expect(s.averageMl).toBe(429);
    expect(s.goalDays).toBe(1);
    expect(s.loggedDays).toBe(2);
    expect(s.best?.key).toBe('2026-12-01');
  });
  it('shows from Sunday 6 PM until the 4 AM day change', () => {
    const sun = '2026-12-13';
    expect(weeklyDue(new Date(2026, 11, 13, 17, 59), sun, null)).toBe(false);
    expect(weeklyDue(new Date(2026, 11, 13, 18, 0), sun, null)).toBe(true);
    expect(weeklyDue(new Date(2026, 11, 14, 3, 0), sun, null)).toBe(true);
    expect(weeklyDue(new Date(2026, 11, 13, 19, 0), sun, sun)).toBe(false);
    expect(weeklyDue(new Date(2026, 11, 12, 19, 0), TODAY, null)).toBe(false);
  });
});

describe('done log', () => {
  const dayOf = (ms: number) => (ms === 1 ? '2026-12-10' : '2026-12-11');
  it('keeps pruned to-dos and drops un-ticked ones', () => {
    const log = { '2026-12-10': ['gone', 'unticked'] };
    const todos = [{ id: 'unticked', done: false }, { id: 'new', done: true, doneAt: 2 }];
    const next = syncDoneLog(log, todos, dayOf, TODAY);
    expect(next).toEqual({ '2026-12-10': ['gone'], '2026-12-11': ['new'] });
    expect(doneCount(next, todos, dayOf, '2026-12-11')).toBe(1);
    expect(doneCount(next, todos, dayOf, '2026-12-10')).toBe(1);
  });
});
