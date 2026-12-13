import type { Plan } from '../plan';
import { bottleState, catchUp, startBottle } from '../logic/bottle';
import { paceStatus, signalEffects, waterTimeline } from './timeline';

const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m);
function plan(over: Partial<Plan> = {}): Plan {
  const slots = [{ at: at(13), ml: 200 }, { at: at(14), ml: 200 }, { at: at(15), ml: 150 }, { at: at(16), ml: 150 }];
  return {
    state: 'active', dayKey: '2026-12-12', consumedMl: 1000, goalMl: 2500, wakeAt: at(7), cutoffAt: at(21), slots, nextSip: slots[0],
    baseGoalMl: 2500, goalPct: 0, signalMl: 0, signalKinds: [], signalLimited: false, slowUntil: null, ...over,
  };
}

describe('water timeline', () => {
  it('places drinks, planned sips and now along the day', () => {
    const tl = waterTimeline(plan(), [{ at: at(8), ml: 250 }, { at: at(6), ml: 100 }], at(14))!;
    expect(tl.start).toEqual(at(7));
    expect(tl.end).toEqual(at(21));
    expect(tl.drunk).toHaveLength(1);
    expect(tl.drunk[0].pos).toBeCloseTo(1 / 14);
    expect(tl.planned).toHaveLength(4);
    expect(tl.next?.ml).toBe(200);
    expect(tl.nowPos).toBeCloseTo(0.5);
    expect(tl.comingUp).toHaveLength(3);
    expect(tl.due).toBe(true);
  });
  it('says nothing when the plan has no times', () => {
    expect(waterTimeline(plan({ wakeAt: null }), [], at(9))).toBeNull();
    expect(waterTimeline(plan({ state: 'invalid' }), [], at(9))).toBeNull();
  });
  it('shows only bottle steps while a bottle is open', () => {
    const o = startBottle(1000, at(13).getTime(), 0);
    const late = catchUp(o, at(14).getTime(), 0, null, 20);
    const b = bottleState(late, at(14).getTime(), 0);
    const tl = waterTimeline(plan(), [], at(14), b)!;
    expect(tl.next?.at).toEqual(new Date(b.target!.at));
    expect(tl.next?.ml).toBe(b.targetMl);
    expect(tl.planned.every((x) => x.ml <= 250)).toBe(true);
    expect(tl.planned.map((x) => x.at.getTime())).toEqual(b.steps.filter((x) => !x.done && x.at >= b.target!.at).map((x) => x.at));
    expect(tl.due).toBe(true);
    expect(tl.comingUp[0].ml).toBe(b.targetMl);
  });
  it('goes back to the plan when no bottle is open', () => {
    const tl = waterTimeline(plan(), [], at(14), null)!;
    expect(tl.next?.ml).toBe(200);
  });
  it('tells the pace', () => {
    const p = plan();
    expect(paceStatus(p, at(7), at(21), at(6))).toBe('before');
    expect(paceStatus({ ...p, consumedMl: 1250 }, at(7), at(21), at(14))).toBe('onTrack');
    expect(paceStatus({ ...p, consumedMl: 600 }, at(7), at(21), at(14))).toBe('behind');
    expect(paceStatus({ ...p, consumedMl: 1800 }, at(7), at(21), at(14))).toBe('ahead');
    expect(paceStatus({ ...p, state: 'goalReached' }, at(7), at(21), at(14))).toBe('done');
    expect(paceStatus({ ...p, state: 'afterCutoff' }, at(7), at(21), at(22))).toBe('over');
  });
});

describe('signal effects', () => {
  it('keeps only signals that change the plan, newest first', () => {
    const out = signalEffects([
      { kind: 'urine', level: 0, at: at(9) },
      { kind: 'thirst', level: 2, at: at(10) },
      { kind: 'urine', level: 1, at: at(8) },
      { kind: 'sweat', level: 1, at: at(8) },
      { kind: 'sweat', level: 2, at: at(7) },
      { kind: 'headache', level: 0, at: at(7) },
    ]);
    expect(out.map((x) => [x.code, x.more])).toEqual([['thirsty', true], ['urineClear', false], ['sweat', true]]);
  });
});
