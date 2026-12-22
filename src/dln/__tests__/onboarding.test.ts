import {
  aiPlanPrompt,
  aiPlanRequest,
  calcWater,
  catOn,
  clearAiPlan,
  moveGoal,
  onbBack,
  onbButtons,
  onbDefaults,
  onbDots,
  onbNext,
  onbResult,
  onbSkip,
  parnSteps,
  parseAiPlan,
  planCats,
  planView,
  planWater,
  readDraft,
  readStored,
  rhythmError,
  stepIndexOf,
  toggleGoal,
  visibleCats,
  withAiPlan,
} from '../onboarding';
import { onbLook } from '../onboarding/look';

const P0 = onbDefaults({});

describe('water goal (DLN calcWater)', () => {
  it('is 35 ml per kg in 250 ml steps, plus activity, kept within 1500 to 4000', () => {
    expect(calcWater(65, 'light')).toBe(2250);
    expect(calcWater(65, 'moderate')).toBe(2500);
    expect(calcWater(65, 'active')).toBe(2750);
    expect(calcWater(30, 'light')).toBe(1500);
    expect(calcWater(160, 'active')).toBe(4000);
    expect(calcWater('70', 'light')).toBe(2500);
  });
});

describe('defaults', () => {
  it('match DLN when nothing is known', () => {
    expect(P0).toMatchObject({ name: '', goals: [], age: 25, height: 170, weight: 65, activity: 'moderate', wake: '06:30', bed: '23:00', breakfast: '08:30', lunch: '13:00', dinner: '20:30' });
  });
  it('start from what Parn already has (redo)', () => {
    const P = onbDefaults({ name: 'Asha', age: 31, wake: '07:00', goals: ['sleep'], weight: 58 });
    expect(P).toMatchObject({ name: 'Asha', age: 31, wake: '07:00', goals: ['sleep'], weight: 58 });
  });
});

describe('steps', () => {
  it('first run puts language, privacy and notifications around DLN steps', () => {
    expect(parnSteps('first', [])).toEqual(['language', 'welcome', 'privacy', 'goals', 'body', 'activity', 'rhythm', 'notify', 'extra', 'plan']);
  });
  it('rank only shows with two or more goals', () => {
    expect(parnSteps('first', ['water'])).not.toContain('rank');
    expect(parnSteps('first', ['water', 'sleep'])).toContain('rank');
  });
  it('redo starts at goals and skips language, welcome, privacy and notifications', () => {
    expect(parnSteps('redo', ['water', 'sleep'])).toEqual(['goals', 'rank', 'body', 'activity', 'rhythm', 'extra', 'plan']);
  });
  it('keeps the step by id when rank comes and goes', () => {
    const before = parnSteps('first', ['a', 'b']);
    const after = parnSteps('first', ['a']);
    expect(stepIndexOf(after, 'body', 5)).toBe(after.indexOf('body'));
    expect(before.indexOf('body')).toBe(after.indexOf('body') + 1);
    expect(stepIndexOf(after, 'rank', 4)).toBe(4);
  });
});

describe('buttons', () => {
  it('follow DLN: no Back on the first step, no Skip on welcome or plan, no Skip all on plan', () => {
    expect(onbButtons(0, 'goals', 'redo')).toEqual({ back: false, skip: true, skipAll: true, next: 'continue' });
    expect(onbButtons(6, 'plan', 'redo')).toEqual({ back: true, skip: false, skipAll: false, next: 'start' });
    expect(onbButtons(1, 'welcome', 'first', false).next).toBe('go');
    expect(onbButtons(1, 'welcome', 'first', false).skip).toBe(false);
  });
  it('Parn steps: no Skip, and Skip all only after privacy is read', () => {
    expect(onbButtons(0, 'language', 'first', false)).toMatchObject({ skip: false, skipAll: false });
    expect(onbButtons(2, 'privacy', 'first', false)).toMatchObject({ skip: false, skipAll: false, next: 'understand' });
    expect(onbButtons(7, 'notify', 'first', true)).toMatchObject({ skip: false, skipAll: true, next: 'allow' });
    expect(onbButtons(3, 'goals', 'first', true).skipAll).toBe(true);
    expect(onbButtons(3, 'goals', 'first', false).skipAll).toBe(false);
  });
  it('draws dots', () => {
    expect(onbDots(4, 1)).toEqual(['done', 'on', '', '']);
  });
});

describe('next, back and skip', () => {
  it('leaving body marks the weight as given and resets the plan water', () => {
    const steps = parnSteps('redo', []);
    const r = onbNext({ ...P0, water: 3000 }, steps.indexOf('body'), 'redo');
    expect(r.P.touched.weight).toBe(1);
    expect(r.P.water).toBeNull();
    expect(steps[r.step]).toBe('activity');
  });
  it('stops at the last step', () => {
    const last = parnSteps('redo', []).length - 1;
    expect(onbNext(P0, last, 'redo').step).toBe(last);
    expect(onbSkip([], last, 'redo')).toBe(last);
    expect(onbBack(0)).toBe(0);
    expect(onbBack(3)).toBe(2);
  });
  it('toggles and moves goals', () => {
    expect(toggleGoal(['water'], 'sleep')).toEqual(['water', 'sleep']);
    expect(toggleGoal(['water', 'sleep'], 'water')).toEqual(['sleep']);
    expect(moveGoal(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveGoal(['a', 'b', 'c'], 2, -5)).toEqual(['c', 'a', 'b']);
  });
});

describe('plan', () => {
  it('shows the standard goal until the weight was given', () => {
    expect(planView(P0)).toEqual({ water: 2500, waterNote: 'standard', catsHead: 'see' });
    expect(planView({ ...P0, weight: 80, touched: { weight: 1 } })).toMatchObject({ water: 3000, waterNote: 'fromWeight' });
  });
  it('clamps the stepper to 500..6000', () => {
    expect(planWater(250)).toBe(500);
    expect(planWater(6250)).toBe(6000);
  });
  it('picks categories from goals', () => {
    expect(visibleCats({ goals: [] })).toEqual({ water: 1, food: 1, notes: 1, medicines: 1, sleep: 1, weight: 1 });
    expect(visibleCats({ goals: ['digestion'] })).toEqual({ water: 1, food: 1, notes: 1, fibre: 1, stool: 1, symptoms: 1 });
    expect(planCats({ goals: [] })).not.toContain('gudlax');
  });
  it('a person’s switch wins over the plan, and water stays on', () => {
    expect(catOn({ goals: [], show: { sleep: false } }, 'sleep')).toBe(false);
    expect(catOn({ goals: [], show: { stool: true } }, 'stool')).toBe(true);
    expect(catOn({ goals: [], show: { water: false } }, 'water')).toBe(true);
  });
});

describe('AI plan', () => {
  it('builds a prompt with goals in order and the person’s words', () => {
    const p = aiPlanPrompt({ ...P0, goals: ['sleep', 'water'], extra: 'I say "hi"' });
    expect(p).toContain('Sleep better, Drink more water');
    expect(p).toContain("I say 'hi'");
    expect(aiPlanRequest(P0).contents[0].role).toBe('user');
    expect(aiPlanRequest(P0).generationConfig.temperature).toBe(0.3);
  });
  it('reads a good answer and drops bad ones', () => {
    const r = parseAiPlan(JSON.stringify({ keep: ['Sleep'], categories: [{ name: 'Coffee', keywords: ['Coffee'] }, { nope: 1 }] }));
    expect(r.aiPlan).toMatchObject({ sleep: true, food: false });
    expect(r.aiCats).toEqual([{ name: 'Coffee', keywords: ['coffee'] }]);
    expect(parseAiPlan('{"keep":[]}').aiPlan?.food).toBe(true);
    expect(parseAiPlan('not json').aiPlan).toBeNull();
    expect(parseAiPlan('null').aiPlan).toBeNull();
  });
  it('a good answer clears the plan switches; no answer clears the AI picks', () => {
    const P = withAiPlan({ ...P0, show: { food: false } }, '{"keep":["weight"],"categories":[]}');
    expect(P.show).toEqual({});
    expect(planCats(P)).toEqual(['water', 'weight', 'notes']);
    expect(withAiPlan(P, null).aiPlan).toBeNull();
    expect(clearAiPlan(P).aiPlan).toBeNull();
  });
});

describe('finish', () => {
  it('feeds the same profile fields as before and keeps body data on the phone', () => {
    const P = { ...P0, name: ' Asha ', weight: 80, activity: 'active', goals: ['gain'], touched: { weight: 1 as const } };
    const r = onbResult(P);
    expect(r.profile).toEqual({ name: 'Asha', age: 25, wake_time: '06:30', sleep_time: '23:00', daily_goal_ml: 3250, breakfast_time: '08:30', lunch_time: '13:00', dinner_time: '20:30' });
    expect(r.stored).toEqual({ goals: ['gain'], height: 170, weight: 80, activity: 'active', extra: '', cats: ['water', 'food', 'weight', 'notes'] });
    expect(onbResult({ ...P0, water: 4500 }).profile.daily_goal_ml).toBe(4500);
    expect(onbResult(P0).profile.name).toBeUndefined();
  });
  it('reads the phone record and the draft back safely', () => {
    expect(readStored(JSON.stringify({ goals: ['water', 'x'], weight: 70, height: 999, activity: 'active' }))).toEqual({ goals: ['water'], weight: 70, activity: 'active' });
    expect(readStored('bad')).toEqual({});
    expect(readDraft(JSON.stringify({ P: { ...P0, goals: ['sleep'] }, stepId: 'body', privacyRead: true }))).toMatchObject({ stepId: 'body', privacyRead: true, P: { goals: ['sleep'] } });
    expect(readDraft(JSON.stringify({ P: P0, stepId: 'nope' }))).toBeNull();
    expect(readDraft(null)).toBeNull();
  });
  it('checks wake and bed differ', () => {
    expect(rhythmError({ wake: '07:00', bed: '07:00' })).toBe('sameTimes');
    expect(rhythmError({ wake: '07:00', bed: '23:00' })).toBeNull();
  });
});

describe('look', () => {
  it('is DLN cream for every theme except Volcano’s orange accent', () => {
    expect(onbLook('forest')).toEqual(onbLook('himalaya'));
    expect(onbLook('forest').bgTop).toBe('#fefae0');
    expect(onbLook('volcano').accent).toBe('#e8641a');
  });
});
