import { freezeStreak, freezeThisWeek } from '../track/freeze';
import { habitCheck, habitDue, habitsOn, habitStreak, type Habit } from '../track/habits';
import { cleanTime, doseText, dosesOn, isLow, lowMeds, medCheck, medDue, stockAfter, type Med } from '../track/meds';
import { shiftDateKey } from '../time/day';

const med = (p: Partial<Med> = {}): Med => ({ id: 'm1', name: 'Vitamin D', dose: '1 tablet', times: ['09:00'], days: [], stock: null, low: null, on: true, ...p });
const form = (p: Partial<{ name: string; times: string[]; stock: string; low: string }> = {}) => ({ name: 'Iron', times: ['09:00'], stock: '', low: '', ...p });

describe('medicines', () => {
  it('cleans times', () => {
    expect(cleanTime('9:05')).toBe('09:05');
    expect(cleanTime('24:00')).toBe('');
    expect(cleanTime('')).toBe('');
  });
  it('checks the form the way Daily Log Next does', () => {
    expect(medCheck(form({ name: ' ' }))).toBe('name');
    expect(medCheck(form({ name: 'x'.repeat(41) }))).toBe('long');
    expect(medCheck(form({ times: [] }))).toBe('times');
    expect(medCheck(form({ times: ['09:00', '9:00'] }))).toBe('sameTime');
    expect(medCheck(form({ times: ['01:00', '02:00', '03:00', '04:00', '05:00', '06:00', '07:00'] }))).toBe('maxTimes');
    expect(medCheck(form({ stock: '3.5' }))).toBe('stock');
    expect(medCheck(form({ stock: '10000' }))).toBe('stock');
    expect(medCheck(form({ stock: '30', low: '1000' }))).toBe('low');
    expect(medCheck(form({ low: '5' }))).toBe('lowNoStock');
    expect(medCheck(form({ stock: '30', low: '5' }))).toBe('');
  });
  it('is due on its days only, and never when off', () => {
    // 2026-12-14 is a Monday.
    expect(medDue(med({ days: [1] }), '2026-12-14')).toBe(true);
    expect(medDue(med({ days: [2] }), '2026-12-14')).toBe(false);
    expect(medDue(med({ on: false }), '2026-12-14')).toBe(false);
  });
  it('lists the day doses in time order, then by name, with ticks', () => {
    const list = [med({ id: 'a', name: 'Zinc', times: ['21:00', '08:00'] }), med({ id: 'b', name: 'Iron', times: ['08:00'] })];
    const d = dosesOn(list, new Set(['a@21:00']), '2026-12-14');
    expect(d.map((x) => [x.med.name, x.time, x.taken])).toEqual([['Iron', '08:00', false], ['Zinc', '08:00', false], ['Zinc', '21:00', true]]);
  });
  it('knows running low, the log line and the stock after a tick', () => {
    expect(isLow(med({ stock: 5, low: 5 }))).toBe(true);
    expect(isLow(med({ stock: 6, low: 5 }))).toBe(false);
    expect(lowMeds([med({ stock: 2, low: 5 }), med({ id: 'x', stock: 2, low: 5, on: false })]).map((m) => m.id)).toEqual(['m1']);
    expect(doseText(med())).toBe('Vitamin D, 1 tablet');
    expect(doseText(med({ dose: '' }))).toBe('Vitamin D');
    expect(stockAfter(0, true)).toBe(0);
    expect(stockAfter(3, true)).toBe(2);
    expect(stockAfter(3, false)).toBe(4);
    expect(stockAfter(null, true)).toBeNull();
  });
});

const habit = (p: Partial<Habit> = {}): Habit => ({ id: 'h1', name: 'Walk', icon: 'walk', days: [], created: '2026-12-01', ...p });

describe('habits', () => {
  it('checks the form the way Daily Log Next does', () => {
    const list = [habit()];
    expect(habitCheck(' ', list)).toBe('name');
    expect(habitCheck('x'.repeat(31), list)).toBe('long');
    expect(habitCheck('walk', list)).toBe('same');
    expect(habitCheck('walk', list, 'h1')).toBe('');
    const twelve = Array.from({ length: 12 }, (_, i) => habit({ id: 'h' + i, name: 'H' + i }));
    expect(habitCheck('New', twelve)).toBe('max');
    expect(habitCheck('New', twelve, 'h3')).toBe('');
  });
  it('is due on its days, and only shows from the day it was made', () => {
    expect(habitDue(habit({ days: [1, 3] }), '2026-12-14')).toBe(true);
    expect(habitDue(habit({ days: [2] }), '2026-12-14')).toBe(false);
    expect(habitsOn([habit({ created: '2026-12-15' }), habit({ id: 'h2', name: 'Read' })], new Set(['h2']), '2026-12-14')).toEqual([{ h: habit({ id: 'h2', name: 'Read' }), done: true }]);
  });
  it('keeps a streak across one missed day a week, and today never breaks it', () => {
    const today = '2026-12-14';
    const done = new Set(['2026-12-13', '2026-12-11', '2026-12-10']);
    const s = habitStreak(habit(), (k) => done.has(k), today);
    expect(s).toEqual({ n: 3, frozen: ['2026-12-12'] });
    expect(freezeThisWeek(s, today)).toBe(false);
    expect(freezeThisWeek(s, '2026-12-13')).toBe(true);
  });
  it('ends a streak at a second miss in the same week', () => {
    const done = new Set(['2026-12-13', '2026-12-10']);
    expect(habitStreak(habit(), (k) => done.has(k), '2026-12-14').n).toBe(1);
  });
  it('drops a freeze that bridges nothing', () => {
    expect(freezeStreak(() => true, (k) => k === '2026-12-13', '2026-12-14', '2026-12-01')).toEqual({ n: 1, frozen: [] });
    expect(freezeStreak(() => true, () => false, '2026-12-14', shiftDateKey('2026-12-14', -10))).toEqual({ n: 0, frozen: [] });
  });
});
