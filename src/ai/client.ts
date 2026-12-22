// Calls Parn's own AI function on Supabase. The AI keys live only on the server.
// Every failure comes back as one reason code, which the chat turns into one plain sentence.
import type { AiFailure } from '../logic/ai/check';

export const CHAT_TIMEOUT_MS = 25000;

export type AiBody = {
  contents: { role: string; parts: { text: string }[] }[];
  systemInstruction?: { parts: { text: string }[] };
  generationConfig?: { temperature?: number; responseMimeType?: string; responseSchema?: unknown };
};
export type AiAnswer = { text: string } | { why: AiFailure; detail: string };

/** The bit of supabase.functions.invoke this needs, so tests can pass a fake. */
export type Invoke = (name: string, options: { body: unknown; timeout?: number }) => Promise<{ data: unknown; error: unknown }>;

const WHY: AiFailure[] = ['busy', 'offline', 'slow', 'auth', 'key', 'nokey'];

/** Reads the reason out of a failed call. */
export async function failureOf(error: unknown): Promise<{ why: AiFailure; detail: string }> {
  const e = error as { name?: string; message?: string; context?: { status?: number; json?: () => Promise<unknown> } };
  const name = e?.name ?? '';
  const msg = String(e?.message ?? '');
  if (name === 'AbortError' || /timeout|timed out|aborted/i.test(msg)) return { why: 'slow', detail: msg };
  if (name === 'FunctionsFetchError' || /network|fetch failed|Failed to send/i.test(msg)) return { why: 'offline', detail: msg };
  if (name === 'FunctionsRelayError') return { why: 'busy', detail: msg };
  const status = e?.context?.status;
  if (status === 404) return { why: 'nokey', detail: 'function not deployed' };
  let body: { why?: string; detail?: string } = {};
  try {
    body = ((await e?.context?.json?.()) ?? {}) as typeof body;
  } catch {
    // no JSON body
  }
  const why = WHY.includes(body.why as AiFailure) ? (body.why as AiFailure) : status === 401 ? 'auth' : status === 429 || status === 503 ? 'busy' : 'other';
  return { why, detail: body.detail || msg || `status ${status ?? '?'}` };
}

export async function callAi(invoke: Invoke, body: AiBody, timeoutMs = CHAT_TIMEOUT_MS): Promise<AiAnswer> {
  try {
    // The server reads { body, timeoutMs } (supabase/functions/ai/index.ts), as Daily Log's function does.
    // Sending the AI body bare made every call fail with 400 "bad request".
    const { data, error } = await invoke('ai', { body: { body, timeoutMs }, timeout: timeoutMs + 3000 });
    if (error) return failureOf(error);
    const d = data as { text?: unknown; why?: string; detail?: string } | null;
    if (d && typeof d.text === 'string' && d.text.trim()) return { text: d.text };
    return { why: WHY.includes(d?.why as AiFailure) ? (d!.why as AiFailure) : 'other', detail: d?.detail ?? 'empty answer' };
  } catch (err) {
    return failureOf(err);
  }
}
