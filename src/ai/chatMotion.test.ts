import { revealMs, revealWords, WORD_MAX_DELAY_MS, WORD_MS, WORD_STEP_MS } from './chatMotion';

describe('word reveal', () => {
  it('gives each word its delay, 26 ms apart, across lines', () => {
    const w = revealWords('I will add\npoha to Food');
    expect(w.map((l) => l.map((x) => x.word))).toEqual([['I', 'will', 'add'], ['poha', 'to', 'Food']]);
    expect(w.flat().map((x) => x.delay)).toEqual([0, 26, 52, 78, 104, 130]);
  });

  it('starts no word later than 900 ms and ends after the last word', () => {
    const long = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');
    const d = revealWords(long).flat().map((x) => x.delay);
    expect(Math.max(...d)).toBe(WORD_MAX_DELAY_MS);
    expect(revealMs(long)).toBe(WORD_MAX_DELAY_MS + WORD_MS);
    expect(revealMs('two words')).toBe(WORD_STEP_MS + WORD_MS);
    expect(revealMs('   ')).toBe(0);
  });
});
