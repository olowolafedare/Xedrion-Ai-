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

function env(name: string) { return process.env[name] || ""; }
function clients(token: string) {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const anon = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) throw new Error("Plugin service is not configured on the server.");
  return {
    user: createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: "Bearer " + token } } }),
    admin: createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}
async function auth(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!token) return { error: NextResponse.json({ error: "Sign in to manage plugins." }, { status: 401 }) } as const;
  try {
    const c = clients(token);
    const { data, error } = await c.user.auth.getUser(token);
    if (error || !data.user) return { error: NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 }) } as const;
    return { userId: data.user.id, admin: c.admin } as const;
  } catch (error) {
    return { error: NextResponse.json({ error: error instanceof Error ? error.message : "Plugin authentication failed." }, { status: 500 }) } as const;
  }
}
function validateServerUrl(raw: unknown): URL {
  if (typeof raw !== "string" || raw.length > 2048) throw new Error("Enter a valid public HTTPS MCP server URL.");
  const url = new URL(raw);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") throw new Error("MCP servers must use public HTTPS on the standard port.");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("Private, local, and IP-address hosts are not allowed.");
  return url;
}
function parseRpc(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  if (!trimmed) return {};
  try { return JSON.parse(trimmed); } catch {}
  const data = trimmed.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).filter(Boolean);
  for (const line of data.reverse()) { try { return JSON.parse(line); } catch {} }
  throw new Error("The MCP server returned an unsupported response.");
}
async function rpc(url: URL, method: string, params: Record<string, unknown> = {}, sessionId?: string) {
  const response = await fetch(url, {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      "mcp-protocol-version": "2025-03-26",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  if (response.status >= 300 && response.status < 400) throw new Error("MCP server redirects are not allowed.");
  if (!response.ok) throw new Error("MCP server returned HTTP " + response.status + ".");
  const payload = parseRpc(await response.text());
  const rpcError = payload.error && typeof payload.error === "object" ? payload.error as Record<string, unknown> : null;
  if (rpcError) throw new Error(String(rpcError.message || "MCP request failed."));
  const rpcResult = payload.result && typeof payload.result === "object" ? payload.result as Record<string, unknown> : {};
  return { result: rpcResult, sessionId: response.headers.get("mcp-session-id") || sessionId };
}
async function initialize(url: URL) {
  const init = await rpc(url, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "Xedrion AI", version: "1.0.0" },
  });
  await rpc(url, "notifications/initialized", {}, init.sessionId || undefined).catch(() => ({ result: {}, sessionId: init.sessionId }));
  return init.sessionId;
}
export async function GET(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  const { data, error } = await a.admin.from("xedrion_plugin_connections").select("id,name,server_url,description,status,server_info,tools,last_checked_at,last_error,created_at").eq("account_id", a.userId).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load plugin connections." }, { status: 500 });
  return NextResponse.json({ plugins: data || [] });
}
export async function POST(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  try {
    const body = await request.json();
    const url = validateServerUrl(body.serverUrl);
    await assertPublicHost(url);
    const sessionId = await initialize(url);
    const listed = await rpc(url, "tools/list", {}, sessionId || undefined);
    const discoveredTools: unknown[] = Array.isArray(listed.result.tools) ? listed.result.tools.slice(0, 100) as unknown[] : [];
    const tools = discoveredTools.map((entry: unknown) => {
      const tool = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
      const schema = tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema as Record<string, unknown> : { type: "object", properties: {} };
      return { name: String(tool.name || "").slice(0, 100), description: String(tool.description || "").slice(0, 1000), inputSchema: schema };
    }).filter((tool) => tool.name.length > 0);
    const name = String(body.name || url.hostname).trim().slice(0, 100);
    const { data, error } = await a.admin.from("xedrion_plugin_connections").upsert({
      account_id: a.userId, name, server_url: url.toString(), description: String(body.description || "").slice(0, 500),
      status: "connected", server_info: listed.result.serverInfo || {}, tools, last_checked_at: new Date().toISOString(), last_error: null,
    }, { onConflict: "account_id,server_url" }).select("id,name,server_url,description,status,server_info,tools,last_checked_at,last_error,created_at").single();
    if (error) throw new Error("Could not save this plugin connection.");
    return NextResponse.json({ plugin: data, message: "MCP server connected and tools discovered." });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not connect to this MCP server." }, { status: 400 });
  }
}
export async function PATCH(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  try {
    const body = await request.json();
    if (typeof body.id !== "string" || !["connected", "disabled"].includes(body.status)) return NextResponse.json({ error: "Invalid plugin update." }, { status: 400 });
    const { data, error } = await a.admin.from("xedrion_plugin_connections").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id).eq("account_id", a.userId).select("id,status").single();
    if (error || !data) return NextResponse.json({ error: "Plugin connection not found." }, { status: 404 });
    return NextResponse.json({ plugin: data });
  } catch { return NextResponse.json({ error: "Could not update plugin." }, { status: 400 }); }
}
export async function DELETE(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Plugin ID is required." }, { status: 400 });
  const { error, count } = await a.admin.from("xedrion_plugin_connections").delete({ count: "exact" }).eq("id", id).eq("account_id", a.userId);
  if (error || count === 0) return NextResponse.json({ error: "Plugin connection could not be removed." }, { status: 404 });
  return NextResponse.json({ success: true });
}
