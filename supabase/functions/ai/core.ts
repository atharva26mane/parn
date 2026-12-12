// Pure logic for Parn's own "ai" Edge Function. No secrets here. Tested by src/logic/ai/edgeCore.test.ts.
// Copied from Daily Log's function and changed for Parn: any signed-in Parn user may use it (no approval list),
// there is no config table (the model list is fixed here), and there is no browser origin list (Parn is a phone app).
// The app sends a Gemini-style body; this turns it into a Groq one when needed.

export type Cfg = { order: ('groq' | 'gemini')[]; groq: string[]; gemini: string[] };
export const DEFAULTS: Cfg = {
  order: ['groq', 'gemini'],
  groq: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'],
};
export const MAX_REQ_BYTES = 40000;
export const MAX_ANS_BYTES = 32000;
export const CALLS_PER_MINUTE = 30;

type Part = { text?: string };
type Content = { role?: string; parts?: Part[] };
export type AiBody = {
  contents: Content[];
  systemInstruction?: { parts?: Part[] };
  generationConfig?: { temperature?: number; responseMimeType?: string; responseSchema?: unknown };
};

export function toGroqBody(body: AiBody, model: string) {
  const msgs: { role: string; content: string }[] = [];
  let sys = body.systemInstruction?.parts ? body.systemInstruction.parts.map((p) => p.text ?? '').join('\n') : '';
  const gc = body.generationConfig ?? {};
  if (gc.responseSchema) sys += '\nReply with ONLY a JSON object that follows this schema (no other text):\n' + JSON.stringify(gc.responseSchema);
  if (sys) msgs.push({ role: 'system', content: sys.trim() });
  for (const c of body.contents) {
    msgs.push({ role: c.role === 'model' ? 'assistant' : 'user', content: (c.parts ?? []).map((p) => p.text ?? '').join('\n') });
  }
  const out: { model: string; messages: typeof msgs; temperature: number; response_format?: { type: string } } = {
    model,
    messages: msgs,
    temperature: gc.temperature == null ? 0.2 : gc.temperature,
  };
  if (gc.responseMimeType === 'application/json') out.response_format = { type: 'json_object' };
  return out;
}

/** Only these body fields are passed on. Anything else from the phone is dropped. */
export function cleanBody(b: unknown): AiBody | null {
  if (!b || typeof b !== 'object') return null;
  const o = b as Record<string, unknown>;
  if (!Array.isArray(o.contents) || !o.contents.length) return null;
  const out: AiBody = { contents: o.contents as Content[] };
  if (o.systemInstruction) out.systemInstruction = o.systemInstruction as AiBody['systemInstruction'];
  if (o.generationConfig) out.generationConfig = o.generationConfig as AiBody['generationConfig'];
  return out;
}

/** Per-person limit inside one server instance: 30 calls a minute. Returns true when over the limit. */
export function makeLimiter(perMinute = CALLS_PER_MINUTE) {
  const hits = new Map<string, number[]>();
  return (uid: string, now: number): boolean => {
    const a = (hits.get(uid) ?? []).filter((t) => now - t < 60000);
    a.push(now);
    hits.set(uid, a);
    return a.length > perMinute;
  };
}

export type Why = 'busy' | 'key' | 'other' | 'slow' | 'offline' | 'nokey' | 'auth';
export type Result = { text?: string; provider?: string; model?: string; why?: Why; detail?: string };
type Fetch = (url: string, init: { method: string; signal: AbortSignal; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;
type One = { text?: string; why?: Why; detail?: string; retry?: boolean; next?: boolean };

async function one(f: Fetch, kind: 'groq' | 'gemini', model: string, key: string, body: AiBody, ms: number): Promise<One> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const g = kind === 'groq';
    const res = await f(
      g ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
      {
        method: 'POST',
        signal: ctrl.signal,
        headers: g ? { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key } : { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(g ? toGroqBody(body, model) : body),
      },
    );
    if (!res.ok) {
      let msg = '';
      try {
        const j = (await res.json()) as { error?: { message?: string } };
        msg = j.error?.message ?? '';
      } catch {
        /* ignore */
      }
      const busy = res.status === 429 || res.status >= 500;
      return {
        detail: kind + ' ' + model + ': ' + res.status + (msg ? ' - ' + String(msg).slice(0, 120) : ''),
        why: busy ? 'busy' : res.status === 401 || res.status === 403 ? 'key' : 'other',
        retry: busy,
        next: res.status === 404 || res.status === 400,
      };
    }
    const d = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const raw = g ? d?.choices?.[0]?.message?.content : d?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) return { detail: kind + ' ' + model + ': empty answer', why: 'other', next: true };
    return { text: String(raw) };
  } catch (e) {
    const slow = (e as { name?: string })?.name === 'AbortError';
    return { detail: kind + ': ' + (slow ? 'took too long' : 'unreachable'), why: slow ? 'slow' : 'offline', retry: true };
  } finally {
    clearTimeout(timer);
  }
}

/** Groq first, then Gemini. One retry when a service is busy. */
export async function runAi(
  f: Fetch,
  keys: { groq?: string; gemini?: string },
  cfg: Cfg,
  body: AiBody,
  ms = 20000,
  wait = (n: number) => new Promise<void>((r) => setTimeout(r, n)),
): Promise<Result> {
  let last: Result = { why: 'nokey', detail: 'no provider key set on the server' };
  for (const kind of cfg.order) {
    const key = kind === 'groq' ? keys.groq : keys.gemini;
    if (!key) continue;
    for (const model of kind === 'groq' ? cfg.groq : cfg.gemini) {
      let r = await one(f, kind, model, key, body, ms);
      if (r.detail && r.retry) {
        await wait(600);
        r = await one(f, kind, model, key, body, ms);
      }
      if (r.text) {
        if (r.text.length > MAX_ANS_BYTES) return { why: 'other', detail: 'answer too long' };
        return { text: r.text, provider: kind, model };
      }
      last = { why: r.why, detail: r.detail };
      if (!r.next) break; // busy, bad key or offline: next provider
    }
  }
  return last;
}
