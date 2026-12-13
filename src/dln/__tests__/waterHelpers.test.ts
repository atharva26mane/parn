// The two helpers the Water view added to src/lib/water: the bottle sheet's clock time -> ms, and the
// nudge banner's reminder gap (old window.__waterGap).
import { timeToMsToday } from '../water/bottle';
import { nudgeGap } from '../water/nudge';
import { modeGap } from '../reminders/waterGap';
import { schedContext } from '../reminders/schedule';
import type { AllData, Settings } from '../storage/types';

describe('timeToMsToday', () => {
  const now = new Date('2026-12-12T10:18:30');
  it('is today at that clock time, seconds cleared', () => {
    expect(timeToMsToday('09:05', now)).toBe(new Date('2026-12-12T09:05:00').getTime());
    expect(timeToMsToday('23:59', now)).toBe(new Date('2026-12-12T23:59:00').getTime());
  });
  it('is NaN for an empty or junk value', () => {
    expect(timeToMsToday('', now)).toBeNaN();
    expect(timeToMsToday(null, now)).toBeNaN();
    expect(timeToMsToday('0930', now)).toBeNaN();
  });
});

describe('nudgeGap', () => {
  const now = new Date('2026-12-12T10:18:00');
  const data: AllData = { '2026-12-12': [{ id: 'a', text: 'water 250ml', cat: 'water', time: '08:00', createdAt: 1 }] };
  it('a fixed mode gives that gap and no reasons', () => {
    const s = { reminders: { water: { on: true, mode: '90' } } } as unknown as Settings;
    expect(nudgeGap(s, data, now, 2500)).toEqual({ gap: 90, reasons: [] });
  });
  it('smart mode (default) is the reminders smart gap', () => {
    const s = {} as Settings;
    const want = modeGap(schedContext(s, data, now, 2500), undefined);
    expect(nudgeGap(s, data, now, 2500)).toEqual({ gap: want.gap, reasons: want.reasons });
    expect(nudgeGap(s, data, now, 2500).gap).toBeGreaterThan(0);
  });
});
