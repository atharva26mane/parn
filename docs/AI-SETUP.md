# Turning on AI in Parn (owner only)

Parn works without AI (rule-based mode). To turn AI on, the owner does these steps in the **Parn** Supabase project (never the Daily Log one). Both providers have free tiers.

1. Get free API keys: Groq (console.groq.com) and Google Gemini (aistudio.google.com).
2. In Supabase > Edge Functions > Secrets, add `GROQ_API_KEY` and `GEMINI_API_KEY`. The keys never go in the app or this repo.
3. In Supabase > Edge Functions, create a function named `ai` with "Verify JWT" on, and paste `supabase/functions/ai/core.ts` and `supabase/functions/ai/index.ts` (or deploy with the Supabase CLI: `supabase functions deploy ai`).
4. Open Parn, go to Settings and switch AI on.

The function needs no database tables. It allows any signed-in Parn user, up to 30 calls a minute each.
