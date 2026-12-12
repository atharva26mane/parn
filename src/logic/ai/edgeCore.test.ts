import { cleanBody, DEFAULTS, makeLimiter, runAi, toGroqBody } from '../../../supabase/functions/ai/core';

const body = { contents: [{ parts: [{ text: 'hi' }] }], generationConfig: { responseMimeType: 'application/json' } };
const nowait = () => Promise.resolve();
const res = (status: number, data: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
const okGroq = (txt: string) => res(200, { choices: [{ message: { content: txt } }] });
const okGemini = (txt: string) => res(200, { candidates: [{ content: { parts: [{ text: txt }] } }] });

describe('Parn AI function core', () => {
  it('drops unknown body fields and refuses empty ones', () => {
    expect(cleanBody({ contents: [{ parts: [] }], tools: ['x'] })).toEqual({ contents: [{ parts: [] }] });
    expect(cleanBody({ contents: [] })).toBeNull();
    expect(cleanBody('x')).toBeNull();
  });
  it('turns a Gemini body into a Groq one', () => {
    const g = toGroqBody({ systemInstruction: { parts: [{ text: 'Be brief' }] }, contents: [{ role: 'model', parts: [{ text: 'a' }] }, { parts: [{ text: 'b' }] }], generationConfig: { responseMimeType: 'application/json' } }, 'm');
    expect(g.messages).toEqual([
      { role: 'system', content: 'Be brief' },
      { role: 'assistant', content: 'a' },
      { role: 'user', content: 'b' },
    ]);
    expect(g.response_format).toEqual({ type: 'json_object' });
    expect(g.temperature).toBe(0.2);
  });
  it('uses Groq first', async () => {
    const r = await runAi(async () => okGroq('{"a":1}'), { groq: 'k', gemini: 'k' }, DEFAULTS, body, 1000, nowait);
    expect(r).toEqual({ text: '{"a":1}', provider: 'groq', model: DEFAULTS.groq[0] });
  });
  it('retries once when busy, then moves to Gemini', async () => {
    const calls: string[] = [];
    const r = await runAi(
      async (url) => {
        calls.push(url.includes('groq') ? 'groq' : 'gemini');
        return url.includes('groq') ? res(429, {}) : okGemini('ok');
      },
      { groq: 'k', gemini: 'k' },
      DEFAULTS,
      body,
      1000,
      nowait,
    );
    expect(calls).toEqual(['groq', 'groq', 'gemini']);
    expect(r.provider).toBe('gemini');
  });
  it('says when no key is set', async () => {
    expect((await runAi(async () => okGroq('x'), {}, DEFAULTS, body, 1000, nowait)).why).toBe('nokey');
  });
  it('limits each person to 30 calls a minute', () => {
    const lim = makeLimiter();
    for (let i = 0; i < 30; i++) expect(lim('u', 1000)).toBe(false);
    expect(lim('u', 1000)).toBe(true);
    expect(lim('v', 1000)).toBe(false);
    expect(lim('u', 62000)).toBe(false);
  });
});
