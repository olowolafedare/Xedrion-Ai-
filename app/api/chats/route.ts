import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view your chat history." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });
  try {
    const chats = await sql`
      select id, title, updated_at from xedrion_chats
      where account_id = ${user.userId}
      order by updated_at desc limit 50`;
    return NextResponse.json({ chats });
  } catch (error) {
    console.error("Could not list chats:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not load chat history." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to save chats." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });
  try {
    const parsed = await readLimitedJson(request, 4 * 1024);
    const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as { title?: unknown }
      : {};
    const title = (typeof body.title === "string" ? body.title.trim() : "").slice(0, 80) || "New chat";
    const rows = await sql`
      insert into xedrion_chats (account_id, title) values (${user.userId}, ${title})
      returning id, title, updated_at`;
    return NextResponse.json({ chat: rows[0] });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Could not create chat:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not create this chat." }, { status: 500 });
  }
}
