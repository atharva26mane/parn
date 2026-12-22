import i18n from '../i18n';
import { describeOp, notSureText, signalAskMessage, signalNote, signalPlanLine, signalResultTitle, signalResultWords, signalSaveButton } from './describe';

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

describe('Track signal words (DLN SignalSheet)', () => {
  it('names the save button by count, and asks to tap at 0', () => {
    expect(signalSaveButton(t, 0)).toEqual({ label: 'Tap what you notice', disabled: true });
    expect(signalSaveButton(t, 1)).toEqual({ label: 'Save 1 signal', disabled: false });
    expect(signalSaveButton(t, 3).label).toBe('Save 3 signals');
  });

  it('words the result in sheet order and leaves out first steps', () => {
    const w = signalResultWords(t, { urine: 0, headache: 1, sweat: 0, stress: 2, mood: 4 });
    expect(w).toEqual(['urine clear', 'headache mild', 'stress high', 'mood great']);
    expect(signalResultTitle(t, w)).toBe('Urine clear, headache mild, stress high, mood great');
    expect(signalResultTitle(t, [])).toBe('Your note');
  });

  it('writes the Ask AI message and the plan line', () => {
    expect(signalAskMessage(t, ['urine amber'], 'ate late')).toBe('Track signal right now: urine amber. Note: ate late. What should I do in the next hour? Keep it short.');
    expect(signalAskMessage(t, [], '')).toBe('Track signal right now: nothing marked. What should I do in the next hour? Keep it short.');
    const now = new Date(2026, 11, 12, 9, 0);
    expect(signalPlanLine(t, { ml: 150, at: new Date(2026, 11, 12, 10, 0) }, now)).toBe('Next: 150 ml at 10:00');
    expect(signalPlanLine(t, { ml: 150, at: now }, now)).toBe('Next: 150 ml now');
    expect(signalPlanLine(t, null, now)).toBeNull();
  });
});
