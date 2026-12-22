import i18n from '../i18n';
import { batteryOk, healthItems, healthProblems, phoneStatus, runFix, setHealthNativeForTests, warnText, type HealthStatus } from './health';
import { setPhoneSetupNativeForTests } from './phoneSetup';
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

  it('adds the Alarms and reminders line (Daily Log Next) when the phone says, with its fix', () => {
    const items = healthItems({ ...good, exact: true }, ctx, t);
    expect(items.map((x) => x.key)).toEqual(['notes', 'exact', 'full', 'battery', 'ch-water-plan', 'alarms']);
    expect(items[1]).toMatchObject({ label: 'Alarms and reminders', ok: true, sub: 'Reminders ring on their minute' });
    const bad = healthProblems({ ...good, exact: false }, ctx, t);
    expect(bad).toEqual([expect.objectContaining({ key: 'exact', fix: 'exact', sub: 'Off: reminders can come late' })]);
  });

  it('counts Optimised battery use as a problem once the phone reports it', () => {
    expect(batteryOk({ ...good, unrestricted: false })).toBe(false);
    expect(batteryOk({ ...good, unrestricted: true })).toBe(true);
    expect(healthItems({ notes: true, unrestricted: false }, ctx, t).map((x) => x.key)).toEqual(['notes', 'battery']);
  });
});

describe('the phone answer and fixes', () => {
  afterEach(() => { setHealthNativeForTests(null); setPhoneSetupNativeForTests(null); });

  it('reads exact alarms and background use from the native module, leaving them out on older builds', () => {
    setHealthNativeForTests({ phoneStatus: () => JSON.stringify({ restricted: false, bucket: 10, maker: 'samsung', unrestricted: false, exact: true }), openAppInfo: () => undefined });
    expect(phoneStatus()).toEqual({ restricted: false, bucket: 10, maker: 'samsung', unrestricted: false, exact: true });
    setHealthNativeForTests({ phoneStatus: () => JSON.stringify({ restricted: true, bucket: 45, maker: 'google' }), openAppInfo: () => undefined });
    expect(phoneStatus()).toEqual({ restricted: true, bucket: 45, maker: 'google' });
  });

  it('opens the exact alarm page and the background question', () => {
    const calls: string[] = [];
    const info = jest.fn();
    setHealthNativeForTests({ phoneStatus: () => '{}', openAppInfo: info });
    setPhoneSetupNativeForTests({ openExactAlarmSettings: () => { calls.push('exact'); return true; }, openBattery: () => { calls.push('battery'); return true; } });
    runFix({ key: 'exact', label: '', ok: false, sub: '', fix: 'exact' }, () => undefined);
    runFix({ key: 'battery', label: '', ok: false, sub: '', fix: 'battery' }, () => undefined);
    expect(calls).toEqual(['exact', 'battery']);
    expect(info).not.toHaveBeenCalled();
    // An older build without openBattery: App info, as before.
    setPhoneSetupNativeForTests({});
    runFix({ key: 'battery', label: '', ok: false, sub: '', fix: 'battery' }, () => undefined);
    expect(info).toHaveBeenCalled();
  });
});
