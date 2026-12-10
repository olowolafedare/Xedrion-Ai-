import {
  modelRequestHeaders,
  type XedrionModelConfig,
} from "@/lib/model-provider";

export type ModelToolDefinition = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters: Record<string, unknown>;
  };
};

export type ModelToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type ModelToolMessage = {
  role: string;
  content: string | null;
  tool_calls?: ModelToolCall[];
  tool_call_id?: string;
};

export type ToolGenerationResult =
  | {
      ok: true;
      content: string;
      toolCalls: ModelToolCall[];
      provider: string;
      fallbackUsed: boolean;
    }
  | {
      ok: false;
      failures: Array<{
        provider: string;
        status?: number;
        error: string;
      }>;
      rateLimited: boolean;
    };

type ToolGenerationOptions = {
  reasoning?: "low" | "medium";
};

const TOOL_REQUEST_TIMEOUT_MS = 90_000;

export async function generateWithToolsFailover(
  configs: XedrionModelConfig[],
  messages: ModelToolMessage[],
  tools: ModelToolDefinition[],
  maxTokens: number,
  options: ToolGenerationOptions = {},
): Promise<ToolGenerationResult> {
  const failures: Array<{
    provider: string;
    status?: number;
    error: string;
  }> = [];

  for (let index = 0; index < configs.length; index++) {
    const config = configs[index];
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      TOOL_REQUEST_TIMEOUT_MS,
    );

    try {
      const body: Record<string, unknown> = {
        model: config.model,
        temperature: 0.2,
        max_tokens: maxTokens,
        messages,
        tools,
        tool_choice: "auto",
        parallel_tool_calls: false,
        stream: false,
      };

      if (
        options.reasoning &&
        config.provider === "groq" &&
        /gpt-oss/i.test(config.model)
      ) {
        body.reasoning_effort = options.reasoning;
      }

      const response = await fetch(config.endpoint, {
        method: "POST",
        headers: modelRequestHeaders(config.apiKey),
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = (await response.text().catch(() => ""))
          .slice(0, 500);

        throw Object.assign(
          new Error(errorText || `Provider returned HTTP ${response.status}`),
          { status: response.status },
        );
      }

      const data = await response.json() as {
        choices?: Array<{
          message?: {
            content?: unknown;
            tool_calls?: unknown;
          };
        }>;
        error?: { message?: string };
      };

      if (data.error) {
        throw new Error(data.error.message || "Provider error");
      }

      const message = data.choices?.[0]?.message;

      if (!message) {
        throw new Error("Provider returned an empty response");
      }

      const rawToolCalls = Array.isArray(message.tool_calls)
        ? message.tool_calls
        : [];

      const toolCalls: ModelToolCall[] = rawToolCalls
        .filter((call): call is Record<string, unknown> =>
          Boolean(call && typeof call === "object"),
        )
        .map((call) => {
          const fn = call.function &&
            typeof call.function === "object"
            ? call.function as Record<string, unknown>
            : {};

          return {
            id: String(call.id || ""),
            type: "function" as const,
            function: {
              name: String(fn.name || ""),
              arguments: typeof fn.arguments === "string"
                ? fn.arguments
                : "{}",
            },
          };
        })
        .filter((call) => call.id && call.function.name);

      const content = typeof message.content === "string"
        ? message.content
        : "";

      return {
        ok: true,
        content,
        toolCalls,
        provider: config.provider,
        fallbackUsed: config.provider !== configs[0]?.provider,
      };
    } catch (error) {
      const status =
        error && typeof error === "object" &&
        "status" in error &&
        typeof error.status === "number"
          ? error.status
          : undefined;

      const message = error instanceof Error
        ? error.message
        : "Request failed";

      failures.push({
        provider: config.provider,
        status,
        error: message.slice(0, 200),
      });

      console.error(
        "Xedrion tool-capable provider failed; trying next provider",
        JSON.stringify({
          provider: config.provider,
          status,
          error: message.slice(0, 200),
        }),
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    ok: false,
    failures,
    rateLimited: failures.some((failure) => failure.status === 429),
  };
}