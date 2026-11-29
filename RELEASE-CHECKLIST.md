# Xedrion AI Release Verification Checklist

Use this checklist for a preview release before requesting production approval. Record the preview URL, commit SHA, tester, date/time (UTC), result, and a redacted evidence link for each check. Never paste API keys, cookies, refresh tokens, database URLs, or personal data into the report.

## 1. Build and deployment gates

- [ ] Run `npm test`, `npm run lint`, and `npm run build` for the exact candidate commit. Confirm every configured GitHub Actions validation job passes; if unit tests are not yet part of the workflow, record their local result separately rather than marking a missing CI job as passed.
- [ ] Cloudflare preview build completes successfully for that same commit and produces a reachable preview URL.
- [ ] Preview uses isolated/non-production auth callbacks and a non-production database. Do not point an untrusted preview at production credentials.
- [ ] No production route, Worker secret, database migration, or deployment is changed during preview verification.
- [ ] Record the exact commit SHA and deployment ID so results cannot be confused with a different build.

## 2. Health and configuration

- [ ] Request `GET /api/health` on the preview.
- [ ] Confirm the HTTP status and response body agree (healthy response is 200; degraded response is not reported as healthy).
- [ ] Confirm database, answer-cache, crawler-queue, and feedback diagnostics are present and sensible.
- [ ] Treat `aiConfigured` and provider-key presence as configuration checks only; they do not prove that a provider can generate a response.
- [ ] Verify actual model connectivity with a harmless prompt and record which provider answered, without exposing provider credentials.

## 3. Search, citations, and answer quality

- [ ] Ask a stable general-knowledge question and confirm a useful answer is returned.
- [ ] Ask a current-information question and confirm retrieval actually runs.
- [ ] Confirm every displayed citation has a non-empty, valid HTTPS destination and opens the cited source.
- [ ] Confirm source cards work for both normal and streamed answers.
- [ ] Confirm a retrieval/provider failure is shown as a failure or limitation, not presented as a successful live lookup.
- [ ] Confirm time-sensitive prompts do not silently reuse stale cached answers.
- [ ] Confirm Markdown headings, lists, tables, and inline citations render correctly.

## 4. Authentication, sessions, and account isolation

Use test accounts only. Do not use a real user's credentials or copy session tokens into evidence.

- [ ] Complete Google sign-in using a registered preview callback.
- [ ] Complete Xedruo ID/password sign-in if enabled for the preview.
- [ ] Link Google to an existing test account and verify the account is not duplicated.
- [ ] Sign out, sign back in, and verify session persistence/expiry behavior.
- [ ] Verify an expired or revoked session is rejected and cannot access protected endpoints.
- [ ] Create a chat as test account A and verify account A can read it.
- [ ] Verify test account B cannot read, update, or delete account A's chat by changing an ID in the request.
- [ ] Confirm chat history pagination does not omit or duplicate records across pages.

## 5. Crawler and search-index safety

- [ ] Confirm scheduled seed URLs are not re-queued before their refresh time.
- [ ] Confirm queued and processing seed jobs are not reset by a scheduled run.
- [ ] Confirm failed seeds respect retry backoff and become eligible after the backoff expires.
- [ ] Confirm newly discovered pages can progress rather than being starved by repeated seed insertion.
- [ ] Confirm redirect targets are revalidated and private, loopback, link-local, and other non-public destinations are rejected at fetch time.
- [ ] Verify response byte limits apply to chunked responses without a Content-Length header.
- [ ] Confirm crawler errors are recorded without logging secrets or full sensitive query strings.

## 6. Plugins and generated files

- [ ] Confirm unsupported/unconfigured plugin providers are clearly marked unavailable; do not present placeholder buttons as working integrations.
- [ ] Test OAuth only after preview client credentials and callback URLs have been registered by an authorized maintainer.
- [ ] Confirm OAuth state/PKCE validation, account binding, encrypted token storage, and disconnect/revocation behavior.
- [ ] Confirm custom MCP endpoints require HTTPS, reject non-public destinations, and enforce request/response size limits.
- [ ] Test document generation and spreadsheet analysis with harmless sample files.
- [ ] Confirm generated downloads open correctly and spreadsheet formula-like input is treated as text.
- [ ] Treat video generation as unavailable until a real provider, durable job handling, storage, and end-to-end test are configured.

## 7. Production approval handoff

A contributor may prepare code, tests, and preview evidence. The authorized maintainer must separately approve any production-only action.

- [ ] Summarize passed, failed, blocked, and not-tested checks.
- [ ] List required secrets by variable name only; never include their values.
- [ ] Identify any database migration and its rollback/compatibility plan.
- [ ] Confirm exposed credentials have been rotated by an authorized owner before release.
- [ ] Obtain explicit maintainer approval for production secret changes, migrations, route changes, and deployment.
- [ ] After an approved release, verify the production health endpoint, authentication, database, model fallback, search citations, and file workflows.

## Evidence record

| Field | Value |
| --- | --- |
| Candidate commit | |
| Preview URL | |
| Cloudflare build/deployment ID | |
| Tester and UTC date | |
| Passed checks | |
| Failed checks | |
| Blocked/not-tested checks | |
| Required maintainer decisions | |

A green CI run or a successful Worker upload is not, by itself, a production-readiness sign-off.
