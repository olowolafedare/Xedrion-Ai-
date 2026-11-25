# Xedrion AI

Xedrion AI is a worldwide AI search-and-answer application. The web application runs on Cloudflare, Neon Postgres stores the search index, answer cache, feedback, chat history and plugin connections, and the model providers are called from server-side API routes.

## AI provider routing

The configured provider order is:

1. **Groq** — primary provider.
2. **Qwen through OpenRouter** — backup provider.
3. **Gemini** — third provider.
4. **Optional Xedrion-hosted OpenAI-compatible endpoint** — additional fallback when explicitly configured.

The application tries the next configured provider when a provider is unavailable, rate-limited, returns an error, or returns an empty response. Paid providers and GPU hosting are not required to use the current architecture. Do not remove the Groq configuration until a replacement has passed end-to-end tests and the owner has approved the change.

## Search and answer quality

- LangSearch provides the primary web-search integration when `LANGSEARCH_API_KEY` is configured.
- DuckDuckGo is an independent no-key fallback; it is not treated as a complete substitute for a dedicated search API.
- Neon Postgres stores the owned web-page index, cached answers, chats and plugin connections.
- Time-sensitive questions bypass the answer cache and use fresh retrieval.
- Search candidates are ranked for query relevance; sports-result research favours official competition and club sources and penalises previews and future fixtures.
- Answers can cite retrieved candidates inline. The UI maps citations to source links and renders Markdown headings, lists, quotations and tables.
- Search failure must never be represented as a successful live lookup. If current information cannot be verified, the answer must say so.

## Application architecture

- **Frontend/API:** Next.js 15 on Cloudflare Workers (OpenNext adapter).
- **Database/search index/cache:** Neon Postgres.
- **Primary model:** Groq.
- **Backup models:** Qwen via OpenRouter, then Gemini.
- **Optional inference host:** OpenAI-compatible endpoint via `XEDRION_MODEL_BASE_URL`.

## Environment variables

- `GROQ_API_KEY` and `GROQ_MODEL`: primary model.
- `OPENROUTER_API_KEY` and `OPENROUTER_BACKUP_MODEL`: Qwen backup.
- `GEMINI_API_KEY` and `GEMINI_BACKUP_MODEL`: third provider.
- `LANGSEARCH_API_KEY`: primary web-search integration.
- `DATABASE_URL`: pooled Neon connection string (server-side only).
- `XEDRUO_AUTH_ORIGIN`: central Xedruo authentication gateway used to verify sessions (defaults to `https://xedruo.com`).
- `XEDRION_CRAWL_SECRET` and `CRON_SECRET`: protect crawler and scheduled endpoints.
- `XEDRION_MODEL_BASE_URL`, `XEDRION_MODEL_API_KEY`, and `XEDRION_MODEL_NAME`: optional hosted-model fallback.

Never expose service-role keys, model-provider keys, crawl secrets or model-server keys to browser code. Never commit real secrets to Git.

## Development

```bash
npm install
npm run lint
npm run build
```

## Database schema and migrations

The schema is defined in TypeScript in `db/schema.ts` and migrated with Drizzle (`drizzle.config.ts`). First time on an empty Neon database:

1. `npm install`
2. Set `DIRECT_DATABASE_URL` (non-pooler Neon connection string) in `.env.local`.
3. `npm run db:generate` creates the table migration in `drizzle/`.
4. `npx drizzle-kit generate --custom --name=search_web_pages`, then paste `db/search_web_pages.sql` into the new empty migration file.
5. `npm run db:migrate` applies both.

After any schema change, edit `db/schema.ts`, run `npm run db:generate`, review the SQL, then `npm run db:migrate`. Commit the `drizzle/` folder. Access control is enforced in the API routes: chat and plugin routes verify the caller's Xedruo session through the central gateway (`lib/auth-server.ts`) and always filter by the verified account id. The app should use `DATABASE_URL` (pooled) with a limited role; never expose either string to the browser.

## Quality and safe rollout

The repository includes feedback capture/evaluation, protected automation diagnostics, spreadsheet analysis, document drafting and PDF/Office file generation. Feedback evaluation produces recommendations; it does not retrain model weights or silently change production prompts.

Use a preview deployment and verify:
1. A normal knowledge question.
2. A current-events question with inline citations.
3. A latest sports result, including completed-match date and score.
4. Provider fallback when the primary provider is unavailable.
5. Markdown headings, lists, tables and citation links.
6. Document drafting and spreadsheet analysis.
7. Chat history, authentication, feedback and file downloads.

Production releases must pass lint and build checks. Keep changes isolated to this repository; Pay & Play and other Xedruo projects are out of scope.


## Universal task intelligence and data analyst capabilities

All user-facing AI routes share the task contract in `lib/task-intelligence.ts`. The latest user prompt is the controlling objective; conversation history only resolves references and preserves active constraints. Specialist modes are conditional, so KPI and analytics instructions are activated when relevant rather than forced into unrelated answers.

- Core search and answer generation classifies each prompt, applies the shared quality/truthfulness contract, and ranks KPI/data-analysis research candidates for task relevance.
- The company-assistant API delegates to the same core search route and therefore inherits the same task handling.
- Spreadsheet analysis activates the data analyst contract and preserves source values, rows, identifiers and ordering; it must disclose truncation and flag ambiguous values.
- Document drafting uses the same task contract while respecting the requested document format, tone, scope and length.
- Professional capabilities include Excel, Power BI/DAX, SQL, Python/pandas, statistics, financial analysis, data cleaning, forecasting, visualisation and business intelligence. These are capabilities, not credentials or certifications held by the AI.
- KPI answers should define relevant measures, show formulas, calculate from supplied data where possible, state units/periods, compare targets only when provided, explain variance and identify missing inputs. Never invent targets or benchmark values.

Release checks should cover ordinary knowledge, coding, writing, calculations, uploaded spreadsheet analysis, KPI calculations, financial analysis, current research, election information, sports results, provider fallback and source citations. Do not claim 100% accuracy; verify real production behaviour with representative prompts and real uploaded files.


## Production release workflow

- Keep this repository as the single source of truth for Xedrion AI web and API code.
- Merge reviewed changes into `main`; do not deploy from unrelated or unreviewed contributor commits.
- Cloudflare production deployments must be created by an authorized Xedruo team member and must pass the repository's lint and build checks.
- Keep secrets in Cloudflare secrets (`wrangler secret put`); never commit credentials.
- Verify the production URL, authentication, database connectivity, model-provider fallback, search freshness, and file workflows after each release.

## Cloudflare deployment

See `CLOUDFLARE.md` for the one-time setup (secrets, deploy, scheduled jobs) and the deploy workflow.


## Account profile and dashboard data flow

- Central Xedruo Auth is the source of truth for the user's Xedruo ID, verified email, and identity. Xedrion verifies the HttpOnly session server-side through `lib/auth-server.ts`.
- Neon Postgres stores Xedrion-owned account data. The `xedrion_user_profiles` table is keyed by the verified Central Auth account ID and stores app-level display-name preference, bio, timezone, and locale.
- Chat history, messages, and plugin connections remain in their existing Neon tables and are scoped to the same verified account ID. API requests never accept an account ID from the browser as an ownership selector.
- `GET/PATCH /api/profile` reads and updates the signed-in user's profile. `GET /api/account/overview` returns account-scoped activity counts.
- `GET /api/chats` supports cursor pagination with a bounded page size (1–50); the existing `chats` response field is retained for compatibility.
- The account UI is available at `/dashboard` and `/profile`. Apply the `0003_add_xedrion_user_profiles` Drizzle migration before enabling these pages in a database-backed environment.
