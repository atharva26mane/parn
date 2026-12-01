import { dayKey } from './day';
import { PROVERB_COUNT, proverbIndex } from './proverbs';
import en from '../i18n/locales/en.json';
import hi from '../i18n/locales/hi.json';
import mr from '../i18n/locales/mr.json';

describe('proverb of the day', () => {
  it('is the same all day and changes at the 4 AM day change', () => {
    const before = dayKey(new Date(2026, 10, 29, 3, 59));
    const after = dayKey(new Date(2026, 10, 29, 4, 0));
    expect(proverbIndex(before)).not.toBe(proverbIndex(after));
    expect(proverbIndex(after)).toBe(proverbIndex(dayKey(new Date(2026, 10, 29, 23, 0))));
  });
  it('stays in range and cycles through every proverb', () => {
    const seen = new Set<number>();
    for (let d = 1; d <= 60; d++) {
      const i = proverbIndex(`2026-12-${String(((d - 1) % 28) + 1).padStart(2, '0')}`);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(PROVERB_COUNT);
    }
    for (let d = 0; d < 60; d++) seen.add(proverbIndex(new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10)));
    expect(seen.size).toBe(60);
  });
  it('has at least 60 short, distinct proverbs in en, hi and mr', () => {
    for (const lang of [en, hi, mr]) {
      const list = lang.proverbs.list as string[];
      expect(list.length).toBeGreaterThanOrEqual(60);
      expect(new Set(list).size).toBe(list.length);
      for (const p of list) expect(p.trim().length > 0 && p.length <= 80).toBe(true);
    }
  });
});
