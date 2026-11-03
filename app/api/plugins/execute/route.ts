import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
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
  const records = await lookup(url.hostname, { all: true, verbatim: true });
  if (!records.length || records.some((record) => isPrivateAddress(record.address))) throw new Error("MCP server host resolves to a private or reserved network address.");
}


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validateUrl(raw: string) {
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("This MCP host is not allowed.");
  return url;
}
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
  if (response.status >= 300 && response.status < 400) throw new Error("MCP server redirects are blocked.");
  if (!response.ok) throw new Error("MCP server returned HTTP " + response.status + ".");
  const payload = parseRpc(await response.text());
  const rpcError = payload.error && typeof payload.error === "object" ? payload.error as Record<string, unknown> : null;
  if (rpcError) throw new Error(String(rpcError.message || "MCP tool failed."));
  const rpcResult = payload.result && typeof payload.result === "object" ? payload.result as Record<string, unknown> : {};
  return { result: rpcResult, sessionId: response.headers.get("mcp-session-id") || sessionId };
}
export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) return NextResponse.json({ error: "Sign in to run plugin tools." }, { status: 401 });
  const urlEnv = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!urlEnv || !anon || !service) return NextResponse.json({ error: "Plugin service is not configured." }, { status: 500 });
  const userClient = createClient(urlEnv, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Your session has expired." }, { status: 401 });
  try {
    const body = await request.json();
    if (typeof body.pluginId !== "string" || typeof body.toolName !== "string") throw new Error("Choose a plugin and tool.");
    const admin = createClient(urlEnv, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: plugin, error } = await admin.from("xedrion_plugin_connections").select("server_url,status,tools").eq("id", body.pluginId).eq("account_id", authData.user.id).single();
    if (error || !plugin || plugin.status !== "connected") throw new Error("This plugin is not connected.");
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
