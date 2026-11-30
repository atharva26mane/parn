import { buildPlan, planAt, scheduleFor, type PlanInputs, type PlanSettings } from './engine';
import { snapshotFor } from './reason';
import { validateSchedule } from './validate';

const base: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (hhmm: string, day = '2026-03-10') => new Date(`${day}T${hhmm}:00`);
const log = (hhmm: string, ml: number, day = '2026-03-10') => ({ loggedAt: at(hhmm, day), ml });
const run = (now: string, extra: Partial<PlanInputs> = {}, settings: Partial<PlanSettings> = {}) =>
  buildPlan({ now: at(now), settings: { ...base, ...settings }, logs: [], ...extra } as PlanInputs);
const hours = (p: ReturnType<typeof buildPlan>) => p.slots.map((s) => `${s.at.getHours()}:${String(s.at.getMinutes()).padStart(2, '0')}=${s.ml}`);

describe('even plan', () => {
  it('spreads 50 steps over 15 hourly slots; extra steps go to the earliest', () => {
    const p = run('06:30');
    expect(p.state).toBe('beforeWake');
    expect(hours(p)).toEqual([
      '7:00=200', '8:00=200', '9:00=200', '10:00=200', '11:00=200',
      '12:00=150', '13:00=150', '14:00=150', '15:00=150', '16:00=150',
      '17:00=150', '18:00=150', '19:00=150', '20:00=150', '21:00=150',
    ]);
    expect(p.slots.reduce((s, x) => s + x.ml, 0)).toBe(2500);
    expect(p.nextSip).toEqual({ at: at('07:00'), ml: 200 });
  });
});

describe('drinking early and a lot at once', () => {
  it('drinking early makes the remaining sips smaller', () => {
    const p = run('14:00', { logs: [log('07:00', 1500)] });
    // 1000 ml left = 20 steps over 8 slots (14:00..21:00): 3,3,3,3,2,2,2,2 steps.
    expect(p.nextSip).toEqual({ at: at('14:00'), ml: 150 });
    expect(p.slots.map((s) => s.ml)).toEqual([150, 150, 150, 150, 100, 100, 100, 100]);
  });

  it('a big drink in the hour before the sip is capped by the 500 ml window; the rest is dropped', () => {
    const p = run('20:00', { logs: [log('08:00', 600)] });
    // 1900 ml left = 38 steps over 2 slots (20:00, 21:00): 950 ml each wanted.
    // 20:00 is capped to 500 ml. 21:00 shares the 60-minute window, so it gets nothing.
    expect(p.slots).toEqual([{ at: at('20:00'), ml: 500 }]);
    expect(p.nextSip).toEqual({ at: at('20:00'), ml: 500 });
  });

  it('a log in the hour before a slot reduces that slot', () => {
    const p = run('19:00', { logs: [log('18:30', 300)] });
    // 2200 ml left = 44 steps over 3 slots (19:00, 20:00, 21:00): 15, 15, 14 steps = 750, 750, 700 wanted.
    // 19:00 window holds 300 ml already, so room is 200 ml. 20:00 window holds 200 ml planned, room 300 ml.
    expect(p.nextSip).toEqual({ at: at('19:00'), ml: 200 });
    expect(p.slots.map((s) => s.ml)).toEqual([200, 300, 200]); // 21:00 window holds 300 ml planned at 20:00, room 200
  });
});

describe('goal reached and cut-off', () => {
  it('goal reached: no more sips planned', () => {
    const p = run('12:00', { logs: [log('09:00', 2500)] });
    expect(p.state).toBe('goalReached');
    expect(p.nextSip).toBeNull();
  });

  it('after cut-off: no scheduled sip', () => {
    const p = run('21:30');
    expect(p.state).toBe('afterCutoff');
    expect(p.nextSip).toBeNull();
  });

  it('drinking far more than the goal is allowed and planned as goal reached', () => {
    const p = run('10:00', { logs: [log('08:00', 4000)] });
    expect(p.state).toBe('goalReached');
  });
});

describe('sleep after midnight and the 4 AM rule', () => {
  const late = { wake: '09:00', sleep: '01:00', stopHours: 2 };

  it('sleep at 01:00 is the next day, so the cut-off is 23:00 on the plan day', () => {
    const s = scheduleFor(at('10:00'), { ...base, ...late });
    expect(s.cutoffAt).toEqual(at('23:00'));
    expect(s.sleepAt).toEqual(new Date('2026-03-11T01:00:00'));
  });

  it('between midnight and 4 AM the plan is still the previous day', () => {
    const p = run('02:00', {}, late);
    expect(p.dayKey).toBe('2026-03-09');
    expect(p.state).toBe('afterCutoff');
  });

  it('just after midnight the previous day is still the plan day', () => {
    const p = run('00:30', {}, late);
    expect(p.dayKey).toBe('2026-03-09');
  });
});

describe('wake time later than now', () => {
  it('shows beforeWake with the first sip at wake', () => {
    const p = run('05:00');
    expect(p.state).toBe('beforeWake');
    expect(p.nextSip?.at).toEqual(at('07:00'));
  });
});

describe('slot lengths', () => {
  // Slots run from wake (07:00) up to the 21:00 cut-off, inclusive.
  it.each([
    [30, 29],
    [45, 19],
    [60, 15],
  ] as const)('slot %i min gives %i slots from 07:00 to 21:00', (slotMinutes, count) => {
    const p = run('06:00', {}, { slotMinutes });
    expect(p.cutoffAt).toEqual(at('21:00'));
    expect(p.slots.length).toBe(count);
    expect(p.slots.reduce((s, x) => s + x.ml, 0)).toBe(2500);
  });
});

describe('validation', () => {
  it('blocks the same wake and sleep time', () => {
    expect(validateSchedule({ ...base, sleep: '07:00' })).toBe('sameTimes');
  });
  it('blocks a cut-off earlier than wake', () => {
    expect(validateSchedule({ ...base, wake: '09:00', sleep: '10:00', stopHours: 4 })).toBe('cutoffBeforeWake');
  });
  it('accepts the default settings', () => {
    expect(validateSchedule(base)).toBeNull();
  });
});

describe('reason codes', () => {
  it('reports drinking earlier and drinking more than the next sip', () => {
    const snap = snapshotFor(run('14:00'), base, null);
    expect(snapshotFor(run('14:00', { logs: [log('13:00', 200)] }), base, snap).reason).toBe('drankEarlier');
    expect(snapshotFor(run('14:00', { logs: [log('13:00', 400)] }), base, snap).reason).toBe('drankMore');
  });
  it('reports a removed log and a settings change', () => {
    const p = run('14:00', { logs: [log('13:00', 200)] });
    const snap = snapshotFor(p, base, null);
    expect(snapshotFor(run('14:00'), base, snap).reason).toBe('logRemoved');
    expect(snapshotFor(p, { ...base, goalMl: 3000 }, snap).reason).toBe('settingsChanged');
  });
});

describe('planAt (time moves on between loads)', () => {
  it('drops a sip once its time has passed and shows the next one', () => {
    const p = run('13:59');
    expect(planAt(p, at('14:00')).nextSip).toEqual({ at: at('14:00'), ml: 350 }); // 50 steps over 8 slots from 13:59: first two get 7
    const later = planAt(p, at('14:01'));
    expect(later.nextSip?.at).toEqual(at('15:00'));
    expect(later.state).toBe('active');
  });
  it('moves to after cut-off when the last sip has passed', () => {
    const p = run('20:00');
    const late = planAt(p, at('21:30'));
    expect(late.state).toBe('afterCutoff');
    expect(late.nextSip).toBeNull();
  });
  it('moves from before wake to active at wake time', () => {
    const p = run('06:00');
    expect(planAt(p, at('07:30')).state).toBe('active');
  });
});

describe('very small remaining amount', () => {
  it('below half a 50 ml step rounds to no sips and says nothing more is planned', () => {
    const p = run('12:00', { logs: [log('09:00', 2480)] });
    // 20 ml left: round(20 / 50) = 0 steps.
    expect(p.state).toBe('nothingPlanned');
    expect(p.nextSip).toBeNull();
  });
});
