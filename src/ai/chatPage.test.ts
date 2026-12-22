import { foodChips, helloKey, helloSubKey, mealOfHour, reminderPassed, suggestChips } from './chatPage';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m);

describe('AI page rules', () => {
  it('greets by the time of day', () => {
    expect(helloKey(at(2))).toBe('stillUp');
    expect(helloKey(at(8))).toBe('morning');
    expect(helloKey(at(13))).toBe('afternoon');
    expect(helloKey(at(20))).toBe('evening');
  });

  it('offers yes and skip while cards wait, and nothing else', () => {
    const one = suggestChips({ now: at(10), pending: [{ change: false }], waterTimes: [], empty: false });
    expect(one.map((c) => c.key)).toEqual(['yesOne', 'skip']);
    expect(one[0].text).toBe('yes');
    expect(suggestChips({ now: at(10), pending: [{ change: true }], waterTimes: [], empty: false })[0].key).toBe('yesApply');
    expect(suggestChips({ now: at(10), pending: [{ change: false }, { change: false }], waterTimes: [], empty: false })[0].key).toBe('yesAll');
  });

  it('offers now after a time question, amounts after a water question, and at most 3', () => {
    const t = suggestChips({ now: at(14, 5), lastAiText: 'What time?', pending: [], waterTimes: [14 * 60], empty: false });
    expect(t[0]).toMatchObject({ key: 'now', text: '2:05 pm' });
    const w = suggestChips({ now: at(14), lastAiText: 'How much water? Say it in ml.', pending: [], waterTimes: [], empty: false });
    expect(w.map((c) => c.key)).toEqual(['ml250', 'ml500', 'water']);
  });

  it('offers water only in the day and 2 hours after the last drink', () => {
    expect(suggestChips({ now: at(10), pending: [], waterTimes: [9 * 60], empty: true }).map((c) => c.key)).toEqual(['reminder', 'plan', 'today']);
    expect(suggestChips({ now: at(10), pending: [], waterTimes: [7 * 60], empty: true })[0].key).toBe('water');
    expect(suggestChips({ now: at(23), pending: [], waterTimes: [], empty: true })[0].key).toBe('reminder');
  });

  it('names the meal by hour and splits food words', () => {
    expect([8, 13, 17, 21].map(mealOfHour)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
    expect(foodChips('poha, tea and a banana with honey')).toEqual(['poha', 'tea', 'a banana', 'honey']);
  });

  it('offers goals to plan in plan mode, and yes and skip still win', () => {
    const p = suggestChips({ now: at(10), pending: [], waterTimes: [], empty: true, planMode: true });
    expect(p.map((c) => c.key)).toEqual(['planGain', 'planSleep', 'planWater']);
    expect(p[0].text).toBe('I want to gain 3 kg in 3 months');
    expect(suggestChips({ now: at(10), pending: [{ change: false }], waterTimes: [], empty: false, planMode: true })[0].key).toBe('yesOne');
    expect(suggestChips({ now: at(10), pending: [], waterTimes: [9 * 60], empty: false, planMode: true }).map((c) => c.key)).toEqual(['reminder', 'plan', 'today']);
    expect(helloSubKey(true)).toBe('planHello');
    expect(helloSubKey(false)).toBe('whatHappened');
  });

  it('asks to move a one-time reminder to tomorrow once its time today has gone', () => {
    expect(reminderPassed({ time: '09:00', repeat: 'once' }, at(10))).toBe(true);
    expect(reminderPassed({ time: '10:00', repeat: 'once' }, at(10))).toBe(true);
    expect(reminderPassed({ time: '18:30', repeat: 'once' }, at(10))).toBe(false);
    expect(reminderPassed({ time: '09:00', repeat: 'daily' }, at(10))).toBe(false);
    expect(reminderPassed({ time: '09:00', repeat: 'once', link: { meal: 'lunch' } }, at(10))).toBe(false);
    expect(reminderPassed({ time: '09:00', repeat: 'once' }, at(10), true)).toBe(false);
    // 1 AM is tonight, still ahead; at 2 AM, 1 AM has gone.
    expect(reminderPassed({ time: '01:00', repeat: 'once' }, at(22))).toBe(false);
    expect(reminderPassed({ time: '01:00', repeat: 'once' }, at(2))).toBe(true);
    expect(reminderPassed({ time: '', repeat: 'once' }, at(10))).toBe(false);
  });
});
