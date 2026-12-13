// Ports tests/rewards-lock-tests.js step A (badges) and step B (weekly summary) as pure checks, plus edge cases.
// Deferred to Phase 4: mascot hop / reduced motion (A1, A7), Forest sheet layout (A5 row, A11), card visibility on
// screen, hide button, restart, History button, no-network and 390 px checks (B1-B6 UI parts), backup export (A9).
import type { AllData, Entry } from '../storage/types';
import {
  badgeList,
  cleanBadges,
  computeBadges,
  copyToast,
  hideKey,
  mergeBadges,
  readShadow,
  reconcileBadges,
  showWeekCard,
  weekData,
  weekText,
  weekView,
  wkVisible,
  type Badges,
} from '../rewards';
declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readFileSync } = require('fs') as { readFileSync: (p: string, enc: 'utf8') => string };

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi, 0);
const pad = (n: number) => String(n).padStart(2, '0');
const key = (m: number, d: number) => '2026-' + pad(m) + '-' + pad(d);
let seq = 0;
const ent = (cat: string, text: string, time: string): Entry => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: 1700000000000 + seq,
});
const water = (ml: number) => ent('water', 'water ' + ml + 'ml', '09:00');
const note = () => ent('notes', 'note', '10:00');
const goalDays = (from: number, to: number): AllData => {
  const d: AllData = {};
  for (let i = from; i <= to; i++) d[key(3, i)] = [water(2600)];
  return d;
};
const TODAY = key(3, 10);
const NOW = at(2026, 3, 10, 10, 0);
const T = 2500;
const rec = (settings: unknown, data: AllData, now = NOW, shadow: unknown = null) =>
  reconcileBadges(settings, shadow, data, now, T);

describe('badges (rewards-lock-tests A)', () => {
  it('A1 fresh start: nothing; first entry today earns First Log with a toast and a shadow copy', () => {
    const r0 = rec(undefined, {});
    expect(r0.save).toBe(false);
    expect(r0.merged).toEqual({});
    const r = rec(undefined, { [TODAY]: [note()] });
    expect(r.merged).toEqual({ first: { on: TODAY } });
    expect(r.save).toBe(true);
    expect(r.writeShadow).toBe(true);
    expect(r.toast).toBe('Badge earned: First Log');
  });
  it('A8 a second pass with the saved badges changes nothing (no saves on redraw)', () => {
    const d = { [TODAY]: [note()] };
    const r = rec(undefined, d);
    const r2 = rec(r.merged, d, NOW, r.merged);
    expect(r2.save).toBe(false);
    expect(r2.writeShadow).toBe(false);
    expect(r2.celebrate).toEqual([]);
  });
  it('A5 deleting all entries keeps the badges', () => {
    const r = rec({ first: { on: TODAY } }, {}, NOW, { first: { on: TODAY } });
    expect(r.merged).toEqual({ first: { on: TODAY } });
    expect(r.save).toBe(false);
    const list = badgeList(r.merged);
    expect(list.map((x) => x.sub)).toEqual(['Earned Tue 10 Mar', '7 goal days in a row', 'Log after 3 quiet days']);
    expect(list[0].label).toBe('First Log: Earned Tue 10 Mar');
  });
  it('A2 the 7th goal day today earns 7-Day Streak; the older First Log is saved quietly', () => {
    const six = goalDays(4, 9);
    expect(rec(undefined, six).merged.streak7).toBeUndefined();
    const prev = rec(undefined, six).merged;
    const r = rec(prev, { ...six, [TODAY]: [water(2600)] });
    expect(r.merged.streak7).toEqual({ on: TODAY });
    expect(r.merged.first).toEqual({ on: key(3, 4) });
    expect(r.celebrate).toEqual(['streak7']);
    // from nothing saved at all: first is old -> not celebrated
    expect(rec(undefined, { ...six, [TODAY]: [water(2600)] }).celebrate).toEqual(['streak7']);
  });
  it('A2b 8 earlier goal days: dated the 7th, quiet', () => {
    const r = rec(undefined, goalDays(1, 8));
    expect(r.merged.streak7).toEqual({ on: key(3, 7) });
    expect(r.toast).toBeNull();
  });
  it('A2c a short day breaks the run', () => {
    const brk = goalDays(1, 9);
    brk[key(3, 4)] = [water(500)];
    expect(rec(undefined, brk).merged.streak7).toBeUndefined();
  });
  it('A3 3 empty days then a log: Comeback on that day, quiet when old', () => {
    const r = rec(undefined, { [key(3, 1)]: [note()], [key(3, 5)]: [note()] });
    expect(r.merged.comeback).toEqual({ on: key(3, 5), n: 1 });
    expect(r.celebrate).toEqual([]);
  });
  it('A3b logging today after 4 empty days earns Comeback, celebrated', () => {
    const d = { [key(3, 5)]: [note()] };
    const r0 = rec(undefined, d);
    expect(r0.merged.comeback).toBeUndefined();
    const r = rec(r0.merged, { ...d, [TODAY]: [note()] });
    expect(r.merged.comeback).toEqual({ on: TODAY, n: 1 });
    expect(r.toast).toBe('Badge earned: Comeback');
  });
  it('A3c a second comeback keeps the first date, n = 2', () => {
    expect(
      rec(undefined, { [key(3, 1)]: [note()], [key(3, 5)]: [note()], [key(3, 9)]: [note()] }).merged.comeback,
    ).toEqual({ on: key(3, 5), n: 2 });
  });
  it('a later comeback today is celebrated only when n goes up', () => {
    const d = { [key(3, 1)]: [note()], [key(3, 5)]: [note()] };
    const prev = rec(undefined, d).merged;
    const r = rec(prev, { ...d, [TODAY]: [note()] });
    expect(r.merged.comeback).toEqual({ on: key(3, 5), n: 2 });
    expect(r.celebrate).toEqual(['comeback']);
    expect(badgeList(r.merged)[2].sub).toBe('Earned Thu 5 Mar, 2 times');
  });
  it('A4 only 2 empty days: no Comeback; a first log is never a Comeback', () => {
    expect(
      rec(undefined, { [key(3, 1)]: [note()], [key(3, 4)]: [note()], [key(3, 7)]: [note()] }).merged.comeback,
    ).toBeUndefined();
    expect(rec(undefined, { [TODAY]: [note()] }).merged.comeback).toBeUndefined();
  });
  it('A6 old data with no badges field is backfilled quietly', () => {
    const r = rec(undefined, { [key(3, 9)]: [note()], ...goalDays(1, 8) });
    expect(r.merged.first).toEqual({ on: key(3, 1) });
    expect(r.merged.streak7).toEqual({ on: key(3, 7) });
    expect(r.toast).toBeNull();
  });
  it('A9 a remote merge cannot remove or delay badges', () => {
    const data = goalDays(1, 8);
    const mine = rec(undefined, data).merged;
    expect(rec({}, data, NOW, mine).merged).toEqual(mine);
    expect(rec(undefined, data, NOW, mine).merged).toEqual(mine);
    const remote = { first: { on: '2026-02-20' }, comeback: { on: '2026-03-02', n: 3 } };
    const m2 = rec(remote, data, NOW, mine).merged;
    expect(m2.first).toEqual({ on: '2026-02-20' });
    expect(m2.streak7).toEqual({ on: key(3, 7) });
    expect(m2.comeback).toEqual({ on: '2026-03-02', n: 3 });
    expect(rec({ first: { on: '2026-03-08' } }, data, NOW, m2).merged.first).toEqual({ on: '2026-02-20' });
  });
  it('A9b the shadow copy alone restores a lost field (earliest wins)', () => {
    expect(
      rec(undefined, goalDays(1, 8), NOW, readShadow(JSON.stringify({ first: { on: '2026-02-01' } }))).merged.first,
    ).toEqual({ on: '2026-02-01' });
    expect(readShadow('not json')).toEqual({});
    expect(readShadow(null)).toEqual({});
  });
  it('A9c junk badges are ignored or repaired', () => {
    expect(cleanBadges({ first: { on: 'nope' }, streak7: 5, comeback: { on: '2026-03-01', n: -4 } })).toEqual({
      comeback: { on: '2026-03-01', n: 1 },
    });
    expect(cleanBadges(null)).toEqual({});
    expect(cleanBadges({ comeback: { on: '2026-03-01', n: '3.7' } })).toEqual({ comeback: { on: '2026-03-01', n: 3 } });
  });
  it('A10 at 02:30 the day is still the 10th: First Log dated the 10th and celebrated', () => {
    const r = rec(undefined, { [key(3, 10)]: [note()] }, at(2026, 3, 11, 2, 30));
    expect(r.merged.first).toEqual({ on: key(3, 10) });
    expect(r.celebrate).toEqual(['first']);
  });
  it('merge: earliest date wins, n only goes up, key order fixed', () => {
    const a: Badges = { comeback: { on: '2026-03-05', n: 4 }, first: { on: '2026-03-02' } };
    const b: Badges = { first: { on: '2026-03-01' }, comeback: { on: '2026-03-03', n: 1 } };
    expect(JSON.stringify(mergeBadges(a, b))).toBe(
      '{"first":{"on":"2026-03-01"},"comeback":{"on":"2026-03-03","n":4}}',
    );
  });
  it('compute walks at most 4000 days', () => {
    const r = computeBadges({ '2000-01-01': [note()] }, NOW, T);
    expect(r.b.first).toEqual({ on: '2000-01-01' });
  });
});

describe('weekly summary (rewards-lock-tests B)', () => {
  const FIXTURE = readFileSync(`${__dirname}/fixtures/weekly-summary.txt`, 'utf8').replace(/\n$/, '');
  const wk = (): AllData => ({
    [key(3, 2)]: [water(2600), note()],
    [key(3, 3)]: [water(1500), water(500)],
    [key(3, 4)]: [water(3000), note(), note()],
    [key(3, 6)]: [water(1000)],
    [key(3, 7)]: [water(2500), note()],
    [key(3, 8)]: [water(3000), note(), note(), note(), note()],
  });
  const todos = [
    { id: 't1', text: 'a', done: true, doneAt: at(2026, 3, 3, 12, 0).getTime() },
    { id: 't2', text: 'b', done: true, doneAt: at(2026, 3, 3, 13, 0).getTime() },
    { id: 't3', text: 'c', done: true, doneAt: at(2026, 3, 7, 12, 0).getTime() },
  ];
  const SUN18 = at(2026, 3, 8, 18, 0);
  const settingsBadges = { streak7: { on: key(3, 6) }, comeback: { on: '2026-02-20', n: 2 } };

  it.each([
    [at(2026, 3, 7, 17, 59), false, 'Saturday 17:59'],
    [at(2026, 3, 8, 3, 59), false, 'Sunday 03:59 (still Saturday)'],
    [at(2026, 3, 8, 4, 0), false, 'Sunday 04:00'],
    [at(2026, 3, 8, 17, 59), false, 'Sunday 17:59'],
    [at(2026, 3, 8, 18, 0), true, 'Sunday 18:00'],
    [at(2026, 3, 8, 23, 59), true, 'Sunday 23:59'],
    [at(2026, 3, 9, 0, 30), true, 'Monday 00:30'],
    [at(2026, 3, 9, 3, 59), true, 'Monday 03:59'],
    [at(2026, 3, 9, 4, 0), false, 'Monday 04:00 (rollover)'],
    [at(2026, 3, 11, 20, 0), false, 'Wednesday evening'],
  ])('B1 card visible at %s: %s', (d, want) => {
    expect(wkVisible(d)).toBe(want);
  });

  it('B2 copied text equals the fixture; tiles and badges match', () => {
    const badges = rec(settingsBadges, wk(), SUN18).merged;
    expect(badges.first).toEqual({ on: key(3, 2) });
    const d = weekData(0, { data: wk(), todos, target: T, badges }, SUN18);
    expect(weekText(d)).toBe(FIXTURE);
    const v = weekView(d);
    expect(v.tiles.map((x) => x.value)).toEqual(['2014', '4/7', '6/7', '3']);
    expect(v.badges).toBe('First Log (Mon 2 Mar), 7-Day Streak (Fri 6 Mar)');
    expect(v.range).toBe('Mon 2 Mar to Sun 8 Mar');
    expect(v.best).toBe('Sun 8 Mar, 3000 ml');
  });
  it('B3 the hide flag is per Monday and the card shows again next Sunday', () => {
    expect(hideKey(SUN18)).toBe('dl_wk_hide_2026-03-02');
    expect(hideKey(at(2026, 3, 9, 3, 59))).toBe('dl_wk_hide_2026-03-02');
    expect(hideKey(at(2026, 3, 15, 18, 0))).toBe('dl_wk_hide_2026-03-09');
    expect(showWeekCard(SUN18, true, false)).toBe(false);
    expect(showWeekCard(SUN18, false, true)).toBe(false);
    expect(showWeekCard(SUN18, false, false)).toBe(true);
  });
  it('B4 on Wed 11 Mar this week is empty; last week has the numbers', () => {
    const wed = at(2026, 3, 11, 10, 0);
    const c = { data: wk(), todos, target: T, badges: rec(settingsBadges, wk(), wed).merged };
    const mid = weekText(weekData(0, c, wed));
    expect(mid).toMatch(/^Parn weekly summary: Mon 9 Mar to Sun 15 Mar 2026/);
    expect(mid).toMatch(/Days with any log: 0 of 7/);
    expect(mid).toMatch(/Best day: not enough logged days yet/);
    const last = weekText(weekData(-1, c, wed));
    expect(last).toMatch(/^Parn weekly summary: Mon 2 Mar to Sun 8 Mar 2026/);
    expect(last).toMatch(/Days water goal met: 4 of 7/);
    expect(last).toMatch(/Best day: Sun 8 Mar/);
  });
  it('B5 an empty week still reads well', () => {
    const t = weekText(weekData(0, { data: {}, target: T }, SUN18));
    expect(t).toMatch(/Days with any log: 0 of 7/);
    expect(t).toMatch(/Badges earned this week: none/);
    expect(t).toMatch(/Water: average 0 ml a day over 1 day \(goal 2500 ml\)/);
  });
  it('OLD-BUG: the average divides by days since the first log, not 7', () => {
    const d = weekData(0, { data: { [key(3, 7)]: [water(1000)], [key(3, 8)]: [water(3000)] }, target: T }, SUN18);
    expect(d.days).toBe(2);
    expect(d.avg).toBe(2000);
  });
  it('copy toasts', () => {
    expect(copyToast(false)).toBe('Could not copy');
    expect(copyToast(true)).toBe('Summary copied');
    expect(copyToast(undefined)).toBe('Summary copied');
  });
});
