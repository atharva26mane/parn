import i18n from '../i18n';
import { describeOp, notSureText, signalNote } from './describe';

const t = i18n.t.bind(i18n);

describe('+ sheet words', () => {
  it('describes each kind of save in plain words', () => {
    const at = new Date(2026, 11, 12, 13, 10);
    expect(describeOp(t, { table: 'water', ml: 250, at })).toEqual({ title: 'Water, 250 ml', sub: 'At 13:10' });
    expect(describeOp(t, { table: 'food', meal: 'lunch', text: 'dal rice', at: null }).title).toBe('Lunch: dal rice');
    expect(describeOp(t, { table: 'activity', kind: 'walk', minutes: 20, at: null }).title).toBe('Walk, 20 min');
    expect(describeOp(t, { table: 'todo', title: 'Call Mum', due: 'tomorrow' }).sub).toBe('Tomorrow');
    expect(describeOp(t, { table: 'reminder', title: 'Meds', time: '21:00', repeat: 'daily' }).sub).toBe('Every day at 21:00');
  });

  it('explains every not-sure reason', () => {
    for (const why of ['empty', 'question', 'compound', 'negation', 'weight'] as const) expect(notSureText(t, why)).not.toMatch(/add\.notSure/);
  });

  it('turns a Track signal into a short note', () => {
    expect(signalNote(t, { thirst: 2, headache: 1, urine: 4, mood: 3, note: 'Long day' })).toBe('How I feel: thirst a lot, headache a little. Urine shade 5 of 8. Mood good. Long day.');
  });
});
