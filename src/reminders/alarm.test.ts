import { mirrorBuzzes, nextDaily, setAlarmNativeForTests } from './alarm';
import { BOTTLE_PREFIX, bottleQuietUntil, planBottleReminders } from './bottle';
import { bottleSteps, startBottle, tickBottle } from '../logic/bottle';

function fakeNative() {
  const alarms = new Map<string, { at: number; daily: boolean }>();
  return {
    alarms,
    schedule: (id: string, at: number, daily: boolean) => void alarms.set(id, { at, daily }),
    cancelPrefix: (p: string) => [...alarms.keys()].filter((k) => k.startsWith(p)).forEach((k) => alarms.delete(k)),
    scheduledIds: () => [...alarms.keys()],
  };
}

const now = new Date(2026, 11, 12, 10, 0);

describe('vibrate on silent: quiet alarms mirror the reminders', () => {
  afterEach(() => setAlarmNativeForTests(null));

  it('on: one alarm per future reminder, past ones skipped, other kinds left alone', () => {
    const n = fakeNative();
    setAlarmNativeForTests(n);
    n.schedule('custom:a', 1, true);
    mirrorBuzzes('water:', [{ id: 'water:1', at: new Date(2026, 11, 12, 11, 0) }, { id: 'water:old', at: new Date(2026, 11, 12, 9, 0) }], true, now);
    expect([...n.alarms.keys()].sort()).toEqual(['custom:a', 'water:1']);
    // A resync replaces them, so a reminder that was dropped loses its alarm too.
    mirrorBuzzes('water:', [{ id: 'water:2', at: new Date(2026, 11, 12, 12, 0) }], true, now);
    expect([...n.alarms.keys()].sort()).toEqual(['custom:a', 'water:2']);
  });

  it('off: the alarms for that kind go', () => {
    const n = fakeNative();
    setAlarmNativeForTests(n);
    mirrorBuzzes('water:', [{ id: 'water:1', at: new Date(2026, 11, 12, 11, 0) }], true, now);
    mirrorBuzzes('water:', [{ id: 'water:1', at: new Date(2026, 11, 12, 11, 0) }], false, now);
    expect(n.alarms.size).toBe(0);
  });

  it('daily reminders keep their daily flag; with no native module nothing throws', () => {
    const n = fakeNative();
    setAlarmNativeForTests(n);
    mirrorBuzzes('custom:', [{ id: 'custom:x', at: nextDaily(8, 0, now), daily: true }], true, now);
    expect(n.alarms.get('custom:x')).toEqual({ at: new Date(2026, 11, 13, 8, 0).getTime(), daily: true });
    setAlarmNativeForTests(null);
    expect(() => mirrorBuzzes('water:', [], true, now)).not.toThrow();
  });

  it('nextDaily: later today, or tomorrow once the time has passed', () => {
    expect(nextDaily(11, 30, now)).toEqual(new Date(2026, 11, 12, 11, 30));
    expect(nextDaily(10, 0, now)).toEqual(new Date(2026, 11, 13, 10, 0));
  });
});

describe('bottle step reminders', () => {
  const start = now.getTime();

  it('no bottle open: nothing', () => {
    expect(planBottleReminders(null, start)).toEqual([]);
  });

  it('one reminder per step still ahead, the last one marked, ids unique to this bottle', () => {
    const open = startBottle(500, start, 0); // 120 minutes at no plan pace
    const r = planBottleReminders(open, start);
    expect(r.length).toBeGreaterThan(1);
    expect(r.every((x) => x.id.startsWith(`${BOTTLE_PREFIX}${start}:`))).toBe(true);
    expect(r.every((x) => x.at.getTime() > start)).toBe(true);
    expect(r.filter((x) => x.last)).toHaveLength(1);
    expect(r[r.length - 1].last).toBe(true);
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
  });

  it('a step marked done loses its reminder', () => {
    const open = startBottle(500, start, 0);
    const step1 = `${BOTTLE_PREFIX}${start}:1`;
    expect(planBottleReminders(open, start).map((x) => x.id)).toContain(step1);
    // Done early, before step 1 is due: it covers one step at a time.
    const once = tickBottle(tickBottle(open, start), start);
    expect(once.done).toBe(2);
    expect(planBottleReminders(once, start).map((x) => x.id)).not.toContain(step1);
  });
});

describe('bottle steps follow logged water', () => {
  const start = now.getTime();
  it('a step already drunk gets no reminder, and the text names its mark', () => {
    const open = startBottle(600, start, 0);
    const marks = bottleSteps(open);
    const r = planBottleReminders(open, start, marks[2].mark);
    expect(r[0].mark).toBe(4);
    expect(r.map((x) => x.id)).not.toContain(`${BOTTLE_PREFIX}${start}:2`);
  });
  it('keeps the regular reminders quiet until the last step', () => {
    const open = startBottle(600, start, 0);
    expect(bottleQuietUntil(open)?.getTime()).toBe(open.by);
    expect(bottleQuietUntil(null)).toBeNull();
  });
});
