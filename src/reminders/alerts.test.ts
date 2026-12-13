import { createTestDb } from '../db/testDb';
import { DEFAULT_ALERT_STYLE, fullScreenAsked, getAlertStyle, getAlertStyles, getStopAfter, markFullScreenAsked, reminderStyle, setAlertStyle, setStopAfter, stopAfterMs } from './alerts';
import { setSetting } from '../db/profile';

describe('alert settings', () => {
  it('starts with water normal and bottle steps, reminders and to-dos call-like, stopping after 2 minutes', async () => {
    const db = await createTestDb();
    expect(await getAlertStyles(db, 'u')).toEqual({ water: 'normal', bottle: 'call', reminder: 'call', todo: 'call' });
    expect(DEFAULT_ALERT_STYLE.water).toBe('normal');
    expect(await getStopAfter(db, 'u')).toBe('2m');
  });

  it('saves each choice per user, and ignores a broken saved value', async () => {
    const db = await createTestDb();
    await setAlertStyle(db, 'u', 'water', 'call');
    await setAlertStyle(db, 'u', 'todo', 'normal');
    await setStopAfter(db, 'u', 'tap');
    expect(await getAlertStyle(db, 'u', 'water')).toBe('call');
    expect(await getAlertStyle(db, 'u', 'todo')).toBe('normal');
    expect(await getStopAfter(db, 'u')).toBe('tap');
    expect(await getAlertStyle(db, 'other', 'water')).toBe('normal');
    await setSetting(db, 'alerts.style.bottle:u', 'loud');
    await setSetting(db, 'alerts.stopAfter:u', '5m');
    expect(await getAlertStyle(db, 'u', 'bottle')).toBe('call');
    expect(await getStopAfter(db, 'u')).toBe('2m');
  });

  it('turns the stop choice into milliseconds; until tapped is 0', () => {
    expect(stopAfterMs('30s')).toBe(30_000);
    expect(stopAfterMs('1m')).toBe(60_000);
    expect(stopAfterMs('2m')).toBe(120_000);
    expect(stopAfterMs('tap')).toBe(0);
  });

  it("a reminder's own choice wins; no choice follows the reminders setting", () => {
    expect(reminderStyle('normal', 'call')).toBe('normal');
    expect(reminderStyle('call', 'normal')).toBe('call');
    expect(reminderStyle(null, 'call')).toBe('call');
    expect(reminderStyle(undefined, 'normal')).toBe('normal');
    expect(reminderStyle('odd', 'normal')).toBe('normal');
  });

  it('remembers that the full-screen question was asked', async () => {
    const db = await createTestDb();
    expect(await fullScreenAsked(db, 'u')).toBe(false);
    await markFullScreenAsked(db, 'u');
    expect(await fullScreenAsked(db, 'u')).toBe(true);
    expect(await fullScreenAsked(db, 'v')).toBe(false);
  });
});
