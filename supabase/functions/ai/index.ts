// Parn's Supabase Edge Function "ai". Deploy with "Verify JWT" ON.
// Keys live only in Supabase secrets GROQ_API_KEY and GEMINI_API_KEY (never in the app or this repo).
// Deploying this and setting the secrets is done by the owner; see docs/AI-SETUP.md.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { cleanBody, DEFAULTS, makeLimiter, MAX_REQ_BYTES, runAi } from './core.ts';

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const limited = makeLimiter();

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ why: 'other', detail: 'POST only' }, 405);
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ why: 'auth', detail: 'not signed in' }, 401);

  // Any signed-in Parn user may use AI. The user is read with their own token (no service role key needed).
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false },
  });
  const { data: u, error: ue } = await asUser.auth.getUser(token);
  if (ue || !u?.user) return json({ why: 'auth', detail: 'not signed in' }, 401);
  if (limited(u.user.id, Date.now())) return json({ why: 'busy', detail: 'rate limit' }, 429);

  const raw = await req.text();
  if (raw.length > MAX_REQ_BYTES) return json({ why: 'other', detail: 'request too big' }, 413);
  let msg: { body?: unknown; timeoutMs?: number } | null = null;
  try {
    msg = JSON.parse(raw);
  } catch (_) {
    /* handled below */
  }
  const body = cleanBody(msg?.body);
  if (!body) return json({ why: 'other', detail: 'bad request' }, 400);

  const t = Math.min(Math.max(Number(msg?.timeoutMs) || 20000, 4000), 28000);
  const r = await runAi(fetch, { groq: Deno.env.get('GROQ_API_KEY') || '', gemini: Deno.env.get('GEMINI_API_KEY') || '' }, DEFAULTS, body, t);
  if (r.text) return json({ text: r.text, provider: r.provider, model: r.model });
  return json({ why: r.why || 'other', detail: r.detail || '' }, r.why === 'busy' ? 503 : 502);
});
