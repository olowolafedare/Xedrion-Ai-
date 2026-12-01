import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { lookup } from "node:dns/promises";
import { canSetPluginStatus, isExplicitlyEnabled } from "@/lib/egress-flags";
import { readLimitedResponseText } from "@/lib/limited-response.mjs";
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

const MAX_MCP_RESPONSE_BYTES = 2 * 1024 * 1024;

async function auth(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return { error: NextResponse.json({ error: "Sign in to manage plugins." }, { status: 401 }) } as const;
  const sql = getDb();
  if (!sql) return { error: NextResponse.json({ error: "Plugin service is not configured on the server." }, { status: 503 }) } as const;
  return { userId: user.userId, sql } as const;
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
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("MCP server redirects are not allowed.");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("MCP server returned HTTP " + response.status + ".");
  }
  const payload = parseRpc(await readLimitedResponseText(response, MAX_MCP_RESPONSE_BYTES));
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
  try {
    const plugins = await a.sql`
      select id, name, server_url, description, status, server_info, tools, last_checked_at, last_error, created_at
      from xedrion_plugin_connections where account_id = ${a.userId} order by created_at desc`;
    return NextResponse.json({ plugins });
  } catch {
    return NextResponse.json({ error: "Could not load plugin connections." }, { status: 500 });
  }
}
export async function POST(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  if (!isExplicitlyEnabled(process.env.XEDRION_PLUGIN_EGRESS_ENABLED)) {
    return NextResponse.json({ error: "Plugin network access is disabled until outbound egress protections are verified." }, { status: 503 });
  }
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
    const description = String(body.description || "").slice(0, 500);
    const serverInfo = listed.result.serverInfo && typeof listed.result.serverInfo === "object" ? listed.result.serverInfo : {};
    let data: Record<string, unknown> | undefined;
    try {
      const rows = await a.sql`
        insert into xedrion_plugin_connections
          (account_id, name, server_url, description, status, server_info, tools, last_checked_at, last_error)
        values
          (${a.userId}, ${name}, ${url.toString()}, ${description}, 'connected',
           ${JSON.stringify(serverInfo)}::jsonb, ${JSON.stringify(tools)}::jsonb, now(), null)
        on conflict (account_id, server_url) do update set
          name = excluded.name, description = excluded.description, status = 'connected',
          server_info = excluded.server_info, tools = excluded.tools,
          last_checked_at = now(), last_error = null, updated_at = now()
        returning id, name, server_url, description, status, server_info, tools, last_checked_at, last_error, created_at`;
      data = rows[0];
    } catch {
      throw new Error("Could not save this plugin connection.");
    }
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
    if (!UUID_PATTERN.test(body.id)) return NextResponse.json({ error: "Plugin connection not found." }, { status: 404 });
    if (!canSetPluginStatus(body.status, process.env.XEDRION_PLUGIN_EGRESS_ENABLED)) {
      return NextResponse.json({ error: "Plugin network access is disabled until outbound egress protections are verified." }, { status: 503 });
    }
    const rows = await a.sql`
      update xedrion_plugin_connections set status = ${body.status}, updated_at = now()
      where id = ${body.id}::uuid and account_id = ${a.userId}
      returning id, status`;
    const data = rows[0];
    if (!data) return NextResponse.json({ error: "Plugin connection not found." }, { status: 404 });
    return NextResponse.json({ plugin: data });
  } catch { return NextResponse.json({ error: "Could not update plugin." }, { status: 400 }); }
}
export async function DELETE(request: NextRequest) {
  const a = await auth(request); if ("error" in a) return a.error;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Plugin ID is required." }, { status: 400 });
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Plugin connection could not be removed." }, { status: 404 });
  try {
    const rows = await a.sql`delete from xedrion_plugin_connections where id = ${id}::uuid and account_id = ${a.userId} returning id`;
    if (!rows.length) return NextResponse.json({ error: "Plugin connection could not be removed." }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Plugin connection could not be removed." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
