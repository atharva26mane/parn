import { planReminders } from './planner';
import { cancelAllWaterReminders, reconcile, type Content, type NotificationsApi, type ScheduledInfo } from './scheduler';
import type { PlanSettings } from '../plan';

const base: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (hhmm: string, day = '2026-03-10') => new Date(`${day}T${hhmm}:00`);

function fakeApi(initial: ScheduledInfo[] = []) {
  const store = new Map<string, ScheduledInfo>(initial.map((n) => [n.id, n]));
  const calls = { schedule: 0, cancel: 0 };
  const api: NotificationsApi = {
    listScheduled: async () => [...store.values()],
    schedule: async (i) => { calls.schedule += 1; store.set(i.id, { id: i.id, at: i.at.getTime(), ml: i.ml, lang: i.lang }); },
    cancel: async (ids) => { calls.cancel += 1; ids.forEach((id) => store.delete(id)); },
  };
  return { api, store, calls };
}
const content = (ml: number): Content => ({ title: 'Parn', body: `Time for a sip: ${ml} ml` });
const opts = (over: Partial<{ lang: string; keepSnoozes: boolean }> = {}) => ({ userId: 'u', lang: 'en', keepSnoozes: true, content, ...over });
const plan = (now: string, logs: { loggedAt: Date; ml: number }[] = [], enabled = true) => planReminders({ now: at(now), settings: base, logs, enabled });

it('schedules one notification per reminder', async () => {
  const f = fakeApi();
  const p = plan('13:30');
  await reconcile(f.api, p.reminders, opts());
  expect(f.store.size).toBe(p.reminders.length);
});

it('running twice leaves no duplicates and schedules nothing new', async () => {
  const f = fakeApi();
  const p = plan('13:30');
  await reconcile(f.api, p.reminders, opts());
  const before = f.calls.schedule;
  await reconcile(f.api, p.reminders, opts());
  expect(f.calls.schedule).toBe(before);
  expect(f.store.size).toBe(p.reminders.length);
});

it('after a log the amounts change and no slot is duplicated', async () => {
  const f = fakeApi();
  await reconcile(f.api, plan('13:30').reminders, opts());
  const p2 = plan('13:35', [{ loggedAt: at('13:34'), ml: 500 }]);
  await reconcile(f.api, p2.reminders, opts());
  expect(f.store.size).toBe(p2.reminders.length);
  const first = p2.reminders[0];
  expect(f.store.get(first.id)?.ml).toBe(first.ml);
});

it('goal reached cancels the rest of today but keeps tomorrow', async () => {
  const f = fakeApi();
  await reconcile(f.api, plan('13:30').reminders, opts());
  const done = plan('13:40', [{ loggedAt: at('13:35'), ml: 2500 }]);
  await reconcile(f.api, done.reminders, opts({ keepSnoozes: done.keepSnoozes }));
  const ids = [...f.store.keys()];
  expect(ids.some((id) => id.includes('2026-03-10'))).toBe(false);
  expect(ids.some((id) => id.includes('2026-03-11'))).toBe(true);
});

it('a language change re-creates the reminders with the new language', async () => {
  const f = fakeApi();
  const p = plan('13:30');
  await reconcile(f.api, p.reminders, opts());
  await reconcile(f.api, p.reminders, opts({ lang: 'hi' }));
  expect([...f.store.values()].every((n) => n.lang === 'hi')).toBe(true);
  expect(f.store.size).toBe(p.reminders.length);
});

it('a snooze stays only while snoozes are kept', async () => {
  const snooze: ScheduledInfo = { id: 'water:snooze:water:2026-03-10:1400', at: at('14:15').getTime(), ml: 150, lang: 'en' };
  const kept = fakeApi([snooze]);
  await reconcile(kept.api, plan('13:30').reminders, opts());
  expect(kept.store.has(snooze.id)).toBe(true);
  const dropped = fakeApi([snooze]);
  await reconcile(dropped.api, plan('13:30').reminders, opts({ keepSnoozes: false }));
  expect(dropped.store.has(snooze.id)).toBe(false);
});

it('ignores notifications that are not water reminders', async () => {
  const f = fakeApi([{ id: 'other:thing', at: 1, ml: 0, lang: '' }]);
  await reconcile(f.api, plan('13:30').reminders, opts());
  expect(f.store.has('other:thing')).toBe(true);
});

describe('turning the "Water reminders" switch off', () => {
  it('cancels ALL scheduled water reminders: today, tomorrow and snoozed', async () => {
    const f = fakeApi([{ id: 'water:snooze:water:2026-03-10:1400', at: at('14:15').getTime(), ml: 150, lang: 'en' }]);
    await reconcile(f.api, plan('13:30').reminders, opts());
    expect(f.store.size).toBeGreaterThan(5);
    await cancelAllWaterReminders(f.api);
    expect(f.store.size).toBe(0);
  });

  it('a re-plan while off schedules nothing and clears leftovers', async () => {
    const f = fakeApi();
    await reconcile(f.api, plan('13:30').reminders, opts());
    const off = plan('13:30', [], false);
    await reconcile(f.api, off.reminders, opts({ keepSnoozes: off.keepSnoozes }));
    expect(f.store.size).toBe(0);
  });

  it('does not touch notifications that are not water reminders', async () => {
    const f = fakeApi([{ id: 'other:thing', at: 1, ml: 0, lang: '' }]);
    await reconcile(f.api, plan('13:30').reminders, opts());
    await cancelAllWaterReminders(f.api);
    expect([...f.store.keys()]).toEqual(['other:thing']);
  });
});
