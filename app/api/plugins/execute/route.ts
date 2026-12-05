import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { isExplicitlyEnabled } from "@/lib/egress-flags";
import {
  assertPublicHost,
  PluginRequestBodyError,
  readLimitedRequestJson,
  readLimitedResponseText,
  validatePluginServerUrl,
} from "@/lib/plugin-network.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validateUrl = validatePluginServerUrl;
function parseRpc(text: string): Record<string, unknown> {
  try { return JSON.parse(text.trim()); } catch {}
  const lines = text.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim());
  for (const line of lines.reverse()) { try { return JSON.parse(line); } catch {} }
  throw new Error("MCP server returned an unsupported response.");
}
async function rpc(url: URL, method: string, params: Record<string, unknown>, sessionId?: string) {
  const response = await fetch(url, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26", ...(sessionId ? { "mcp-session-id": sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("MCP server redirects are blocked.");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("MCP server returned HTTP " + response.status + ".");
  }
  const payload = parseRpc(await readLimitedResponseText(response));
  const rpcError = payload.error && typeof payload.error === "object" ? payload.error as Record<string, unknown> : null;
  if (rpcError) throw new Error(String(rpcError.message || "MCP tool failed."));
  const rpcResult = payload.result && typeof payload.result === "object" ? payload.result as Record<string, unknown> : {};
  return { result: rpcResult, sessionId: response.headers.get("mcp-session-id") || sessionId };
}
export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to run plugin tools." }, { status: 401 });
  if (!isExplicitlyEnabled(process.env.XEDRION_PLUGIN_EGRESS_ENABLED)) {
    return NextResponse.json({ error: "Plugin network access is disabled until outbound egress protections are verified." }, { status: 503 });
  }
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Plugin service is not configured." }, { status: 503 });
  try {
    const parsed = await readLimitedRequestJson(request, 1024 * 1024);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new PluginRequestBodyError("Request body must be a JSON object.", 400);
    }
    const body = parsed as Record<string, unknown>;
    if (typeof body.pluginId !== "string" || typeof body.toolName !== "string") throw new Error("Choose a plugin and tool.");
    if (!UUID_PATTERN.test(body.pluginId)) throw new Error("This plugin is not connected.");
    const found = await sql`
      select server_url, status, tools from xedrion_plugin_connections
      where id = ${body.pluginId}::uuid and account_id = ${user.userId} limit 1`;
    const plugin = found[0] as { server_url: string; status: string; tools: unknown } | undefined;
    if (!plugin || plugin.status !== "connected") throw new Error("This plugin is not connected.");
    const availableTools: unknown[] = Array.isArray(plugin.tools) ? plugin.tools as unknown[] : [];
    const tool = availableTools.find((item: unknown) => item && typeof item === "object" && (item as Record<string, unknown>).name === body.toolName);
    if (!tool) throw new Error("This tool is not registered for this plugin.");
    const args = body.arguments && typeof body.arguments === "object" && !Array.isArray(body.arguments) ? body.arguments : {};
    const url = validateUrl(plugin.server_url);
    await assertPublicHost(url);
    const init = await rpc(url, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "Xedrion AI", version: "1.0.0" } });
    await rpc(url, "notifications/initialized", {}, init.sessionId || undefined).catch(() => ({ result: {}, sessionId: init.sessionId }));
    const call = await rpc(url, "tools/call", { name: body.toolName, arguments: args }, init.sessionId || undefined);
    return NextResponse.json({ result: call.result });
  } catch (error) {
    if (error instanceof PluginRequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Plugin tool execution failed." }, { status: 400 });
  }
}
