import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Permanently deletes everything Xedrion AI stores for the signed-in account:
// chats, messages (removed by ON DELETE CASCADE) and plugin connections.
// The shared Xedruo identity itself is owned by the central platform and is not
// removed here; see the notes in the migration documentation.
export async function POST(request: NextRequest) {
  try {
    const sql = getDb();
    if (!sql) return NextResponse.json({ error: "Account deletion is not configured." }, { status: 503 });

    const user = await verifyUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in again to delete your data." }, { status: 401 });

    await sql`delete from xedrion_plugin_connections where account_id = ${user.userId}`;
    await sql`delete from xedrion_chats where account_id = ${user.userId}`;

    return NextResponse.json({ ok: true, scope: "xedrion-data" });
  } catch (error) {
    console.error("Account data deletion failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not delete your data. Please try again." }, { status: 500 });
  }
}
