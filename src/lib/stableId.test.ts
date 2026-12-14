import { stableId } from './stableId';

describe('stableId', () => {
  it('is the same for the same text and looks like a UUID', () => {
    const a = stableId('tick:h1:2026-12-14');
    expect(a).toBe(stableId('tick:h1:2026-12-14'));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('differs for different texts', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 300; d++) seen.add(stableId(`tick:h1:2026-12-${d}`));
    expect(seen.size).toBe(300);
    expect(stableId('a')).not.toBe(stableId('b'));
  });
});
