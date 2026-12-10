import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { executeMcpTool } from "@/lib/mcp-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await verifyUser(request);

  if (!user) {
    return NextResponse.json(
      { error: "Sign in to run plugin tools." },
      { status: 401 },
    );
  }

  const sql = getDb();

  if (!sql) {
    return NextResponse.json(
      { error: "Plugins are temporarily unavailable. Please try again later." },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();

    if (
      typeof body.pluginId !== "string" ||
      typeof body.toolName !== "string"
    ) {
      throw new Error("Choose a plugin and tool.");
    }

    if (!UUID_PATTERN.test(body.pluginId)) {
      throw new Error("This plugin is not connected.");
    }

    const found = await sql`
      select server_url, status, tools
      from xedrion_plugin_connections
      where id = ${body.pluginId}::uuid
        and account_id = ${user.userId}
      limit 1
    `;

    const plugin = found[0] as {
      server_url: string;
      status: string;
      tools: unknown;
    } | undefined;

    if (!plugin || plugin.status !== "connected") {
      throw new Error("This plugin is not connected.");
    }

    const availableTools: unknown[] = Array.isArray(plugin.tools)
      ? plugin.tools
      : [];

    const tool = availableTools.find(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as Record<string, unknown>).name === body.toolName,
    );

    if (!tool) {
      throw new Error("This tool is not registered for this plugin.");
    }

    const args =
      body.arguments &&
      typeof body.arguments === "object" &&
      !Array.isArray(body.arguments)
        ? body.arguments as Record<string, unknown>
        : {};

    const result = await executeMcpTool(
      plugin.server_url,
      body.toolName,
      args,
    );

    return NextResponse.json({ result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Plugin tool execution failed.",
      },
      { status: 400 },
    );
  }
}