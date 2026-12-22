import i18n from '../i18n';
import type { Invoke } from '../ai/client';
import { DEFAULT_STATE } from '../logic/categories';
import { aiSort, readSort, sortBody } from './aiSort';

const t = i18n.getFixedT('en');
const answer = (text: string | null, error: unknown = null): Invoke => async () => ({ data: text == null ? null : { text }, error });

describe('Add entry AI sorting (DLN classify)', () => {
  it('lists only the visible categories with their hints and asks for an id or "unsure"', () => {
    const { body, ids } = sortBody('felt off "today"', DEFAULT_STATE, t);
    expect(ids).toContain('symptoms');
    expect(ids).not.toContain('gudlax');
    const prompt = body.contents[0].parts[0].text;
    expect(prompt).toContain('- water: Water (ml and time)');
    expect(prompt).toContain(`Line: "felt off 'today'"`);
    expect((body.generationConfig?.responseSchema as { properties: { category: { enum: string[] } } }).properties.category.enum).toEqual([...ids, 'unsure']);
  });

  it('reads a known id; anything else is unsure', () => {
    expect(readSort('{"category":"sleep"}', ['sleep', 'food'])).toEqual({ cat: 'sleep' });
    expect(readSort('{"category":"unsure"}', ['sleep'])).toEqual({ why: 'unsure' });
    expect(readSort('{"category":"weather"}', ['sleep'])).toEqual({ why: 'unsure' });
    expect(readSort('not json', ['sleep'])).toEqual({ why: 'unsure' });
  });

  it('is "down" when the AI cannot be reached', async () => {
    expect(await aiSort(answer('{"category":"notes"}'), 'call home', DEFAULT_STATE, t)).toEqual({ cat: 'notes' });
    expect(await aiSort(answer(null, { name: 'FunctionsFetchError', message: 'Failed to send' }), 'call home', DEFAULT_STATE, t)).toEqual({ why: 'down' });
  });
});
