import { shiftKey } from './dates';
import { pickLine, planWake, rememberLine, sleepDefaults, sleptMinutes, welcomeDue, welcomeSummary, type ShownLine } from './welcome';

const TODAY = '2026-12-12';

describe('welcomeDue', () => {
  it('shows once each morning until noon', () => {
    expect(welcomeDue(TODAY, null, 7 * 60, '06:30')).toBe(true);
    expect(welcomeDue(TODAY, TODAY, 7 * 60, '06:30')).toBe(false);
    expect(welcomeDue(TODAY, null, 12 * 60, '06:30')).toBe(false);
    expect(welcomeDue(TODAY, null, 2 * 60, '06:30')).toBe(false);
  });
  it('waits longer for late risers', () => {
    expect(welcomeDue(TODAY, null, 13 * 60, '10:00')).toBe(true);
  });
});

describe('pickLine', () => {
  it('keeps the same line all day', () => {
    const shown = [{ key: TODAY, index: 7 }];
    expect(pickLine(TODAY, shown, 60)).toBe(7);
  });
  it('never repeats within 30 days', () => {
    let shown: ShownLine[] = [];
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      const k = shiftKey(TODAY, i);
      const idx = pickLine(k, shown, 60);
      seen.push(idx);
      shown = rememberLine(shown, k, idx);
    }
    expect(new Set(seen).size).toBe(30);
    expect(shown.length).toBeLessThanOrEqual(30);
  });
  it('still picks something when every line is recent', () => {
    const shown = [0, 1].map((index, i) => ({ key: shiftKey(TODAY, -1 - i), index }));
    expect([0, 1]).toContain(pickLine(TODAY, shown, 2));
  });
});

describe('sleep', () => {
  it('counts sleep across midnight', () => {
    expect(sleptMinutes('23:00', '07:00')).toBe(480);
    expect(sleptMinutes('01:15', '07:00')).toBe(345);
  });
  it('pre-fills from last night, and wake from now when up early', () => {
    expect(sleepDefaults({ bed: '23:00', wake: '07:00' }, { face: 'good', bed: '23:30', wake: '07:00' }, 6 * 60 + 12)).toEqual({
      bed: '23:30',
      wake: '06:10',
    });
    expect(sleepDefaults({ bed: '23:00', wake: '07:00' }, null, 8 * 60)).toEqual({ bed: '23:00', wake: '07:00' });
  });
  it('moves only today\'s plan', () => {
    expect(planWake('06:30', { key: TODAY, wake: '08:00' }, TODAY)).toBe('08:00');
    expect(planWake('06:30', { key: '2026-12-11', wake: '08:00' }, TODAY)).toBe('06:30');
  });
  it('gives the one-line summary', () => {
    expect(welcomeSummary({ face: 'great', bed: '23:00', wake: '07:00' })).toEqual({ face: 'great', hours: 8, minutes: 0, wake: '07:00' });
  });
});
