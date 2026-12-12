# Turning on AI in Parn (owner only)

Parn works without AI (rule-based mode). The function `ai` was deployed to the **Parn** Supabase project on 12 Dec 2026 with "Verify JWT" on (never the Daily Log one). To turn AI on, the owner does the rest. Both providers have free tiers.

1. Get free API keys: Groq (console.groq.com) and Google Gemini (aistudio.google.com).
2. In Supabase > Edge Functions > Secrets, add `GROQ_API_KEY` and `GEMINI_API_KEY`. The keys never go in the app or this repo.
3. Open Parn, go to Settings and switch AI on.

To change the function later, redeploy `supabase/functions/ai/core.ts` and `index.ts` (Supabase CLI: `supabase functions deploy ai`).

The function needs no database tables. It allows any signed-in Parn user, up to 30 calls a minute each.
