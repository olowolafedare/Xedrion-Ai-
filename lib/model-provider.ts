export type XedrionModelProvider = "self_hosted" | "groq";

export function getXedrionModelConfig() {
  const selfHostedBaseUrl = process.env.XEDRION_MODEL_BASE_URL?.trim().replace(/\/+$/, "");
  const selfHostedKey = process.env.XEDRION_MODEL_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();

  if (selfHostedBaseUrl) {
    return {
      provider: "self_hosted" as const,
      endpoint: selfHostedBaseUrl.endsWith("/chat/completions")
        ? selfHostedBaseUrl
        : selfHostedBaseUrl.endsWith("/v1")
          ? selfHostedBaseUrl + "/chat/completions"
          : selfHostedBaseUrl + "/v1/chat/completions",
      apiKey: selfHostedKey,
      model: process.env.XEDRION_MODEL_NAME?.trim() || "Qwen/Qwen3-8B",
    };
  }

  if (groqKey) {
    return {
      provider: "groq" as const,
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      apiKey: groqKey,
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    };
  }

  return null;
}

export function modelRequestHeaders(apiKey?: string) {
  return {
    ...(apiKey ? { Authorization: "Bearer " + apiKey } : {}),
    "Content-Type": "application/json",
  };
}
