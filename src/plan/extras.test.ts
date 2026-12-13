import { buildPlan, checkinPct, freshSignals, type PlanInputs, type PlanSettings } from './engine';

// Check-in, body signal, meal and slow-down rules ported from Daily Log's dynamic plan.
const base: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (hhmm: string) => new Date(`2026-03-10T${hhmm}:00`);
const run = (now: string, extra: Partial<PlanInputs> = {}) =>
  buildPlan({ now: at(now), settings: base, logs: [], ...extra } as PlanInputs);

describe('check-in changes the goal', () => {
  it('adds up and clamps to 20%', () => {
    expect(checkinPct({ sleep: 2, urine: 3, thirst: 2, activity: 2 })).toBe(20);
    expect(checkinPct({ urine: 0 })).toBe(-5);
    expect(checkinPct(null)).toBe(0);
  });
  it('moves the goal in 50 ml steps', () => {
    const p = run('06:30', { extras: { checkin: { urine: 3, thirst: 1 } } });
    expect(p.goalPct).toBe(15);
    expect(p.baseGoalMl).toBe(2500);
    expect(p.goalMl).toBe(2900); // 2875 rounded to 50
    expect(p.slots.reduce((a, s) => a + s.ml, 0)).toBe(2900);
  });
});

describe('body signals change the next sip', () => {
  it('adds for dark urine and dry lips', () => {
    const plain = run('09:30');
    const p = run('09:30', {
      extras: { signals: [{ kind: 'urine', level: 3, at: at('09:00') }, { kind: 'lips', level: 1, at: at('09:10') }] },
    });
    expect(p.nextSip!.ml).toBe(plain.nextSip!.ml + 100);
    expect(p.signalMl).toBe(100);
    expect(p.signalKinds).toEqual(['urine', 'lips']);
  });
  it('takes away when not thirsty, never below zero', () => {
    const p = run('09:30', { extras: { signals: [{ kind: 'thirst', level: 0, at: at('09:00') }] } });
    expect(p.signalMl).toBe(-50);
  });
  it('ignores old signals and keeps the newest', () => {
    expect(freshSignals([{ kind: 'urine', level: 3, at: at('05:00') }], at('09:30'))).toEqual([]);
    expect(
      freshSignals([{ kind: 'urine', level: 3, at: at('08:00') }, { kind: 'urine', level: 1, at: at('09:00') }], at('09:30')),
    ).toEqual([{ kind: 'urine', level: 1, at: at('09:00') }]);
  });
  it('never goes over the hourly limit', () => {
    const p = run('09:30', {
      logs: [{ loggedAt: at('09:20'), ml: 400 }],
      extras: { signals: [{ kind: 'sweat', level: 2, at: at('09:00') }] },
    });
    // 10:00 window already holds 400 ml, so at most 100 ml fits
    expect(p.nextSip!.ml).toBeLessThanOrEqual(100);
  });
});

describe('meals and slow down', () => {
  it('keeps sips small in a meal slot', () => {
    const p = run('06:30', { extras: { meals: ['13:20'] } });
    const one = p.slots.find((s) => s.at.getHours() === 13)!;
    expect(one.ml).toBeLessThanOrEqual(150);
  });
  it('says when to slow down', () => {
    const p = run('10:00', { logs: [{ loggedAt: at('09:20'), ml: 300 }, { loggedAt: at('09:40'), ml: 300 }] });
    expect(p.slowUntil).toEqual(at('10:20'));
    expect(run('10:00').slowUntil).toBeNull();
  });
});

describe('urine colour moves the next sip', () => {
  it('a dark colour brings the next sip 15 minutes sooner and raises the goal a little', () => {
    const plain = run('09:20');
    const p = run('09:20', { extras: { urine: [{ level: 2, at: at('09:10') }] } });
    expect(plain.nextSip!.at).toEqual(at('10:00'));
    expect(p.nextSip!.at).toEqual(at('09:45'));
    expect(p.goalPct).toBe(5);
    expect(p.urine).toEqual({ dir: 'sooner', at: at('09:10') });
  });
  it('never moves it before now', () => {
    const p = run('09:52', { extras: { urine: [{ level: 3, at: at('09:50') }] } });
    expect(p.nextSip!.at).toEqual(at('09:52'));
  });
  it('very light and 3 visits in 2 hours spaces the next sip out by 15 minutes', () => {
    const p = run('09:20', { extras: { urine: [{ level: 1, at: at('08:00') }, { level: 0, at: at('08:40') }, { level: 0, at: at('09:15') }] } });
    expect(p.nextSip!.at).toEqual(at('10:15'));
    expect(p.urine).toMatchObject({ dir: 'later', count: 3 });
    expect(p.goalPct).toBe(0);
  });
  it('does not move past the hourly limit', () => {
    const logs = [{ loggedAt: at('09:00'), ml: 450 }];
    const p = run('09:20', { logs, extras: { urine: [{ level: 3, at: at('09:15') }] } });
    const t = p.nextSip!.at.getTime();
    const inHour = logs.filter((l) => l.loggedAt.getTime() >= t - 3600e3).reduce((a, l) => a + l.ml, 0);
    expect(inHour + p.nextSip!.ml).toBeLessThanOrEqual(500);
  });
});
