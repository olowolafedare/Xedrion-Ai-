# Xedrion self-hosted model server

This container runs an open-weight chat model behind vLLM's OpenAI-compatible API. It is separate from the Next.js app and must run on GPU-capable infrastructure.

## Required environment variables

- MODEL_ID: default Qwen/Qwen3-8B.
- XEDRION_MODEL_API_KEY: long random token required to protect the endpoint.
- MAX_MODEL_LEN: defaults to 8192; lower it if the selected GPU cannot fit the model and KV cache.

Expose port 8000 only through HTTPS and keep the model API key private. Do not expose an unauthenticated inference endpoint to the public internet.

## Quick deployment outline

1. Create a GPU container service on a provider that supports custom Docker images (for example, a RunPod GPU Pod or another GPU VM/container host).
2. Build this directory's Dockerfile or configure the provider to build it from this repository.
3. Choose a GPU with enough VRAM for the selected model. Qwen3-8B in standard precision typically needs a GPU with about 24 GB VRAM to leave room for runtime and context; verify with the provider and model before purchase.
4. Set MODEL_ID, XEDRION_MODEL_API_KEY, and optionally MAX_MODEL_LEN as server-side environment variables.
5. Expose port 8000 securely over HTTPS.
6. Verify GET /v1/models with Authorization: Bearer <key> and POST /v1/chat/completions with a small test prompt.
7. Set XEDRION_MODEL_BASE_URL, XEDRION_MODEL_API_KEY, and XEDRION_MODEL_NAME in the Xedrion AI Vercel project, then redeploy and test.

## Cost and free-tier warning

This container does not make GPU inference free. Free Hugging Face Spaces are limited and are not a dependable always-on production host for this model. GPU endpoints and GPU containers are billed while running, unless the provider offers a suitable scale-to-zero serverless product. If cost is the top priority, start with a smaller quantized model on hardware you already own and benchmark answer quality and latency.

## Fine-tuning is separate

This server performs inference only. Automatic fine-tuning needs a separate training job, curated examples, GPU training resources, offline evaluations, model artifact storage, and a guarded promotion/rollback process. Never train directly on raw user feedback without filtering, privacy checks, and evaluation.
