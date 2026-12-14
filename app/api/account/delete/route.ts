import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { removeAdomPlugin } from "@/lib/adom-plugin";
import { removeCareersPlugin } from "@/lib/careers-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const sql = getDb();
    if (!sql) return NextResponse.json({ error: "Account deletion is not configured." }, { status: 503 });

    const user = await verifyUser(request);
    if (!user) return NextResponse.json({ error: "Please sign in again to delete your data." }, { status: 401 });

    await sql`delete from xedrion_plugin_connections where account_id = ${user.userId}`;
    await sql`delete from xedrion_chats where account_id = ${user.userId}`;
    // Marketplace plugins the account added. A missing table (migration not applied) must not block deletion.
    for (const remove of [removeCareersPlugin, removeAdomPlugin]) {
      await remove(user.userId).catch((error) => console.error("Plugin state was not deleted:", error instanceof Error ? error.message : error));
    }

    return NextResponse.json({ ok: true, scope: "xedrion-data" });
  } catch (error) {
    console.error("Account data deletion failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not delete your data. Please try again." }, { status: 500 });
  }
}
