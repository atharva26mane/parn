import { eqAt, ground, idealAt, mix, night, sceneX, shells, sky, skyT, walkModel, walkRows, type WalkInput } from './walk';

const at = (hm: string) => { const [h, m] = hm.split(':').map(Number); return new Date(2026, 11, 13, h, m); };
const base: WalkInput = { state: 'active', wakeAt: at('07:00'), cutoffAt: at('21:00'), sleepAt: at('23:00'), goal: 2800, drunk: 0, now: at('10:00'), meals: [{ id: 'lunch', at: at('13:00') }] };

describe('water walk', () => {
  test('the ramp runs from wake to the last drinking time', () => {
    expect(idealAt(base, at('07:00').getTime())).toBe(0);
    expect(idealAt(base, at('14:00').getTime())).toBe(1400);
    expect(idealAt(base, at('22:00').getTime())).toBe(2800);
    expect(eqAt(base, 1400)).toBe(at('14:00').getTime());
  });
  test('the walker slows down, then tires, as you fall behind', () => {
    expect(walkModel({ ...base, drunk: 600 }).k).toBe('walk');
    expect(walkModel({ ...base, drunk: 500 }).k).toBe('slow');
    expect(walkModel({ ...base, drunk: 200 }).k).toBe('tired');
    expect(walkModel({ ...base, drunk: 1000 }).k).toBe('run');
    const m = walkModel({ ...base, drunk: 200 });
    expect(m.gap).toBe(400);
    expect(m.lead).toBe('behind');
  });
  test('done, closed and meals', () => {
    expect(walkModel({ ...base, state: 'goalReached', drunk: 2800 })).toMatchObject({ k: 'done', lead: 'done' });
    expect(walkModel({ ...base, state: 'afterCutoff', now: at('21:30') })).toMatchObject({ k: 'walk', lead: 'closed' });
    expect(walkModel({ ...base, now: at('13:10'), drunk: 1200 }).meal).toBe('lunch');
    expect(walkModel({ ...base, now: at('13:30'), drunk: 1200 }).meal).toBeNull();
  });
  test('the full day lists wake, past hours, the next sip, meals and sleep in order', () => {
    const rows = walkRows({ ...base, now: at('09:30'), slotMin: 60, drinks: [{ at: at('07:20'), ml: 250 }], next: { at: at('10:00'), ml: 200 }, due: false, sips: [{ at: at('10:00'), ml: 200 }, { at: at('11:00'), ml: 200 }] });
    expect(rows.map((r) => r.kind + (r.mark ? ':' + r.mark : ''))).toEqual(['mark:wake', 'done', 'miss', 'next', 'up', 'mark:lunch', 'mark:sleep']);
    expect(rows[1]).toMatchObject({ ml: 250, planned: 200 });
    expect(rows[5].at.getTime()).toBe(at('13:00').getTime());
  });
  test('the week of shells: 7 days, oldest first, met when the goal was reached', () => {
    const list = shells({ '2026-12-13': 2600, '2026-12-12': 1200, '2026-12-08': 3000 }, '2026-12-13', 2500);
    expect(list.map((s) => s.key)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(list.map((s) => s.met)).toEqual([false, true, false, false, false, false, true]);
    expect(list[0].empty).toBe(true);
    expect(list[6].today).toBe(true);
  });

  it('paints the sky by the clock and keeps the walker on the path', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(skyT(300)).toBe(390);
    expect(skyT(1500)).toBe(1330);
    expect(sky(390)).toEqual(['#f4d3ae', '#fbebd6']);
    expect(night(600)).toBe(0);
    expect(night(1330)).toBe(1);
    expect(sceneX(0)).toBe(22);
    expect(sceneX(2)).toBe(318);
    expect(ground(170)).toBeGreaterThan(110);
  });
});

describe('walker gait (DLN walker loop)', () => {
  it('blends toward the wanted gait at 4 a second and steps at the blended rate', () => {
    const { gaitOf, gaitPose, gaitStart, gaitStep, legPath, armPath } = jest.requireActual('./walk') as typeof import('./walk');
    expect(gaitOf('done', false)).toBe('walk');
    expect(gaitOf('run', true)).toBe('eat');
    const s = gaitStart('walk');
    gaitStep(s, 'run', 0.1);
    expect(s.w.run).toBeCloseTo(0.4);
    expect(s.w.walk).toBeCloseTo(0.6);
    for (let i = 0; i < 50; i++) gaitStep(s, 'run', 0.1);
    expect(s.w.run).toBeCloseTo(1, 3);
    const before = s.phase;
    gaitStep(s, 'run', 0.1);
    expect(s.phase - before).toBeCloseTo(0.1 * 1.7 * Math.PI * 2, 2);
    const p = gaitPose(s);
    expect(p.swing).toBeCloseTo(11, 1);
    expect(legPath({ swing: 7, lift: 0, sin: 1, cos: 0 }, -1).foot).toEqual({ x: 13, y: 68 });
    expect(armPath(0)).toBe('M17 24 L13.00 33.00 L15.00 41.00');
  });
});
