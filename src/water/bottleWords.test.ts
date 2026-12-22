import i18n from '../i18n';
import { bottleState, catchUp, startBottle } from '../logic/bottle';
import { bottleStepWords, isCatchingUp, shortMl } from './bottleWords';

const t = i18n.t.bind(i18n);
const fmt = (n: number) => n.toLocaleString('en');
const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m).getTime();

describe('bottle plan words (Daily Log Next bottleSteps.ts)', () => {
  it('on plan: "Next", "Drink to mark 1 by …" and "N ml · finish by … · N ml left"', () => {
    const o = startBottle(1000, at(9), 0);
    const first = bottleState(o, at(9, 5));
    const w = bottleStepWords(t, fmt, o, first, at(9, 5));
    expect(w?.title).toMatch(/^Drink to mark 1 by /);
    expect(w?.sub).toMatch(/^\d+ ml · finish by .+ · 1,000 ml left$/);
    // The first step is due at the start: "Now". Once it is drunk, the next one is "Next".
    expect(w?.label).toBe('Now');
    const after = bottleState(o, at(9, 5), first.steps[0].mark);
    expect(bottleStepWords(t, fmt, o, after, at(9, 5))?.label).toBe('Next');
    expect(w?.catchUp).toBe(false);
  });

  it('late: "Catch up", "Drink N ml now" and the catch-up line', () => {
    const o = catchUp(startBottle(1000, at(12), 0), at(15), 0, at(23), 20);
    const s = bottleState(o, at(15));
    expect(isCatchingUp(o, s)).toBe(true);
    const w = bottleStepWords(t, fmt, o, s, at(15));
    expect(w?.label).toBe('Catch up');
    expect(w?.title).toMatch(/^Drink \d+ ml now$/);
    expect(w?.sub).toMatch(/^Catching up: 1,000 ml left, at most 250 ml every 20 min\. (New finish|Done by) .+\.$/);
  });

  it('close to bed: says how much can stay in the bottle', () => {
    const o = catchUp(startBottle(1000, at(19), 0), at(20), 0, at(23), 20);
    const s = bottleState(o, at(20));
    expect(shortMl(o, s)).toBeGreaterThan(0);
    expect(bottleStepWords(t, fmt, o, s, at(20))?.sub).toMatch(/ml can stay in the bottle\.$/);
  });

  it('nothing to drink: no words', () => {
    const o = { ...startBottle(1000, at(9), 0), done: 99 };
    expect(bottleStepWords(t, fmt, o, bottleState(o, at(11)), at(11))).toBeNull();
  });
});
