import i18n from '../i18n';
import { batteryOk, healthItems, healthProblems, warnText, type HealthStatus } from './health';
jest.mock('../db/expoDb', () => ({ getDb: async () => null, lastDatabaseOpen: () => null, retryDatabaseOpen: async () => undefined, DatabaseRecoveryFailedError: class extends Error {} }));

const t = i18n.getFixedT('en');
const good: HealthStatus = { notes: true, fullScreen: true, restricted: false, bucket: 10, maker: 'google', channels: [{ id: 'water-plan', name: 'Water', on: true }], planned: 4, nextAt: new Date(2026, 11, 19, 15, 30).getTime() };
const ctx = { anyCall: true, alertsOn: true };

describe('reminder health check', () => {
  it('shows every line green on a healthy phone, with the next alert time', () => {
    const items = healthItems(good, ctx, t);
    expect(items.map((x) => x.key)).toEqual(['notes', 'full', 'battery', 'ch-water-plan', 'alarms']);
    expect(items.every((x) => x.ok)).toBe(true);
    expect(items[4].sub).toBe('4 alerts, next at 3:30 PM');
    expect(healthProblems(good, ctx, t)).toEqual([]);
    expect(healthItems(null, ctx, t)).toEqual([]);
  });

  it('flags notifications off, a switched-off category and a sleeping app, with a fix for each', () => {
    const st: HealthStatus = { ...good, notes: false, restricted: true, channels: [{ id: 'water-plan', name: 'Water', on: false }] };
    const bad = healthProblems(st, ctx, t);
    expect(bad.map((x) => x.fix)).toEqual(['notes', 'battery', 'channel']);
    expect(bad[2].channel).toBe('water-plan');
    expect(warnText(bad, t)).toBe('3 things on this phone can stop reminders: Notifications, Battery and sleeping apps, Water.');
    expect(warnText([bad[0]], t)).toBe('Notifications: Turned off for Parn: no reminder can show.');
  });

  it('counts the standby bucket and gives Samsung its own steps', () => {
    expect(batteryOk({ ...good, bucket: 45 })).toBe(false);
    expect(batteryOk({ ...good, bucket: 40 })).toBe(true);
    const sam = healthItems({ ...good, bucket: 45, maker: 'samsung' }, ctx, t).find((x) => x.key === 'battery');
    expect(sam?.sub).toContain('Never sleeping apps');
  });

  it('does not mind full-screen alerts off when no call-like alert is used', () => {
    const items = healthItems({ ...good, fullScreen: false }, { anyCall: false, alertsOn: true }, t);
    expect(items.find((x) => x.key === 'full')?.ok).toBe(true);
    expect(healthProblems({ ...good, fullScreen: false }, ctx, t).map((x) => x.key)).toEqual(['full']);
  });

  it('warns about no alerts set only while reminders are on, and shows no card when they are off', () => {
    expect(healthProblems({ ...good, planned: 0, nextAt: 0 }, ctx, t).map((x) => x.key)).toEqual(['alarms']);
    const off = { anyCall: false, alertsOn: false };
    expect(healthItems({ ...good, planned: 0 }, off, t).find((x) => x.key === 'alarms')?.sub).toBe('None (reminders are off)');
    expect(healthProblems({ ...good, notes: false }, off, t)).toEqual([]);
  });
});
