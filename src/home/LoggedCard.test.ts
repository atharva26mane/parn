import i18n from '../i18n';
import type { FeelRow, SleepRecord } from '../db/wellbeing';
import { freshKeys, loggedRows } from './LoggedCard';

jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const t = i18n.t.bind(i18n);
const empty = { water: [], food: [], meds: [], activity: [], notes: [] };

describe('Logged today', () => {
  it('lists the sleep record and How I feel answers, newest first', () => {
    const sleep: SleepRecord = { id: 's1', dayKey: '2026-12-12', bed: '23:30', wake: '07:00', hours: 7.5, quality: 4, skipped: false, src: 'welcome', savedAt: '2026-12-12T02:00:00.000Z' };
    const feel: FeelRow = { id: 'f1', user_id: 'u', day_key: '2026-12-12', answers: JSON.stringify({ thirst: 2, urine: 4 }), logged_at: '2026-12-12T05:00:00.000Z', created_at: '', updated_at: '', deleted_at: null };
    const rows = loggedRows(t, { ...empty, sleep, feel: [feel] });
    expect(rows.map((r) => [r.table, r.title])).toEqual([
      ['feel_logs', 'How I feel: thirst a lot. Urine shade 5 of 8.'],
      ['sleep_logs', 'Slept 7 h 30 min, Good'],
    ]);
  });

  it('lists a urine visit by its colour, and swiping it deletes from body signals', () => {
    const urine = { id: 'u1', user_id: 'u', day_key: '2026-12-12', signal: 'urine' as const, level: 2, logged_at: '2026-12-12T08:40:00.000Z', created_at: '', updated_at: '', deleted_at: null };
    const rows = loggedRows(t, { ...empty, urine: [urine] });
    expect(rows.map((r) => [r.table, r.title, r.cat])).toEqual([['body_signals', 'Urine: Dark', 'feel']]);
  });

  it('shows a skipped morning', () => {
    const sleep: SleepRecord = { id: 's1', dayKey: '2026-12-12', bed: null, wake: null, hours: null, quality: null, skipped: true, src: 'welcome', savedAt: '2026-12-12T02:00:00.000Z' };
    expect(loggedRows(t, { ...empty, sleep })[0].title).toBe('Sleep skipped');
  });
});

describe('new log rows flash (DLN DayCards freshIds)', () => {
  it('only rows new since the last draw, at most 3, not on the first draw or a new day', () => {
    expect(freshKeys(null, ['a', 'b'])).toEqual([]);
    expect(freshKeys(['a', 'b'], ['c', 'a', 'b'])).toEqual(['c']);
    expect(freshKeys(['a'], ['b', 'c', 'd', 'e', 'a'])).toEqual([]);
    expect(freshKeys(['a', 'b'], ['x', 'y'])).toEqual([]);
    expect(freshKeys([], ['a'])).toEqual(['a']);
  });
});
