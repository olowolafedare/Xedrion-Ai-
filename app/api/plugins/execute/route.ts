import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { lookup } from "node:dns/promises";
function isPrivateAddress(address: string) {
  const ip = address.toLowerCase();
  if (ip.includes(":")) {
    if (ip.startsWith("::ffff:")) return isPrivateAddress(ip.slice(7));
    return ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") || /^fe[89ab]/.test(ip);
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
async function assertPublicHost(url: URL) {
  // const records = await lookup(url.hostname, { all: true, verbatim: true });
  let records: { address: string }[];
  try { records = await lookup(url.hostname, { all: true, verbatim: true }); }
  catch { throw new Error("We couldn't find a server at that address. Check the URL and try again."); }
  // if (!records.length || records.some((record) => isPrivateAddress(record.address))) throw new Error("MCP server host resolves to a private or reserved network address.");
  if (!records.length || records.some((record) => isPrivateAddress(record.address))) throw new Error("That address points to a private network, which isn't allowed. Use a public https:// address.");
}


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validateUrl(raw: string) {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") ||
      // /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("This MCP host is not allowed.");
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("This plugin's address is no longer allowed. Remove it and add it again with a public https:// address.");
  return url;
}
function parseRpc(text: string): Record<string, unknown> {
  try { return JSON.parse(text.trim()); } catch {}
  const lines = text.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim());
  for (const line of lines.reverse()) { try { return JSON.parse(line); } catch {} }
  // throw new Error("MCP server returned an unsupported response.");
  throw new Error("The plugin server sent a response Xedrion couldn't read.");
}
async function rpc(url: URL, method: string, params: Record<string, unknown>, sessionId?: string) {
  const response = await fetch(url, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-03-26", ...(sessionId ? { "mcp-session-id": sessionId } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  // });
  // Network failures and timeouts used to surface raw runtime text such as "fetch failed".
  }).catch((error: unknown) => {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("The plugin server took too long to respond. Try again later.");
    throw new Error("Xedrion couldn't reach the plugin server. Check the address or try again later.");
  });
  // if (response.status >= 300 && response.status < 400) throw new Error("MCP server redirects are blocked.");
  if (response.status >= 300 && response.status < 400) throw new Error("The plugin server tried to redirect, which isn't allowed. Remove and re-add the plugin with its final address.");
  // if (!response.ok) throw new Error("MCP server returned HTTP " + response.status + ".");
  if (response.status === 401 || response.status === 403) throw new Error("The plugin server refused the request. It may require its own sign-in, which Xedrion plugins don't support yet.");
  if (!response.ok) throw new Error("The plugin server responded with an error (status " + response.status + "). Try again later.");
  const payload = parseRpc(await response.text());
  const rpcError = payload.error && typeof payload.error === "object" ? payload.error as Record<string, unknown> : null;
  if (rpcError) throw new Error(String(rpcError.message || "MCP tool failed."));
  const rpcResult = payload.result && typeof payload.result === "object" ? payload.result as Record<string, unknown> : {};
  return { result: rpcResult, sessionId: response.headers.get("mcp-session-id") || sessionId };
}
export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to run plugin tools." }, { status: 401 });
  const sql = getDb();
  // if (!sql) return NextResponse.json({ error: "Plugin service is not configured." }, { status: 503 });
  if (!sql) return NextResponse.json({ error: "Plugins are temporarily unavailable. Please try again later." }, { status: 503 });
  try {
    const body = await request.json();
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
    return NextResponse.json({ error: error instanceof Error ? error.message : "Plugin tool execution failed." }, { status: 400 });
  }
}
