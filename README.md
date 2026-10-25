# Xedrion AI

Xedrion AI is a worldwide AI search-and-answer application. The web application remains on Vercel, while the language model can run on a separate GPU host configured by Xedruo.

## Inference architecture

- Preferred model provider: Xedrion-controlled OpenAI-compatible inference endpoint configured with XEDRION_MODEL_BASE_URL (for example, a vLLM server on RunPod or a compatible Hugging Face Inference Endpoint).
- Temporary migration fallback: Groq, only when XEDRION_MODEL_BASE_URL is not set and GROQ_API_KEY exists.
- Search and freshness: LangSearch and DuckDuckGo search code remain independent of the language-model host. Moving inference away from Groq does not replace web search.
- Application/database: Next.js on Vercel; Supabase for the index, cache, and feedback.

When XEDRION_MODEL_BASE_URL is configured, Xedrion uses that endpoint first and does not automatically fall back to Groq if the self-hosted model fails. This avoids silently continuing to bill Groq after migration. Remove GROQ_API_KEY from production only after the hosted model passes a real end-to-end test.

## Deploy the model server

A vLLM OpenAI-compatible model-server template is in model-server/. It defaults to Qwen/Qwen3-8B and expects a GPU host with sufficient VRAM; a 24 GB GPU is a practical starting point for a modest context length.

1. Deploy model-server/Dockerfile to a GPU container host that supports persistent HTTP services, such as a RunPod GPU Pod or compatible custom container endpoint.
2. Set MODEL_ID=Qwen/Qwen3-8B and XEDRION_MODEL_API_KEY to a long random secret, then expose port 8000 over HTTPS.
3. Test /v1/models and /v1/chat/completions before connecting the web application.
4. In Vercel environment variables, set XEDRION_MODEL_BASE_URL to the HTTPS base URL (with or without trailing /v1), XEDRION_MODEL_API_KEY to the same secret, and XEDRION_MODEL_NAME to the model ID actually served.
5. Redeploy and test a normal question, a current-events question, and feedback evaluation. Check /api/health; it reports self_hosted or groq_fallback.
6. After all tests pass, remove GROQ_API_KEY and GROQ_MODEL from production environment variables.

Hugging Face Inference Endpoints can also host compatible models, but GPU endpoints are billed. Free CPU Spaces are not a realistic always-on host for a responsive 8B chat model; ZeroGPU has quotas and is intended for demos rather than guaranteed production inference.

## Environment variables

- XEDRION_MODEL_BASE_URL: preferred OpenAI-compatible model API base URL.
- XEDRION_MODEL_API_KEY: bearer key used by your model host.
- XEDRION_MODEL_NAME: model ID served by the host.
- GROQ_API_KEY and GROQ_MODEL: temporary fallback only when the self-hosted base URL is absent.
- NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY: Xedrion's Supabase database.
- XEDRION_CRAWL_SECRET and CRON_SECRET: protect crawler and scheduled evaluation endpoints.

Never expose service-role keys or model-server keys to browser code.

## Current limitations

This change makes the application compatible with self-hosted inference; it does not create a GPU server or provision GPU capacity automatically. A real host URL and secret must be configured before Groq can be removed safely. Model-weight fine-tuning is a separate training pipeline and is not enabled by feedback evaluation alone.

## Development

    npm install
    npm run lint
    npm run build
