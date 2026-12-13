import { clockText, helloKind, sleepCardShows, sleptText, summaryText, welcomeOpen, welcomeShows } from './rules';

const at = (hh: number, mm = 0) => new Date(2026, 11, 12, hh, mm);

describe('morning welcome rules', () => {
  it('is open until finished, skipped or a sleep answer is in', () => {
    expect(welcomeOpen(null, null)).toBe(true);
    expect(welcomeOpen({ status: 'in_progress' }, null)).toBe(true);
    expect(welcomeOpen({ status: 'done' }, null)).toBe(false);
    expect(welcomeOpen({ status: 'skipped' }, null)).toBe(false);
    expect(welcomeOpen(null, { skipped: false })).toBe(false);
    expect(welcomeOpen(null, { skipped: true })).toBe(false);
  });

  it('shows by itself from 4 AM until noon, and the Home card from noon until 4 AM', () => {
    expect(welcomeShows(at(4), true)).toBe(true);
    expect(welcomeShows(at(11, 59), true)).toBe(true);
    expect(welcomeShows(at(12), true)).toBe(false);
    expect(welcomeShows(at(9), false)).toBe(false);
    expect(sleepCardShows(at(12), true)).toBe(true);
    expect(sleepCardShows(at(23), true)).toBe(true);
    expect(sleepCardShows(at(2), true)).toBe(true); // still the day before (4 AM rule)
    expect(sleepCardShows(at(5), true)).toBe(false);
    expect(sleepCardShows(at(15), false)).toBe(false);
  });

  it('says Hi when the line already greets, else greets by the hour', () => {
    const g = ['Good morning', 'Good afternoon', 'Good evening'];
    expect(helloKind('Good morning. Start slow.', g, at(8))).toBe('hi');
    expect(helloKind('Small steps count.', g, at(8))).toBe('morning');
    expect(helloKind('Small steps count.', g, at(13))).toBe('afternoon');
    expect(helloKind('Small steps count.', g, at(18))).toBe('evening');
  });

  it('writes hours and the wake time like Daily Log Next', () => {
    expect(sleptText('23:00', '06:30')).toBe('7h 30m');
    expect(sleptText('22:30', '06:30')).toBe('8h');
    expect(sleptText('07:00', '07:00')).toBe('');
    expect(clockText('06:30')).toBe('6:30');
    expect(clockText('13:05')).toBe('13:05');
  });
});

describe('summaryText', () => {
  const t = ((key: string, o?: { wake?: string }) => (o?.wake ? `${key}:${o.wake}` : key)) as unknown as Parameters<typeof summaryText>[1];
  it('reads like Daily Log Next: quality, hours, wake time; nothing for a skipped day', () => {
    expect(summaryText({ skipped: false, quality: 4, hours: 8, wake: '07:00' }, t)).toBe('welcome.quality.4 · 8h · welcome.upAt:7:00');
    expect(summaryText({ skipped: false, quality: null, hours: null, wake: null }, t)).toBe('welcome.quality.0');
    expect(summaryText({ skipped: true, quality: null, hours: null, wake: null }, t)).toBe('');
    expect(summaryText(null, t)).toBe('');
  });
});
