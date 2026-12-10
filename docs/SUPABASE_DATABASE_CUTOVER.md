# Supabase database cutover — implementation record

## Goal

Remove the Neon dependency from both Xedrion's application database and the Xedruo central authentication gateway. Supabase PostgreSQL is the target system of record. This is a staged cutover; production must remain on its current configuration until all checks pass and the owner approves the switch.

## Runtime topology

- **Xedrion application (Cloudflare Workers / OpenNext):** use Cloudflare Hyperdrive with Supabase's **direct PostgreSQL connection string**. Hyperdrive supplies connection pooling for Workers; Cloudflare's Supabase guide specifically says not to use Supavisor's pooled connection string for this topology. The Hyperdrive configuration needs the database host, port, database name, username, and password.
- **Xedruo central authentication gateway (Vercel Node.js):** use a standard Node PostgreSQL driver against Supabase's Supavisor endpoint (transaction/session mode chosen after verifying gateway transaction requirements). Preserve the existing transaction boundaries, row locks, PKCE/OAuth state handling, and session revocation behavior.
- **Drizzle migrations:** use a direct PostgreSQL connection from a trusted migration runner/IDE. Never use the application pooler URL for migration operations that require session-level behavior.
- **Application security:** database credentials remain server-side. No Supabase service-role or database password may enter browser bundles or NEXT_PUBLIC variables.

## Existing Supabase work

The target Supabase project already contains the Xedrion application tables and a reconstructed Xedruo central-auth schema. The Xedrion tables have RLS enabled and direct anon/authenticated grants revoked. Extensions enabled and verified include pgvector, pg_trgm, pgmq, and pg_cron. The Supabase migration history currently records the six Xedrion migrations and the backend foundation migration.

**Important:** the central-auth schema was reconstructed from repository SQL usage; it has not yet been compared against the live Neon catalog. No Neon account, credential, identity, session, chat, or other production rows have been copied.

## Required implementation work

1. Compare every central-auth SQL statement and transaction in the gateway with the actual source schema and indexes; resolve any schema mismatch before routing traffic.
2. Add a Worker-compatible PostgreSQL adapter for the Xedrion app and configure a Hyperdrive binding to Supavisor. Preserve the existing parameterized tagged-template call sites or refactor them with complete coverage.
3. Replace the gateway Neon Pool with a Node PostgreSQL pool; preserve connect/release and transaction semantics.
4. Remove the Neon package and regenerate the lockfile using the repository's package manager; update Drizzle configuration and migration documentation.
5. Source-control the Supabase schema migrations without replaying or duplicating already-applied migrations. Preserve the existing migration journal.
6. Add automated tests for health checks, query parameterization, CRUD, transaction rollback/commit, chat ownership, OAuth state/PKCE, account linking, session creation/refresh/revocation, and gateway rate limits.
7. Run lint, typecheck, unit tests, build, and preview smoke tests. Confirm no remaining Neon imports, hostnames, or Neon-specific environment references.
8. Prepare a data migration from an authorized Neon export. Reconcile row counts, primary/foreign keys, uniqueness, timestamps, encrypted fields, and identity/session references. Never copy password hashes or encrypted credentials without verifying compatibility and preserving their existing encryption keys.
9. Configure Supabase connection secrets and Cloudflare Hyperdrive / Vercel environment variables through the authorized owners. Do not put secrets in Git.
10. Run a controlled production cutover with a tested rollback plan only after CTO review and explicit production approval.

## Platform capability notes

Supabase provides managed PostgreSQL, Supavisor pooling, database extensions, Auth, Storage, Realtime, Edge Functions, Vault, and scheduled/queue capabilities. Some Neon-like platform features (for example PITR retention, branching, dedicated compute/pooler capacity, read replicas, and HA options) depend on the Supabase plan and project configuration; do not mark them enabled without checking the actual project entitlements and settings.

## Current status

- [x] Separate cutover branch created from main.
- [x] Supabase application schema and central-auth tables created.
- [x] Backend extensions and security advisor checks verified.
- [ ] Live Neon schema comparison and data export.
- [x] Dedicated `xedrion_runtime` database login created (non-superuser, no database/role creation; RLS bypass limited by explicit table grants; server-side only).
- [x] Cloudflare Hyperdrive configuration created for the Supabase direct Postgres endpoint (connection cap 5; query caching disabled).
- [x] Hyperdrive binding added to the Xedrion Worker configuration (not deployed yet).
- [x] Hyperdrive binding added to the Xedrion Worker configuration (not deployed yet).
- [x] Xedrion app adapter changed to Postgres.js over the Hyperdrive binding; existing tagged-template SQL call sites are retained.
- [x] Xedruo gateway changed to the Node `pg` pool and now requires `SUPABASE_DATABASE_URL`.
- [ ] npm lockfile regeneration and dependency installation (CI workflow added; run not yet observed).
- [ ] Automated adapter/auth integration tests and schema reconciliation.
- [ ] Full CI/build/preview validation (not yet confirmed).
- [ ] Neon source data export and Supabase restore (blocked until an authorized Neon export/connection is supplied and schema/encryption compatibility is checked).
- [ ] CTO review.
- [ ] Owner-approved production cutover.

The Hyperdrive origin credential is stored in Cloudflare's write-only Hyperdrive configuration; it is not committed to Git. The runtime role bypasses RLS because current backend access is server-side and uses application-level account scoping; never expose this connection to a browser. The database role's connection/query path has not yet been smoke-tested from a Worker. No production traffic routing or deployment has been changed.
