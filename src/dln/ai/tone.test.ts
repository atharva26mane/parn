import { toneLine, toneOf } from './tone';

describe('AI personality', () => {
  it('defaults to calm and keeps a saved tone', () => {
    expect(toneOf(undefined)).toBe('calm');
    expect(toneOf('nonsense')).toBe('calm');
    expect(toneOf('short')).toBe('short');
  });
  it('only ever adds a TONE line that keeps the rules', () => {
    for (const t of ['calm', 'coach', 'short']) expect(toneLine(t)).toMatch(/^TONE: .*It never changes which actions you may use or any rule above\.$/);
  });
});
