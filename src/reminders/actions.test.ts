import { createTestDb } from '../db/testDb';
import { handleDone, handleSnooze, type ActionDeps, type ReminderData } from './actions';
import type { NotificationsApi } from './scheduler';

const data = (over: Partial<ReminderData> = {}): ReminderData => ({ userId: 'u', slot: 'water:2026-03-10:1400', ml: 150, lang: 'en', notAfter: new Date('2026-03-10T21:00:00').getTime(), ...over });

async function setup(nowIso = '2026-03-10T14:00:00') {
  const db = await createTestDb();
  const logged: number[] = [];
  const scheduled: { id: string; at: Date; ml: number }[] = [];
  const dismissed: string[] = [];
  let resyncs = 0;
  const api: NotificationsApi = { listScheduled: async () => [], schedule: async (i) => { scheduled.push({ id: i.id, at: i.at, ml: i.ml }); }, cancel: async () => undefined };
  const deps: ActionDeps = {
    db, api,
    logWater: async (_u, ml) => { logged.push(ml); },
    resync: async () => { resyncs += 1; },
    dismiss: async (id) => { dismissed.push(id); },
    content: (_l, ml) => ({ title: 'Parn', body: `${ml}` }),
    now: () => new Date(nowIso),
  };
  return { deps, logged, scheduled, dismissed, resyncs: () => resyncs };
}

describe('Done', () => {
  it('logs exactly the planned amount once, removes the notification and re-plans', async () => {
    const s = await setup();
    expect(await handleDone(data(), 'n1', s.deps)).toBe(true);
    expect(s.logged).toEqual([150]);
    expect(s.dismissed).toEqual(['n1']);
    expect(s.resyncs()).toBe(1);
  });

  it('tapping Done twice logs once', async () => {
    const s = await setup();
    await handleDone(data(), 'n1', s.deps);
    await handleDone(data(), 'n1', s.deps);
    expect(s.logged).toEqual([150]);
  });

  it('two taps at the same moment log once', async () => {
    const s = await setup();
    await Promise.all([handleDone(data(), 'n1', s.deps), handleDone(data(), 'n1', s.deps)]);
    expect(s.logged).toEqual([150]);
  });

  it('Done on an old copy of the same reminder (for example a snooze) logs once', async () => {
    const s = await setup();
    await handleDone(data(), 'n1', s.deps);
    await handleDone(data(), 'snooze-copy', s.deps);
    expect(s.logged).toEqual([150]);
  });
});

describe('Snooze', () => {
  it('schedules the same amount again in 10 minutes', async () => {
    const s = await setup();
    expect(await handleSnooze(data(), 'n1', s.deps)).toBe(true);
    expect(s.scheduled).toHaveLength(1);
    expect(s.scheduled[0].at).toEqual(new Date('2026-03-10T14:10:00'));
    expect(s.scheduled[0].ml).toBe(150);
    expect(s.scheduled[0].id).toBe('water:snooze:water:2026-03-10:1400');
    expect(s.dismissed).toEqual(['n1']);
  });

  it('snoozing twice keeps a single snoozed reminder (same id)', async () => {
    const s = await setup();
    await handleSnooze(data(), 'n1', s.deps);
    await handleSnooze(data(), 'n2', s.deps);
    expect(new Set(s.scheduled.map((x) => x.id)).size).toBe(1);
  });

  it('does not snooze past the cut-off', async () => {
    const s = await setup('2026-03-10T20:55:00');
    expect(await handleSnooze(data(), 'n1', s.deps)).toBe(false);
    expect(s.scheduled).toEqual([]);
  });

  it('keeps when the first alert was snoozed, so water logged since can drop the snooze', async () => {
    const s = await setup();
    const got: { firstAt?: number }[] = [];
    s.deps.api.schedule = async (i) => { got.push({ firstAt: i.firstAt }); };
    await handleSnooze(data(), 'n1', s.deps);
    await handleSnooze(data({ firstAt: 123 }), 'n2', s.deps);
    expect(got).toEqual([{ firstAt: new Date('2026-03-10T14:00:00').getTime() }, { firstAt: 123 }]);
  });

  it('merges into the next planned sip within 5 minutes instead of snoozing', async () => {
    const s = await setup();
    s.deps.api.listScheduled = async () => [{ id: 'water:2026-03-10:1414', at: new Date('2026-03-10T14:14:00').getTime(), ml: 100, lang: 'en' }];
    expect(await handleSnooze(data(), 'n1', s.deps)).toBe(false);
    expect(s.scheduled).toEqual([]);
    s.deps.api.listScheduled = async () => [{ id: 'water:2026-03-10:1430', at: new Date('2026-03-10T14:30:00').getTime(), ml: 100, lang: 'en' }];
    expect(await handleSnooze(data(), 'n1', s.deps)).toBe(true);
  });

  it('does not snooze a reminder that was already done', async () => {
    const s = await setup();
    await handleDone(data(), 'n1', s.deps);
    expect(await handleSnooze(data(), 'n2', s.deps)).toBe(false);
  });
});
