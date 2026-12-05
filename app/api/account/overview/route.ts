import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view your dashboard." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Dashboard storage is not configured." }, { status: 503 });
  try {
    const [chats, messages, plugins] = await Promise.all([
      sql`select count(*)::int as total from xedrion_chats where account_id = ${user.userId}`,
      sql`select count(*)::int as total from xedrion_chat_messages where account_id = ${user.userId}`,
      sql`select count(*)::int as total from xedrion_plugin_connections where account_id = ${user.userId} and status = 'connected'`,
    ]);
    return NextResponse.json({
      stats: {
        chats: Number((chats[0] as { total: number }).total),
        messages: Number((messages[0] as { total: number }).total),
        connectedPlugins: Number((plugins[0] as { total: number }).total),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load Xedrion dashboard.", { errorName: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Could not load your dashboard." }, { status: 500 });
  }
}
