import {
  parseCustomAmount,
  parseUnits,
  resolveLogTime,
  resolveTodayTime,
  shiftKey,
  shouldShowSlowDown,
  singleFlight,
  unitsFromJson,
  progressPercent,
  glassesText,
} from './water';

describe('custom amount', () => {
  it('accepts whole ml from 10 to 1500', () => {
    expect(parseCustomAmount('10')).toEqual({ ok: true, value: 10 });
    expect(parseCustomAmount(' 1500 ')).toEqual({ ok: true, value: 1500 });
  });
  it('blocks out-of-range, decimal and non-number input', () => {
    for (const bad of ['9', '1501', '0', '12.5', '-100', 'abc', '']) {
      expect(parseCustomAmount(bad)).toEqual({ ok: false, error: 'amount' });
    }
  });
});

describe('unit sizes', () => {
  it('accepts sizes from 50 to 1000 ml and rejects others', () => {
    expect(parseUnits({ glass: '250', cup: '200', katori: '150' }).ok).toBe(true);
    expect(parseUnits({ glass: '49', cup: '200', katori: '150' })).toEqual({ ok: false, error: 'units' });
    expect(parseUnits({ glass: '250', cup: '1001', katori: '150' })).toEqual({ ok: false, error: 'units' });
  });
  it('falls back to defaults for missing or broken saved values', () => {
    expect(unitsFromJson(null)).toEqual({ glass: 250, cup: 200, katori: 150 });
    expect(unitsFromJson('not json')).toEqual({ glass: 250, cup: 200, katori: 150 });
    expect(unitsFromJson(JSON.stringify({ glass: 300, cup: 10, katori: 150 }))).toEqual({ glass: 250, cup: 200, katori: 150 });
    expect(unitsFromJson(JSON.stringify({ glass: 300, cup: 180, katori: 120 }))).toEqual({ glass: 300, cup: 180, katori: 120 });
  });
});

describe('earlier time today (4 AM day rule)', () => {
  it('accepts a time earlier today', () => {
    const now = new Date(2026, 10, 30, 10, 0);
    const r = resolveTodayTime('08:30', now);
    expect(r).toEqual({ ok: true, value: new Date(2026, 10, 30, 8, 30) });
  });
  it('rejects a future time with a clear error', () => {
    const now = new Date(2026, 10, 30, 10, 0);
    expect(resolveTodayTime('11:00', now)).toEqual({ ok: false, error: 'outsideToday' });
  });
  it('treats 03:00 after 4 AM as the early hours of the same day window', () => {
    // At 03:30 the app is still on Nov 29 (before 4 AM). 03:00 typed now is Nov 30 03:00, which is in that window.
    const now = new Date(2026, 10, 30, 3, 30);
    expect(resolveTodayTime('03:00', now)).toEqual({ ok: true, value: new Date(2026, 10, 30, 3, 0) });
    expect(resolveTodayTime('23:00', now)).toEqual({ ok: true, value: new Date(2026, 10, 29, 23, 0) });
  });
  it('rejects bad format', () => {
    expect(resolveTodayTime('9.30', new Date(2026, 10, 30, 10, 0))).toEqual({ ok: false, error: 'time' });
    expect(resolveTodayTime('25:00', new Date(2026, 10, 30, 10, 0))).toEqual({ ok: false, error: 'time' });
  });
});

describe('edit date and time', () => {
  const now = new Date(2026, 10, 30, 12, 0);
  it('accepts a valid past time in the 30-day window', () => {
    expect(resolveLogTime('2026-11-29', '08:15', now)).toEqual({ ok: true, value: new Date(2026, 10, 29, 8, 15) });
  });
  it('blocks the future', () => {
    expect(resolveLogTime('2026-11-30', '13:00', now)).toEqual({ ok: false, error: 'future' });
  });
  it('blocks times older than 30 days', () => {
    expect(resolveLogTime('2026-10-20', '08:00', now)).toEqual({ ok: false, error: 'tooOld' });
  });
  it('blocks impossible dates', () => {
    expect(resolveLogTime('2026-02-30', '08:00', now)).toEqual({ ok: false, error: 'date' });
    expect(resolveLogTime('30-11-2026', '08:00', now)).toEqual({ ok: false, error: 'date' });
  });
});

describe('slow-down line', () => {
  const hour = 60 * 60 * 1000;
  it('shows only above 800 ml in an hour, at most once per hour', () => {
    expect(shouldShowSlowDown(800, null, 0)).toBe(false);
    expect(shouldShowSlowDown(801, null, 0)).toBe(true);
    expect(shouldShowSlowDown(900, 0, hour - 1)).toBe(false);
    expect(shouldShowSlowDown(900, 0, hour)).toBe(true);
  });
});

describe('single flight (double tap)', () => {
  it('runs the action once when tapped twice before the first finishes', async () => {
    const write = jest.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      return 'done';
    });
    const guarded = singleFlight(write);
    const [a, b] = await Promise.all([guarded(), guarded()]);
    expect(write).toHaveBeenCalledTimes(1);
    expect(a).toBe('done');
    expect(b).toBeUndefined();
    // After it finishes, a new deliberate tap works again.
    expect(await guarded()).toBe('done');
  });
});

describe('small helpers', () => {
  it('shifts day keys across month and year edges', () => {
    expect(shiftKey('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftKey('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('caps progress at 100 and shows glasses with one decimal', () => {
    expect(progressPercent(3000, 2500)).toBe(100);
    expect(progressPercent(1250, 2500)).toBe(50);
    expect(glassesText(1250, 250)).toBe('5');
    expect(glassesText(375, 250)).toBe('1.5');
  });
});
