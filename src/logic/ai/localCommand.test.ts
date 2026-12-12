import { localCommand } from './localCommand';
import { classifyPrompt, readClassify } from './classify';
import type { StateSnapshot } from './actions';
import { DEFAULT_UNITS } from '../waterParse';

const T = '2026-12-12';
const Y = '2026-12-11';
const s: StateSnapshot = {
  categories: [{ id: 'water', name: 'Water' }, { id: 'food', name: 'Food' }],
  logs: [
    { id: 'a', day: Y, editable: true, text: 'rice and dal', cat: 'food', time: '20:00' },
    { id: 'b', day: T, editable: true, text: 'rice', cat: 'food', time: '13:00' },
    { id: 'c', day: T, editable: true, text: 'poha', cat: 'food', time: '08:40' },
  ],
  todos: [],
  reminders: [],
  times: { wake: '07:00', bed: '23:00', breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  waterGoalMl: 2500,
  waterPlanOn: false,
  units: DEFAULT_UNITS,
  bottleOpen: false,
  name: '',
  ui: { mode: 'system', text_size: 'normal', vibration: 'on', water_sound: 'off' },
  customCategoryCount: 0,
};
const run = (t: string) => localCommand(t, s, T, Y);

describe('localCommand', () => {
  it('ignores normal lines', () => {
    expect(run('2 roti')).toBeNull();
  });
  it('sets times and goals', () => {
    expect(run('please set wake time to 6:30')).toMatchObject({ plans: [{ action: 'set_times', after: { wake: '06:30' } }] });
    expect(run('change water goal to 3 l')).toMatchObject({ plans: [{ action: 'set_water_goal', after: { goalMl: 3000 } }] });
    expect(run('turn on the water plan')).toMatchObject({ plans: [{ action: 'water_plan', after: { on: true } }] });
    expect(run('switch to dark mode')).toMatchObject({ plans: [{ after: { mode: 'dark' } }] });
    expect(run('turn vibration')).toEqual({ ask: 'onOrOff', key: 'vibration' });
  });
  it('finds the entry to change', () => {
    expect(run('delete rice')).toMatchObject({ ask: 'whichEntry' });
    expect(run('delete the last rice')).toMatchObject({ plans: [{ action: 'log_delete', args: { id: 'b' } }] });
    expect(run('change poha time to 9')).toMatchObject({ plans: [{ action: 'log_edit', after: { time: '09:00' } }] });
    expect(run('delete my reminders')).toBeNull();
  });
});

describe('classify', () => {
  const cats = [{ id: 'food', name: 'Food', keywords: ['rice'] }, { id: 'fibre', name: 'Fibre', keywords: [], hidden: true }];
  it('builds the prompt from visible categories', () => {
    const p = classifyPrompt('ate "khichdi"', cats);
    expect(p).toContain('- food: Food; words: rice');
    expect(p).not.toContain('fibre');
    expect(p).toContain("Line: \"ate 'khichdi'\"");
  });
  it('reads only known ids', () => {
    expect(readClassify('{"category":"Food"}', cats)).toBe('food');
    expect(readClassify({ category: 'fibre' }, cats)).toBeNull();
    expect(readClassify({ category: 'unsure' }, cats)).toBeNull();
    expect(readClassify('nope', cats)).toBeNull();
  });
});
