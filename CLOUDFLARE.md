# Deploying Xedrion AI on Cloudflare Workers

The web application runs as a Cloudflare Worker through the OpenNext adapter (`@opennextjs/cloudflare`). A separate Worker in `cron-worker/` runs scheduled jobs. The application database is Neon Postgres.

## One-time setup

1. Install the locked dependencies with `npm ci`.
2. Authenticate with `npx wrangler login`, or provide `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the deployment environment.
3. Run the database migrations once. See the README section on database schema and migrations.
4. Configure secrets on the main `xedrion-ai` Worker. Each command prompts for its value:

```sh
npx wrangler secret put DATABASE_URL
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put LANGSEARCH_API_KEY
npx wrangler secret put CRON_SECRET
npx wrangler secret put XEDRION_CRAWL_SECRET
npx wrangler secret put XEDRUO_CENTRAL_AUTH_API_KEY
npx wrangler secret put XEDRION_SESSION_ENCRYPTION_KEY
```

Use the pooled Neon connection string for `DATABASE_URL`. Set `DIRECT_DATABASE_URL` only in the migration environment when Drizzle needs a direct connection.

Optional provider settings include `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `XEDRION_MODEL_BASE_URL`, `XEDRION_MODEL_API_KEY`, `SPORT_API_KEY`, `NEWS_API_KEY`, `XEDRION_COMPANY_API_KEY`, `AUTOMATION_ADMIN_SECRET`, `VIDEO_API_URL`, and `VIDEO_API_KEY`. Image generation also needs the Cloudflare account ID and an API token with the required Workers AI permissions.

Non-secret Worker settings are in `wrangler.jsonc` under `vars`. The central identity URL variable is `XEDRUO_CENTRAL_AUTH_URL`; keep it aligned with the Xedruo Central Auth registration.

5. Deploy the app and then the scheduled-jobs Worker:

```sh
npm run deploy
npx wrangler secret put CRON_SECRET --config cron-worker/wrangler.jsonc
npm run deploy:cron
```

Use the same `CRON_SECRET` value on both Workers.

6. Check the configured production URL's `/api/health` endpoint. A healthy response requires the database tables, at least one configured model provider, Central Auth configuration, and both scheduled-job secrets. The endpoint reports configuration, not live provider connectivity; send a real, non-sensitive `/api/search` request after deployment to verify inference.

## Local checks

- `npm test` runs the Node.js unit tests.
- `npm run lint` checks the application code.
- `npm run build` runs the Next.js production build and type validation.
- `npm run preview` builds and runs the app in the Workers runtime. Copy `.dev.vars.example` to `.dev.vars` and provide local test credentials first.

## Automatic deploys

Choose one deployment owner:

- Cloudflare dashboard Git integration, with the build command `npm ci && npm run deploy`; or
- GitHub Actions through `.github/workflows/ci.yml`.

The GitHub Actions production job now requires all of the following before it can deploy:

- Repository secret `CLOUDFLARE_API_TOKEN`
- Repository secret `CLOUDFLARE_ACCOUNT_ID`
- Repository secret `CRON_SECRET`
- Repository secret `XEDRION_CRAWL_SECRET`
- Repository variable `PRODUCTION_URL`, set to the HTTPS production origin

The workflow deploys the app, sets `XEDRION_CRAWL_SECRET` and `CRON_SECRET` on the app Worker, sets `CRON_SECRET` on the cron Worker, deploys scheduled jobs, and checks `/api/health`. Missing deployment configuration fails the job instead of reporting a skipped deployment as successful.

Do not run the dashboard auto-deploy and GitHub Actions production deployment at the same time.

## Schedules

`cron-worker/wrangler.jsonc` and `cron-worker/src/index.js` define the daily crawl (03:00 UTC) and feedback evaluation (03:30 UTC). Keep the cron expressions and the `JOBS` map in sync when changing schedules.

## Operational checks

- The file-generation libraries (`docx`, `pptxgenjs`, `xlsx`, and `pdfkit`) contribute to Worker bundle size. If deployment reaches a Workers size limit, review the plan limit or split file generation into a separately deployed Worker before changing the architecture.
- PDF generation uses `pdfkit`; verify it in the actual Workers runtime because local Node.js success does not prove that all runtime assets are available.
- Plugin URL checks use Node DNS lookup before the later network request. That gap does not fully prevent DNS rebinding. Verify private-address egress rejection in the deployed Workers runtime before enabling plugin connections broadly.
- Public search, feedback, image-generation, and file-generation endpoints need Cloudflare edge rate limits or an equivalent server-side quota before broad public exposure. Request-size limits alone do not prevent repeated usage.

## Custom domain and Xedruo sign-in

The app's custom domain is `https://xedrion-ai.xedruo.com`, as configured in `wrangler.jsonc`. The Xedruo Central Auth registry entry for `xedrion-ai` must match:

- `app_origin`: `https://xedrion-ai.xedruo.com`
- `allowed_callbacks`: `{https://xedrion-ai.xedruo.com/auth/finish}`
- `allowed_logout_urls`: `{https://xedrion-ai.xedruo.com/}`

Before attaching the custom domain, remove any conflicting DNS record for `xedrion-ai.xedruo.com`.

## Official plugin OAuth setup

The plugin marketplace currently supports OAuth account linking for GitHub and Google Drive. Configure these values as Cloudflare Worker secrets: `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GOOGLE_DRIVE_CLIENT_ID`, and `GOOGLE_DRIVE_CLIENT_SECRET`. Register exact callback URLs `https://<your-xedrion-domain>/api/plugins/oauth/github/callback` and `https://<your-xedrion-domain>/api/plugins/oauth/google-drive/callback`. GitHub requests `read:user user:email`; Google requests `openid email profile https://www.googleapis.com/auth/drive.file`. Keep these values server-side. Configure `XEDRION_SESSION_ENCRYPTION_KEY` because OAuth state and provider tokens are encrypted with it. Register the callback URL for the exact environment being tested. Apply migration `0004_add_plugin_oauth_connections.sql` to an isolated preview database before testing; do not apply it to production without the normal migration approval.
