import { planCustom } from './custom';
import type { CustomReminder } from '../db/types';

const base = { user_id: 'u', created_at: '', updated_at: '', deleted_at: null };
const now = new Date(2026, 11, 5, 15, 0);
describe('planCustom', () => {
  it('keeps daily reminders and future one-off reminders, drops past and deleted ones', () => {
    const rows: CustomReminder[] = [
      { ...base, id: 'a', title: 'Vitamins', time: '09:00', repeat: 'daily', once_day_key: null },
      { ...base, id: 'b', title: 'Call', time: '16:30', repeat: 'once', once_day_key: '2026-12-05' },
      { ...base, id: 'c', title: 'Old', time: '10:00', repeat: 'once', once_day_key: '2026-12-05' },
      { ...base, id: 'd', title: 'Gone', time: '18:00', repeat: 'daily', once_day_key: null, deleted_at: 'x' },
    ];
    const plan = planCustom(rows, now);
    expect(plan.map((p) => p.id)).toEqual(['custom:a', 'custom:b']);
    expect(plan[0]).toMatchObject({ kind: 'daily', hour: 9, minute: 0 });
  });
});
