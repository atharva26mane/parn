import { activityOf, mealFor, saveOp, timeToday } from './cardSave';

const now = new Date(2026, 11, 12, 14, 0);

describe('saveOp', () => {
  it('maps each kind of card to its table', () => {
    expect(saveOp({ kind: 'entry', cat: 'water', text: 'water 250ml', time: null, ml: 250 }, now)).toEqual({ table: 'water', ml: 250, at: null });
    expect(saveOp({ kind: 'entry', cat: 'food', text: 'dal rice', time: null }, now)).toMatchObject({ table: 'food', meal: 'lunch', text: 'dal rice' });
    expect(saveOp({ kind: 'entry', cat: 'medicines', text: 'vitamin d', time: null }, now)).toMatchObject({ table: 'supplement', name: 'vitamin d' });
    expect(saveOp({ kind: 'entry', cat: 'activity', text: 'walk 20 min', time: null }, now)).toMatchObject({ table: 'activity', kind: 'walk', minutes: 20 });
    expect(saveOp({ kind: 'entry', cat: 'symptoms', text: 'headache', time: null }, now)).toMatchObject({ table: 'note', text: 'headache' });
    expect(saveOp({ kind: 'todo', text: 'call mom', when: 'tomorrow', time: '' }, now)).toEqual({ table: 'todo', title: 'Call mom', due: 'tomorrow' });
    // "This month" and "in 2 weeks" keep their own due now (Phase 5).
    expect(saveOp({ kind: 'todo', text: 'pay rent', when: 'month', time: '' }, now)).toMatchObject({ due: 'month' });
    expect(saveOp({ kind: 'todo', text: 'renew pass', when: '2weeks', time: '' }, now)).toMatchObject({ due: '2weeks' });
    expect(saveOp({ kind: 'reminder', text: 'meds', time: '21:00', repeat: 'daily' }, now)).toEqual({ table: 'reminder', title: 'Meds', time: '21:00', repeat: 'daily' });
    expect(saveOp({ kind: 'reminder', text: 'meds', time: '21:00', repeat: 'tomorrow' }, now)).toMatchObject({ repeat: 'once' });
  });
  it('uses the typed time for the meal', () => {
    expect(saveOp({ kind: 'entry', cat: 'food', text: 'poha', time: '08:30' }, now)).toMatchObject({ meal: 'breakfast' });
  });
});

describe('helpers', () => {
  it('reads a time earlier today and refuses one still to come', () => {
    const d = timeToday('09:15', now)!;
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([12, 9, 15]);
    expect(timeToday('18:00', now)).toBeNull();
    expect(timeToday(null, now)).toBeNull();
  });
  it('after midnight, a late evening time is last night', () => {
    const d = timeToday('23:30', new Date(2026, 11, 13, 1, 0))!;
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([12, 23, 30]);
  });
  it('finds the meal from words first, then the hour', () => {
    expect(mealFor('dinner leftovers', new Date(2026, 11, 12, 9))).toBe('dinner');
    expect(mealFor('chai', new Date(2026, 11, 12, 17))).toBe('snack');
    expect(mealFor('chai', new Date(2026, 11, 12, 22))).toBe('dinner');
  });
  it('reads activity kind and length', () => {
    expect(activityOf('gym 1 hour')).toEqual({ kind: 'gym', minutes: 60 });
    expect(activityOf('yoga')).toEqual({ kind: 'other', minutes: 30 });
    expect(activityOf('run 900 min')).toEqual({ kind: 'run', minutes: 600 });
  });
});
