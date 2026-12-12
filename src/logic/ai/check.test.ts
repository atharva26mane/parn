import { aiFailureKey, cardTimesOk, checkChatOut } from './check';
import { UndoBatch } from './undo';

const ids = ['water', 'food'];

describe('checkChatOut', () => {
  it('accepts a good answer and tidies water', () => {
    const r = checkChatOut({ reply: 'Added.', entries: [{ text: 'half litre water', category: 'water' }] }, 'drank half litre', ids);
    expect(r).toEqual({ ok: true, entries: [{ text: 'water 500ml', category: 'water' }] });
  });
  it.each([
    [null, 'bad'],
    [{ reply: '' }, 'bad'],
    [{ reply: 'x', entries: 'no' }, 'bad'],
    [{ reply: 'x', action: 'explode' }, 'bad'],
    [{ reply: 'x', actions: Array(9).fill({ name: 'a' }) }, 'bad'],
  ])('rejects the wrong shape %#', (out, key) => {
    expect(checkChatOut(out, 'hi', ids)).toHaveProperty(key);
  });
  it('asks when unsure', () => {
    expect(checkChatOut({ reply: 'x', entries: [{ text: 'run', category: 'sport' }] }, 'run', ids)).toMatchObject({ ask: 'category' });
    expect(checkChatOut({ reply: 'x', entries: [{ text: 'rice', category: 'food', time: '25:00' }] }, 'rice', ids)).toMatchObject({ ask: 'time' });
    expect(checkChatOut({ reply: 'x', entries: [{ text: 'water 500ml', category: 'water' }] }, 'drank 250 ml', ids)).toMatchObject({ ask: 'water' });
    expect(checkChatOut({ reply: 'x', entries: [{ text: 'water 500ml', category: 'water' }] }, 'drank some water', ids)).toMatchObject({ ask: 'water' });
  });
  it('checks card times', () => {
    expect(cardTimesOk('Added at 3:45 pm.', 'tablet at 3:45 pm', [{ time: '15:45' }], '10:00')).toBe(true);
    expect(cardTimesOk('Added at 9 pm.', 'tablet at 3:45 pm', [{ time: '21:00' }], '10:00')).toBe(false);
    expect(cardTimesOk('Added.', 'tablet', [{ time: '10:05' }], '10:00')).toBe(true);
  });
  it('maps failures', () => {
    expect(aiFailureKey('busy')).toBe('busy');
    expect(aiFailureKey('weird')).toBe('other');
  });
});

describe('UndoBatch', () => {
  it('undoes newest first and expires', async () => {
    let fire: () => void = () => {};
    const timer = { set: (fn: () => void) => ((fire = fn), 1), clear: () => {} };
    const seen: number[] = [];
    const b = new UndoBatch<string>(undefined, timer);
    b.push('a', () => void seen.push(1));
    b.push('b', () => void seen.push(2));
    expect(await b.undoAll()).toBe(2);
    expect(seen).toEqual([2, 1]);
    b.push('c', () => void seen.push(3));
    fire();
    expect(b.count).toBe(0);
  });
});
