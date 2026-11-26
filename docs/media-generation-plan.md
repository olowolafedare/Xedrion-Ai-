# Xedrion AI media generation plan

## Current implementation status

- Image generation has a Cloudflare Workers AI route at `app/api/media/image/route.ts`.
- Video generation has an initial provider-configured route at `app/api/media/video/route.ts`.
- The video route now requires an authenticated Xedrion session, validates the configured HTTPS provider endpoint, bounds the provider response, and distinguishes completed output from an accepted asynchronous job.
- The current video route is not yet a complete production video system: it does not persist jobs, poll provider status, receive signed webhooks, store generated files, or expose a user-facing creation studio.
- Do not advertise video generation as ready until an end-to-end preview test has completed successfully.

## Target architecture

### 1. Provider adapter contract

Create a server-only provider interface so the UI and job system do not depend on one vendor's request or response format.

Each adapter should expose:
- `startGeneration(input)` — submit a prompt and supported options, returning a provider job identifier.
- `getGenerationStatus(providerJobId)` — normalize queued, processing, completed, and failed states.
- `verifyWebhook(request)` — verify provider signatures before accepting callbacks, when supported.
- `getOutput(providerJobId)` — return validated output metadata and a temporary source URL or stream.

Provider-specific credentials must remain server-side. Never accept an arbitrary provider URL or API key from the browser.

### 2. Durable asynchronous jobs

Video generation can take longer than a normal web request. The API should:
1. Authenticate the user.
2. Validate prompt, duration, aspect ratio, reference-image ownership, and allowed model.
3. Estimate the cost and enforce account limits before submitting work.
4. Create an account-scoped job with an idempotency key.
5. Submit the provider request and return HTTP 202 with the Xedrion job ID.
6. Update job state through a verified webhook, or bounded polling when webhooks are unavailable.
7. Store the completed output and return a Xedrion-controlled playback/download URL.

Suggested job states: `queued`, `submitting`, `processing`, `completed`, `failed`, `cancelled`.

Never trust a provider callback's account ID. Resolve ownership from the stored Xedrion job record. Verify webhook signatures and make callbacks idempotent.

### 3. Storage and playback

Use private object storage for generated assets and serve them through short-lived, account-authorized URLs. Cloudflare R2 is a candidate for object storage; Cloudflare Stream can be evaluated for video delivery, playback, and media management. Keep generation separate from video hosting: a storage or playback service does not itself generate video.

Do not persist provider URLs as permanent assets because they may expire. Download completed outputs to controlled storage after validating content type, size, and provider origin.

### 4. Video Studio experience

The user-facing studio should support:
- Text-to-video.
- Image-to-video, with user-owned uploaded references.
- Aspect ratios such as 9:16, 16:9, and 1:1 when the selected model supports them.
- Duration and quality options constrained by provider capabilities.
- Progress, cancellation where supported, retry, and clear error messages.
- Preview, download, and a history of the user's own generations.
- A cost estimate and confirmation before any paid generation.

### 5. Multi-provider routing

Maintain a capability registry for each configured model: text-to-video, image-to-video, duration limits, aspect ratios, audio support, reference inputs, price, and availability.

Select a provider only when it supports the requested task. On provider failure, retry another provider only when the failure is safe to retry and the request is idempotent; never create duplicate paid jobs blindly.

### 6. Safety, privacy, and reliability

- Enforce authentication and account ownership on every generation and retrieval endpoint.
- Apply rate limits, per-account quotas, concurrency caps, prompt-size limits, and provider spending budgets.
- Keep all provider keys in server-side secrets.
- Validate uploaded media type, size, and ownership.
- Use idempotency keys to avoid duplicate charges after retries.
- Log job IDs, provider, model, status, latency, and usage metadata, but never log API keys or private user media.
- Clearly disclose provider failures and unavailable capabilities; do not fabricate completed videos.

## Recommended implementation order

1. Choose one provider and obtain its official API contract and preview credentials.
2. Implement and test its adapter against the provider's real asynchronous API.
3. Add a Neon migration for account-scoped generation jobs and idempotency.
4. Add authenticated create, status, cancel, and verified webhook routes.
5. Add private R2 storage and optional Stream playback integration.
6. Build the Video Studio UI and generation history.
7. Add a second provider only after the first provider passes end-to-end tests.
8. Run lint, tests, build, and authenticated preview tests before requesting review.

## Current platform references

- Cloudflare AI Gateway REST API and background inference/webhooks: https://developers.cloudflare.com/ai-gateway/usage/rest-api/
- Cloudflare R2 and Workers bindings should be evaluated for private output storage.
- Cloudflare Stream Workers bindings: https://developers.cloudflare.com/stream/transform-videos/bindings/
- Vercel AI Gateway asynchronous video generation reference: https://vercel.com/changelog/ai-gateway-now-supports-asynchronous-video-generation

These are architecture references, not evidence that Xedrion has been configured or billed for any provider. Provider selection and paid credentials require owner approval.
