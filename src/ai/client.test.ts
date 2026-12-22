import { callAi, failureOf, type Invoke } from './client';
import { cleanBody } from '../../supabase/functions/ai/core';

const body = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] };

describe('AI call', () => {
  it('returns the text', async () => {
    const invoke: Invoke = async () => ({ data: { text: '{"reply":"hi"}' }, error: null });
    expect(await callAi(invoke, body)).toEqual({ text: '{"reply":"hi"}' });
  });

  it('turns each failure into one reason', async () => {
    expect((await failureOf({ name: 'FunctionsFetchError', message: 'Failed to send a request' })).why).toBe('offline');
    expect((await failureOf({ name: 'AbortError', message: 'aborted' })).why).toBe('slow');
    expect((await failureOf({ name: 'FunctionsHttpError', context: { status: 404 } })).why).toBe('nokey');
    expect((await failureOf({ name: 'FunctionsHttpError', context: { status: 401 } })).why).toBe('auth');
    expect((await failureOf({ name: 'FunctionsHttpError', context: { status: 503, json: async () => ({ why: 'busy' }) } })).why).toBe('busy');
    expect((await failureOf({ name: 'FunctionsHttpError', context: { status: 502, json: async () => ({ why: 'nokey', detail: 'no keys' }) } }))).toEqual({ why: 'nokey', detail: 'no keys' });
    expect((await failureOf({ name: 'FunctionsHttpError', context: { status: 500 } })).why).toBe('other');
  });

  it('treats a thrown error or an empty answer as a failure', async () => {
    const boom: Invoke = async () => { throw Object.assign(new Error('network down'), { name: 'TypeError' }); };
    expect(await callAi(boom, body)).toMatchObject({ why: 'offline' });
    const empty: Invoke = async () => ({ data: { text: '' }, error: null });
    expect(await callAi(empty, body)).toMatchObject({ why: 'other' });
  });

  it('sends what the server reads: { body, timeoutMs }', async () => {
    const seen: unknown[] = [];
    const invoke: Invoke = async (_name, opts) => { seen.push(opts.body); return { data: { text: 'ok' }, error: null }; };
    await callAi(invoke, body, 9000);
    const msg = seen[0] as { body?: unknown; timeoutMs?: number };
    expect(msg.timeoutMs).toBe(9000);
    expect(cleanBody(msg.body)).toEqual(body);
  });
});
