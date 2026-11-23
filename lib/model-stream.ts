import { modelRequestHeaders, type XedrionModelConfig } from "@/lib/model-provider";

type ChatMessage = { role: string; content: string };
export type ProviderFailure = { provider: string; status?: number; error?: string };
export type GenerationResult =
  | { ok: true; text: string; provider: string; firstTokenMs: number | null; fallbackUsed: boolean }
  | { ok: false; failures: ProviderFailure[]; rateLimited: boolean };

class ProviderHttpError extends Error {
  constructor(public status: number, public retryAfterSeconds: number | null, message: string) { super(message); }
}

// Best-effort memory of providers that just failed, so the next request does not wait on them again.
// This lives per Worker instance, which is good enough for skipping a provider that is down or rate-limited.
const cooldownUntil = new Map<string, number>();
const DEFAULT_COOLDOWN_MS = 60_000;

function orderByHealth(configs: XedrionModelConfig[]): XedrionModelConfig[] {
  const now = Date.now();
  const healthy = configs.filter((c) => (cooldownUntil.get(c.provider) || 0) <= now);
  const cooling = configs.filter((c) => (cooldownUntil.get(c.provider) || 0) > now);
  return [...healthy, ...cooling]; // cooling providers stay as a last resort
}

function visibleText(raw: string) {
  // Some models emit hidden reasoning in <think> tags; never show it.
  return raw.replace(/<think>[\\s\\S]*?<\\/think>/g, "").replace(/<think>[\\s\\S]*$/, "");
}

async function streamOne(
  config: XedrionModelConfig,
  messages: ChatMessage[],
  maxTokens: number,
  options: { firstTokenMs: number; totalMs: number; reasoning?: "low" | "medium"; onDelta?: (text: string) => void },
): Promise<{ text: string; firstTokenMs: number | null }> {
  const startedAt = Date.now();
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(new Error("first_token_timeout")), options.firstTokenMs);
  try {
    const body: Record<string, unknown> = { model: config.model, temperature: 0.2, max_tokens: maxTokens, messages, stream: true };
    // Lower hidden "thinking" time on Groq's gpt-oss models; other models are left untouched.
    if (options.reasoning && config.provider === "groq" && /gpt-oss/i.test(config.model)) body.reasoning_effort = options.reasoning;

    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: modelRequestHeaders(config.apiKey),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errorText = (await response.text().catch(() => "")).slice(0, 500);
      const retryAfter = Number(response.headers.get("retry-after"));
      throw new ProviderHttpError(response.status, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null, errorText);
    }
    if (!response.body) throw new Error("No response body");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let raw = "";
    let emitted = 0;
    let firstTokenMs: number | null = null;
    let finished = false;
    try {
      while (!finished) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline: number;
        while ((newline = buffer.indexOf("\\n")) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") { finished = true; break; }
          let json: { choices?: Array<{ delta?: { content?: unknown } }>; error?: { message?: string } };
          try { json = JSON.parse(data); } catch { continue; }
          if (json.error && !raw) throw new Error(json.error.message || "Provider error");
          const delta = json.choices?.[0]?.delta?.content;
          if (typeof delta !== "string" || !delta) continue;
          raw += delta;
          const visible = visibleText(raw);
          if (visible.length > emitted) {
            if (firstTokenMs === null) {
              firstTokenMs = Date.now() - startedAt;
              clearTimeout(timer);
              timer = setTimeout(() => controller.abort(new Error("stream_timeout")), options.totalMs);
            }
            options.onDelta?.(visible.slice(emitted));
            emitted = visible.length;
          }
        }
      }

      // Some compatible providers close the stream without a trailing newline.
      buffer += decoder.decode();
      const finalLine = buffer.trim();
      if (finalLine.startsWith("data:")) {
        const data = finalLine.slice(5).trim();
        if (data && data !== "[DONE]") {
          try {
            const json = JSON.parse(data) as { choices?: Array<{ delta?: { content?: unknown } }>; error?: { message?: string } };
            if (json.error && !raw) throw new Error(json.error.message || "Provider error");
            const delta = json.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta) {
              raw += delta;
              const visible = visibleText(raw);
              if (visible.length > emitted) {
                if (firstTokenMs === null) {
                  firstTokenMs = Date.now() - startedAt;
                  clearTimeout(timer);
                  timer = setTimeout(() => controller.abort(new Error("stream_timeout")), options.totalMs);
                }
                options.onDelta?.(visible.slice(emitted));
                emitted = visible.length;
              }
            }
          } catch (error) {
            if (error instanceof Error && error.message !== "Unexpected end of JSON input") throw error;
          }
        }
      }
    } catch (error) {
      // Do not convert a broken/truncated stream into a successful partial answer.
      // The caller can reset any already-streamed text before trying another provider.
      await reader.cancel().catch(() => undefined);
      throw error;
    } finally {
      reader.releaseLock();
    }

    const text = visibleText(raw);
    if (!text.trim()) throw new Error("Empty response");
    return { text, firstTokenMs };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tries providers in health order. Each provider gets a short window to produce its first visible word
 * (8s for the primary, 15s for backups, 25s for the last one) before the next provider is tried.
 */
export async function generateWithFailover(
  configs: XedrionModelConfig[],
  messages: ChatMessage[],
  maxTokens: number,
  options: { reasoning?: "low" | "medium"; onDelta?: (text: string) => void; onReset?: () => void } = {},
): Promise<GenerationResult> {
  const ordered = orderByHealth(configs);
  const failures: ProviderFailure[] = [];
  for (let index = 0; index < ordered.length; index++) {
    const config = ordered[index];
    const isLast = index === ordered.length - 1;
    const firstTokenMs = isLast ? 25_000 : index === 0 ? 8_000 : 15_000;
    let emittedAny = false;
    try {
      const result = await streamOne(config, messages, maxTokens, {
        firstTokenMs,
        totalMs: 90_000,
        reasoning: options.reasoning,
        onDelta: (text) => {
          emittedAny = true;
          options.onDelta?.(text);
        },
      });
      cooldownUntil.delete(config.provider);
      return { ok: true, text: result.text, provider: config.provider, firstTokenMs: result.firstTokenMs, fallbackUsed: config.provider !== configs[0]?.provider };
    } catch (error) {
      // A fallback answer must never be appended to a failed provider's partial answer.
      if (emittedAny) options.onReset?.();
      const status = error instanceof ProviderHttpError ? error.status : undefined;
      const message = error instanceof Error ? error.message : "Request failed";
      failures.push({ provider: config.provider, status, error: message.slice(0, 200) });
      const retryMs = error instanceof ProviderHttpError && error.retryAfterSeconds ? Math.min(error.retryAfterSeconds * 1000, 120_000) : DEFAULT_COOLDOWN_MS;
      cooldownUntil.set(config.provider, Date.now() + retryMs);
      console.error("Xedrion provider failed; trying next provider", JSON.stringify({ provider: config.provider, status, error: message.slice(0, 200) }));
    }
  }
  return { ok: false, failures, rateLimited: failures.some((f) => f.status === 429) };
}
