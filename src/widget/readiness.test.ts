import { rejectPendingWidgetLink } from './readiness';

describe('widget startup readiness', () => {
  it('keeps a cold-start link while auth or onboarding is still loading', () => {
    expect(rejectPendingWidgetLink(false, false, false)).toBe(false);
    expect(rejectPendingWidgetLink(false, true, false)).toBe(false);
  });
  it('rejects only confirmed signed-out or unfinished-onboarding links', () => {
    expect(rejectPendingWidgetLink(true, false, false)).toBe(true);
    expect(rejectPendingWidgetLink(true, true, false)).toBe(true);
    expect(rejectPendingWidgetLink(true, true, true)).toBe(false);
  });
});
