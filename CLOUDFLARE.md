# Deploying Xedrion AI on Cloudflare Workers

The app runs as a Worker using the OpenNext adapter (`@opennextjs/cloudflare`). A second tiny Worker (`cron-worker/`) runs the daily scheduled jobs. The database is Supabase PostgreSQL, accessed by the app Worker through the configured Cloudflare Hyperdrive binding.

## One-time setup

1. `npm install` (installs the adapter and Wrangler).
2. `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`).
3. Run database migrations once (see README, "Database schema and migrations").
4. Set secrets on the app Worker. Each command prompts for the value:

```
Production database access is supplied by the HYPERDRIVE binding in wrangler.jsonc. For local development only, set SUPABASE_DATABASE_URL in .dev.vars.
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put LANGSEARCH_API_KEY
npx wrangler secret put CRON_SECRET
npx wrangler secret put XEDRION_CRAWL_SECRET
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY
```

Optional secrets: `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `XEDRION_MODEL_BASE_URL`, `XEDRION_MODEL_API_KEY`, `SPORT_API_KEY`, `NEWS_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` (image generation), `XEDRION_COMPANY_API_KEY`, `AUTOMATION_ADMIN_SECRET`, `APP_URL`.
Non-secret settings (model names, `XEDRUO_AUTH_ORIGIN`) live in `wrangler.jsonc` under `vars`.

5. Deploy the app, then the scheduled-jobs Worker:

```
npm run deploy
npx wrangler secret put CRON_SECRET --config cron-worker/wrangler.jsonc   # same value as the app's CRON_SECRET
npm run deploy:cron
```

6. Open `https://xedrion-ai.<your-subdomain>.workers.dev/api/health`. `database` and `answerCache` should be `ok`.

## Local checks

- `npm run dev` runs the normal Next dev server using `.env.local`.
- `npm run preview` builds and runs in the real Workers runtime. Copy `.dev.vars.example` to `.dev.vars` and add your secrets first.

## Automatic deploys

Either:
- connect the GitHub repo in the Cloudflare dashboard (Workers & Pages, Create, Import a repository) with build command `npm install && npm run deploy`, or
- use `.github/workflows/ci.yml`, which deploys on push to `main` when the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exist. Set the repository variable `PRODUCTION_URL` (for example `https://xedrion-ai.example.workers.dev`) to enable the post-deploy health check.

Do not use both at once.

## Schedules

`cron-worker/wrangler.jsonc` and `cron-worker/src/index.js` define the daily crawl (03:00 UTC) and feedback evaluation (03:30 UTC). To change a schedule, edit both files and run `npm run deploy:cron`.

## Things to watch

- Worker size limit: the file-generation libraries (`docx`, `pptxgenjs`, `xlsx`, `pdfkit`) are large. If deploy fails with a size error, upgrade to the Workers Paid plan or move `/api/files/generate` into its own Worker.
- `/api/files/generate` PDF output reads font files from `pdfkit`; test it on the deployed Worker.
- The plugin route's DNS-based private-address check uses `node:dns`; test that a private address is still rejected after deploy.

## Custom domain and Xedruo sign-in

The app is served at `https://xedrion-ai.xedruo.com` (custom domain in `wrangler.jsonc`). Sign-in uses the central gateway at `https://xedruo.com`; the callback URL is built from the page's own origin, so the registry row for `xedrion-ai` in `xedruo_company_app_registry` must hold exactly:

- `app_origin`: `https://xedrion-ai.xedruo.com`
- `allowed_callbacks`: `{https://xedrion-ai.xedruo.com/auth/finish}`
- `allowed_logout_urls`: `{https://xedrion-ai.xedruo.com/}`

Before deploying, delete any existing DNS record for `xedrion-ai.xedruo.com` (Cloudflare will not attach a custom domain over one).

## GitHub plugin setup

Create a GitHub OAuth App in GitHub Developer Settings. Set the homepage to `https://xedrion-ai.xedruo.com` and the authorization callback URL to:

```
https://xedrion-ai.xedruo.com/api/plugins/github/callback
```

Set these secrets on the Xedrion app Worker (never expose them in browser variables):

- `GITHUB_CLIENT_ID`: OAuth App client ID.
- `GITHUB_CLIENT_SECRET`: OAuth App client secret.
- `XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY`: a base64-encoded random 32-byte key. Generate one with `openssl rand -base64 32`.

Apply migration `drizzle/0003_github_plugin.sql` to the Supabase PostgreSQL project before deploying. The first release requests GitHub `read:user` and `repo` OAuth scopes to list public and private repositories. Important: GitHub's classic OAuth `repo` scope is broad and can grant write access at the token level, even though Xedrion's API in this release only performs read operations and exposes no repository writes, commits, or pull-request merges. Use this only if you accept that permission trade-off. A GitHub App with granular read-only repository permissions is the preferred follow-up. Users can disconnect from the Plugin marketplace or revoke Xedrion from GitHub Settings.
