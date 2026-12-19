// Ported from Daily Log Next tests/unit/reminders.test.ts, "water alert guards".
import { WATER_MIN_GAP_MS, WATER_RECENT_MS, asleepAt, guardWaterAndBottle, lastWaterAt, waterGuards, type GuardKind } from './waterGuards';

const at = (h: number, m = 0, d = 11) => new Date(2026, 11, d, h, m);
const now = at(10);
const ctx = (o: Partial<Parameters<typeof waterGuards>[1]> = {}) => ({ wake: '06:30', sleep: '23:00', lastWaterAt: null, now, ...o });
const item = (h: number, m: number, kind: GuardKind, d = 11) => ({ at: at(h, m, d), kind, tag: `${kind}${h}:${m}` });

describe('water alert guards (every sip gets an alert, but never too close, too soon or at night)', () => {
  it('uses 15 and 20 minutes', () => {
    expect(WATER_MIN_GAP_MS).toBe(15 * 60_000);
    expect(WATER_RECENT_MS).toBe(20 * 60_000);
  });

  it('keeps one water or bottle alert per 15 minutes, the earlier one', () => {
    const out = waterGuards([item(11, 0, 'water'), item(11, 10, 'water'), item(11, 20, 'water'), item(11, 25, 'bottle')], ctx());
    expect(out.map((x) => x.at.getMinutes())).toEqual([0, 20]);
  });

  it('drops a sip alert within 20 minutes of the last water log, but not a bottle step', () => {
    const out = waterGuards([item(10, 5, 'water'), item(10, 10, 'bottle'), item(10, 30, 'water')], ctx({ lastWaterAt: at(9, 55) }));
    expect(out.map((x) => x.tag)).toEqual(['bottle10:10', 'water10:30']);
  });

  it('a log in the future does not count as recent', () => {
    expect(waterGuards([item(10, 5, 'water')], ctx({ lastWaterAt: at(10, 1) }))).toHaveLength(1);
  });

  it('no water or bottle alerts between bedtime and wake time', () => {
    const out = waterGuards([item(23, 30, 'water'), item(2, 0, 'water', 12), item(22, 0, 'water'), item(23, 10, 'bottle')], ctx());
    expect(out.map((x) => x.at.getHours())).toEqual([22]);
  });

  it('bedtime after midnight', () => {
    expect(asleepAt(at(0, 30), '07:00', '01:00')).toBe(false);
    expect(asleepAt(at(1, 30), '07:00', '01:00')).toBe(true);
    expect(asleepAt(at(7, 0), '07:00', '01:00')).toBe(false);
    expect(asleepAt(at(23, 59), '07:00', '23:00')).toBe(true);
  });

  it('works on items given out of order', () => {
    const out = waterGuards([item(12, 0, 'water'), item(11, 0, 'water'), item(11, 5, 'bottle')], ctx());
    expect(out.map((x) => x.tag)).toEqual(['water11:0', 'water12:0']);
  });
});

describe('guardWaterAndBottle', () => {
  const sip = (h: number, m: number) => ({ id: `water:2026-12-11:${h}${m}`, at: at(h, m), ml: 250, dayKey: '2026-12-11', notAfter: at(21) });
  const step = (h: number, m: number, i: number) => ({ id: `bottle:1:${i}`, at: at(h, m), ml: 200, mark: i + 1, last: false });

  it('splits what stays back into sips and bottle step ids', () => {
    const r = guardWaterAndBottle([sip(11, 0), sip(12, 0)], [step(11, 10, 0), step(11, 30, 1)], ctx());
    expect(r.water.map((x) => x.at.getHours())).toEqual([11, 12]);
    expect([...r.bottleIds]).toEqual(['bottle:1:1']);
  });
});

describe('lastWaterAt', () => {
  it('is the newest log at or before now', () => {
    expect(lastWaterAt([{ loggedAt: at(8), ml: 200 }, { loggedAt: at(9, 30), ml: 100 }, { loggedAt: at(11), ml: 100 }], now)).toEqual(at(9, 30));
    expect(lastWaterAt([], now)).toBeNull();
  });
});
