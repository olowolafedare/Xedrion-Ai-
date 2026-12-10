import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TOOLS = 100;
const MAX_SCHEMA_SIZE = 32_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase();

  if (ip.includes(":")) {
    if (ip.startsWith("::ffff:")) {
      return isPrivateAddress(ip.slice(7));
    }

    return (
      ip === "::" ||
      ip === "::1" ||
      ip.startsWith("fc") ||
      ip.startsWith("fd") ||
      /^fe[89ab]/.test(ip) ||
      ip.startsWith("2001:db8:")
    );
  }

  const parts = ip.split(".").map(Number);

  if (
    parts.length !== 4 ||
    parts.some(
      (part) =>
        !Number.isInteger(part) || part < 0 || part > 255,
    )
  ) {
    return true;
  }

  const [a, b, c] = parts;

  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function validateServerUrl(raw: unknown): URL {
  if (typeof raw !== "string" || raw.length > 2048) {
    throw new Error("Enter a valid https:// server address.");
  }

  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw new Error(
      "Enter a valid https:// server address, for example https://example.com/mcp.",
    );
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  ) {
    throw new Error(
      "Use a secure https:// address without a port number or login details.",
    );
  }

  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    isIP(host) !== 0
  ) {
    throw new Error(
      "Local addresses and bare IP addresses aren't supported. Use the server's public https:// web address.",
    );
  }

  return url;
}

async function assertPublicHost(url: URL): Promise<void> {
  let records: { address: string }[];

  try {
    records = await lookup(url.hostname, {
      all: true,
      verbatim: true,
    });
  } catch {
    throw new Error(
      "We couldn't find a server at that address. Check the URL and try again.",
    );
  }

  if (
    !records.length ||
    records.some((record) => isPrivateAddress(record.address))
  ) {
    throw new Error(
      "That address points to a private network, which isn't allowed. Use a public https:// address.",
    );
  }
}

async function auth(request: NextRequest) {
  const user = await verifyUser(request);

  if (!user) {
    return {
      error: NextResponse.json(
        { error: "Sign in to manage plugins." },
        { status: 401 },
      ),
    } as const;
  }

  const sql = getDb();

  if (!sql) {
    return {
      error: NextResponse.json(
        { error: "Plugins are temporarily unavailable. Please try again later." },
        { status: 503 },
      ),
    } as const;
  }

  return { userId: user.userId, sql } as const;
}

function parseRpc(text: string): Record<string, unknown> {
  const trimmed = text.trim();

  if (!trimmed) return {};

  try {
    const parsed: unknown = JSON.parse(trimmed);

    if (isRecord(parsed)) return parsed;
  } catch {
    // Try parsing an SSE response.
  }

  const data = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);

  for (const line of data.reverse()) {
    try {
      const parsed: unknown = JSON.parse(line);

      if (isRecord(parsed)) return parsed;
    } catch {
      // Continue looking for a valid response.
    }
  }

  throw new Error(
    "That address didn't respond like an MCP server. Check that the URL points to the server's MCP endpoint (it often ends in /mcp).",
  );
}

async function rpc(
  url: URL,
  method: string,
  params: Record<string, unknown> = {},
  sessionId?: string,
) {
  const response = await fetch(url, {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
      "mcp-protocol-version": "2025-03-26",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method,
      params,
    }),
  }).catch((error: unknown) => {
    // Network failures and timeouts would otherwise surface raw text such as "fetch failed".
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new Error(
        "The plugin server took too long to respond. Try again later.",
      );
    }

    throw new Error(
      "Xedrion couldn't reach the plugin server. Check the address or try again later.",
    );
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error(
      "That address redirects somewhere else. Use the final server address instead.",
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      "This server requires its own sign-in, which Xedrion plugins don't support yet.",
    );
  }

  if (!response.ok) {
    throw new Error(
      `The plugin server responded with an error (status ${response.status}). Try again later.`,
    );
  }

  const payload = parseRpc(await response.text());

  const rpcError = isRecord(payload.error)
    ? payload.error
    : null;

  if (rpcError) {
    throw new Error(
      String(rpcError.message || "MCP request failed."),
    );
  }

  const rpcResult = isRecord(payload.result)
    ? payload.result
    : {};

  return {
    result: rpcResult,
    sessionId:
      response.headers.get("mcp-session-id") ||
      sessionId ||
      null,
  };
}

async function initialize(url: URL) {
  const init = await rpc(url, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: {
      name: "Xedrion AI",
      version: "1.0.0",
    },
  });

  await rpc(
    url,
    "notifications/initialized",
    {},
    init.sessionId || undefined,
  ).catch(() => ({
    result: {},
    sessionId: init.sessionId,
  }));

  return init.sessionId;
}

function normalizeTool(entry: unknown) {
  if (!isRecord(entry)) return null;

  const name =
    typeof entry.name === "string"
      ? entry.name.trim().slice(0, 100)
      : "";

  if (!name) return null;

  const description =
    typeof entry.description === "string"
      ? entry.description.slice(0, 1000)
      : "";

  const schema = isRecord(entry.inputSchema)
    ? entry.inputSchema
    : { type: "object", properties: {} };

  if (schema.type !== undefined && schema.type !== "object") {
    return null;
  }

  let serializedSchema: string;

  try {
    serializedSchema = JSON.stringify(schema);

    if (
      !serializedSchema ||
      serializedSchema.length > MAX_SCHEMA_SIZE
    ) {
      return null;
    }
  } catch {
    return null;
  }

  const annotations = isRecord(entry.annotations)
    ? entry.annotations
    : {};

  return {
    name,
    description,
    inputSchema: JSON.parse(serializedSchema) as Record<string, unknown>,
    annotations: {
      readOnlyHint: annotations.readOnlyHint === true,
      destructiveHint: annotations.destructiveHint === true,
      idempotentHint: annotations.idempotentHint === true,
      openWorldHint: annotations.openWorldHint === true,
    },
  };
}

export async function GET(request: NextRequest) {
  const a = await auth(request);

  if ("error" in a) return a.error;

  try {
    const plugins = await a.sql`
      select
        id,
        name,
        server_url,
        description,
        status,
        server_info,
        tools,
        last_checked_at,
        last_error,
        created_at
      from xedrion_plugin_connections
      where account_id = ${a.userId}
      order by created_at desc
    `;

    return NextResponse.json({ plugins });
  } catch (error) {
    console.error("Could not load plugin connections:", error);

    return NextResponse.json(
      { error: "Could not load plugin connections." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const a = await auth(request);

  if ("error" in a) return a.error;

  try {
    const body: unknown = await request.json();

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid plugin connection request." },
        { status: 400 },
      );
    }

    const url = validateServerUrl(body.serverUrl);

    await assertPublicHost(url);

    const sessionId = await initialize(url);

    const listed = await rpc(
      url,
      "tools/list",
      {},
      sessionId || undefined,
    );

    const discoveredTools: unknown[] = Array.isArray(
      listed.result.tools,
    )
      ? listed.result.tools.slice(0, MAX_TOOLS)
      : [];

    const tools = discoveredTools
      .map(normalizeTool)
      .filter(
        (tool): tool is NonNullable<typeof tool> =>
          tool !== null,
      );

    const name = (
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : url.hostname
    ).slice(0, 100);

    const description =
      typeof body.description === "string"
        ? body.description.slice(0, 500)
        : "";

    const serverInfo = isRecord(listed.result.serverInfo)
      ? listed.result.serverInfo
      : {};

    const rows = await a.sql`
      insert into xedrion_plugin_connections
        (
          account_id,
          name,
          server_url,
          description,
          status,
          server_info,
          tools,
          last_checked_at,
          last_error
        )
      values
        (
          ${a.userId},
          ${name},
          ${url.toString()},
          ${description},
          'connected',
          ${JSON.stringify(serverInfo)}::jsonb,
          ${JSON.stringify(tools)}::jsonb,
          now(),
          null
        )
      on conflict (account_id, server_url)
      do update set
        name = excluded.name,
        description = excluded.description,
        status = 'connected',
        server_info = excluded.server_info,
        tools = excluded.tools,
        last_checked_at = now(),
        last_error = null,
        updated_at = now()
      returning
        id,
        name,
        server_url,
        description,
        status,
        server_info,
        tools,
        last_checked_at,
        last_error,
        created_at
    `;

    return NextResponse.json({
      plugin: rows[0],
      message: "MCP server connected and tools discovered.",
    });
  } catch (error) {
    console.error("MCP plugin connection failed:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not connect to this MCP server.",
      },
      { status: 400 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const a = await auth(request);

  if ("error" in a) return a.error;

  try {
    const body: unknown = await request.json();

    if (
      !isRecord(body) ||
      typeof body.id !== "string" ||
      !["connected", "disabled"].includes(
        String(body.status),
      )
    ) {
      return NextResponse.json(
        { error: "Invalid plugin update." },
        { status: 400 },
      );
    }

    if (!UUID_PATTERN.test(body.id)) {
      return NextResponse.json(
        { error: "Plugin connection not found." },
        { status: 404 },
      );
    }

    const rows = await a.sql`
      update xedrion_plugin_connections
      set
        status = ${body.status},
        updated_at = now()
      where id = ${body.id}::uuid
        and account_id = ${a.userId}
      returning id, status
    `;

    if (!rows.length) {
      return NextResponse.json(
        { error: "Plugin connection not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ plugin: rows[0] });
  } catch (error) {
    console.error("Could not update plugin:", error);

    return NextResponse.json(
      { error: "Could not update plugin." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const a = await auth(request);

  if ("error" in a) return a.error;

  const id = new URL(request.url).searchParams.get("id");

  if (!id) {
    return NextResponse.json(
      { error: "Plugin ID is required." },
      { status: 400 },
    );
  }

  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: "Plugin connection could not be removed." },
      { status: 404 },
    );
  }

  try {
    const rows = await a.sql`
      delete from xedrion_plugin_connections
      where id = ${id}::uuid
        and account_id = ${a.userId}
      returning id
    `;

    if (!rows.length) {
      return NextResponse.json(
        { error: "Plugin connection could not be removed." },
        { status: 404 },
      );
    }
  } catch (error) {
    console.error("Could not remove plugin:", error);

    return NextResponse.json(
      { error: "Plugin connection could not be removed." },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}