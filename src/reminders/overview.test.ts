import { emptyReason, groupByDay, remindersMatchPlan } from './overview';
import { planReminders, slotId, snoozeId } from './planner';
import type { ScheduledInfo } from './scheduler';

const settings = { wake: '07:00', sleep: '22:00', goalMl: 2000, slotMinutes: 60 as const, stopHours: 2 };
const NOW = new Date(2026, 10, 29, 9, 30);
const plan = (logs: { loggedAt: Date; ml: number }[] = [], now = NOW) => planReminders({ now, settings, logs, enabled: true });
const asScheduled = (rs: { id: string; at: Date; ml: number }[]): ScheduledInfo[] => rs.map((r) => ({ id: r.id, at: r.at.getTime(), ml: r.ml, lang: 'en' }));

describe('reminders vs plan', () => {
  it('match on a normal day', () => {
    const p = plan();
    expect(p.reminders.length).toBeGreaterThan(0);
    expect(remindersMatchPlan(asScheduled(p.reminders), p.reminders, p.keepSnoozes)).toBe(true);
  });
  it('does not match after logging water until fixed (amounts changed)', () => {
    const before = plan();
    const after = plan([{ loggedAt: new Date(2026, 10, 29, 9, 31), ml: 500 }], new Date(2026, 10, 29, 9, 32));
    expect(remindersMatchPlan(asScheduled(before.reminders), after.reminders, after.keepSnoozes)).toBe(false);
    expect(remindersMatchPlan(asScheduled(after.reminders), after.reminders, after.keepSnoozes)).toBe(true);
  });
  it('a missing, extra or moved reminder is a mismatch', () => {
    const p = plan();
    const s = asScheduled(p.reminders);
    expect(remindersMatchPlan(s.slice(1), p.reminders, true)).toBe(false);
    expect(remindersMatchPlan([...s, { id: slotId('2026-11-29', new Date(2026, 10, 29, 3, 0)), at: 1, ml: 50, lang: 'en' }], p.reminders, true)).toBe(false);
    expect(remindersMatchPlan(s.map((x, i) => (i === 0 ? { ...x, at: x.at + 60000 } : x)), p.reminders, true)).toBe(false);
  });
  it('switched off: nothing queued matches, leftovers do not', () => {
    const off = planReminders({ now: NOW, settings, logs: [], enabled: false });
    expect(remindersMatchPlan([], off.reminders, off.keepSnoozes)).toBe(true);
    expect(remindersMatchPlan(asScheduled(plan().reminders), off.reminders, off.keepSnoozes)).toBe(false);
  });
  it('snoozed reminders are fine while the goal is open, not after', () => {
    const p = plan();
    const snooze: ScheduledInfo = { id: snoozeId(p.reminders[0].id), at: NOW.getTime() + 900000, ml: 100, lang: 'en' };
    expect(remindersMatchPlan([...asScheduled(p.reminders), snooze], p.reminders, true)).toBe(true);
    expect(remindersMatchPlan([...asScheduled(p.reminders), snooze], p.reminders, false)).toBe(false);
  });
});

describe('list grouping and empty states', () => {
  it('groups into Today and Tomorrow, marks snoozed, hides past', () => {
    const p = plan();
    const snooze: ScheduledInfo = { id: snoozeId(p.reminders[0].id), at: NOW.getTime() + 900000, ml: 100, lang: 'en' };
    const g = groupByDay([...asScheduled(p.reminders), snooze, { id: 'water:x', at: NOW.getTime() - 1000, ml: 50, lang: 'en' }], NOW);
    expect(g.today.length).toBeGreaterThan(0);
    expect(g.tomorrow.length).toBeGreaterThan(0);
    expect(g.today.some((i) => i.snoozed)).toBe(true);
    expect(g.today.every((i) => i.at.getTime() > NOW.getTime())).toBe(true);
    expect(g.today.map((i) => i.at.getTime())).toEqual([...g.today.map((i) => i.at.getTime())].sort((a, b) => a - b));
  });
  it('empty reasons in order', () => {
    expect(emptyReason({ enabled: false, allowed: false, planState: 'active' })).toBe('off');
    expect(emptyReason({ enabled: true, allowed: false, planState: 'active' })).toBe('blocked');
    expect(emptyReason({ enabled: true, allowed: true, planState: 'goalReached' })).toBe('goalReached');
    expect(emptyReason({ enabled: true, allowed: true, planState: 'afterCutoff' })).toBe('nothingPlanned');
  });
});
