import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatCursor = { updatedAt: string; id: string };

function decodeCursor(value: string | null): ChatCursor | null {
  if (!value || value.length > 512) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Partial<ChatCursor>;
    if (typeof parsed.updatedAt !== "string" || !Number.isFinite(Date.parse(parsed.updatedAt))) return null;
    if (typeof parsed.id !== "string" || !UUID_PATTERN.test(parsed.id)) return null;
    return { updatedAt: new Date(parsed.updatedAt).toISOString(), id: parsed.id };
  } catch {
    return null;
  }
}

function encodeCursor(cursor: ChatCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view your chat history." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });

  const params = request.nextUrl.searchParams;
  const rawLimit = Number(params.get("limit") || 20);
  const limit = Number.isInteger(rawLimit) ? Math.min(50, Math.max(1, rawLimit)) : 20;
  const cursorValue = params.get("cursor");
  const cursor = decodeCursor(cursorValue);
  if (cursorValue && !cursor) return NextResponse.json({ error: "Invalid pagination cursor." }, { status: 400 });

  try {
    const rows = cursor
      ? await sql`
          select id, title, updated_at from xedrion_chats
          where account_id = ${user.userId}
            and (updated_at, id) < (${cursor.updatedAt}::timestamptz, ${cursor.id}::uuid)
          order by updated_at desc, id desc
          limit ${limit + 1}
        `
      : await sql`
          select id, title, updated_at from xedrion_chats
          where account_id = ${user.userId}
          order by updated_at desc, id desc
          limit ${limit + 1}
        `;
    const hasMore = rows.length > limit;
    const chats = rows.slice(0, limit);
    const last = chats[chats.length - 1] as { id: string; updated_at: Date | string } | undefined;
    const nextCursor = hasMore && last
      ? encodeCursor({ id: last.id, updatedAt: new Date(last.updated_at).toISOString() })
      : null;
    return NextResponse.json({ chats, page: { limit, hasMore, nextCursor } }, {
      headers: { "Cache-Control": "no-store" },
    });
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

  let body: unknown;
  try {
    body = await readLimitedJson(request, 8 * 1024);
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A valid chat object is required." }, { status: 400 });
  }

  const titleValue = (body as Record<string, unknown>).title;
  const title = (typeof titleValue === "string" ? titleValue.trim() : "").slice(0, 80) || "New chat";

  try {
    const rows = await sql`
      insert into xedrion_chats (account_id, title) values (${user.userId}, ${title})
      returning id, title, updated_at`;
    return NextResponse.json({ chat: rows[0] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not create chat:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not create this chat." }, { status: 500 });
  }
}
