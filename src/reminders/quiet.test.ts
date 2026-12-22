import { createTestDb } from '../db/testDb';
import { getAlertStyle, getSavedAlertStyle, setAlertStyle, styleAt } from './alerts';
import { channelAt, isQuietAt, loadQuiet, loadQuietKinds, parseQuiet, QUIET_CHANNEL_ID, QUIET_DAILY_DAYS, quietDailyTimes, quietOn, quietToggle, quietUntil, setQuiet, setQuietEndForTests } from './quiet';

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

  it('makes each alert before 4 AM normal (not call-like) while on, and leaves alerts after 4 AM as picked', async () => {
    const db = await createTestDb();
    await setAlertStyle(db, 'u', 'water', 'call');
    await setQuiet(db, 'u', true, at(19, 20));
    const style = await getAlertStyle(db, 'u', 'water');
    expect(style).toBe('call');
    expect(await getSavedAlertStyle(db, 'u', 'water')).toBe('call');
    await loadQuiet(db, 'u', at(19, 21));
    expect(styleAt(style, at(19, 22), 'water')).toBe('normal');
    expect(styleAt(style, at(20, 4, 30), 'water')).toBe('call');
    await setQuiet(db, 'u', false, at(19, 22));
    expect(styleAt(style, at(19, 23), 'water')).toBe('call');
  });

  it('covers only the kinds picked with the chips', async () => {
    const db = await createTestDb();
    await setQuiet(db, 'u', true, at(19, 20), ['water', 'todo']);
    expect(await loadQuietKinds(db, 'u', at(19, 21))).toEqual(['water', 'todo']);
    expect(isQuietAt(at(19, 22), 'water')).toBe(true);
    expect(isQuietAt(at(19, 22), 'reminder')).toBe(false);
    expect(channelAt(at(19, 22), 'parn-reminders-v1', 'reminder')).toBe('parn-reminders-v1');
    expect(channelAt(at(19, 22), 'water-plan-v2', 'water')).toBe(QUIET_CHANNEL_ID);
  });

  it('toggles kind chips as Daily Log Next: All, one kind, none or every kind back to All', () => {
    expect(quietToggle('all', 'water')).toEqual(['water']);
    expect(quietToggle(['water'], 'todo')).toEqual(['water', 'todo']);
    expect(quietToggle(['water', 'todo'], 'water')).toEqual(['todo']);
    expect(quietToggle(['todo'], 'todo')).toBe('all');
    expect(quietToggle(['water', 'bottle', 'reminder'], 'todo')).toBe('all');
    expect(quietToggle(['water'], 'all')).toBe('all');
    expect(parseQuiet('2026-12-19|water,todo')).toEqual({ day: '2026-12-19', kinds: ['water', 'todo'] });
    expect(parseQuiet('2026-12-19')).toEqual({ day: '2026-12-19', kinds: 'all' });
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
