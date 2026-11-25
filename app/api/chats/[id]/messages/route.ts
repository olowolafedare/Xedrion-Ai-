import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser, UUID_PATTERN } from "@/lib/auth-server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONTENT = 60_000;
const MAX_IMAGE = 8_000_000;
const MAX_REQUEST_BODY = 9 * 1024 * 1024;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to save messages." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Chat history is not configured." }, { status: 503 });

  try {
    const parsed = await readLimitedJson(request, MAX_REQUEST_BODY);
    const body = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
    const role = body?.role;
    const content = typeof body?.content === "string" ? body.content : "";
    const imageUrl = typeof body?.imageUrl === "string" && body.imageUrl ? body.imageUrl : null;
    const sources = Array.isArray(body?.sources) ? body.sources.slice(0, 20) : [];
    if ((role !== "user" && role !== "assistant") || !content || content.length > MAX_CONTENT) {
      return NextResponse.json({ error: "Invalid message." }, { status: 400 });
    }
    if (imageUrl && imageUrl.length > MAX_IMAGE) {
      return NextResponse.json({ error: "Image is too large to save." }, { status: 413 });
    }

    // The WHERE EXISTS guard makes the insert a no-op unless the chat belongs to this account.
    const inserted = await sql`
      insert into xedrion_chat_messages (chat_id, account_id, role, content, sources, image_url)
      select ${id}::uuid, ${user.userId}, ${role as string}, ${content}, ${JSON.stringify(sources)}::jsonb, ${imageUrl}
      where exists (select 1 from xedrion_chats where id = ${id}::uuid and account_id = ${user.userId})
      returning id`;
    if (!inserted.length) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    await sql`update xedrion_chats set updated_at = now() where id = ${id}::uuid and account_id = ${user.userId}`;
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Could not save message:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Could not save this message." }, { status: 500 });
  }
}
