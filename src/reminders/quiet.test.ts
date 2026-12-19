import { createTestDb } from '../db/testDb';
import { getAlertStyle, getSavedAlertStyle, setAlertStyle } from './alerts';
import { channelAt, isQuietAt, loadQuiet, QUIET_CHANNEL_ID, QUIET_DAILY_DAYS, quietDailyTimes, quietOn, quietUntil, setQuiet, setQuietEndForTests } from './quiet';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);

afterEach(() => setQuietEndForTests(0));

describe('Quiet for today', () => {
  it('lasts until the next 4 AM, also when turned on after midnight', () => {
    expect(quietUntil(at(19, 21))).toBe(at(20, 4).getTime());
    expect(quietUntil(at(20, 1, 30))).toBe(at(20, 4).getTime());
    expect(quietUntil(at(20, 4))).toBe(at(21, 4).getTime());
  });

  it('is on only for the day it was turned on (4 AM to 4 AM)', () => {
    expect(quietOn('2026-12-19', at(19, 22))).toBe(true);
    expect(quietOn('2026-12-19', at(20, 3, 59))).toBe(true);
    expect(quietOn('2026-12-19', at(20, 4, 1))).toBe(false);
    expect(quietOn('', at(19, 22))).toBe(false);
    expect(quietOn(null, at(19, 22))).toBe(false);
  });

  it('saves per user, turns off at 4 AM, and can be turned off by hand', async () => {
    const db = await createTestDb();
    await setQuiet(db, 'u', true, at(19, 20));
    expect(await loadQuiet(db, 'u', at(19, 23))).toBe(at(20, 4).getTime());
    expect(await loadQuiet(db, 'other', at(19, 23))).toBe(0);
    expect(await loadQuiet(db, 'u', at(20, 5))).toBe(0);
    await setQuiet(db, 'u', true, at(19, 20));
    await setQuiet(db, 'u', false, at(19, 21));
    expect(await loadQuiet(db, 'u', at(19, 22))).toBe(0);
  });

  it('sends alerts before 4 AM to the silent category and later ones to the normal one', () => {
    setQuietEndForTests(at(20, 4).getTime());
    expect(isQuietAt(at(19, 22))).toBe(true);
    expect(channelAt(at(19, 22), 'water-plan')).toBe(QUIET_CHANNEL_ID);
    expect(channelAt(at(20, 8), 'water-plan')).toBe('water-plan');
    setQuietEndForTests(0);
    expect(channelAt(at(19, 22), 'water-plan')).toBe('water-plan');
  });

  it('makes every alert normal (not call-like) while on, without changing what the user picked', async () => {
    const db = await createTestDb();
    await setAlertStyle(db, 'u', 'water', 'call');
    await setQuiet(db, 'u', true);
    expect(await getAlertStyle(db, 'u', 'water')).toBe('normal');
    expect(await getAlertStyle(db, 'u', 'reminder')).toBe('normal');
    expect(await getSavedAlertStyle(db, 'u', 'water')).toBe('call');
    await setQuiet(db, 'u', false);
    expect(await getAlertStyle(db, 'u', 'water')).toBe('call');
  });

  it('turns a daily reminder due in the quiet time into a silent one today and normal ones by date after', () => {
    setQuietEndForTests(at(20, 4).getTime());
    const list = quietDailyTimes('custom:r1', 22, 0, at(19, 20), 'water-plan');
    expect(list).toHaveLength(QUIET_DAILY_DAYS + 1);
    expect(list[0]).toEqual({ id: 'custom:r1', at: at(19, 22), channel: QUIET_CHANNEL_ID });
    expect(list[1]).toEqual({ id: 'custom:r1:d1', at: at(20, 22), channel: 'water-plan' });
    expect(list[QUIET_DAILY_DAYS].at).toEqual(at(19 + QUIET_DAILY_DAYS, 22));
    // Due after 4 AM: stays a normal daily reminder.
    expect(quietDailyTimes('custom:r2', 9, 0, at(19, 20), 'water-plan')).toEqual([]);
    setQuietEndForTests(0);
    expect(quietDailyTimes('custom:r1', 22, 0, at(19, 20), 'water-plan')).toEqual([]);
  });
});
