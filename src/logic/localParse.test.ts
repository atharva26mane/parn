import { localParse, stripWhenBits } from './localParse';

const today = '2026-12-12';
const parse = (t: string) => localParse(t, { today });

describe('localParse', () => {
  it('logs plain lines', () => {
    expect(parse('2 idli and sambar')).toEqual({ sure: true, items: [{ kind: 'entry', cat: 'food', text: '2 idli and sambar', time: null }] });
    expect(parse('vitamin d at 9 am')).toEqual({ sure: true, items: [{ kind: 'entry', cat: 'medicines', text: 'vitamin d', time: '09:00' }] });
    expect(parse('250 ml water')).toEqual({ sure: true, items: [{ kind: 'entry', cat: 'water', text: 'water 250ml', time: null, ml: 250 }] });
    expect(parse('weight 64.5 kg')).toMatchObject({ sure: true, items: [{ cat: 'weight' }] });
  });

  it('makes reminders and to-dos', () => {
    expect(parse('remind me to call mom at 6 pm')).toEqual({
      sure: true,
      items: [{ kind: 'reminder', text: 'call mom', time: '18:00', repeat: 'today' }],
    });
    expect(parse('remind me to take tablet at 8 am daily')).toMatchObject({ items: [{ repeat: 'daily', time: '08:00' }] });
    expect(parse('remind me to pay rent tomorrow at 10 am')).toMatchObject({ items: [{ repeat: 'tomorrow', due: '2026-12-13' }] });
    expect(parse('buy milk tomorrow')).toEqual({
      sure: true,
      items: [{ kind: 'todo', text: 'buy milk', when: 'tomorrow', time: '', due: '2026-12-13' }],
    });
    expect(parse('need to clean the fan')).toMatchObject({ items: [{ kind: 'todo', text: 'clean the fan', when: 'today' }] });
  });

  it.each([
    ['', 'empty'],
    ['how much water today?', 'question'],
    ['felt tired after lunch', 'feeling'],
    ['change my water goal', 'command'],
    ['yesterday 2 roti', 'otherDay'],
    ['tablet at 3:45', 'timeUnclear'],
    ['remind me to stretch', 'reminderNoTime'],
    ['did not take tablet', 'negation'],
    ['headache with rice', 'manyCategories'],
    ['something new', 'noKeyword'],
    ['water 5', 'water'],
    ['weight 5 kg', 'weight'],
    ['remind me to call mom and dad at 5 pm', 'compound'],
  ])('is not sure about "%s"', (text, why) => {
    expect(parse(text)).toMatchObject({ sure: false, why });
  });

  it('says why water is unclear', () => {
    expect(parse('1 bottle water')).toEqual({ sure: false, why: 'water', waterWhy: 'bottle' });
  });

  it('strips time words', () => {
    expect(stripWhenBits('call mom at 5:30 pm tomorrow')).toBe('call mom');
  });
});
