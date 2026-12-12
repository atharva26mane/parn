import { startStep, tenFromQuality } from './flow';
import { qualityFromTen } from './sleep';

const sleep = { id: 's', dayKey: '2026-12-12', bed: '23:00', wake: '07:00', hours: 8, quality: 4, skipped: false, src: 'welcome' as const, savedAt: '2026-12-12T02:00:00.000Z' };
const row = (o: Partial<{ status: 'in_progress' | 'done' | 'skipped'; night_wakeups: number | null; breakfast: 'yes' | null; energy: number | null }>) => ({ status: 'in_progress' as const, night_wakeups: null, breakfast: null, energy: null, ...o });

describe('morning welcome steps', () => {
  it('turns quality into the 0 to 10 score and back', () => {
    expect([1, 2, 3, 4, 5].map(tenFromQuality)).toEqual([0, 3, 5, 8, 10]);
    expect([1, 2, 3, 4, 5].map((q) => qualityFromTen(tenFromQuality(q)))).toEqual([1, 2, 3, 4, 5]);
  });
  it('starts with sleep, then resumes on the first open question', () => {
    expect(startStep(null, null)).toBe(0);
    expect(startStep(sleep, null)).toBe(1);
    expect(startStep(sleep, row({ night_wakeups: 1 }))).toBe(2);
    expect(startStep(sleep, row({ night_wakeups: 1, breakfast: 'yes', energy: 6 }))).toBe(3);
    expect(startStep(sleep, row({ status: 'done' }))).toBe(0);
  });
});
