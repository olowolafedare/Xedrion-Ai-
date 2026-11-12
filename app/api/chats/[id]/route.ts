import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view this chat." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });
  try {
    const owned = await sql`select 1 from xedrion_chats where id = ${id}::uuid and account_id = ${user.userId}`;
    if (!owned.length) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    const messages = await sql`
      select role, content, sources, image_url from xedrion_chat_messages
      where chat_id = ${id}::uuid and account_id = ${user.userId}
      order by created_at asc, id asc`;
    return NextResponse.json({ messages });
  } catch (error) {
    console.error("Could not load chat:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not load this conversation." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to delete chats." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });
  try {
    // Messages are removed by ON DELETE CASCADE.
    const rows = await sql`delete from xedrion_chats where id = ${id}::uuid and account_id = ${user.userId} returning id`;
    if (!rows.length) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not delete chat:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Chat was not deleted. Please try again." }, { status: 500 });
  }
}
