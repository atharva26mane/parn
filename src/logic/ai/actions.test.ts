import { isRefusal, normalizeAction, planAction, type StateSnapshot } from './actions';
import { DEFAULT_UNITS } from '../waterParse';

const state: StateSnapshot = {
  categories: [
    { id: 'water', name: 'Water' },
    { id: 'food', name: 'Food' },
    { id: 'medicines', name: 'Medicines' },
  ],
  logs: [
    { id: 'l1', day: '2026-12-12', editable: true, text: '2 roti', cat: 'food', time: '13:10' },
    { id: 'l2', day: '2026-10-01', editable: false, text: 'old', cat: 'food', time: '09:00' },
  ],
  todos: [{ id: 't1', text: 'buy milk', when: 'today', time: '' }],
  reminders: [{ id: 'r1', label: 'tablet', time: '08:00', days: [], on: true }],
  times: { wake: '07:00', bed: '23:00', breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  waterGoalMl: 2500,
  waterPlanOn: true,
  units: DEFAULT_UNITS,
  bottleOpen: false,
  name: 'Badshah',
  ui: { mode: 'system', text_size: 'normal', vibration: 'on', water_sound: 'off' },
  customCategoryCount: 0,
};

describe('normalizeAction', () => {
  it('maps aliases and setting keys', () => {
    expect(normalizeAction({ name: 'Set Wake Time', args: { value: '6:30' } })).toEqual({ name: 'set_times', args: { value: '6:30', wake: '6:30' } });
    expect(normalizeAction({ name: 'setting_set', args: { key: 'water goal', value: 3000 } })).toEqual({ name: 'set_water_goal', args: { ml: 3000 } });
    expect(normalizeAction({ name: 'toggle_water_plan', args: { value: 'off' } }).args.on).toBe(false);
  });
});

describe('planAction', () => {
  it('edits a log time', () => {
    const r = planAction({ name: 'log_edit', args: { id: 'l1', time: '1:30 pm' } }, state);
    expect(r).toEqual({ action: 'log_edit', args: { id: 'l1', time: '1:30 pm' }, before: { time: '13:10' }, after: { time: '13:30' }, times: ['13:30'] });
  });

  it.each([
    [{ name: 'log_edit', args: { id: 'l2', time: '10:00' } }, 'notFound'],
    [{ name: 'log_edit', args: { id: 'l1' } }, 'nothingToChange'],
    [{ name: 'log_edit', args: { id: 'l1', category: 'sleep' } }, 'category'],
    [{ name: 'log_edit', args: { id: 'l1', time: '13:10' } }, 'alreadySo'],
    [{ name: 'set_water_goal', args: { ml: 9000 } }, 'goalHigh'],
    [{ name: 'set_water_goal', args: { ml: 2500 } }, 'alreadySo'],
    [{ name: 'set_times', args: { lunch: '7' } }, 'mealOrder'],
    [{ name: 'set_times', args: { wake: '11 pm' } }, 'wakeIsBed'],
    [{ name: 'signal_save', args: { kind: 'urine', level: 4 } }, 'signalLevel'],
    [{ name: 'setting_set', args: { key: 'theme', value: 'pink' } }, 'notFromChat'],
    [{ name: 'delete_everything', args: {} }, 'notFromChat'],
    [{ name: 'category_hide', args: { id: 'water', hide: true } }, 'waterAlwaysOn'],
  ])('refuses %j with %s', (a, err) => {
    const r = planAction(a, state);
    expect(isRefusal(r) && r.err).toBe(err);
  });

  it('changes times, goal, settings and categories', () => {
    expect(planAction({ name: 'set_times', args: { bed: '11:30' } }, state)).toMatchObject({ after: { bed: '23:30' } });
    expect(planAction({ name: 'set_water_goal', args: { ml: 3000 } }, state)).toMatchObject({ before: { goalMl: 2500 }, after: { goalMl: 3000 } });
    expect(planAction({ name: 'setting_set', args: { key: 'text_size', value: 'big' } }, state)).toMatchObject({ after: { text_size: 'large' } });
    expect(planAction({ name: 'todo_edit', args: { id: 't1', when: 'tomorrow' } }, state)).toMatchObject({ after: { when: 'tomorrow' } });
    expect(planAction({ name: 'reminder_edit', args: { id: 'r1', repeat: 'weekdays' } }, state)).toMatchObject({ after: { days: [1, 2, 3, 4, 5] } });
    expect(planAction({ name: 'category_add', args: { name: 'Fibre', keywords: ['Chia', 'x'] } }, state)).toMatchObject({ after: { name: 'Fibre', keywords: ['chia'] } });
    expect(planAction({ name: 'log_edit', args: { id: 'l1', category: 'water', text: 'half litre' } }, state)).toMatchObject({ after: { text: 'water 500ml', cat: 'water' } });
  });
});
