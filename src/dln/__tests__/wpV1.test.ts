// Water plan v1 (window.__wp). There is no old test file for it; these are new tests. During the
// port, build() and live() were also checked against the old code on 400 random days (same output).
import type { AllData, Entry, Settings } from '../storage/types';
import { build, live, type BuildMeal } from '../waterPlan/v1/build';
import {
  gutCare,
  learned,
  mealTimesIn,
  setMeals,
  urineState,
  wakeBed,
  waterPlanSettings,
  wpIsOn,
} from '../waterPlan/v1/diary';
import {
  addAct,
  draft,
  parseAiPlan,
  previewEach,
  previewText,
  saveSetup,
  stepGoal,
  turnOff,
  urineEntry,
} from '../waterPlan/v1/setup';
import { label, nextList, reminders, statusText, summary, today, widgetPlan } from '../waterPlan/v1/today';
import { cardModel, earlierLabel, part } from '../waterPlan/v1/views';
import { dayMin, fmtMl, hm, inText, r10, sipText, toMin } from '../waterPlan/v1/util';

const MEALS: BuildMeal[] = [
  { k: 'breakfast', name: 'Breakfast', at: 510 },
  { k: 'lunch', name: 'Lunch', at: 780 },
  { k: 'dinner', name: 'Dinner', at: 1230 },
] as BuildMeal[];
const DAY = '2026-03-10';
const S: Settings = {
  onboarded: 'done',
  profile: { wake: '06:30', bed: '23:00' },
  waterTarget: 2500,
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  waterPlan: { on: true, gap: 20, remind: 'all', acts: [] },
};
const e = (id: string, text: string, cat: string, time: string): Entry => ({ id, text, cat, time, createdAt: 1 });
const DATA: AllData = { [DAY]: [e('1', 'water 700ml', 'water', '08:00')] };
const ctx = (h: number, m: number, data: AllData = DATA, settings: Settings = S) => ({
  data,
  settings,
  now: new Date(2026, 2, 10, h, m),
});

describe('wp1 util', () => {
  it('times, rounding and words', () => {
    expect(toMin('7:5')).toBe(425);
    expect(toMin('')).toBeNull();
    expect(dayMin('02:00')).toBe(1560);
    expect(hm(1560)).toBe('02:00');
    expect(hm(-30)).toBe('23:30');
    expect(r10(0)).toBe(0);
    expect(r10(3)).toBe(10);
    expect(r10(36.4)).toBe(40);
    expect(fmtMl(2500)).toBe('2,500');
    expect(sipText(20)).toBe('a sip or two');
    expect(sipText(301)).toBe('a big glass');
    expect(inText(0.2)).toBe('now');
    expect(inText(25)).toBe('in 25 min');
    expect(inText(65)).toBe('in 1 h 5 min');
    expect(inText(120)).toBe('in 2 h');
  });
});

describe('wp1 build', () => {
  const p = build({ wake: 390, bed: 1380, goal: 2500, gap: 20, meals: MEALS, acts: [] });
  it('adds up to the goal, in time order, from 15 min after waking to 1 h before bed', () => {
    expect(p.slots.reduce((a, s) => a + s.ml, 0)).toBeCloseTo(2500, 6);
    expect(p.slots.every((s, i) => i === 0 || s.at >= p.slots[i - 1].at)).toBe(true);
    expect(p.slots[0]).toMatchObject({ at: 405, kind: 'morning', label: 'After waking' });
    expect(p.end).toBe(1320);
    expect(p.slots.every((s) => s.at <= p.end)).toBe(true);
  });
  it('a bigger drink before and after each meal, no regular sips in the meal quiet window', () => {
    const kinds = p.slots.filter((s) => s.meal).map((s) => s.kind + '@' + s.at);
    expect(kinds).toEqual(['pre@480', 'post@540', 'pre@750', 'post@810', 'pre@1200', 'post@1260']);
    p.quiet.forEach((q) => {
      expect(p.slots.filter((s) => s.kind === 'sip' && s.at > q.from && s.at < q.to)).toEqual([]);
    });
    expect(label(p.slots[0])).toBe('After waking');
    expect(label(p.slots[1])).toBe('Sip');
  });
  it('a busy block has no drinks inside; a workout gets drinks before, during and after', () => {
    const busy = build({
      wake: 390,
      bed: 1380,
      goal: 2500,
      gap: 20,
      meals: MEALS,
      acts: [{ label: 'Meeting', at: 900, dur: 90, type: 'busy' }],
    });
    expect(busy.slots.filter((s) => s.at > 900 && s.at < 990)).toEqual([]);
    const gym = build({
      wake: 390,
      bed: 1380,
      goal: 2500,
      gap: 20,
      meals: MEALS,
      acts: [{ label: 'Gym', at: 1000, dur: 60, type: 'work' }],
    });
    expect(gym.slots.filter((s) => s.act === 'Gym').map((s) => s.kind)).toEqual(
      expect.arrayContaining(['wpre', 'wpost']),
    );
    expect(gym.slots.reduce((a, s) => a + s.ml, 0)).toBeCloseTo(2500, 6);
  });
});

describe('wp1 live and today', () => {
  it('on track at 10:00 with 700 ml', () => {
    const T = today(ctx(10, 0));
    expect(T.L.status).toBe('ok');
    expect(statusText(T.L)).toBe('On track');
    expect(T.drunk).toBe(700);
    const c = cardModel(T);
    expect(c.title).toMatch(/^Drink \d+ ml now$|^Next: \d+ ml at \d\d:\d\d$/);
  });
  it('goal reached and the setup card', () => {
    const T = today(ctx(15, 0, { [DAY]: [e('1', 'water 2500ml', 'water', '08:00')] }));
    expect(T.L.status).toBe('done');
    expect(cardModel(T)).toMatchObject({ title: 'Goal reached', sub: 'Sip only when you feel thirsty' });
    expect(cardModel(null)).toMatchObject({ setup: true, title: 'When should I drink, and how much?' });
  });
  it('live marks a slot done when water was logged near it', () => {
    const p = build({ wake: 390, bed: 1380, goal: 2500, gap: 20, meals: MEALS, acts: [] });
    const L = live(p, { now: 600, drunk: 250, waters: [405], urine: null });
    expect(p.slots[0].done).toBe(true);
    expect(L.status).toBe('behind');
    expect(statusText(L)).toMatch(/^Behind by [\d,]+ ml$/);
    expect(L.upcoming.reduce((a, s) => a + (s.amt || 0), 0)).toBeGreaterThan(0);
  });
  it('dark urine moves more water into the next hour', () => {
    const p1 = build({ wake: 390, bed: 1380, goal: 2500, gap: 20, meals: MEALS, acts: [] });
    const p2 = build({ wake: 390, bed: 1380, goal: 2500, gap: 20, meals: MEALS, acts: [] });
    const a = live(p1, { now: 600, drunk: 700, waters: [405, 480, 540], urine: null });
    const b = live(p2, { now: 600, drunk: 700, waters: [405, 480, 540], urine: { s: 'dark', at: 590 } });
    expect(b.boost).toBe(true);
    expect(b.next?.amt).toBeGreaterThan(a.next?.amt as number);
  });
  it('reminders: "Water: N ml" in the future; nothing when the plan is off or reminders are off', () => {
    const c = ctx(10, 0);
    const r = reminders(c, c.now.getTime() + 24 * 3600000);
    expect(r.length).toBeGreaterThan(5);
    expect(r.every((x) => /^Water: \d+ ml$/.test(x.title) && x.tag === 'water' && x.at > c.now.getTime())).toBe(true);
    expect(
      reminders(ctx(10, 0, DATA, { ...S, waterPlan: { ...S.waterPlan, remind: 'off' } }), c.now.getTime() + 86400000),
    ).toEqual([]);
    expect(reminders(ctx(10, 0, DATA, { ...S, waterPlan: { on: false } }), c.now.getTime() + 86400000)).toEqual([]);
  });
  it('next drinks, the AI summary line and the widget plan', () => {
    const c = ctx(10, 0);
    const n = nextList(c, 3);
    expect(n).toHaveLength(3);
    expect(n.every(([at, ml]) => at > 0 && ml > 0)).toBe(true);
    expect(summary(c)).toMatch(
      /^WATER PLAN \(on\): wake 06:30, last drink 22:00, a drink every 20 min, meals: Breakfast 08:30 \(usual\), Lunch 13:00 \(usual\), Dinner 20:30 \(usual\)\./,
    );
    const wpl = widgetPlan(c);
    expect(wpl?.today.key).toBe(DAY);
    expect(wpl?.tomorrow.key).toBe('2026-03-11');
    expect(widgetPlan(ctx(10, 0, DATA, { ...S, waterPlan: { on: false } }))).toBeNull();
  });
});

describe('wp1 diary readers', () => {
  const set = setMeals(S);
  it('meal times from the diary: by name first, then by time window; snacks do not count', () => {
    expect(
      mealTimesIn(
        [
          e('1', 'poha breakfast', 'food', '09:10'),
          e('2', 'dal rice', 'food', '13:30'),
          e('3', 'tea and biscuits', 'food', '17:00'),
        ],
        set,
      ),
    ).toEqual({ breakfast: 550, lunch: 810 });
    expect(mealTimesIn(null, set)).toEqual({});
  });
  it('learned meal times need 3 days', () => {
    const data: AllData = {};
    ['2026-03-09', '2026-03-08'].forEach((k) => (data[k] = [e('1', 'breakfast', 'food', '09:00')]));
    expect(learned(data, S, DAY)).toEqual({});
    data['2026-03-07'] = [e('1', 'breakfast', 'food', '09:20')];
    expect(learned(data, S, DAY)).toEqual({ breakfast: { at: 540, n: 3 } });
  });
  it('urine state: newest wins, older than 3 h is old', () => {
    expect(urineState([e('1', 'dark urine', 'notes', '09:00'), e('2', 'pale urine', 'notes', '09:30')], 600)).toEqual({
      s: 'pale',
      at: 570,
    });
    expect(urineState([e('1', 'clear urine', 'notes', '06:00')], 600)).toEqual({ s: 'clear', at: 360, old: true });
    expect(urineState([e('1', 'dark urine', 'notes', '11:00')], 600)).toBeNull();
  });
  it('gut care from goals or recent constipation notes', () => {
    expect(gutCare({}, { profile: { goals: ['digestion'] } }, DAY)).toBe(true);
    expect(gutCare({ '2026-03-08': [e('1', 'constipated', 'symptoms', '09:00')] }, {}, DAY)).toBe(true);
    expect(gutCare({ '2026-03-07': [e('1', 'constipated', 'symptoms', '09:00')] }, {}, DAY)).toBe(false);
  });
  it('settings readers', () => {
    expect(wakeBed({})).toEqual({ wake: 390, bed: 1380 });
    expect(wpIsOn(S)).toBe(true);
    expect(wpIsOn({})).toBe(false);
    expect(waterPlanSettings({ waterPlan: { gap: 7, remind: 'x' } })).toMatchObject({
      gap: 20,
      remind: 'all',
      acts: [],
    });
  });
});

describe('wp1 setup sheet', () => {
  const d = draft(S, DAY);
  it('draft and preview', () => {
    expect(d).toMatchObject({ wake: '06:30', bed: '23:00', gap: 20, remind: 'all', goal: 2500 });
    const pv = previewEach(d, false)!;
    expect(pv.each).toBe(40);
    expect(previewText(pv.each)).toBe(
      'About 40 ml each time (2 to 3 sips), plus a bigger glass after waking and around meals.',
    );
    expect(previewText(0)).toBe('');
    expect(previewEach({ ...d, wake: 'x' }, false)).toBeNull();
  });
  it('goal steps and activities', () => {
    expect(stepGoal(2500, '+')).toBe(2750);
    expect(stepGoal(500, '-')).toBe(500);
    expect(stepGoal(6000, '+')).toBe(6000);
    expect(addAct(d, '', 'x', 30, 1, DAY)).toEqual({ toast: 'Pick a start time' });
    const r = addAct(d, '', '18:00', 60, 36, DAY);
    expect('acts' in r && r.acts[0]).toMatchObject({
      label: 'Workout',
      time: '18:00',
      dur: 60,
      type: 'work',
      days: 'all',
      id: '10',
    });
  });
  it('save checks and toasts', () => {
    expect(saveSetup(S, { ...d, bed: '06:30' }, DAY, true)).toEqual({
      ok: false,
      toast: 'Wake up and sleep cannot be the same time',
    });
    expect(saveSetup(S, { ...d, lunch: '08:00' }, DAY, true)).toEqual({
      ok: false,
      toast: 'Meals should be in order: breakfast, lunch, then dinner',
    });
    const ok = saveSetup(S, { ...d, goal: 3000 }, DAY, true);
    expect(ok).toMatchObject({ ok: true, toast: 'Plan saved. Reminders are set' });
    if (ok.ok) {
      expect(ok.settings.waterTarget).toBe(3000);
      expect(ok.settings.waterPlan).toMatchObject({ on: true, gap: 20 });
    }
    expect(saveSetup(S, d, DAY, false)).toMatchObject({ toast: 'Plan saved. Turn on alerts to get reminders' });
    expect(saveSetup(S, { ...d, remind: 'off' }, DAY, false)).toMatchObject({ toast: 'Plan saved' });
    expect(turnOff(S).toast).toBe('Water plan turned off');
    expect(turnOff(S).settings.waterPlan).toMatchObject({ on: false });
  });
  it('urine buttons', () => {
    const now = new Date(2026, 2, 10, 9, 5);
    expect(urineEntry('dark', now, () => 0.5)).toEqual({
      entry: {
        id: now.getTime() + '-u' + (0.5).toString(36).slice(2, 6),
        text: 'dark urine',
        cat: 'notes',
        time: '09:05',
        createdAt: now.getTime(),
      },
      toast: 'Noted. More water moved into the next hour',
    });
  });
  it('AI plan answer parsing', () => {
    expect(parseAiPlan(null, false)).toEqual({ error: 'The AI did not answer. Check your internet and try again.' });
    expect(parseAiPlan(null, true)).toEqual({
      error: 'The AI helper is not set up yet. Add it in Settings > AI helper.',
    });
    expect(parseAiPlan('nope', false)).toEqual({ error: 'The AI answer was not clear. Try again.' });
    expect(
      parseAiPlan(
        'here: {"wake":"6:00","bed":"6:00","lunch":"13:30","gap":30,"goal":2630,"tips":["Drink — slowly", ""]}',
        false,
      ),
    ).toEqual({
      ch: { lunch: '13:30', gap: 30, goal: 2750 },
      tips: ['Drink, slowly'],
    });
  });
});

describe('wp1 views', () => {
  it('part of day and the earlier toggle', () => {
    expect(part(600)).toBe('Morning');
    expect(part(800)).toBe('Afternoon');
    expect(part(1100)).toBe('Evening');
    expect(part(1300)).toBe('Night');
    expect(part(1500)).toBe('Night');
    expect(earlierLabel(4, false)).toBe('Show 4 earlier');
    expect(earlierLabel(4, true)).toBe('Hide earlier');
  });
});
