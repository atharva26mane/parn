// Ports tests/history-tests.js (scoring 1-7, weekly includeToday rule, 30-day limit, search, calendar, doneLog)
// plus edge cases. UI-only checks (tap targets, themes, sheets, Undo bar, AI refusals) are deferred to Phase 4.
import type { AllData, Entry } from '../storage/types';
import {
  bestWorst,
  bwRowText,
  canEdit,
  dayOfMs,
  dayPanel,
  doneCount,
  earliestMonth,
  extractWaterMl,
  hitWhen,
  monthGrid,
  rangeKeys,
  scoreDay,
  search,
  searchActive,
  searchCountText,
  stepMonth,
  swipeNav,
  syncDoneLog,
  toggleSelected,
  weekKeys,
  type HistoryCtx,
} from '../history';

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi, 0);
const pad = (n: number) => String(n).padStart(2, '0');
let seq = 0;
const ent = (cat: string, text: string, time: string): Entry => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: 1700000000000 + seq,
});
const water = (ml: number, time = '09:00') => ent('water', 'water ' + ml + 'ml', time);
const day = (ml: number, n: number): Entry[] => {
  const a = ml ? [water(ml)] : [];
  while (a.length < n) a.push(ent('notes', 'note ' + a.length, pad(10 + (a.length % 10)) + ':00'));
  return a;
};
const todo = (id: string, done: boolean, doneAt: number | null) => ({
  id,
  text: id,
  when: 'today',
  due: '2026-03-01',
  time: '',
  done,
  doneAt,
  created: 1,
});

describe('scoring (history-tests 1)', () => {
  const now = at(2026, 3, 10, 10, 0);
  const D: AllData = {
    '2026-03-02': day(2600, 8),
    '2026-03-03': day(1250, 3),
    '2026-03-04': day(2000, 15),
    '2026-02-25': day(2500, 40),
    '2026-03-05': day(1500, 4),
    '2026-03-06': day(2500, 5),
    '2026-03-07': day(2500, 5),
    '2026-03-08': [],
    '2026-03-10': day(3000, 3),
  };
  const ctx: HistoryCtx = {
    data: D,
    target: 2500,
    todos: [
      todo('a1', true, at(2026, 3, 2, 12).getTime()),
      todo('c1', true, at(2026, 3, 4, 9).getTime()),
      todo('c2', true, at(2026, 3, 4, 10).getTime()),
      todo('c3', true, at(2026, 3, 4, 11).getTime()),
      todo('c4', true, at(2026, 3, 4, 12).getTime()),
      todo('n1', true, at(2026, 3, 6, 2, 30).getTime()),
      todo('u1', false, null),
    ],
    doneLog: { '2026-03-03': [], '2026-03-01': ['pruned1', 'pruned2'] },
  };
  it('score 1: A 2600 ml, 8 logs, 1 to-do = 71; B 1250 ml, 3 logs = 26', () => {
    expect(scoreDay('2026-03-02', ctx).score).toBe(71);
    expect(scoreDay('2026-03-03', ctx).score).toBe(26);
    const t1 = bestWorst(['2026-03-02', '2026-03-03'], ctx, now);
    expect(t1.best?.k).toBe('2026-03-02');
    expect(t1.worst?.k).toBe('2026-03-03');
  });
  it('score 2: C 2000 ml, 15 logs, 4 to-dos = 82; best C, worst A', () => {
    expect(scoreDay('2026-03-04', ctx).score).toBe(82);
    const t2 = bestWorst(['2026-03-02', '2026-03-04'], ctx, now);
    expect(t2.best?.k).toBe('2026-03-04');
    expect(t2.worst?.k).toBe('2026-03-02');
  });
  it('score 3: 40 logs, goal met, no to-dos = 80 (logs capped)', () => {
    expect(scoreDay('2026-02-25', ctx).score).toBe(80);
  });
  it('best/worst 4: tie 60/60, best is the later day, worst the earlier', () => {
    expect(scoreDay('2026-03-06', ctx).score).toBe(60);
    expect(scoreDay('2026-03-07', ctx).score).toBe(60);
    const t4 = bestWorst(['2026-03-06', '2026-03-07'], ctx, now);
    expect(t4.best?.k).toBe('2026-03-07');
    expect(t4.worst?.k).toBe('2026-03-06');
  });
  it('best/worst 5: today and an empty day are ignored -> not enough', () => {
    const t5 = bestWorst(['2026-03-08', '2026-03-10'], ctx, now);
    expect(t5.enough).toBe(false);
    expect(t5.best).toBeNull();
  });
  it('score 6: a to-do done at 02:30 on 6 Mar counts for 5 Mar', () => {
    expect(doneCount('2026-03-05', ctx.todos, ctx.doneLog)).toBe(1);
  });
  it('score 7: pruned to-dos kept in the log still count', () => {
    expect(scoreDay('2026-03-01', ctx).todos).toBe(2);
  });
  it('last week range gives a best and a worst', () => {
    const w = bestWorst(rangeKeys('lastweek', now), ctx, now);
    expect(w.enough).toBe(true);
    expect(w.best?.k).not.toBe(w.worst?.k);
  });
  it('row text', () => {
    expect(bwRowText(scoreDay('2026-03-02', ctx))).toEqual({
      day: 'Monday 2 Mar',
      sub: '2600 ml (goal met) · 8 logs · 1 to-do done',
    });
  });
  it('water below goal scores floor(40 * ml / goal)', () => {
    expect(scoreDay('2026-03-05', ctx).score).toBe(Math.floor((40 * 1500) / 2500) + 8 + 5); // 4 logs + the 02:30 to-do
  });
});

describe('weekly summary rule (history-tests 1b)', () => {
  const now = at(2026, 3, 15, 19, 0);
  const D: AllData = {
    '2026-03-09': day(1500, 3),
    '2026-03-10': day(1250, 3),
    '2026-03-14': day(1000, 2),
    '2026-03-15': day(2900, 12),
  };
  const ctx: HistoryCtx = { data: D, target: 2500 };
  it('week keys run Monday to Sunday', () => {
    const k = weekKeys(0, now);
    expect(k[0]).toBe('2026-03-09');
    expect(k[6]).toBe('2026-03-15');
  });
  it('today only counts with includeToday', () => {
    const k = weekKeys(0, now);
    const normal = bestWorst(k, ctx, now);
    expect(normal.days.every((d) => d.k !== '2026-03-15')).toBe(true);
    const sum = bestWorst(k, ctx, now, { includeToday: true });
    expect(sum.best?.k).toBe('2026-03-15');
  });
  it('Monday 03:30 still belongs to last week', () => {
    expect(weekKeys(0, at(2026, 3, 16, 3, 30))[0]).toBe('2026-03-09');
    expect(weekKeys(0, at(2026, 3, 16, 4, 0))[0]).toBe('2026-03-16');
  });
  it('month ranges', () => {
    expect(rangeKeys('month', now)).toHaveLength(31);
    expect(rangeKeys('lastmonth', now)[0]).toBe('2026-02-01');
    expect(rangeKeys('lastmonth', now)).toHaveLength(28);
    expect(rangeKeys('junk', now)[0]).toBe('2026-02-01');
  });
});

describe('30-day edit limit in 4 AM days (history-tests 2)', () => {
  it.each([
    ['10 Mar 10:00', at(2026, 3, 10, 10, 0), '2026-02-08', '2026-02-07'],
    ['10 Mar 03:30', at(2026, 3, 10, 3, 30), '2026-02-07', '2026-02-06'],
    ['10 Mar 04:00', at(2026, 3, 10, 4, 0), '2026-02-08', '2026-02-07'],
  ])('%s', (_l, now, ok, no) => {
    expect(canEdit(ok, now)).toBe(true);
    expect(canEdit(no, now)).toBe(false);
    expect(canEdit('2999-01-01', now)).toBe(false);
  });
  it('junk keys are not editable', () => {
    expect(canEdit('2026-3-1', at(2026, 3, 10))).toBe(false);
    expect(canEdit(null, at(2026, 3, 10))).toBe(false);
  });
});

describe('search, calendar, day panel (history-tests 3)', () => {
  const now = at(2026, 3, 10, 10, 0);
  const mk = (): AllData => ({
    '2026-03-09': [water(3000, '08:00'), ent('food', 'idli 3 sambar', '08:30'), ent('c1', 'yoga 20 min', '07:00')],
    '2026-03-08': [water(2500, '09:00')],
    '2026-03-07': [water(2500, '09:00'), ent('notes', 'old note', '10:00')],
    '2026-03-05': [ent('symptoms', 'headache after lunch', '14:00'), ent('water', 'water 200ml', '15:00')],
    '2026-02-20': [ent('food', 'dosa', '08:00')],
    '2026-02-08': [ent('food', 'edge dosa', '08:15')],
    '2026-02-07': [ent('food', 'old idli', '08:00')],
  });
  it('search "idli" finds both days, newest first', () => {
    const r = search(mk(), 'idli');
    expect(r.map((x) => x.e.text)).toEqual(['idli 3 sambar', 'old idli']);
    expect(hitWhen(r[0].k)).toBe('Mon 9 Mar 2026');
  });
  it('search by category', () => {
    expect(search(mk(), '', 'c1').map((x) => x.e.text)).toEqual(['yoga 20 min']);
  });
  it('search by dates (swapped is the same)', () => {
    const a = search(mk(), '', '', '2026-03-01', '2026-03-07');
    expect(a).toHaveLength(4);
    expect(search(mk(), '', '', '2026-03-07', '2026-03-01')).toHaveLength(4);
  });
  it('all words must match, any case; same day newest time first', () => {
    expect(search(mk(), 'SAMBAR idli')).toHaveLength(1);
    expect(search(mk(), 'sambar dosa')).toHaveLength(0);
    expect(search(mk(), '', '', '2026-03-09', '2026-03-09').map((x) => x.e.time)).toEqual(['08:30', '08:00', '07:00']);
  });
  it('count text', () => {
    expect(searchCountText(0)).toBe('Nothing found.');
    expect(searchCountText(1)).toBe('1 result');
    expect(searchCountText(5)).toBe('5 results');
    expect(searchCountText(201)).toBe('Showing the newest 200 of 201');
    expect(searchActive('  ')).toBe(false);
    expect(searchActive('', 'food')).toBe(true);
  });
  it('calendar: current month, goal days, today, next disabled', () => {
    const g = monthGrid({ y: 2026, m: 2 }, { data: mk(), target: 2500, categoryIds: ['water', 'food', 'c1'] }, now);
    expect(g.title).toBe('March 2026');
    expect(g.cells.filter((c) => c.met).map((c) => c.k)).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(g.cells.find((c) => c.today)?.k).toBe('2026-03-10');
    expect(g.canNext).toBe(false);
    expect(g.canPrev).toBe(true);
    expect(g.lead).toBe(6);
    expect(g.cells[8].dots).toEqual(['water', 'food', 'c1']);
    expect(g.cells[8].label).toMatch(/3 entrys, water goal met$/);
  });
  it('calendar: month buttons and swipe', () => {
    expect(stepMonth({ y: 2026, m: 2 }, -1)).toEqual({ y: 2026, m: 1 });
    expect(stepMonth({ y: 2026, m: 0 }, -1)).toEqual({ y: 2025, m: 11 });
    expect(swipeNav(80, 5)).toBe(-1);
    expect(swipeNav(-80, 5)).toBe(1);
    expect(swipeNav(40, 0)).toBe(0);
    expect(swipeNav(80, 60)).toBe(0);
    expect(earliestMonth(mk(), now)).toBe(2026 * 12 + 1);
    expect(toggleSelected('2026-03-09', '2026-03-09')).toBeNull();
    expect(toggleSelected(null, '2026-03-09')).toBe('2026-03-09');
  });
  it('day panel: entries, total, open or view only', () => {
    const p = dayPanel('2026-03-09', mk(), now);
    expect(p.sub).toBe('3000 ml · 3 entries');
    expect(p.entries.map((e) => e.time)).toEqual(['07:00', '08:00', '08:30']);
    expect(p.button).toBe('Open day');
    const old = dayPanel('2026-02-07', mk(), now);
    expect(old.button).toBe('View day');
    expect(old.viewOnly).toMatch(/view only/i);
    expect(dayPanel('2026-03-01', mk(), now).empty).toBe('Nothing was logged on this day.');
  });
});

describe('done-to-do log (history-tests 4)', () => {
  const now = at(2026, 3, 10, 10, 0);
  const todos = [
    todo('t1', true, at(2026, 3, 9, 12).getTime()),
    todo('t2', true, at(2026, 3, 10, 9).getTime()),
    todo('t3', false, null),
  ];
  it('fills from done to-dos and keeps ids no longer in the list', () => {
    const r = syncDoneLog(todos, { '2026-03-01': ['gone1'] }, now);
    expect(r.changed).toBe(true);
    expect(r.next).toEqual({ '2026-03-01': ['gone1'], '2026-03-09': ['t1'], '2026-03-10': ['t2'] });
  });
  it('no change -> changed false (a redraw never saves)', () => {
    const r1 = syncDoneLog(todos, { '2026-03-01': ['gone1'] }, now);
    expect(syncDoneLog(todos, r1.next, now).changed).toBe(false);
  });
  it('un-ticking removes it from the log', () => {
    const r1 = syncDoneLog(todos, {}, now);
    const un = todos.map((t) => (t.id === 't2' ? { ...t, done: false, doneAt: null } : t));
    const r2 = syncDoneLog(un, r1.next, now);
    expect(r2.changed).toBe(true);
    expect(r2.next['2026-03-10']).toBeUndefined();
  });
  it('days older than 400 days are dropped; junk ignored', () => {
    const r = syncDoneLog([], { '2024-01-01': ['x'], bad: ['y'], '2026-03-01': [1, 'z'] }, now);
    expect(r.next).toEqual({ '2026-03-01': ['z'] });
  });
  it('dayOfMs uses the 4 AM day', () => {
    expect(dayOfMs(at(2026, 3, 6, 3, 59).getTime())).toBe('2026-03-05');
    expect(dayOfMs(at(2026, 3, 6, 4, 0).getTime())).toBe('2026-03-06');
  });
});

describe('local water helper', () => {
  it('reads ml, litres, bare numbers and glasses', () => {
    expect(extractWaterMl('water 2600ml')).toBe(2600);
    expect(extractWaterMl('1.5 l')).toBe(1500);
    expect(extractWaterMl('drank 300 at 10:30')).toBe(300);
    expect(extractWaterMl('2 glasses')).toBe(400);
    expect(extractWaterMl('a glass')).toBe(200);
    expect(extractWaterMl('')).toBe(0);
  });
});
