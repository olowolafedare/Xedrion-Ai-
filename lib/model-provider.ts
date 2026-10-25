export type XedrionModelProvider = "groq" | "openrouter" | "gemini" | "self_hosted";

export type XedrionModelConfig = {
  provider: XedrionModelProvider;
  endpoint: string;
  apiKey?: string;
  model: string;
};

/**
 * Ordered failover list: Groq remains primary, OpenRouter Qwen free endpoint is the backup.
 * OpenRouter free models have request limits;
 * never enable paid usage without the account owner's choice.
 */
export function getXedrionModelConfigs(): XedrionModelConfig[] {
  const configs: XedrionModelConfig[] = [];
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  let selfHostedBaseUrl = process.env.XEDRION_MODEL_BASE_URL?.trim() || "";
  while (selfHostedBaseUrl.endsWith("/")) selfHostedBaseUrl = selfHostedBaseUrl.slice(0, -1);

  if (groqKey) {
    configs.push({
      provider: "groq",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    });
  }

  if (openRouterKey) {
    configs.push({
      provider: "openrouter",
      endpoint: "https://openrouter.ai/api/v1/chat/completions",
      apiKey: openRouterKey,
      model: process.env.OPENROUTER_BACKUP_MODEL?.trim() || "qwen/qwen3-4b:free",
    });
  }

  // Third provider: Gemini Flash-Lite. Free tier is quota-limited.
  if (geminiKey) {
    configs.push({
      provider: "gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      apiKey: geminiKey,
      model: process.env.GEMINI_BACKUP_MODEL?.trim() || "gemini-3.1-flash-lite",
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
