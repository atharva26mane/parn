import { MEAL_DAYS_AHEAD, NOW_DELAY_MS, mealToday, planCustom, type MealCtx } from './custom';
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

describe('planCustom with week days and the switch', () => {
  // now: Saturday 5 Dec 2026, 15:00
  it('drops a switched-off reminder', () => {
    const rows: CustomReminder[] = [{ ...base, id: 'a', title: 'Vitamins', time: '09:00', repeat: 'daily', once_day_key: null, is_on: 0 }];
    expect(planCustom(rows, now)).toEqual([]);
  });

  it('sets a reminder with picked days on those days only, for two weeks', () => {
    const rows: CustomReminder[] = [{ ...base, id: 's', title: 'Stretch', time: '18:30', repeat: 'daily', once_day_key: null, days: '1,3,5' }];
    const plan = planCustom(rows, now);
    expect(plan).toHaveLength(6);
    expect(plan.map((p) => (p.kind === 'date' ? p.at.getDay() : -1))).toEqual([1, 3, 5, 1, 3, 5]);
    expect(plan[0]).toMatchObject({ id: 'custom:s:2026-12-07', kind: 'date', at: new Date(2026, 11, 7, 18, 30) });
  });

  it('skips today when today is picked but the time has passed', () => {
    const rows: CustomReminder[] = [{ ...base, id: 'w', title: 'Walk', time: '09:00', repeat: 'daily', once_day_key: null, days: '6' }];
    expect(planCustom(rows, now).map((p) => p.id)).toEqual(['custom:w:2026-12-12']);
  });

  it('a meal reminder with picked days rings only on those days', () => {
    const rows: CustomReminder[] = [{ ...base, id: 'm', title: 'Pill', time: '13:35', repeat: 'daily', once_day_key: null, meal: 'lunch', meal_side: 'after', meal_gap_min: 20, days: '1' }];
    const ctx: MealCtx = { usual: { breakfast: '08:30', lunch: '13:15', dinner: '20:30' }, logged: () => ({}), fired: () => false };
    expect(planCustom(rows, new Date(2026, 11, 5, 9, 0), ctx).map((p) => p.id)).toEqual(['custom:m:2026-12-07']);
  });
});

describe('planCustom with meal-linked reminders', () => {
  const usual = { breakfast: '08:30', lunch: '13:15', dinner: '20:30' };
  const ctx = (logged: Record<string, Partial<Record<'breakfast' | 'lunch' | 'dinner', Date>>> = {}, fired: string[] = []): MealCtx => ({
    usual,
    logged: (day) => logged[day] ?? {},
    fired: (id, day) => fired.includes(`${id}:${day}`),
  });
  const after: CustomReminder = { ...base, id: 'm', title: 'Pill', time: '13:35', repeat: 'daily', once_day_key: null, meal: 'lunch', meal_side: 'after', meal_gap_min: 20 };
  const before: CustomReminder = { ...base, id: 'b', title: 'Pill', time: '12:45', repeat: 'once', once_day_key: '2026-12-05', meal: 'lunch', meal_side: 'before', meal_gap_min: 30 };
  const morning = new Date(2026, 11, 5, 9, 0);

  it('sets a daily meal reminder one day at a time for a week, at the usual meal plus the gap', () => {
    const plan = planCustom([after], morning, ctx());
    expect(plan).toHaveLength(MEAL_DAYS_AHEAD);
    expect(plan[0]).toMatchObject({ id: 'custom:m:2026-12-05', kind: 'date', at: new Date(2026, 11, 5, 13, 35) });
    expect(plan[6]).toMatchObject({ id: 'custom:m:2026-12-11', at: new Date(2026, 11, 11, 13, 35) });
  });

  it('moves an after-lunch reminder when lunch is logged, with a moved reason', () => {
    const plan = planCustom([after], morning, ctx({ '2026-12-05': { lunch: new Date(2026, 11, 5, 13, 32) } }));
    expect(plan[0]).toMatchObject({ at: new Date(2026, 11, 5, 13, 52), reason: { meal: 'lunch', side: 'after', moved: true } });
    // The next day still uses the usual time.
    expect(plan[1]).toMatchObject({ at: new Date(2026, 11, 6, 13, 35) });
  });

  it('uses each day its own logged meal time', () => {
    const plan = planCustom([after], morning, ctx({ '2026-12-06': { lunch: new Date(2026, 11, 6, 14, 0) } }));
    expect(plan[1]).toMatchObject({ at: new Date(2026, 11, 6, 14, 20) });
  });

  it('fires a before-lunch reminder a few seconds from now when lunch is logged early', () => {
    const now = new Date(2026, 11, 5, 12, 10);
    const plan = planCustom([before], now, ctx({ '2026-12-05': { lunch: new Date(2026, 11, 5, 12, 5) } }));
    expect(plan).toHaveLength(1);
    expect(plan[0].kind === 'date' && plan[0].at.getTime()).toBe(now.getTime() + NOW_DELAY_MS);
  });

  it('skips a before-lunch reminder when it already fired or the meal is over', () => {
    const now = new Date(2026, 11, 5, 12, 50);
    const early = { '2026-12-05': { lunch: new Date(2026, 11, 5, 12, 5) } };
    expect(planCustom([before], now, ctx(early))).toEqual([]);
    const soon = new Date(2026, 11, 5, 12, 10);
    expect(planCustom([before], soon, ctx(early, ['b:2026-12-05']))).toEqual([]);
  });

  it('keeps a before reminder at usual minus the gap when the meal is not logged', () => {
    const plan = planCustom([before], morning, ctx());
    expect(plan[0]).toMatchObject({ id: 'custom:b:2026-12-05', at: new Date(2026, 11, 5, 12, 45), reason: { moved: false } });
  });

  it('drops past days and keeps plain reminders as before', () => {
    const late = new Date(2026, 11, 5, 22, 0);
    const plain: CustomReminder = { ...base, id: 'p', title: 'Stretch', time: '07:00', repeat: 'daily', once_day_key: null };
    const plan = planCustom([after, plain], late, ctx());
    expect(plan.map((p) => p.id)).toEqual([...Array.from({ length: 6 }, (_, i) => `custom:m:2026-12-${String(6 + i).padStart(2, '0')}`), 'custom:p']);
  });
});

describe('mealToday', () => {
  it('gives null for a plain reminder and the reason for a meal reminder', () => {
    const plain: CustomReminder = { ...base, id: 'p', title: 'Stretch', time: '07:00', repeat: 'daily', once_day_key: null };
    const meal: CustomReminder = { ...plain, id: 'm', meal: 'dinner', meal_side: 'after', meal_gap_min: 15 };
    const c: MealCtx = { usual: { breakfast: '08:30', lunch: '13:15', dinner: '20:30' }, logged: () => ({}), fired: () => false };
    expect(mealToday(plain, c, now)).toBeNull();
    expect(mealToday(meal, c, now)).toMatchObject({ meal: 'dinner', side: 'after', gap: 15, at: new Date(2026, 11, 5, 20, 45) });
  });
});
