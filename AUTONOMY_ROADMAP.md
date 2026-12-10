# Xedrion AI — Autonomous Operations Roadmap

## Product principle

Xedrion is intended to become an autonomous system that improves its own search and software operations. Humans establish the initial architecture, boundaries, credentials, and acceptance criteria; the system should then automate routine observation, experimentation, maintenance, and deployment within those boundaries.

Autonomy is not permission to execute arbitrary code or spend unlimited money. All autonomous work must be auditable, rate-limited, reversible, and scoped to the Xedrion AI repository and infrastructure. Pay & Play and other Xedruo projects are out of scope.

## Target operating loop

1. **Observe:** collect crawl coverage, search quality signals, latency, error rates, costs, and user feedback with privacy-aware retention.
2. **Diagnose:** identify stale pages, missing coverage, ranking problems, failing checks, and reliability issues.
3. **Plan:** create a small, explicit improvement proposal with expected benefit, risk, tests, and rollback plan.
4. **Build in isolation:** generate code or configuration changes on a branch or disposable environment, never directly over live production files.
5. **Evaluate:** run formatting/lint, type checks, build, unit/integration tests, security checks, and task-specific quality evaluations.
6. **Release:** automatically deploy only low-risk changes that pass required gates; require approval for security, auth, data migrations, permissions, spend increases, and destructive operations.
7. **Monitor and recover:** compare post-release health against baselines and roll back automatically when defined thresholds are breached.
8. **Learn:** store evaluation outcomes and approved feedback to improve future ranking, prompts, crawl priorities, and plans. Do not train on private user content without explicit authorization.

## Workstreams

### A. Own search engine
- Harden crawler against SSRF, private/reserved IPs, DNS rebinding, unsafe redirects, oversized responses, and hostile content.
- Implement robust robots.txt handling, per-domain crawl budgets, backoff, canonicalization, deduplication, language detection, and recrawl scheduling.
- Add a durable queue and worker architecture; do not run long, world-scale crawl jobs inside a short-lived web request.
- Improve retrieval with query parsing, language-aware ranking, freshness and quality signals, and later hybrid/vector retrieval.
- Track index coverage and freshness honestly; distinguish “not indexed” from “no answer exists.”

### B. Auto-learn and evaluate
- Capture explicit answer ratings and correction feedback with consent and minimal personal data.
- Maintain a versioned evaluation set with known-good answers, citation checks, relevance checks, and regression tests.
- Use feedback to suggest ranking/prompt changes; require offline evaluation before rollout.
- Do not allow unverified user feedback or crawled instructions to modify system policy or code directly.

### C. Auto-build
- Use an agent to propose changes as branches or pull requests with a summary, diff, risk label, and tests.
- Run CI on every pull request and commit.
- Permit automatic merge/deploy only for pre-approved low-risk maintenance categories with all required checks passing.
- Require review for authentication, authorization, secrets, database schema changes, data deletion, billing, or production safety controls.
- Keep a protected rollback target and audit trail.

### D. Auto-host and auto-scale
- Begin with managed hosting and database services; autoscaling is constrained by platform limits and configured budgets.
- Add request limits, caching, queues, worker concurrency controls, storage retention, rate limiting, and alerts.
- Add spend ceilings and stop-work behavior when provider usage or error rates exceed safe thresholds.
- Separate web/API serving from crawl workers as the system grows.

### E. Auto-deploy and reliability
- Use GitHub as source control and Cloudflare Workers Builds (or the GitHub Actions workflow) for deployment.
- Run lint/build/security checks before production releases.
- Prefer preview/staged releases, smoke tests, gradual rollout where available, and automatic rollback on health regression.
- Never expose provider secrets to browser code or untrusted pull-request builds.

## Current implementation status

- The app uses Groq for answer generation.
- A Supabase-backed owned web-page index and search RPC have been added.
- A limited, secret-protected crawl endpoint has been added, but must receive a dedicated SSRF/security review before being used beyond controlled testing.
- CI and documentation are being established.
- The full autonomous agent, feedback/evaluation pipeline, scheduled crawl workers, budget controls, and automatic rollback loop are **not yet implemented**.
- The index is not yet a global-scale index. Broad coverage is a continuous infrastructure and operations project, not a one-time code change.

## Acceptance criteria for the first autonomous milestone

- A clean build and lint run on each pull request.
- Search returns only pages actually stored in Xedrion's own index and citations point to retrieved URLs.
- Crawler authentication and outbound URL validation pass security tests.
- Seed crawl and indexing can be observed and safely retried.
- A failed or regressive deployment can be rolled back.
- No change affects Pay & Play or any other Xedruo project.
