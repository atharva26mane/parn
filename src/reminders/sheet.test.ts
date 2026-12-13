import * as dln from '../dln/reminders/custom';
import { alertsSummary, DAY_BUTTONS, DAY_KEYS, daysText, firesOn, formatDays, nextFire, parseDays, pickedDates, pickedDays, pickedFrom, reminderOn, sortReminders } from './sheet';

// Daily Log Next's words for the parts this file returns as keys, to check both agree.
const DN3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function inWords(x: ReturnType<typeof daysText>): string {
  if (x.key === 'list') return x.days.map((d) => DN3[d]).join(', ');
  return { every: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends' }[x.key];
}
function fireWords(x: ReturnType<typeof nextFire>): string {
  if (!x) return '';
  if (x.key === 'min') return `in ${x.n} min`;
  if (x.key === 'hours') return `in ${x.h}h`;
  if (x.key === 'hm') return `in ${x.h}h ${x.m}m`;
  if (x.key === 'day') return DN3[x.day];
  return x.key;
}

describe('week days', () => {
  it('reads and writes stored days, sorted, and treats none or all seven as every day', () => {
    expect(parseDays('5,1,3')).toEqual([1, 3, 5]);
    expect(parseDays('')).toEqual([]);
    expect(parseDays(null)).toEqual([]);
    expect(parseDays('1,x,9,1')).toEqual([1]);
    expect(formatDays([5, 1, 3, 1])).toBe('1,3,5');
    expect(formatDays([])).toBeNull();
    expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBeNull();
  });

  it('day buttons go Monday first, like Daily Log Next', () => {
    expect(DAY_BUTTONS.map(([d]) => d)).toEqual(dln.DAY_BUTTONS.map(([d]) => d));
    expect(DAY_BUTTONS.map(([d, k]) => DAY_KEYS[d] === k)).toEqual(Array(7).fill(true));
    expect(pickedDays({ 3: true, 1: true, 5: false })).toEqual(dln.pickedDays({ 3: true, 1: true, 5: false }));
    expect(pickedFrom([1, 3])).toEqual({ 1: true, 3: true });
  });

  it('says the days the same way as Daily Log Next', () => {
    for (const days of [[], [1, 2, 3, 4, 5], [0, 6], [1, 3, 5], [2], [0, 1, 2, 3, 4, 5]]) {
      expect(inWords(daysText(days.join(',')))).toBe(dln.daysText({ days }));
    }
  });
});

describe('switch and days', () => {
  const wed = new Date(2026, 11, 16, 9, 0);
  it('a missing switch value is on; 0 or false is off', () => {
    expect(reminderOn({})).toBe(true);
    expect(reminderOn({ is_on: 1 })).toBe(true);
    expect(reminderOn({ is_on: 0 })).toBe(false);
    expect(reminderOn({ is_on: false })).toBe(false);
  });

  it('rings only on picked days, and never when off', () => {
    expect(firesOn({ days: null }, wed)).toBe(true);
    expect(firesOn({ days: '1,3,5' }, wed)).toBe(true);
    expect(firesOn({ days: '0,6' }, wed)).toBe(false);
    expect(firesOn({ days: null, is_on: 0 }, wed)).toBe(false);
  });

  it('lists the picked calendar days ahead', () => {
    expect(pickedDates([1, 3], wed, 7).map((d) => d.getDate())).toEqual([16, 21]);
    expect(pickedDates([], wed, 3).map((d) => d.getDate())).toEqual([16, 17, 18]);
  });
});

describe('next time it rings', () => {
  it('matches Daily Log Next for times and days', () => {
    const now = new Date(2026, 11, 16, 9, 40); // a Wednesday
    const cases = [
      { time: '10:05', days: [] },
      { time: '11:40', days: [] },
      { time: '13:52', days: [] },
      { time: '22:00', days: [] },
      { time: '09:00', days: [] },
      { time: '09:00', days: [6] },
      { time: '08:00', days: [3] },
      { time: '07:00', days: [0, 6] },
    ];
    for (const c of cases) {
      expect(fireWords(nextFire({ time: c.time, days: c.days.join(',') }, now))).toBe(dln.nextFire(c, now));
    }
  });
});

describe('list order', () => {
  it('sorts by time like Daily Log Next', () => {
    const list = [{ id: 'a', time: '18:30' }, { id: 'b', time: '09:00' }, { id: 'c', time: '13:20' }];
    expect(sortReminders(list).map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('alerts summary', () => {
  it('says normal for all, call-like for all, or how many are call-like', () => {
    expect(alertsSummary({ water: 'normal', todo: 'normal' }, '2m')).toEqual({ key: 'normal' });
    expect(alertsSummary({ water: 'call', todo: 'call' }, '2m')).toEqual({ key: 'all', stop: '2m' });
    expect(alertsSummary({ water: 'normal', bottle: 'call', reminder: 'call', todo: 'call' }, 'tap')).toEqual({ key: 'some', n: 3, total: 4, stop: 'tap' });
  });
});
