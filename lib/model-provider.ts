export type XedrionModelProvider = "groq" | "huggingface" | "self_hosted";

export type XedrionModelConfig = {
  provider: XedrionModelProvider;
  endpoint: string;
  apiKey?: string;
  model: string;
};

/**
 * Ordered failover list: Groq remains primary, Hugging Face is the backup.
 * Hugging Face Inference Providers only has a small free monthly allowance;
 * never enable paid usage without the account owner's choice.
 */
export function getXedrionModelConfigs(): XedrionModelConfig[] {
  const configs: XedrionModelConfig[] = [];
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const hfToken = process.env.HF_TOKEN?.trim();
  const selfHostedBaseUrl = process.env.XEDRION_MODEL_BASE_URL?.trim().replace(/\\/+$/, "");

  if (groqKey) {
    configs.push({
      provider: "groq",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    });
  }

  if (hfToken) {
    configs.push({
      provider: "huggingface",
      endpoint: "https://router.huggingface.co/v1/chat/completions",
      apiKey: hfToken,
      model: process.env.HF_BACKUP_MODEL?.trim() || "Qwen/Qwen3-4B-Instruct-2507:nscale",
    });
  }

  // Optional own-hosted model remains available after the configured primary/backup.
  if (selfHostedBaseUrl) {
    configs.push({
      provider: "self_hosted",
      endpoint: selfHostedBaseUrl.endsWith("/chat/completions")
        ? selfHostedBaseUrl
        : selfHostedBaseUrl.endsWith("/v1")
          ? selfHostedBaseUrl + "/chat/completions"
          : selfHostedBaseUrl + "/v1/chat/completions",
      apiKey: process.env.XEDRION_MODEL_API_KEY?.trim(),
      model: process.env.XEDRION_MODEL_NAME?.trim() || "Qwen/Qwen3-8B",
    });
  }

  return configs;
}

/** Backwards-compatible single-provider helper for non-failover routes. */
export function getXedrionModelConfig() {
  return getXedrionModelConfigs()[0] ?? null;
}

export function modelRequestHeaders(apiKey?: string) {
  return {
    ...(apiKey ? { Authorization: "Bearer " + apiKey } : {}),
    "Content-Type": "application/json",
  };
}
