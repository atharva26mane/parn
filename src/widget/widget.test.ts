import { createTestDb } from '../db/testDb';
import type { ActionDeps } from '../reminders/actions';
import { buildPlan, type PlanSettings } from '../plan/engine';
import en from '../i18n/locales/en.json';
import { logNextSip } from './logNext';
import { buildSnapshot, decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_BYTES, type WidgetSnapshot } from './snapshot';
import { resolveView, STALE_MS } from './state';

const settings: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (h: number, m = 0) => new Date(2026, 2, 10, h, m);
const snap = (now: Date, logs: { loggedAt: Date; ml: number }[] = []) => buildSnapshot({ userId: 'u1', plan: buildPlan({ now, settings, logs }), logs, lang: 'hi', now });

describe('snapshot', () => {
  it('holds only water fields, stays small, and keeps three logs', () => {
    const logs = [9, 10, 11, 12].map((h) => ({ loggedAt: at(h), ml: 250 }));
    const s = snap(at(13), logs);
    expect(Object.keys(s).sort()).toEqual(['at', 'd', 'g', 'k', 'l', 'n', 's', 't', 'u', 'v', 'w']);
    expect(s.l.map(([time]) => time)).toEqual(['12:00', '11:00', '10:00']);
    expect(s.t).toBe(1000);
    expect(s.k).toBe('hi');
    expect(encodeSnapshot(s).length).toBeLessThan(MAX_SNAPSHOT_BYTES);
    expect(decodeSnapshot(encodeSnapshot(s))).toEqual(s);
    expect(decodeSnapshot('not json')).toBeNull();
  });
});

describe('widget states', () => {
  it('normal, before wake, goal reached, no more sips', () => {
    expect(resolveView(snap(at(10)), at(10)).kind).toBe('normal');
    const early = resolveView(snap(at(5)), at(5));
    expect(early.kind).toBe('beforeWake');
    expect('snapshot' in early && early.snapshot.w).toBe('07:00');
    expect(resolveView(snap(at(10), [{ loggedAt: at(9), ml: 2500 }]), at(10)).kind).toBe('goalReached');
    expect(resolveView(snap(at(22)), at(22)).kind).toBe('noMore');
  });
  it('no snapshot means get started', () => {
    expect(resolveView(null, at(10)).kind).toBe('start');
  });
  it('old data shows the refresh line, and so does yesterday after 4 AM', () => {
    const s = snap(at(10));
    expect(resolveView(s, new Date(at(10).getTime() + STALE_MS - 1000)).kind).toBe('normal');
    expect(resolveView(s, new Date(at(10).getTime() + STALE_MS + 1000)).kind).toBe('stale');
    expect(resolveView(snap(at(23)), new Date(2026, 2, 11, 4, 5)).kind).toBe('stale');
    expect(resolveView(snap(new Date(2026, 2, 11, 2, 0)), new Date(2026, 2, 11, 3, 30)).kind).not.toBe('stale'); // still the same plan day before 4 AM
  });
});

async function deps(now: Date) {
  const db = await createTestDb();
  const logged: [string, number][] = [];
  const d: ActionDeps = { db, api: { listScheduled: async () => [], schedule: async () => undefined, cancel: async () => undefined }, logWater: async (u, ml) => { logged.push([u, ml]); }, resync: async () => undefined, dismiss: async () => undefined, content: () => ({ title: '', body: '' }), now: () => now };
  return { d, logged };
}

describe('Log next sip', () => {
  it('logs the planned amount once for the saved user, even when tapped twice', async () => {
    const now = at(10, 5);
    const s = snap(now);
    const { d, logged } = await deps(now);
    await Promise.all([logNextSip(s, d), logNextSip(s, d)]);
    await logNextSip(s, d);
    expect(logged).toEqual([['u1', s.n!.ml]]);
  });
  it('does nothing without a user, with old data, or when no sip is planned', async () => {
    const now = at(10, 5);
    const { d, logged } = await deps(now);
    expect(await logNextSip(null, d)).toBe(false);
    expect(await logNextSip({ ...snap(now), at: now.getTime() - STALE_MS - 1 } as WidgetSnapshot, d)).toBe(false);
    expect(await logNextSip(snap(at(22)), d)).toBe(false);
    expect(logged).toEqual([]);
  });
});

describe('widget text', () => {
  it('has every state line in the app text', () => {
    for (const k of ['goalReached', 'noMore', 'beforeWake', 'start', 'stale', 'logNext', 'nextSip', 'progress']) expect((en.widget as Record<string, string>)[k]).toBeTruthy();
  });
});
