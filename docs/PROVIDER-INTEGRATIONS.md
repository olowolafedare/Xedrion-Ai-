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

"Xedruo Careers" appears in the plugin marketplace. When a signed-in user adds it, they can search open jobs on Xedruo Careers (hireuo.xedruo.com) from the card, and job questions in chat ("find remote accountant jobs in Lagos") are answered from Xedruo Careers with job cards under the answer. Questions about their own applications or saved jobs get a link to those pages on Xedruo Careers. Chat only uses Careers for accounts that have added the plugin; for everyone else chat is unchanged. Removing the plugin switches it off.

How it works:
- Like the other plugins, it calls the service's existing public web address: Xedrion fetches the public jobs page (`https://hireuo.xedruo.com/jobs?q=…&location=…&type=…`) and reads the job listings from it. No API key, OAuth or Careers code changes.
- If the layout of that page changes, `lib/careers-parse.ts` may need updating (`tests/careers-parse.test.mjs` covers the current layout).
- Careers answers never use or fill the shared answer cache.

Setup: apply `drizzle/0005_careers_plugin.sql` to the Xedrion database (adds `xedrion_careers_plugin`, one row per account that added the plugin). Optionally set `XEDRUO_CAREERS_ORIGIN` if Careers is served somewhere else.

Code: `lib/careers-client.ts` (fetches the jobs page), `lib/careers-parse.ts` (reads jobs from it), `lib/careers-plugin.ts` (added/removed state), `lib/careers-intent.ts` (which chat messages are job questions), `lib/careers-chat.ts` (chat evidence and cards), `app/api/integrations/careers/*`, `components/CareersPluginCard.tsx`, `components/CareersCards.tsx`.

## Adom Global Commerce plugin

"Adom Global Commerce" appears in the plugin marketplace. When a signed-in user adds it, they can search products on Adom from the card, and shopping questions in chat are answered from Adom with product cards under the answer. Buying happens on Adom. Chat only uses Adom for accounts that have added the plugin; for everyone else chat is unchanged. Removing the plugin switches it off.

How it works:
- Xedrion calls the public products API that Adom's own storefront uses (`GET https://adom-global-commerce.xedruo.com/api/products`). No API key, OAuth or Adom code changes.
- That API returns the whole catalogue (up to 240 products) and has no filters, so `lib/adom-catalog.ts` filters by keyword, place and price. If Adom grows past 240 products, its API will need search parameters.
- Questions that name Adom ("find sneakers under 50k in Lagos on Adom") are always answered from Adom. Questions that only sound like shopping ("I want to buy a laptop") use Adom only when it has a match; otherwise the normal answer runs.
- Orders and the cart are private, so questions about them get a link to those pages on Adom.
- Without its database Adom returns bundled sample products (`source: "bundled"`); Xedrion treats that as unavailable.
- Adom answers never use or fill the shared answer cache.

Setup: apply `drizzle/0007_adom_plugin.sql` to the Xedrion database (adds `xedrion_adom_plugin`, one row per account that added the plugin). Optionally set `ADOM_COMMERCE_ORIGIN` if Adom is served somewhere else.

Code: `lib/adom-*.ts`, `app/api/integrations/adom/*`, `components/AdomPluginCard.tsx`, `components/AdomCards.tsx`, `tests/adom-plugin.test.mjs`.
