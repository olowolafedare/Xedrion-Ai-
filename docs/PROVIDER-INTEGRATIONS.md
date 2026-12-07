# Google Workspace and Figma integrations

Xedrion offers per-user OAuth connections for Google Workspace and Figma. Provider credentials and access tokens are server-only; access and refresh tokens are encrypted with AES-256-GCM before storage. Callback URLs default from `XEDRION_APP_ORIGIN`; set an explicit callback override only when the provider registration uses a different host.

## Google Cloud setup

1. Create or select a Google Cloud project.
2. Enable Google Drive API, Google Docs API, Gmail API, and Google Calendar API.
3. Configure the OAuth consent screen and publish or add test users as required by the Google project.
4. Create an OAuth client of type Web application.
5. Add the exact redirect URI `https://YOUR-XEDRION-HOST/api/integrations/google/oauth/callback`.
6. Set these server-side secrets in the deployment:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_OAUTH_CALLBACK_URL` (optional override; defaults to `https://xedrion-ai.xedruo.com/api/integrations/google/oauth/callback`)

The requested scopes allow Drive file access, Docs document access, Gmail read/modify/send, and Calendar event access. Google may require app verification before external users can grant sensitive or restricted scopes. Start with test users until the consent screen and verification requirements are satisfied.

## Figma setup

1. Create an OAuth app in Figma's developer settings.
2. Register the exact redirect URI `https://YOUR-XEDRION-HOST/api/integrations/figma/oauth/callback`.
3. Set server-side secrets:
   - `FIGMA_CLIENT_ID`
   - `FIGMA_CLIENT_SECRET`
   - `FIGMA_OAUTH_CALLBACK_URL` (optional override; defaults to `https://xedrion-ai.xedruo.com/api/integrations/figma/oauth/callback`)

Xedrion currently requests the `file_read` scope. The connection confirms the Figma account and provides a link to the user's Figma workspace. Team/project/file selection and file-specific design tools are a subsequent integration milestone.

## Shared security secrets

Set these server-side only (never use NEXT_PUBLIC_ variables and never commit them):

- `XEDRION_INTEGRATION_STATE_SECRET`: a high-entropy random secret used to sign short-lived OAuth state tied to the signed-in Xedrion account.
- `XEDRION_INTEGRATION_ENCRYPTION_KEY`: base64-encoded 32 cryptographically random bytes used for AES-256-GCM encryption.

Use a secret manager. Configure separate values for preview and production. Do not send secrets in chat or screenshots.

## Database and deployment

Apply `drizzle/0004_provider_connections.sql` to the Neon database before testing the provider integrations. The migration is additive. The OAuth callback routes persist per-account connections; the integration listing endpoint exposes only provider identity metadata, never tokens.

Google Workspace resource browsing is available through `/api/integrations/google/resources?kind=drive|docs|gmail|calendar`. The API refreshes Google access tokens server-side when a refresh token is available. Figma file inspection is available through `/api/integrations/figma/resources?url=<Figma-file-URL>`; it refreshes Figma access tokens server-side and returns a compact file summary rather than the complete design document.

## Important production gates

- The application must be deployed with all server secrets configured.
- The database migration must be applied to the correct environment.
- Google OAuth consent screen and sensitive/restricted scope verification may be required before general public use.
- Figma OAuth must be configured and tested with a real Figma account.
- A successful local code change does not mean the production website is live. Verify the deployment and provider consent flows on the production domain.
