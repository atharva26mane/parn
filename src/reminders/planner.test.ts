import { planReminders, slotId, snoozeId, type Reminder } from './planner';
import { buildPlan, type PlanSettings } from '../plan';

const base: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (hhmm: string, day = '2026-03-10') => new Date(`${day}T${hhmm}:00`);
const log = (hhmm: string, ml: number, day = '2026-03-10') => ({ loggedAt: at(hhmm, day), ml });
const run = (now: string, extra: { logs?: ReturnType<typeof log>[]; settings?: Partial<PlanSettings>; enabled?: boolean; day?: string } = {}) =>
  planReminders({ now: at(now, extra.day), settings: { ...base, ...extra.settings }, logs: extra.logs ?? [], enabled: extra.enabled ?? true });
const today = (rs: Reminder[], key = '2026-03-10') => rs.filter((r) => r.dayKey === key);
const times = (rs: Reminder[]) => rs.map((r) => `${r.at.getHours()}:${String(r.at.getMinutes()).padStart(2, '0')}=${r.ml}`);

describe('which slots get reminders', () => {
  it('one per planned sip still ahead, with the plan amount', () => {
    const { reminders } = run('13:30');
    const expected = buildPlan({ now: at('13:30'), settings: base, logs: [] }).slots;
    expect(today(reminders).map((r) => [r.at.getTime(), r.ml])).toEqual(expected.map((x) => [x.at.getTime(), x.ml]));
    expect(today(reminders)).toHaveLength(8); // 14:00 to 21:00
  });

  it('none after the last planned sip or the cut-off', () => {
    const { reminders } = run('13:30');
    const last = today(reminders).at(-1)!;
    expect(last.at.getHours()).toBeLessThanOrEqual(21);
    expect(today(run('21:30').reminders)).toEqual([]);
  });

  it('a slot that was in the past gets no reminder', () => {
    const t = today(run('14:00').reminders);
    expect(t.every((r) => r.at.getTime() > at('14:00').getTime())).toBe(true);
  });

  it('no reminder has zero ml', () => {
    expect(run('08:00', { logs: [log('07:30', 2400)] }).reminders.every((r) => r.ml > 0)).toBe(true);
  });
});

describe('tomorrow', () => {
  it('is planned from wake time so reminders continue if the app is not opened', () => {
    const t = run('13:30').reminders.filter((r) => r.dayKey === '2026-03-11');
    expect(t[0].at).toEqual(at('07:00', '2026-03-11'));
    expect(t.reduce((s, r) => s + r.ml, 0)).toBe(2500);
  });

  it('is not reduced by what was drunk today', () => {
    const a = run('13:30').reminders.filter((r) => r.dayKey === '2026-03-11');
    const b = run('13:30', { logs: [log('08:00', 1000)] }).reminders.filter((r) => r.dayKey === '2026-03-11');
    expect(times(b)).toEqual(times(a));
  });
});

describe('re-planning', () => {
  it('a log changes the later amounts', () => {
    const before = today(run('13:30').reminders);
    const after = today(run('13:30', { logs: [log('13:00', 500)] }).reminders);
    expect(after.length).toBeGreaterThan(0);
    expect(after[0].ml).toBeLessThan(before[0].ml);
  });

  it('ids are stable for the same slot, so a re-plan replaces instead of duplicating', () => {
    const ids = run('13:30').reminders.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(run('13:31').reminders.map((r) => r.id).filter((id) => id.includes('2026-03-10'))).toEqual(ids.filter((id) => id.includes('2026-03-10')));
    expect(slotId('2026-03-10', at('14:00'))).toBe('water:2026-03-10:1400');
  });

  it('changed settings change the reminders (slot length, goal, stop hours)', () => {
    expect(today(run('13:30', { settings: { slotMinutes: 30 } }).reminders).length).toBeGreaterThan(today(run('13:30').reminders).length);
    expect(today(run('13:30', { settings: { goalMl: 1500 } }).reminders)[0].ml).toBeLessThan(today(run('13:30').reminders)[0].ml);
    expect(today(run('13:30', { settings: { stopHours: 4 } }).reminders).length).toBeLessThan(today(run('13:30').reminders).length);
  });

  it('wake time changed mid-day changes tomorrow', () => {
    const t = run('13:30', { settings: { wake: '09:00' } }).reminders.filter((r) => r.dayKey === '2026-03-11');
    expect(t[0].at).toEqual(at('09:00', '2026-03-11'));
  });
});

describe('goal reached', () => {
  it('no reminders left for today and snoozes are not kept; tomorrow stays', () => {
    const plan = run('13:30', { logs: [log('09:00', 2500)] });
    expect(today(plan.reminders)).toEqual([]);
    expect(plan.keepSnoozes).toBe(false);
    expect(plan.reminders.some((r) => r.dayKey === '2026-03-11')).toBe(true);
  });

  it('snoozes are kept while the goal is not met', () => {
    expect(run('13:30').keepSnoozes).toBe(true);
  });
});

describe('switch off', () => {
  it('plans nothing at all', () => {
    expect(run('13:30', { enabled: false })).toEqual({ reminders: [], keepSnoozes: false });
  });
});

describe('day rollover and midnight', () => {
  it('after 4 AM the next day is "today"', () => {
    const r = run('04:30', { day: '2026-03-11' }).reminders;
    expect(today(r, '2026-03-11')[0].at).toEqual(at('07:00', '2026-03-11'));
    expect(r.some((x) => x.dayKey === '2026-03-12')).toBe(true);
  });

  it('between midnight and 4 AM it is still the previous day', () => {
    const r = run('01:00', { day: '2026-03-11' }).reminders;
    expect(r.every((x) => x.dayKey >= '2026-03-10')).toBe(true);
    expect(r.some((x) => x.dayKey === '2026-03-10')).toBe(false); // wake..cut-off already over
    expect(r.some((x) => x.dayKey === '2026-03-11')).toBe(true);
  });

  it('sleep after midnight keeps reminders on the same plan day', () => {
    const r = run('13:30', { settings: { wake: '09:00', sleep: '01:00' } }).reminders;
    const last = today(r).at(-1)!;
    expect(last.at.getTime()).toBeLessThanOrEqual(at('23:00').getTime());
    expect(last.notAfter.getTime()).toBe(at('23:00').getTime());
  });
});

it('snooze ids are separate from slot ids', () => {
  expect(snoozeId('water:2026-03-10:1400')).toBe('water:snooze:water:2026-03-10:1400');
});

describe('while a bottle is open', () => {
  it('no regular sip reminder until the bottle ends, then they come back', () => {
    const quietUntil = at('12:00');
    const r = planReminders({ now: at('09:00'), settings: base, logs: [], enabled: true, quietUntil });
    const t = today(r.reminders);
    expect(t.length).toBeGreaterThan(0);
    expect(t.every((x) => x.at.getTime() > quietUntil.getTime())).toBe(true);
    expect(today(run('09:00').reminders).some((x) => x.at.getTime() <= quietUntil.getTime())).toBe(true);
  });
});
