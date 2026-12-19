import { BED_QUIET_MS, STEP_MAX_ML, autoMinutes, bottleChat, bottleRestToLog, bottleState, bottleSteps, catchUp, countedMl, isOpen, nothingToLog, quickWaterChoice, setFinishBy, sips, splitDrink, startBottle, tickBottle, validSize, withMix } from './bottle';

const MIN = 60000;
const T0 = 1_000 * MIN;

describe('bottle', () => {
  it('checks sizes and the 8 hour window', () => {
    expect(validSize(675)).toBe(675);
    expect(validSize(50)).toBe(0);
    expect(isOpen({ start: T0 }, T0 + 7 * 60 * MIN)).toBe(true);
    expect(isOpen({ start: T0 }, T0 + 8 * 60 * MIN)).toBe(false);
  });
  it('paces the finish time from the plan', () => {
    expect(autoMinutes(500, 5)).toBe(105);
    expect(autoMinutes(500, 100)).toBe(45);
    expect(autoMinutes(1000, 1)).toBe(240);
    expect(autoMinutes(500, 0)).toBe(120);
  });
  it('makes steps that add up to the bottle', () => {
    const o = startBottle(750, T0, 0);
    const st = bottleSteps(o);
    expect(st.length).toBe(7);
    expect(st.reduce((a, s) => a + s.ml, 0)).toBe(750);
    expect(st[0].at).toBe(T0);
    expect(st[st.length - 1].at).toBe(o.by);
  });
  it('ticks every step that is due', () => {
    const o = startBottle(600, T0, 0);
    const later = T0 + 45 * MIN;
    expect(bottleState(o, later).dueCount).toBe(3);
    const t = tickBottle(o, later);
    expect(t.done).toBe(3);
    expect(bottleState(t, later).leftMl).toBe(600 - 3 * bottleSteps(o)[0].ml);
  });
  it('keeps a fixed finish time at least 15 minutes ahead', () => {
    const o = startBottle(500, T0, 0);
    const now = T0 + 100 * MIN;
    expect(setFinishBy(o, 60, now, 0).by).toBe(now + 15 * MIN);
    expect(setFinishBy(o, 'plan', now, 0).byAuto).toBe(true);
  });
  it('counts sips', () => {
    expect(sips(20)).toEqual({ lo: 1, hi: 2 });
    expect(sips(90)).toEqual({ lo: 3, hi: 4 });
  });
  it('splits a finished bottle into parts over the time', () => {
    const parts = splitDrink(500, T0, T0 + 100 * MIN, 0);
    expect(parts).toHaveLength(5);
    expect(parts.reduce((a, p) => a + p.ml, 0)).toBe(500);
    expect(parts[4].at).toBe(T0 + 100 * MIN);
    expect(splitDrink(100, T0, T0 + 100 * MIN, 0)).toEqual([{ ml: 100, at: T0 + 100 * MIN }]);
  });
});

describe('bottle plan drives the day', () => {
  it('counts water logged since the start toward the steps', () => {
    const o = startBottle(600, T0, 0);
    const st = bottleSteps(o);
    const s = bottleState(o, T0 + 20 * MIN, st[1].mark);
    expect(s.steps.filter((x) => x.done)).toHaveLength(2);
    expect(s.drunkMl).toBe(st[1].mark);
    expect(s.leftMl).toBe(600 - st[1].mark);
    expect(s.target?.i).toBe(2);
  });

  it('asks for what is left to reach the due mark, after a part sip', () => {
    const o = startBottle(600, T0, 0);
    const st = bottleSteps(o);
    const s = bottleState(o, T0 + 21 * MIN, 40);
    expect(s.target?.i).toBe(1);
    expect(s.targetMl).toBe(st[1].mark - 40);
  });

  it('is finished once the whole bottle is logged', () => {
    const o = startBottle(500, T0, 0);
    expect(bottleState(o, T0 + 5 * MIN, 500).finished).toBe(true);
    expect(bottleState(o, T0 + 5 * MIN, 500).target).toBeNull();
  });

  it('keeps steps ticked before logging counted (old saved bottles)', () => {
    const old = { start: T0, size: 600, by: T0 + 90 * MIN, byAuto: true, done: 3 };
    const s = bottleState(old, T0 + 50 * MIN);
    expect(s.steps.filter((x) => x.done)).toHaveLength(3);
    expect(s.drunkMl).toBe(s.steps[2].mark);
    expect(s.next?.i).toBe(3);
  });

  it('does nothing when the next step is not 15 minutes late', () => {
    const o = startBottle(600, T0, 0);
    expect(catchUp(o, T0 + 25 * MIN, bottleSteps(o)[0].mark, null)).toBe(o);
  });

  it('drops the catch-up plan when the finish time changes', () => {
    const o = catchUp(startBottle(600, T0, 0), T0 + 60 * MIN, 0, null);
    expect(o.re).toBeDefined();
    expect(setFinishBy(o, 180, T0 + 60 * MIN, 0).re).toBeUndefined();
  });
});

describe('safe bottle catch-up', () => {
  const total = (steps: { ml: number }[]) => steps.reduce((a, x) => a + x.ml, 0);

  it('never asks for more than 250 ml in one step, and steps are at least 15 minutes apart', () => {
    const o = { ...startBottle(3000, T0, 0), by: T0 + 45 * MIN };
    const st = bottleSteps(o);
    expect(st.every((s) => s.ml <= STEP_MAX_ML)).toBe(true);
    expect(total(st)).toBe(3000);
    for (let i = 1; i < st.length; i++) expect(st[i].at - st[i - 1].at).toBeGreaterThanOrEqual(15 * MIN);
    // 3000 ml cannot fit in 45 minutes at 250 ml a step: the finish moves later instead.
    expect(bottleState(o, T0, 0).finishMoved).toBe(true);
  });

  it('asks for at most 250 ml now even when many steps are due (the bug: "600 ml now")', () => {
    const o = startBottle(1000, T0, 0);
    const s = bottleState(o, T0 + 80 * MIN, 0);
    expect(s.dueCount).toBeGreaterThan(2);
    expect(s.targetMl).toBeLessThanOrEqual(STEP_MAX_ML);
  });

  it('when behind, plans steps of at most 250 ml from now, 20 minutes apart without urine data', () => {
    const o = startBottle(1000, T0, 0);
    const now = T0 + 60 * MIN;
    const drunk = bottleSteps(o)[0].mark;
    const c = catchUp(o, now, drunk, null);
    expect(c.re).toEqual({ at: now, to: o.by, base: drunk, kept: 1, gap: 20 });
    const s = bottleState(c, now, drunk);
    const ahead = s.steps.filter((x) => !x.done);
    expect(ahead[0].at).toBe(now);
    expect(total(ahead)).toBe(1000 - drunk);
    expect(ahead.every((x) => x.ml <= STEP_MAX_ML)).toBe(true);
    for (let i = 1; i < ahead.length; i++) expect(ahead[i].at - ahead[i - 1].at).toBeGreaterThanOrEqual(20 * MIN);
    expect(s.behind).toBe(false);
  });

  it('moves the finish later instead of asking for bigger steps', () => {
    const o = { ...startBottle(1000, T0, 0), by: T0 + 60 * MIN };
    const now = T0 + 50 * MIN;
    const c = catchUp(o, now, 0, null, 15);
    const s = bottleState(c, now, 0);
    // 1000 ml is 5 steps of at most 250 ml, 15 minutes apart: an hour from now.
    expect(s.steps).toHaveLength(5);
    expect(s.finishAt).toBe(now + 60 * MIN);
    expect(s.finishMoved).toBe(true);
  });

  it('uses a 15 minute gap when the urine data asks for it', () => {
    const o = startBottle(750, T0, 0);
    const now = T0 + 60 * MIN;
    const s = bottleState(catchUp(o, now, 0, null, 15), now, 0);
    expect(s.steps[1].at - s.steps[0].at).toBe(15 * MIN);
  });

  it('keeps shifting when it falls behind again', () => {
    const o = startBottle(1000, T0, 0);
    const first = catchUp(o, T0 + 60 * MIN, 0, null);
    const later = T0 + 120 * MIN;
    expect(bottleState(first, later, 0).behind).toBe(true);
    const again = catchUp(first, later, 0, null);
    expect(bottleState(again, later, 0).next?.at).toBe(later);
  });

  it('plans no step in the last 2 hours before bed and says the bottle will stop early', () => {
    const bed = T0 + 4 * 60 * MIN;
    const o = startBottle(1000, T0, 0, { bedMs: bed });
    expect(o.stop).toBe(bed - BED_QUIET_MS);
    const now = T0 + 100 * MIN;
    const c = catchUp(o, now, 0, bed);
    const s = bottleState(c, now, 0);
    expect(s.steps.every((x) => x.at <= bed - BED_QUIET_MS)).toBe(true);
    expect(s.stopsEarly).toBe(true);
    expect(s.finished).toBe(false);
    // Drink what was planned: nothing more is asked, and the bottle is not counted as done.
    const end = bottleState(c, bed - BED_QUIET_MS, s.steps[s.steps.length - 1].mark);
    expect(end.next).toBeNull();
    expect(end.stopsEarly).toBe(true);
  });

  it('a bottle started inside the quiet hours plans nothing', () => {
    const bed = T0 + 60 * MIN;
    const s = bottleState(startBottle(500, T0, 0, { bedMs: bed }), T0, 0);
    expect(s.steps).toEqual([]);
    expect(s.stopsEarly).toBe(true);
  });
});

describe('Daily Log Next PR 40 rules', () => {
  const T0 = new Date(2026, 11, 16, 9, 0).getTime();
  const MIN = 60000;
  const open = () => startBottle(1000, T0, 0);

  it('rest to log: the size minus what is logged, nothing under 5 ml', () => {
    expect(bottleRestToLog(1000, 180)).toBe(820);
    expect(bottleRestToLog(1000, 998)).toBe(0);
    expect(bottleRestToLog(1000, 1000)).toBe(0);
    expect(bottleRestToLog(500, 700)).toBe(0);
  });

  it('quick water asks once per bottle, then follows the answer', () => {
    expect(quickWaterChoice(null)).toEqual({ apart: false, ask: false });
    const o = open();
    expect(quickWaterChoice(o)).toEqual({ apart: false, ask: true });
    expect(quickWaterChoice(withMix(o, 'in'))).toEqual({ apart: false, ask: false });
    const apart = withMix(o, 'apart', 'log-1');
    expect(quickWaterChoice(apart)).toEqual({ apart: true, ask: false });
    expect(apart.apart).toEqual(['log-1']);
    expect(withMix(apart, 'apart', 'log-1').apart).toEqual(['log-1']);
  });

  it('water kept apart does not count toward the bottle', () => {
    const o = withMix(open(), 'apart', 'b');
    expect(countedMl([{ id: 'a', ml: 100 }, { id: 'b', ml: 200 }], o)).toBe(100);
    expect(countedMl([{ id: 'a', ml: 100 }], {})).toBe(100);
  });

  it('nothing to log: no bottle, too old, or all sips done', () => {
    expect(nothingToLog(null, T0)).toBe('none');
    expect(nothingToLog(open(), T0 + 9 * 60 * MIN)).toBe('old');
    expect(nothingToLog(open(), T0 + 5 * MIN)).toBeNull();
    expect(nothingToLog(open(), T0 + 60 * MIN, 1000)).toBe('done');
  });

  it('bottle chat: start, already open, finish, part of a bottle', () => {
    expect(bottleChat('drank some water', { size: 1000, open: null })).toBeNull();
    expect(bottleChat('started my bottle', { size: 0, open: null })).toEqual({ reply: 'needSize', act: null });
    expect(bottleChat('started my bottle', { size: 750, open: null })).toEqual({ reply: 'started', act: { type: 'start' }, size: 750 });
    const o = open();
    expect(bottleChat('filled a new bottle', { size: 750, open: o })).toEqual({ reply: 'alreadyOpen', act: null, size: 1000, start: T0 });
    expect(bottleChat('finished my bottle', { size: 750, open: o })).toEqual({ reply: 'finished', act: { type: 'finish', ml: 1000 }, from: T0 });
    expect(bottleChat('drank half the bottle', { size: 750, open: null })).toEqual({ reply: 'finished', act: { type: 'finish', ml: 375 }, from: null });
    expect(bottleChat('had three quarters of my flask', { size: 1000, open: null })?.act).toEqual({ type: 'finish', ml: 750 });
  });
});
