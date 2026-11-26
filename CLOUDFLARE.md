# Deploying Xedrion AI on Cloudflare Workers

The app runs as a Worker using the OpenNext adapter (`@opennextjs/cloudflare`). A second tiny Worker (`cron-worker/`) runs the daily scheduled jobs. The database is Neon.

## One-time setup

1. `npm install` (installs the adapter and Wrangler).
2. `npx wrangler login` (or set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`).
3. Run database migrations once (see README, "Database schema and migrations").
4. Set secrets on the app Worker. Each command prompts for the value:

```
npx wrangler secret put DATABASE_URL        # pooled Neon string
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put LANGSEARCH_API_KEY
npx wrangler secret put CRON_SECRET
npx wrangler secret put XEDRION_CRAWL_SECRET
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

- `npm test` runs focused regression tests, including plugin URL/IP validation and bounded request/response parsing.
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
- Plugin URLs are checked for HTTPS, disallowed host forms, and private/reserved DNS results. The `global_fetch_strictly_public` compatibility flag is enabled. Verify private-address egress rejection in the deployed runtime; DNS validation and the later fetch are separate operations, so DNS checks alone are not a complete DNS-rebinding defense.

## Custom domain and Xedruo sign-in

The app is served at `https://xedrion-ai.xedruo.com` (custom domain in `wrangler.jsonc`). Sign-in uses the central gateway at `https://xedruo.com`; the callback URL is built from the page's own origin, so the registry row for `xedrion-ai` in `xedruo_company_app_registry` must hold exactly:

- `app_origin`: `https://xedrion-ai.xedruo.com`
- `allowed_callbacks`: `{https://xedrion-ai.xedruo.com/auth/finish}`
- `allowed_logout_urls`: `{https://xedrion-ai.xedruo.com/}`

Before deploying, delete any existing DNS record for `xedrion-ai.xedruo.com` (Cloudflare will not attach a custom domain over one).


## Official plugin OAuth setup

The plugin marketplace currently supports OAuth account linking for GitHub and Google Drive. Add these values as server-side secrets (never commit real values): `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GOOGLE_DRIVE_CLIENT_ID`, and `GOOGLE_DRIVE_CLIENT_SECRET`. Register exact callback URLs `https://<your-xedrion-domain>/api/plugins/oauth/github/callback` and `https://<your-xedrion-domain>/api/plugins/oauth/google-drive/callback`. GitHub requests `read:user user:email`; Google requests `openid email profile https://www.googleapis.com/auth/drive.file`. Set these values as Cloudflare Worker secrets (for example with `npx wrangler secret put GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, and `XEDRION_SESSION_ENCRYPTION_KEY`); do not place them in client-side variables or commit real values. Ensure `XEDRION_SESSION_ENCRYPTION_KEY` is configured because OAuth state and provider tokens are encrypted with it. Register the callback URL for the exact environment being tested. Apply migration `0004_add_plugin_oauth_connections.sql` to the isolated preview database before testing. Do not apply it to production without the normal migration approval.


## Vercel preview authorization

The Xedrion Vercel project is owned by the CEO's team. Preview deployments must be initiated through an authorized owner/team connection, and the Git commit author must also have permission to create deployments for that project. If Vercel reports that the commit author is not permitted, verify the GitHub identity that authored the commit and the project's Git integration permissions before retrying. Do not transfer project ownership or use a personal account as a workaround. Keep preview testing separate from production deployment.
