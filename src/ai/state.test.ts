import { DEFAULT_UNITS } from '../logic/waterParse';
import { atOf, buildChatState, describeState, realIds } from './state';

const s = buildChatState({
  today: '2026-12-12', yesterday: '2026-12-11',
  todayRows: { water: [{ id: 'w1', amount_ml: 300, logged_at: new Date(2026, 11, 12, 9).toISOString(), created_at: new Date(2026, 11, 12, 9).toISOString() } as never], food: [], meds: [], activity: [], notes: [], sleep: null, feel: [] },
  yesterdayRows: { water: [], food: [], meds: [], activity: [], notes: [{ id: 'n1', text: 'long day', logged_at: new Date(2026, 11, 11, 22).toISOString(), created_at: new Date(2026, 11, 11, 22).toISOString() } as never], sleep: null, feel: [] },
  todos: [], reminders: [], wake: null, bed: null, goalMl: 2000, units: { ...DEFAULT_UNITS }, bottleOpen: false, name: '',
  ui: { mode: 'dark', text_size: 'normal', vibration: 'on', water_sound: 'off' },
});

describe('chat state', () => {
  it('gives logs short ids, oldest first, and counts today\'s water', () => {
    expect(s.ids).toEqual({ L1: { kind: 'log', id: 'n1' }, L2: { kind: 'log', id: 'w1' } });
    expect(s.waterToday).toBe(300);
    expect(describeState(s)).toMatch(/L2 today 09:00 \[water\] water 300ml/);
    expect(describeState(s)).toMatch(/L1 yesterday 22:00 \[notes\] long day/);
  });

  it('swaps short ids for real ones and leaves unknown ones', () => {
    expect(realIds({ id: 'l2' }, s.ids)).toEqual({ id: 'w1' });
    expect(realIds({ id: 'L9' }, s.ids)).toEqual({ id: 'L9' });
  });

  it('puts times before 4 AM on the next calendar day', () => {
    expect(atOf('2026-12-11', '23:30').getDate()).toBe(11);
    expect(atOf('2026-12-11', '01:30').getDate()).toBe(12);
  });
});
