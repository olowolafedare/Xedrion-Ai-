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

Apply `drizzle/0004_provider_connections.sql` to the Xedrion Supabase PostgreSQL project. The migration is additive and uses a separate table for Google and Figma, so it does not conflict with the existing GitHub connection table.

Generate a high-entropy random state secret and a separate base64-encoded 32-byte encryption key. Store both only in Cloudflare Worker secrets; do not commit them or send them in chat. Callback URLs default from `XEDRION_APP_ORIGIN`, currently `https://xedrion-ai.xedruo.com`. Explicit callback overrides are optional.

Google resources: `/api/integrations/google/resources?kind=drive|docs|gmail|calendar`.
Figma file inspection: `/api/integrations/figma/resources?url=<Figma-file-URL>`.

The integrations are not production-ready until the OAuth applications, Worker secrets and database migration are configured, then both provider consent flows are tested end-to-end.
