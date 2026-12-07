# GitHub integration setup

Xedrion's built-in GitHub connector uses GitHub OAuth and keeps each user's access token encrypted server-side. It does not use a browser-exposed token or a shared repository account.

## GitHub OAuth App

Create a GitHub OAuth App and set its callback URL to the exact public URL for:

`https://xedrion-ai.xedruo.com/api/github/oauth/callback` (or the matching host from `XEDRION_APP_ORIGIN`)

Configure these server-side environment variables in the preview and production environments separately:

- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET`
- `GITHUB_OAUTH_CALLBACK_URL` — optional override; by default Xedrion derives the callback from `XEDRION_APP_ORIGIN`
- `GITHUB_OAUTH_STATE_SECRET` — high-entropy random secret used to sign short-lived, account-bound OAuth state
- `XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY` — base64 encoding of exactly 32 random bytes for AES-256-GCM token encryption

Never put these values in source control, browser variables, screenshots, chat messages, or client-side code. Use the hosting provider's secret store.

The current OAuth scopes are `read:user user:email repo`. The `repo` scope enables access to private repositories and is broad. Before production enablement, review whether the product should use a GitHub App with narrower repository permissions instead.

## Database

Apply `drizzle/0003_github_connections.sql` to the same Neon database used by the Xedrion deployment. The migration is additive and does not alter existing plugin connections. Keep the migration journal in sync; this migration is registered as index 3 in `drizzle/meta/_journal.json`.

## Available UI

After secrets and migration are configured, signed-in users can authorize GitHub from Plug-in > Built-in integrations, view repositories, open each repository's Issues and Pull requests pages, and disconnect the account.

OAuth is unavailable until the GitHub OAuth App and server secrets are configured. A code change alone does not authorize the integration or deploy it.
