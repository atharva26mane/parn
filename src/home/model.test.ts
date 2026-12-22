import { catchUp } from '../logic/bottle';
import { greetingKey, homeBottleStep, homeModel, minutesToDate, untilParts, type HomeReminder, type HomeTodo } from './model';
import type { Plan } from '../plan/engine';

const day = '2026-12-12';
const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m);
const plan = (next: Date | null, slots: Date[], state: Plan['state'] = 'active'): Plan => ({
  state, dayKey: day, consumedMl: 0, goalMl: 2500, wakeAt: null, cutoffAt: null,
  slots: slots.map((s) => ({ at: s, ml: 250 })), nextSip: next ? { at: next, ml: 250 } : null,
  baseGoalMl: 2500, goalPct: 0, signalMl: 0, signalKinds: [], signalLimited: false, slowUntil: null,
});
const todo = (id: string, over: Partial<HomeTodo> = {}): HomeTodo => ({ id, title: id, due_day_key: day, done: 0, time: null, ...over });
const rem = (id: string, time: string, over: Partial<HomeReminder> = {}): HomeReminder => ({ id, title: id, time, repeat: 'daily', once_day_key: null, ...over });

describe('homeModel', () => {
  it('puts the earliest timed thing first and the rest in time order', () => {
    const m = homeModel({ now: at(10), today: day, plan: plan(at(11), [at(11), at(12), at(13), at(14)]), todos: [todo('call', { time: '10:30' })], reminders: [rem('meds', '12:30')] });
    expect(m.next).toMatchObject({ kind: 'todo', id: 'call' });
    expect(m.later.map((x) => x.kind)).toEqual(['water', 'water', 'reminder']);
    expect(m.hidden).toBe(2);
    const whole = homeModel({ now: at(10), today: day, plan: plan(at(11), [at(11), at(12), at(13), at(14)]), todos: [todo('call', { time: '10:30' })], reminders: [rem('meds', '12:30')], all: true });
    expect(whole.later).toHaveLength(5);
    expect(whole.hidden).toBe(0);
  });
  it('carries why the next sip moved after a urine log', () => {
    const nudge = { dir: 'sooner' as const, at: at(10, 40) };
    const m = homeModel({ now: at(10, 45), today: day, plan: { ...plan(at(11), [at(11)]), urine: nudge }, todos: [], reminders: [] });
    expect(m.next).toMatchObject({ kind: 'water', why: nudge });
    expect(homeModel({ now: at(10, 45), today: day, plan: plan(at(11), [at(11)]), todos: [], reminders: [] }).next).toMatchObject({ kind: 'water', why: null });
  });
  it('shows a sip that is due as due now', () => {
    const m = homeModel({ now: at(11, 5), today: day, plan: plan(at(11), []), todos: [], reminders: [] });
    expect(m.next).toMatchObject({ kind: 'water', due: true, at: 11 * 60 + 5 });
  });
  it('to-dos without a time come after the timed ones', () => {
    const m = homeModel({ now: at(9), today: day, plan: null, todos: [todo('any')], reminders: [rem('r', '20:00')] });
    expect(m.next).toMatchObject({ kind: 'reminder' });
    expect(m.later[0]).toMatchObject({ kind: 'todo', at: null });
  });
  it('lists late to-dos apart: from an earlier day, or past their time today', () => {
    const m = homeModel({ now: at(15), today: day, plan: null, todos: [todo('old', { due_day_key: '2026-12-10' }), todo('missed', { time: '09:00' }), todo('done', { done: 1, time: '09:00' }), todo('later', { due_day_key: '2026-12-13' })], reminders: [] });
    expect(m.late).toEqual([{ id: 'old', text: 'old', why: 'earlierDay', at: null }, { id: 'missed', text: 'missed', why: 'wasDue', at: 540 }]);
    expect(m.next).toBeNull();
  });
  it('places a meal reminder at its moved time and drops one skipped for today', () => {
    const moved = { meal: 'lunch' as const, side: 'after' as const, gap: 20, moved: true, skipped: false, at: at(13, 52) };
    const skipped = { meal: 'lunch' as const, side: 'before' as const, gap: 30, moved: true, skipped: true, at: null };
    const m = homeModel({ now: at(12), today: day, plan: null, todos: [], reminders: [rem('pill', '13:35', { why: moved }), rem('gone', '12:45', { why: skipped })] });
    expect(m.next).toMatchObject({ kind: 'reminder', id: 'pill', at: 13 * 60 + 52, why: moved });
    expect(m.later).toEqual([]);
  });
  it('skips past reminders and one-time reminders for another day', () => {
    const m = homeModel({ now: at(13), today: day, plan: null, todos: [], reminders: [rem('past', '09:00'), rem('tomorrow', '18:00', { repeat: 'once', once_day_key: '2026-12-13' }), rem('today', '18:00', { repeat: 'once', once_day_key: day })] });
    expect(m.next).toMatchObject({ id: 'today' });
    expect(m.later).toEqual([]);
  });
  it('ignores a plan for another day or one that has finished', () => {
    expect(homeModel({ now: at(10), today: day, plan: { ...plan(at(11), []), dayKey: '2026-12-11' }, todos: [], reminders: [] }).next).toBeNull();
    expect(homeModel({ now: at(10), today: day, plan: plan(at(11), [], 'goalReached'), todos: [], reminders: [] }).next).toBeNull();
  });
  it('after midnight counts as the same day', () => {
    const m = homeModel({ now: new Date(2026, 11, 13, 0, 30), today: day, plan: null, todos: [], reminders: [rem('late', '01:00'), rem('evening', '23:00')] });
    expect(m.next).toMatchObject({ id: 'late', at: 1500 });
  });
});

describe('helpers', () => {
  it('words the time left', () => {
    expect(untilParts(600, 600).key).toBe('now');
    expect(untilParts(625, 600)).toEqual({ key: 'min', h: 0, m: 25 });
    expect(untilParts(720, 600)).toEqual({ key: 'hours', h: 2, m: 0 });
    expect(untilParts(670, 600)).toEqual({ key: 'hoursMin', h: 1, m: 10 });
  });
  it('turns day minutes back into a time', () => {
    const d = minutesToDate(1500, new Date(2026, 11, 13, 0, 30));
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([13, 1, 0]);
    const e = minutesToDate(18 * 60, at(9, 15));
    expect([e.getDate(), e.getHours(), e.getMinutes()]).toEqual([12, 18, 0]);
  });
  it('greets by time of day', () => {
    expect(greetingKey(at(8))).toBe('morning');
    expect(greetingKey(at(14))).toBe('afternoon');
    expect(greetingKey(at(19))).toBe('evening');
    expect(greetingKey(at(23))).toBe('night');
  });
});

describe('homeModel with an open bottle', () => {
  const bottle = { at: at(11, 30), ml: 150, mark: 2, due: false };
  it('shows only the bottle step as next and keeps the regular sips off Home', () => {
    const m = homeModel({ now: at(11), today: day, plan: plan(at(11, 10), [at(11, 10), at(12), at(13)]), todos: [todo('call', { time: '11:05' })], reminders: [rem('meds', '12:30')], bottle });
    expect(m.next).toMatchObject({ kind: 'bottle', mark: 2, ml: 150, at: 11 * 60 + 30 });
    expect(m.later.map((x) => x.kind)).toEqual(['todo', 'reminder']);
  });
  it('brings the regular plan back once there is no bottle step', () => {
    const m = homeModel({ now: at(11), today: day, plan: plan(at(11, 10), [at(11, 10)]), todos: [], reminders: [], bottle: null });
    expect(m.next).toMatchObject({ kind: 'water' });
  });
});

describe('homeBottleStep', () => {
  const start = at(9).getTime();
  const open = { start, size: 600, by: start + 120 * 60_000, byAuto: true, done: 0 };
  it('names the mark to drink to, by when, and how much', () => {
    const s = homeBottleStep(open, 100, at(9, 21));
    expect(s).toMatchObject({ at: at(9, 20), ml: 70, mark: 2, due: true });
    expect(s?.info).toEqual({ size: 600, catchUp: false, left: 500, gap: 20, endAt: open.by, newBy: null, short: 0, stepAt: at(9, 20).getTime() });
  });
  it('says when the bottle is catching up after a re-plan, and the later finish', () => {
    const behind = catchUp(open, at(10, 30).getTime(), 100, null);
    const s = homeBottleStep(behind, 100, at(10, 30));
    expect(s?.info).toMatchObject({ catchUp: true, left: 500, gap: 20 });
    expect(s?.info?.newBy).toBe(s?.info?.endAt);
    expect(s?.info?.newBy).toBeGreaterThan(open.by);
  });
  it('is empty with no bottle or a finished one', () => {
    expect(homeBottleStep(null, 0, at(10))).toBeNull();
    expect(homeBottleStep(open, 600, at(10))).toBeNull();
  });
});

describe('the fallback glass (no water plan sip today)', () => {
  const glass = (total: number, over: Partial<{ goal: number; wake: string | null; bed: string | null; glass: number }> = {}) => ({ total, goal: 2500, wake: '07:00', bed: '23:00', glass: 250, ...over });
  it('the first glass of the day is due now in the morning, ahead of a later reminder', () => {
    const m = homeModel({ now: at(8), today: day, plan: null, todos: [], reminders: [rem('meds', '09:00')], glass: glass(0) });
    expect(m.next).toMatchObject({ kind: 'water', src: 'first', due: true, ml: 250 });
  });
  it('after that, a glass shows only when nothing else is left today', () => {
    expect(homeModel({ now: at(14), today: day, plan: null, todos: [], reminders: [rem('meds', '15:00')], glass: glass(500) }).next).toMatchObject({ kind: 'reminder' });
    expect(homeModel({ now: at(14), today: day, plan: null, todos: [], reminders: [], glass: glass(500) }).next).toMatchObject({ kind: 'water', src: 'glass' });
  });
  it('nothing once the goal is met, before wake or after bed: All set', () => {
    expect(homeModel({ now: at(14), today: day, plan: null, todos: [], reminders: [], glass: glass(2500) }).next).toBeNull();
    expect(homeModel({ now: at(5), today: day, plan: null, todos: [], reminders: [], glass: glass(0) }).next).toBeNull();
    expect(homeModel({ now: at(23, 30), today: day, plan: null, todos: [], reminders: [], glass: glass(0) }).next).toBeNull();
  });
  it('the plan sip wins over the fallback', () => {
    expect(homeModel({ now: at(8), today: day, plan: plan(at(9), [at(9)]), todos: [], reminders: [], glass: glass(0) }).next).toMatchObject({ kind: 'water', key: `w${at(9).getTime()}` });
  });
});

describe('glassWord', () => {
  it('names the sip size as Daily Log Next does', () => {
    const { glassWord } = jest.requireActual('./model') as typeof import('./model');
    expect([0, 20, 40, 60, 120, 200, 250, 400].map(glassWord)).toEqual([null, 'sip', 'sips', 'mouthfuls', 'half', 'small', 'glass', 'big']);
  });
});
