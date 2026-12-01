import { createInstance } from 'i18next';
import en from '../i18n/locales/en.json';
import { buildTodaySummary } from './copyToday';
import type { CheckIn, FoodLog, Note, SupplementLog, Todo } from '../db/types';

const base = { user_id: 'u', day_key: '2026-11-29', created_at: '', updated_at: '', deleted_at: null };
const t = createInstance();
beforeAll(async () => { await t.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } }); });

describe('Copy today', () => {
  it('writes a plain text summary of the whole day', () => {
    const text = buildTodaySummary(t.t.bind(t), {
      dayKey: '2026-11-29', waterMl: 1250, goalMl: 2500,
      food: [{ ...base, id: 'f', meal: 'breakfast', late: 1, text: 'poha', logged_at: '' } as FoodLog],
      supplements: [{ ...base, id: 's', name: 'Vitamin D', dose: '1 tablet', logged_at: '' } as SupplementLog],
      notes: [{ ...base, id: 'n', text: 'felt fine', logged_at: '' } as Note],
      todos: [{ ...base, id: 't', title: 'call', due: 'today', due_day_key: '2026-11-29', done: 1, done_at: null } as Todo],
      checkIn: { ...base, sleep_quality: 7, night_wakeups: 0, breakfast: 'yes', energy: 6, status: 'done' } as CheckIn,
    });
    expect(text).toContain('Water: 1250 of 2500 ml');
    expect(text).toContain('- Breakfast (Late): poha');
    expect(text).toContain('- Vitamin D, 1 tablet');
    expect(text).toContain('- felt fine');
    expect(text).toContain('- [x] call');
    expect(text).toContain('Check-in:');
  });
  it('leaves out empty sections and a check-in that was not finished', () => {
    const text = buildTodaySummary(t.t.bind(t), { dayKey: '2026-11-29', waterMl: 0, goalMl: 2500, food: [], supplements: [], notes: [], todos: [], checkIn: null });
    expect(text.split('\n')).toHaveLength(2);
  });
});
