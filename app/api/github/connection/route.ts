import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view GitHub connection." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "GitHub connection storage is not configured." }, { status: 503 });
  const rows = await sql`select github_login, scopes, updated_at from xedrion_github_connections where account_id = ${user.userId} limit 1`;
  return NextResponse.json({ connected: Boolean(rows[0]), connection: rows[0] || null });
}
export async function DELETE(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to disconnect GitHub." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "GitHub connection storage is not configured." }, { status: 503 });
  await sql`delete from xedrion_github_connections where account_id = ${user.userId}`;
  return NextResponse.json({ disconnected: true });
}
