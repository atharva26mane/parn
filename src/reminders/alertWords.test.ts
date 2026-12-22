import '../i18n';
import { planBottleNote, planBottleReminders } from './bottle';
import { planReminders, slotHasMeal } from './planner';
import { reconcile, type NotificationsApi, type ScheduledInfo } from './scheduler';
import { bottleBody, contentFor, snoozeDropped } from './sync';
import { nudgeWords, planTodoNudges } from './todoAlerts';
import { alertTarget } from './useReminders';
import type { PlanSettings } from '../plan';

jest.mock('expo-notifications', () => ({ setNotificationHandler: () => undefined, AndroidImportance: { HIGH: 4, DEFAULT: 3 }, SchedulableTriggerInputTypes: { DATE: 'date' } }));
jest.mock('../widget/refresh', () => ({ refreshWidget: async () => undefined, refreshWidgetsAfterAlert: async () => undefined }));
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const settings: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (hhmm: string, day = '2026-03-10') => new Date(`${day}T${hhmm}:00`);

describe('water sip words (Daily Log Next)', () => {
  it('says the amount in the title and the cup size in the body', () => {
    expect(contentFor('en', 250)).toEqual({ title: 'Water: 250 ml', body: 'A glass.' });
  });

  it('adds the meal hour and today\'s first reason', () => {
    const c = contentFor('en', 150, { meal: true, note: { kind: 'checkin', pct: 10, goalMl: 2750 } });
    expect(c.body).toBe('A small glass. Meal hour: sips only. Morning check-in: goal +10% (2750 ml).');
  });

  it('follows the app language', () => {
    expect(contentFor('hi', 250).title).toBe('पानी: 250 ml');
  });

  it('marks meal slots and puts the check-in reason on the first sip of today only', () => {
    expect(slotHasMeal(at('13:00'), 60, ['13:30'])).toBe(true);
    expect(slotHasMeal(at('12:00'), 60, ['13:30'])).toBe(false);
    const plan = planReminders({ now: at('09:10'), settings, logs: [], enabled: true, extras: { meals: ['13:30'], checkin: { thirst: 2 } } });
    expect(plan.reminders[0].note).toEqual({ kind: 'checkin', pct: 10, goalMl: expect.any(Number) });
    expect(plan.reminders.filter((r) => r.note)).toHaveLength(1);
    expect(plan.reminders.find((r) => r.id.endsWith('2026-03-10:1300'))?.meal).toBe(true);
  });
});

describe('bottle words and the "Finished it?" nudge', () => {
  it('says the mark, or just the amount for a catch-up step', () => {
    expect(bottleBody({ lang: 'en', ml: 250, mark: 3 })).toBe('Drink to mark 3 (250 ml)');
    expect(bottleBody({ lang: 'en', ml: 150, mark: 4, catchUp: true })).toBe('Drink 150 ml');
  });

  it('marks the steps after a catch-up plan', () => {
    const start = at('10:00').getTime();
    const open = { start, size: 1000, by: start + 120 * 60_000, byAuto: true, done: 0, re: { at: start + 30 * 60_000, to: start + 150 * 60_000, base: 250, kept: 1, gap: 20 } };
    const steps = planBottleReminders(open, start + 31 * 60_000);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.every((s) => s.catchUp)).toBe(true);
  });

  it('nudges 3 hours after the start, once, and not for an old bottle', () => {
    const start = at('10:00').getTime();
    const open = { start, size: 1000, by: start + 120 * 60_000, byAuto: true, done: 0 };
    expect(planBottleNote(open, start)).toEqual({ id: `bottle:note:${start}`, at: new Date(start + 3 * 3600_000) });
    expect(planBottleNote(open, start + 3 * 3600_000)).toBeNull();
    expect(planBottleNote(null, start)).toBeNull();
  });
});

describe('snooze rules (Daily Log Next ReminderCore)', () => {
  const now = at('14:00');
  it('drops a snooze when you drank since its first alert, or when it is over an hour late', () => {
    expect(snoozeDropped(at('13:30').getTime(), at('14:10').getTime(), at('13:45'), now)).toBe(true);
    expect(snoozeDropped(at('13:30').getTime(), at('14:10').getTime(), at('13:00'), now)).toBe(false);
    expect(snoozeDropped(undefined, at('12:50').getTime(), null, now)).toBe(true);
    expect(snoozeDropped(undefined, at('14:10').getTime(), null, now)).toBe(false);
  });

  it('reconcile drops those snoozes and re-sends alerts whose words changed', async () => {
    const store = new Map<string, ScheduledInfo>([
      ['water:snooze:water:2026-03-10:1300', { id: 'water:snooze:water:2026-03-10:1300', at: at('14:05').getTime(), ml: 100, lang: 'en', firstAt: 1 }],
    ]);
    let sent = 0;
    const api: NotificationsApi = {
      listScheduled: async () => [...store.values()],
      schedule: async (i) => { sent += 1; store.set(i.id, { id: i.id, at: i.at.getTime(), ml: i.ml, lang: i.lang, text: `${i.title}|${i.body}` }); },
      cancel: async (ids) => ids.forEach((id) => store.delete(id)),
      textOf: (_at, c) => `${c.title}|${c.body}`,
    };
    const plan = planReminders({ now, settings, logs: [], enabled: true });
    const opts = { userId: 'u', lang: 'en', keepSnoozes: true, content: (ml: number) => ({ title: `W${ml}`, body: 'b' }), dropSnooze: (n: ScheduledInfo) => !!n.firstAt };
    await reconcile(api, plan.reminders, opts);
    expect(store.has('water:snooze:water:2026-03-10:1300')).toBe(false);
    const first = sent;
    await reconcile(api, plan.reminders, opts);
    expect(sent).toBe(first);
    await reconcile(api, plan.reminders, { ...opts, content: (ml: number) => ({ title: `Water ${ml}`, body: 'b' }) });
    expect(sent).toBe(first * 2);
  });
});

describe('to-do morning and evening nudges', () => {
  const row = (due: string, done = 0) => ({ due_day_key: due, done, deleted_at: null });
  it('wake + 45 min and 18:30 while today\'s to-dos are open, and tomorrow\'s morning for planned ones', () => {
    const now = new Date(2026, 11, 13, 6, 0);
    const n = planTodoNudges([row('2026-12-13'), row('2026-12-12'), row('2026-12-13', 1), row('2026-12-14')], now, '07:00');
    expect(n.map((x) => [x.kind, x.at.getHours(), x.at.getMinutes(), x.count])).toEqual([['am', 7, 45, 2], ['pm', 18, 30, 2], ['next', 7, 45, 1]]);
    expect(n[2].at.getDate()).toBe(14);
  });

  it('skips a nudge whose time has passed, and none without open to-dos', () => {
    expect(planTodoNudges([row('2026-12-13')], new Date(2026, 11, 13, 12, 0), '07:00').map((x) => x.kind)).toEqual(['pm']);
    expect(planTodoNudges([], new Date(2026, 11, 13, 6, 0), '07:00')).toEqual([]);
  });

  it('has Daily Log Next\'s words', () => {
    expect(nudgeWords('en', { kind: 'am', count: 2 })).toEqual({ title: 'Your to-do today', body: '2 tasks are waiting. Open Parn to see them.' });
    expect(nudgeWords('en', { kind: 'pm', count: 1 })).toEqual({ title: 'Still to do today', body: '1 task is still open.' });
  });
});

describe('a tap on an alert opens its screen', () => {
  it('reads `go` from the alert, and goes Home for one without', () => {
    expect(alertTarget({ go: 'water' })).toBe('water');
    expect(alertTarget({ kind: 'todo', go: 'todo' })).toBe('todo');
    expect(alertTarget({ go: 'reminders' })).toBe('reminders');
    expect(alertTarget({ go: 'meds' })).toBe('meds');
    expect(alertTarget({ go: 'elsewhere' })).toBe('home');
    expect(alertTarget(null)).toBe('home');
  });
});
