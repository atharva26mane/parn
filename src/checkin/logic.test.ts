import { dayPart, isCheckInDismissed, markCheckInDismissed, resetCheckInDismissed, firstUnanswered, shouldOpenCheckIn, summarize } from './logic';
import type { CheckIn } from '../db/types';

const base = { wake: '06:30', sleep: '23:00', enabled: true, today: null };
const at = (h: number, m = 0, d = 29) => new Date(2026, 10, d, h, m);

describe('when the check-in opens', () => {
  it('does nothing before wake time', () => expect(shouldOpenCheckIn({ ...base, now: at(6, 29) })).toBe(false));
  it('opens at wake time and later in the day', () => {
    expect(shouldOpenCheckIn({ ...base, now: at(6, 30) })).toBe(true);
    expect(shouldOpenCheckIn({ ...base, now: at(14) })).toBe(true);
  });
  it('does not open at or after sleep time', () => {
    expect(shouldOpenCheckIn({ ...base, now: at(23, 0) })).toBe(false);
    expect(shouldOpenCheckIn({ ...base, now: at(23, 30) })).toBe(false);
  });
  it('uses the 4 AM day rule: 2 AM is still last night, so nothing opens', () => {
    expect(shouldOpenCheckIn({ ...base, now: at(2, 0, 30) })).toBe(false);
    expect(shouldOpenCheckIn({ ...base, now: at(6, 30, 30) })).toBe(true);
  });
  it('a late sleep time past midnight keeps it open until then', () => {
    expect(shouldOpenCheckIn({ ...base, sleep: '01:00', now: at(0, 30, 30) })).toBe(true);
    expect(shouldOpenCheckIn({ ...base, sleep: '01:00', now: at(1, 30, 30) })).toBe(false);
  });
  it('is off when switched off, or when done or skipped; in-progress reopens', () => {
    expect(shouldOpenCheckIn({ ...base, now: at(9), enabled: false })).toBe(false);
    expect(shouldOpenCheckIn({ ...base, now: at(9), today: { status: 'done' } })).toBe(false);
    expect(shouldOpenCheckIn({ ...base, now: at(9), today: { status: 'skipped' } })).toBe(false);
    expect(shouldOpenCheckIn({ ...base, now: at(9), today: { status: 'in_progress' } })).toBe(true);
  });
});

describe('closing with the back button', () => {
  afterEach(resetCheckInDismissed);
  it('stays closed on foreground return, even with no row saved', () => {
    const inputs = { ...base, now: at(9), today: null };
    expect(shouldOpenCheckIn({ ...inputs, dismissedThisSession: isCheckInDismissed() })).toBe(true);
    markCheckInDismissed();
    expect(shouldOpenCheckIn({ ...inputs, dismissedThisSession: isCheckInDismissed() })).toBe(false);
    expect(shouldOpenCheckIn({ ...inputs, now: at(15), dismissedThisSession: isCheckInDismissed() })).toBe(false);
  });
  it('a cold start (flag reset) opens it again if not skipped or finished', () => {
    markCheckInDismissed();
    resetCheckInDismissed();
    expect(shouldOpenCheckIn({ ...base, now: at(9), today: { status: 'in_progress' }, dismissedThisSession: isCheckInDismissed() })).toBe(true);
    expect(shouldOpenCheckIn({ ...base, now: at(9), today: { status: 'skipped' }, dismissedThisSession: isCheckInDismissed() })).toBe(false);
  });
});

describe('helpers', () => {
  it('greeting part of day', () => {
    expect(dayPart(at(8))).toBe('morning');
    expect(dayPart(at(13))).toBe('afternoon');
    expect(dayPart(at(20))).toBe('evening');
  });
  it('resumes on the first unanswered question', () => {
    expect(firstUnanswered(null)).toBe(0);
    expect(firstUnanswered({ sleep_quality: 7, night_wakeups: null, breakfast: null, energy: null })).toBe(1);
    expect(firstUnanswered({ sleep_quality: 7, night_wakeups: 1, breakfast: 'yes', energy: 3 })).toBe(3);
  });
  it('summary', () => {
    const row: CheckIn = { user_id: 'u', day_key: 'd', sleep_quality: 7, night_wakeups: 1, breakfast: 'yes', energy: 6, status: 'done', created_at: '', updated_at: '', deleted_at: null, night_water: null };
    expect(summarize(row)).toMatchObject({ kind: 'done', sleep: 7 });
    expect(summarize({ ...row, status: 'skipped' })).toEqual({ kind: 'skipped' });
    expect(summarize({ ...row, status: 'in_progress' })).toBeNull();
    expect(summarize(null)).toBeNull();
  });
});
