import { buildPlan, type PlanSettings } from '../plan/engine';
import en from '../i18n/locales/en.json';
import { buildSnapshot, decodeSnapshot, encodeSnapshot, MAX_SNAPSHOT_BYTES } from './snapshot';
import { resolveView, STALE_MS } from './state';

const settings: PlanSettings = { wake: '07:00', sleep: '23:00', goalMl: 2500, slotMinutes: 60, stopHours: 2 };
const at = (h: number, m = 0) => new Date(2026, 2, 10, h, m);
const snap = (now: Date, logs: { loggedAt: Date; ml: number }[] = []) => buildSnapshot({ userId: 'u1', plan: buildPlan({ now, settings, logs }), logs, lang: 'hi', now });

describe('snapshot', () => {
  it('holds only water fields, stays small, and keeps three logs', () => {
    const logs = [9, 10, 11, 12].map((h) => ({ loggedAt: at(h), ml: 250 }));
    const s = snap(at(13), logs);
    expect(Object.keys(s).sort()).toEqual(['at', 'd', 'g', 'k', 'l', 'n', 's', 't', 'th', 'u', 'v', 'w']);
    expect(s.th).toBe('forest');
    expect(s.l.map(([time]) => time)).toEqual(['12:00', '11:00', '10:00']);
    expect(s.t).toBe(1000);
    expect(s.k).toBe('hi');
    expect(encodeSnapshot(s).length).toBeLessThan(MAX_SNAPSHOT_BYTES);
    expect(decodeSnapshot(encodeSnapshot(s))).toEqual(s);
    expect(decodeSnapshot('not json')).toBeNull();
  });

  it('carries the app theme for the widget colours; anything unknown is forest', () => {
    const now = at(13);
    const plan = buildPlan({ now, settings, logs: [] });
    expect(buildSnapshot({ userId: 'u1', plan, logs: [], lang: 'en', now, theme: 'volcano' }).th).toBe('volcano');
    expect(buildSnapshot({ userId: 'u1', plan, logs: [], lang: 'en', now, theme: 'pink' }).th).toBe('forest');
    expect(buildSnapshot({ userId: 'u1', plan, logs: [], lang: 'en', now, theme: null }).th).toBe('forest');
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

describe('widget text', () => {
  it('has every state line in the app text', () => {
    for (const k of ['goalReached', 'noMore', 'beforeWake', 'start', 'stale', 'logNext', 'nextSip', 'progress']) expect((en.widget as unknown as Record<string, string>)[k]).toBeTruthy();
  });
});

describe('widget with an open bottle', () => {
  it('shows the bottle step as the next sip, with a slot that keeps the day', () => {
    const now = new Date(2026, 2, 10, 10, 0);
    const plan = buildPlan({ now, settings, logs: [] });
    const s = buildSnapshot({ userId: 'u1', plan, logs: [], lang: 'en', now, bottle: { at: new Date(2026, 2, 10, 10, 20), ml: 120, start: 5, step: 2 } });
    expect(s.s).toBe('normal');
    expect(s.n).toEqual({ ml: 120, at: '10:20', slot: 'bottle:2026-03-10:5.2' });
    expect(s.n?.slot.split(':')[1]).toBe('2026-03-10');
  });
});
