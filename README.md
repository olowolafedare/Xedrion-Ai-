# Xedrion AI

Xedrion AI is a worldwide AI search and answer engine. It combines web search, source-backed answers, follow-up research, WhatsApp sharing, and an optional Supabase answer cache.

## Stack

- Next.js App Router
- Tavily for web search
- OpenRouter for AI-generated answers
- Supabase for optional persistent answer caching
- Vercel for hosting

## Required Vercel environment variables

Add these in **Vercel → xedrion-ai → Settings → Environment Variables** for the Production environment:

- `TAVILY_API_KEY` — Tavily search API key
- `OPENROUTER_API_KEY` — OpenRouter API key

Optional:

- `AI_MODEL` — OpenRouter model ID; defaults to `openai/gpt-4o-mini`
- `APP_URL` — canonical application URL; defaults to `https://xedrion-ai.vercel.app`
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key. Keep this secret; never expose it in client-side code.

After changing environment variables, redeploy the production project.

## Enable the answer cache

1. Open the Supabase project intended for Xedrion AI.
2. Open **SQL Editor**.
3. Run `supabase/migrations/202610240001_answer_cache.sql`.
4. Add `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Vercel Production environment variables.
5. Redeploy.

The cache stores normalized queries, answers, sources, timestamps, expiry, and hit counts. Cached answers expire after 24 hours by default. Without Supabase variables, search can still work but persistent caching is disabled.

## Local development

1. Install Node.js and dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set provider keys.
3. Run `npm run dev`.
4. Run `npm run build` before shipping changes.

## Current build status

The UI and search API code are present. A Vercel deployment has reported READY, but live search still needs provider keys. Supabase caching needs the migration and Supabase environment variables. A READY deployment does not by itself verify these integrations end-to-end.
