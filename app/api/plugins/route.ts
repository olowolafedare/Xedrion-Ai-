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

const PLUGIN_COLUMNS = "id, name, server_url, description, status, server_info, tools, last_checked_at, last_error, created_at";

async function auth(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return { error: NextResponse.json({ error: "Sign in to manage plugins." }, { status: 401 }) } as const;
  const sql = getDb();
  // if (!sql) return { error: NextResponse.json({ error: "Plugin service is not configured on the server." }, { status: 503 }) } as const;
  if (!sql) return { error: NextResponse.json({ error: "Plugins are temporarily unavailable. Please try again later." }, { status: 503 }) } as const;
  return { userId: user.userId, sql } as const;
}
function validateServerUrl(raw: unknown): URL {
  // if (typeof raw !== "string" || raw.length > 2048) throw new Error("Enter a valid public HTTPS MCP server URL.");
  if (typeof raw !== "string" || raw.length > 2048) throw new Error("Enter a valid https:// server address.");
  // const url = new URL(raw);
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("Enter a valid https:// server address, for example https://example.com/mcp."); }
  const host = url.hostname.toLowerCase();
  // if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") throw new Error("MCP servers must use public HTTPS on the standard port.");
  if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") throw new Error("Use a secure https:// address without a port number or login details.");
  // if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("Private, local, and IP-address hosts are not allowed.");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) throw new Error("Local addresses and bare IP addresses aren't supported. Use the server's public https:// web address.");
  return url;
}
function parseRpc(text: string): Record<string, unknown> {
  const trimmed = text.trim();
  if (!trimmed) return {};
  try { return JSON.parse(trimmed); } catch {}
  const data = trimmed.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).filter(Boolean);
  for (const line of data.reverse()) { try { return JSON.parse(line); } catch {} }
  // throw new Error("The MCP server returned an unsupported response.");
  throw new Error("That address didn't respond like an MCP server. Check that the URL points to the server's MCP endpoint (it often ends in /mcp).");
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
  // });
  // Network failures and timeouts used to surface raw runtime text such as "fetch failed".
  }).catch((error: unknown) => {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("The plugin server took too long to respond. Try again later.");
    throw new Error("Xedrion couldn't reach the plugin server. Check the address or try again later.");
  });
  // if (response.status >= 300 && response.status < 400) throw new Error("MCP server redirects are not allowed.");
  if (response.status >= 300 && response.status < 400) throw new Error("That address redirects somewhere else. Use the final server address instead.");
  // if (!response.ok) throw new Error("MCP server returned HTTP " + response.status + ".");
  if (response.status === 401 || response.status === 403) throw new Error("This server requires its own sign-in, which Xedrion plugins don't support yet.");
  if (!response.ok) throw new Error("The plugin server responded with an error (status " + response.status + "). Try again later.");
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
