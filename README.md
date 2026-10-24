# Xedrion AI

Xedrion AI is being built as a worldwide, increasingly autonomous AI search and answer platform. The goal is for Xedrion to operate its own search index and progressively automate evaluation, learning from feedback, scaling, hosting operations, and safe deployment.

## Current architecture

- **Next.js App Router** — web application and API
- **Xedrion-owned search index** — PostgreSQL full-text search in Supabase; no third-party web-search API is used by the current search endpoint
- **Xedrion crawler** — fetches permitted public pages from configured seed URLs, with rate and page limits
- **Groq** — generates answers from retrieved indexed pages and adds source-number citations
- **Supabase** — stores indexed pages and optional answer cache
- **Vercel** — hosts the application and can deploy reviewed commits from the connected GitHub repository

## Environment variables

Set these in **Vercel → xedrion-ai → Settings → Environment Variables** for the appropriate environment:

Required for AI answers:
- `GROQ_API_KEY` — API key from the Groq Console

Required for the owned search index and crawler:
- `NEXT_PUBLIC_SUPABASE_URL` — Xedrion AI's Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key. Keep it secret; never expose it in client-side code.
- `XEDRION_CRAWL_SECRET` — a long, random secret used to protect the crawler endpoint. Send it only in the `x-crawl-secret` header.

Optional:
- `GROQ_MODEL` — model ID; defaults to `openai/gpt-oss-120b`

Do not configure or expose third-party search-provider keys for the current owned-index search path.

## Initialize the owned search index

1. Open the Supabase project dedicated to Xedrion AI.
2. Open **SQL Editor**.
3. Run `supabase/migrations/202610240002_owned_search_index.sql`.
4. Confirm the three required Supabase/crawler environment variables are configured in Vercel.
5. Deploy the Xedrion AI project.
6. Use the protected `POST /api/crawl` endpoint to submit a small list of public seed URLs. The request body shape is `{ "seeds": ["https://example.org"] }`; provide `XEDRION_CRAWL_SECRET` as the `x-crawl-secret` header. Start with websites you own or sites whose terms and robots rules permit crawling.

The crawler has strict per-run limits and is an MVP, not a production-grade internet crawler. Before broad use, it needs stronger DNS/IP-based SSRF defenses, redirect-by-redirect destination validation, robust robots handling, crawl scheduling, deduplication, recrawl policies, and monitoring. Never expose the crawler without authentication.

## Answer cache

To enable the optional persistent answer cache, run `supabase/migrations/202610240001_answer_cache.sql` in the same Supabase project. Cached answers use a 24-hour expiry by default. Search results are based on Xedrion's own index; cache entries do not expand index coverage.

## Autonomous operation roadmap

See [AUTONOMY_ROADMAP.md](./AUTONOMY_ROADMAP.md) for the staged plan for self-evaluation, feedback-based improvement, safe code changes, CI checks, automatic deployments, crawl scheduling, monitoring, and controlled scaling.

The system must not be allowed to rewrite production code and deploy it without checks. The intended loop is: **observe → propose → test in isolation → evaluate → deploy if checks pass → monitor → roll back on regression**. Human approval remains required for high-risk changes, credentials, spending limits, destructive database operations, and security-policy changes.

## Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Before shipping a change, run:

```bash
npm run lint
npm run build
```

## Current limitations

Xedrion's own index starts empty and grows only as permitted pages are crawled. This is not yet a full-world-scale search index. Worldwide coverage requires ongoing crawling infrastructure, queueing, storage, ranking, freshness controls, abuse prevention, and operational monitoring. A Vercel deployment marked READY does not by itself verify the Supabase migration, secrets, crawler, or end-to-end search flow.
