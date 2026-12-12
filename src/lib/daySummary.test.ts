import { daySummaryText } from './daySummary';

const t = ((k: string, o?: Record<string, unknown>) => (o ? `${k}${JSON.stringify(o)}` : k)) as never;
const base = { user_id: 'u', created_at: '', updated_at: '', deleted_at: null };
describe('daySummaryText', () => {
  it('lists water, meals, activity and to-dos, and never body signals', () => {
    const text = daySummaryText(t, {
      dayLabel: 'Sat 5 Dec', goalMl: 2500,
      water: [{ ...base, id: 'w', drink_type: 'water', amount_ml: 250, logged_at: new Date(2026, 11, 5, 9, 0).toISOString() }],
      food: [{ ...base, id: 'f', day_key: 'd', meal: 'lunch', late: 1, text: 'Dal rice', fullness: null, logged_at: '' }],
      activity: [{ ...base, id: 'a', day_key: 'd', kind: 'walk', minutes: 30, logged_at: '' }],
      todos: [{ ...base, id: 't', day_key: 'd', title: 'Pay bill', due: 'today', due_day_key: 'd', done: 1, done_at: null }],
      checkIn: null,
    });
    expect(text).toContain('09:00 250 ml');
    expect(text).toContain('Dal rice');
    expect(text).toContain('- [x] Pay bill');
    expect(text).not.toContain('body');
  });
});
