import { getDb } from "@/lib/db";
import { executeMcpTool } from "@/lib/mcp-client";
import { getXedrionModelConfigs } from "@/lib/model-provider";
import {
  generateWithToolsFailover,
  type ModelToolDefinition,
  type ModelToolMessage,
} from "@/lib/model-tools";

const MAX_TOOLS = 100;
const MAX_TOOL_CALLS = 5;
const MAX_TOOL_ROUNDS = 2;
const MAX_RESULT_LENGTH = 16000;

type RegisteredTool = {
  pluginId: string;
  serverUrl: string;
  originalName: string;
};

type PluginRow = {
  id: string;
  name: string;
  server_url: string;
  tools: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTools(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;

  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  return [];
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ error: "Tool returned an unserialisable result." });
  }
}

function limitResult(value: unknown): string {
  const serialized = safeJson(value);

  if (serialized.length <= MAX_RESULT_LENGTH) {
    return serialized;
  }

  return serialized.slice(0, MAX_RESULT_LENGTH) +
    "\n[Result truncated because it exceeded the allowed size.]";
}

function makeModelToolName(pluginId: string, toolName: string): string {
  const prefix = `p_${pluginId.replace(/-/g, "").slice(0, 8)}_`;
  const safeName = toolName.replace(/[^a-zA-Z0-9_-]/g, "_");
  const availableLength = 64 - prefix.length;

  return prefix + safeName.slice(0, availableLength);
}

export async function preparePluginToolMessages(
  userId: string,
  messages: ModelToolMessage[],
): Promise<ModelToolMessage[]> {
  if (!userId) return messages;

  const db = getDb();
  if (!db) return messages;

  try {
    // Scoped to the authenticated account and to connected plugins only.
    const plugins = (await db`
      select id, name, server_url, tools
      from xedrion_plugin_connections
      where account_id = ${userId}
        and status = 'connected'
      order by created_at asc
    `) as unknown as PluginRow[];

    const modelTools: ModelToolDefinition[] = [];
    const registeredTools = new Map<string, RegisteredTool>();

    for (const plugin of plugins) {
      if (modelTools.length >= MAX_TOOLS) break;

      const serverTools = parseTools(plugin.tools);

      for (const rawTool of serverTools) {
        if (modelTools.length >= MAX_TOOLS) break;
        if (!isRecord(rawTool)) continue;

        const annotations: Record<string, unknown> = isRecord(
          rawTool.annotations,
        )
          ? rawTool.annotations
          : {};

        // First stage: expose explicitly read-only tools only.
        if (
          annotations.readOnlyHint !== true ||
          annotations.destructiveHint === true
        ) {
          continue;
        }

        if (
          typeof rawTool.name !== "string" ||
          !rawTool.name.trim()
        ) {
          continue;
        }

        const modelName = makeModelToolName(plugin.id, rawTool.name);

        // Avoid collisions between tools from different plugins.
        if (registeredTools.has(modelName)) continue;

        const inputSchema = isRecord(rawTool.inputSchema)
          ? rawTool.inputSchema
          : {
              type: "object",
              properties: {},
            };

        registeredTools.set(modelName, {
          pluginId: plugin.id,
          serverUrl: plugin.server_url,
          originalName: rawTool.name,
        });

        modelTools.push({
          type: "function",
          function: {
            name: modelName,
            description:
              typeof rawTool.description === "string"
                ? rawTool.description.slice(0, 1000)
                : `Read-only tool from ${plugin.name}`,
            parameters: inputSchema,
          },
        });
      }
    }

    if (modelTools.length === 0) return messages;

    const modelConfigs = getXedrionModelConfigs();
    const workingMessages = [...messages];
    let executedCalls = 0;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const generated = await generateWithToolsFailover(
        modelConfigs,
        workingMessages,
        modelTools,
        2000,
      );

      if (!generated.ok || !generated.toolCalls.length) {
        return workingMessages;
      }

      workingMessages.push({
        role: "assistant",
        content: generated.content || "",
        tool_calls: generated.toolCalls,
      });

      // Every tool call must receive a reply, otherwise providers reject
      // the conversation.
      for (const call of generated.toolCalls) {
        const replyWithError = (message: string): void => {
          workingMessages.push({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify({ error: message }),
          });
        };

        if (executedCalls >= MAX_TOOL_CALLS) {
          replyWithError("Tool call limit reached for this request.");
          continue;
        }

        if (call.type !== "function") {
          replyWithError("Unsupported tool call type.");
          continue;
        }

        const registered = registeredTools.get(call.function.name);

        if (!registered) {
          replyWithError("This tool is not registered for this account.");
          continue;
        }

        let args: Record<string, unknown>;

        try {
          const parsed: unknown = JSON.parse(call.function.arguments || "{}");

          if (!isRecord(parsed)) {
            throw new Error("Tool arguments must be a JSON object.");
          }

          args = parsed;
        } catch {
          replyWithError("The model supplied invalid tool arguments.");
          continue;
        }

        try {
          const result = await executeMcpTool(
            registered.serverUrl,
            registered.originalName,
            args,
          );

          workingMessages.push({
            role: "tool",
            tool_call_id: call.id,
            content: limitResult(result),
          });
        } catch (error) {
          replyWithError(
            error instanceof Error
              ? error.message
              : "Plugin tool execution failed.",
          );
        }

        executedCalls++;
      }

      if (executedCalls >= MAX_TOOL_CALLS) break;
    }

    return workingMessages;
  } catch (error) {
    console.error("[Plugin tool orchestrator]", error);
    return messages;
  }
}