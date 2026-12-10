# Supabase-only database architecture

## Required architecture

Supabase PostgreSQL is the single database for Xedrion AI and the Xedruo central authentication gateway.

- Xedrion Cloudflare Worker: Supabase PostgreSQL through the configured Cloudflare Hyperdrive binding.
- Xedruo central authentication gateway: Supabase PostgreSQL through the server-side Node.js PostgreSQL driver.
- Drizzle schema and migrations: Supabase PostgreSQL using the direct connection from a trusted migration runner.
- Local development: use `SUPABASE_DATABASE_URL`; migrations use `SUPABASE_DIRECT_DATABASE_URL`.
- No database credentials may be exposed to browser code, public environment variables, or source control.

## Supabase project

The configured Supabase project contains the Xedrion application schema, central authentication schema, required PostgreSQL extensions, and the Xedrion application registry entry. The gateway and application must use the same Supabase project and compatible schema.

The central authentication tables were created from the application's current SQL requirements. Before production activation, verify every gateway query against the target schema, including constraints, indexes, transaction behavior, OAuth state, PKCE, account creation, and session lifecycle.

## Runtime and security

- Hyperdrive uses the Supabase direct PostgreSQL endpoint and pools connections for the Cloudflare Worker.
- The Vercel gateway uses a server-side PostgreSQL pool and requires `SUPABASE_DATABASE_URL`.
- Keep all credentials in Cloudflare/Vercel secret stores. Do not commit connection strings.
- Keep database access server-side. Maintain account-level authorization checks for all user-owned records.
- Review the runtime role's RLS bypass and grants before production use; least privilege is required.
- Preserve the existing OAuth signing, token encryption, and integration encryption secrets. Do not regenerate them as part of a database provider change.

## Validation checklist

- [x] Supabase application tables and supporting extensions created.
- [x] Central authentication tables and Xedrion app registry created.
- [x] Cloudflare Hyperdrive configuration created for the Supabase PostgreSQL endpoint.
- [x] Worker configuration includes the Hyperdrive binding.
- [x] Xedrion application database adapter uses Postgres.js and the Hyperdrive binding.
- [x] Central authentication gateway uses the Node.js `pg` driver and requires `SUPABASE_DATABASE_URL`.
- [ ] Generate and commit the npm lockfile; install dependencies from the lockfile.
- [ ] Run lint, type checks, unit tests, and production build.
- [ ] Verify the Worker can connect to Supabase through Hyperdrive.
- [ ] Verify the Vercel gateway can connect to Supabase.
- [ ] Run registration, Google OAuth, PKCE, login, refresh, logout, and account-isolation smoke tests.
- [ ] Review database grants, RLS policies, and runtime role privileges.
- [ ] Confirm all required production secrets and environment settings with the authorized owners.
- [ ] Complete CTO review and explicit production release approval.

## Data and account behavior

This deployment is a clean Supabase-backed database setup. Existing records from any previous database are not imported. User accounts, saved chats, sessions, provider connections, and other records must be created in Supabase through the application's supported registration and write flows.

## Release safety

Do not route production traffic to the new database until all validation checks pass. Keep the current production deployment unchanged until the authorized owner approves the release.