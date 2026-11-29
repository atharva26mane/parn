import en from './locales/en.json';
import hi from './locales/hi.json';
import mr from './locales/mr.json';

function keys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('translations', () => {
  it('hi and mr have exactly the same keys as en', () => {
    const base = keys(en).sort();
    expect(keys(hi).sort()).toEqual(base);
    expect(keys(mr).sort()).toEqual(base);
  });
});
