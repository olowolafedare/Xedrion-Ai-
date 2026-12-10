# Google Workspace and Figma integrations

Xedrion supports per-user OAuth connections for Google Workspace and Figma. Provider credentials and access tokens remain server-side. Access and refresh tokens are encrypted with AES-256-GCM before storage.

## Google Workspace setup

1. Create or select a Google Cloud project and enable Drive API, Docs API, Gmail API and Calendar API.
2. Configure the OAuth consent screen and add test users as required.
3. Create an OAuth client of type Web application.
4. Register this exact redirect URI: `https://xedrion-ai.xedruo.com/api/integrations/google/oauth/callback`.
5. Configure these Cloudflare Worker secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `XEDRION_INTEGRATION_STATE_SECRET`, `XEDRION_INTEGRATION_ENCRYPTION_KEY`.

The integration requests read-only Drive, Docs and Calendar access, plus Gmail message metadata. It does not request permission to send or modify email or change calendar events. Google may require consent-screen verification before external users can authorize sensitive scopes.

## Figma setup

1. Create an OAuth app in Figma's developer settings.
2. Register this exact redirect URI: `https://xedrion-ai.xedruo.com/api/integrations/figma/oauth/callback`.
3. Configure these Cloudflare Worker secrets: `FIGMA_CLIENT_ID`, `FIGMA_CLIENT_SECRET`, `XEDRION_INTEGRATION_STATE_SECRET`, `XEDRION_INTEGRATION_ENCRYPTION_KEY`.

Figma uses `current_user:read`, `file_metadata:read` and `file_content:read` scopes. After connecting, a user can paste a Figma design/file/prototype/board/slides URL to inspect its file name, pages, components and styles. Figma's file-sharing permissions still apply.

## Database and security

Apply `drizzle/0004_provider_connections.sql` to the same Neon database used by Xedrion. The migration is additive and uses a separate table for Google and Figma, so it does not conflict with the existing GitHub connection table.

Generate a high-entropy random state secret and a separate base64-encoded 32-byte encryption key. Store both only in Cloudflare Worker secrets; do not commit them or send them in chat. Callback URLs default from `XEDRION_APP_ORIGIN`, currently `https://xedrion-ai.xedruo.com`. Explicit callback overrides are optional.

Google resources: `/api/integrations/google/resources?kind=drive|docs|gmail|calendar`.
Figma file inspection: `/api/integrations/figma/resources?url=<Figma-file-URL>`.

The integrations are not production-ready until the OAuth applications, Worker secrets and database migration are configured, then both provider consent flows are tested end-to-end.

## Xedruo Careers plugin

"Xedruo Careers" appears in the plugin marketplace. When a signed-in user adds it, Xedrion can search open jobs on Xedruo Careers (hireuo.xedruo.com), show the user's applications and saved jobs, save jobs, and answer job questions in chat ("find remote accountant jobs in Lagos", "what's the status of my applications?") with job cards under the answer. Chat only uses Careers for accounts that have added the plugin; for everyone else chat is unchanged. Removing the plugin switches it all off.

How it works:
- No OAuth: Xedrion and Careers share Xedruo central sign-in. Xedrion calls the Careers partner API (`/api/partner/xedrion/v1/*`, in the xedruo-careers repo under `src/plugins/xedrion/partner`) server-to-server with `HIREUO_PARTNER_API_KEY`, sending the user's central identity id in `X-Xedruo-Identity`.
- Personal data (applications, saved jobs) needs a Xedruo central sign-in. Local Google sign-ins and Android gateway tokens can search jobs but not see personal data.
- Careers answers never use or fill the shared answer cache.

Setup:
1. Generate one random secret and set it as `HIREUO_PARTNER_API_KEY` on both Workers (Xedrion and Careers). Use a different value from `XEDRION_COMPANY_API_KEY`.
2. Apply `drizzle/0005_careers_plugin.sql` to the Xedrion database (adds `xedrion_careers_plugin`, one row per account that added the plugin).
3. Deploy Careers with the partner API before (or together with) Xedrion.

Code: `lib/careers-client.ts` (calls Careers), `lib/careers-plugin.ts` (added/removed state), `lib/careers-intent.ts` (which chat messages are job questions), `lib/careers-chat.ts` (chat evidence and cards), `app/api/integrations/careers/*`, `components/CareersPluginCard.tsx`, `components/CareersCards.tsx`.
