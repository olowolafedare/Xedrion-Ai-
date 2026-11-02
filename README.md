# Xedrion AI

Xedrion AI is a worldwide AI search-and-answer application. The web application runs on Vercel, Supabase stores the search index, answer cache and feedback, and the model providers are called from server-side API routes.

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
- Supabase stores the owned web-page index and cached answers.
- Time-sensitive questions bypass the answer cache and use fresh retrieval.
- Search candidates are ranked for query relevance; sports-result research favours official competition and club sources and penalises previews and future fixtures.
- Answers can cite retrieved candidates inline. The UI maps citations to source links and renders Markdown headings, lists, quotations and tables.
- Search failure must never be represented as a successful live lookup. If current information cannot be verified, the answer must say so.

## Application architecture

- **Frontend/API:** Next.js 15 on Vercel.
- **Database/search index/cache:** Supabase.
- **Primary model:** Groq.
- **Backup models:** Qwen via OpenRouter, then Gemini.
- **Optional inference host:** OpenAI-compatible endpoint via `XEDRION_MODEL_BASE_URL`.

## Environment variables

- `GROQ_API_KEY` and `GROQ_MODEL`: primary model.
- `OPENROUTER_API_KEY` and `OPENROUTER_BACKUP_MODEL`: Qwen backup.
- `GEMINI_API_KEY` and `GEMINI_BACKUP_MODEL`: third provider.
- `LANGSEARCH_API_KEY`: primary web-search integration.
- `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: server-side Supabase access.
- `XEDRION_CRAWL_SECRET` and `CRON_SECRET`: protect crawler and scheduled endpoints.
- `XEDRION_MODEL_BASE_URL`, `XEDRION_MODEL_API_KEY`, and `XEDRION_MODEL_NAME`: optional hosted-model fallback.

Never expose service-role keys, model-provider keys, crawl secrets or model-server keys to browser code. Never commit real secrets to Git.

## Development

```bash
npm install
npm run lint
npm run build
```

## Supabase runtime schema

The Xedrion AI-specific database objects are provisioned by `20261030071111_xedrion_ai_runtime_support.sql` and `20261030071131_xedrion_chat_privilege_hardening.sql`. These migrations create the answer cache, owned-page search index, persistent crawl queue, feedback/evaluation tables, and account-owned chat history. Chat tables are accessible only to authenticated users and are protected by `auth.uid()` RLS policies; cache, index, crawl and feedback tables are server-only through explicit `service_role` grants. Do not grant `anon` access to private Xedrion data. The connected Supabase project is shared with other Xedruo products; this repository tracks only Xedrion-specific migrations. Do not run a blind full-project `supabase db push` from this repository because the remote migration history also contains migrations owned by other products.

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
- Vercel production deployments must be created by an authorized Xedruo team member and must pass the repository's lint and build checks.
- Keep secrets in Vercel environment variables and Supabase secret storage; never commit credentials.
- Verify the production URL, authentication, Supabase connectivity, model-provider fallback, search freshness, and file workflows after each release.
