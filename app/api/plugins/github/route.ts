import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { decryptGithubToken, githubOAuthConfigured } from "@/lib/github-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function connection(userId: string) {
  const sql = getDb();
  // if (!sql) throw new Error("Plugin database is not configured.");
  if (!sql) throw new Error("GitHub is temporarily unavailable. Please try again later.");
  const rows = await sql`select github_login, github_user_id, avatar_url, access_token_encrypted, connected_at from xedrion_github_connections where account_id = ${userId} limit 1`;
  return rows[0] as { github_login: string; github_user_id: string; avatar_url: string | null; access_token_encrypted: string; connected_at: string } | undefined;
}
async function githubGet(token: string, path: string) {
  const response = await fetch("https://api.github.com" + path, {
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Xedrion-AI" },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(response.status === 401 ? "GitHub authorization expired. Reconnect your account." : "GitHub request failed (" + response.status + ").");
  return data;
}
export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use GitHub." }, { status: 401 });
  // if (!githubOAuthConfigured()) return NextResponse.json({ configured: false, connected: false, error: "GitHub integration is not configured yet." });
  if (!githubOAuthConfigured()) return NextResponse.json({ configured: false, connected: false, error: "GitHub is temporarily unavailable." });
  try {
    const row = await connection(user.userId);
    if (!row) return NextResponse.json({ configured: true, connected: false });
    const token = decryptGithubToken(row.access_token_encrypted);
    const url = new URL(request.url);
    const repo = url.searchParams.get("repo");
    const path = url.searchParams.get("path");
    if (repo) {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return NextResponse.json({ error: "Invalid repository name." }, { status: 400 });
      const safePath = (path || "").split("/").filter(Boolean).map(encodeURIComponent).join("/");
      const data = await githubGet(token, "/repos/" + repo + "/contents" + (safePath ? "/" + safePath : ""));
      return NextResponse.json({ configured: true, connected: true, repository: repo, contents: data });
    }
    const repos = await githubGet(token, "/user/repos?sort=updated&per_page=50&visibility=all");
    return NextResponse.json({ configured: true, connected: true, account: { login: row.github_login, avatarUrl: row.avatar_url, connectedAt: row.connected_at }, repositories: Array.isArray(repos) ? repos.map((r: Record<string, unknown>) => ({ id: r.id, name: r.name, full_name: r.full_name, description: r.description, private: r.private, html_url: r.html_url, language: r.language, default_branch: r.default_branch, updated_at: r.updated_at })) : [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load GitHub data." }, { status: 400 });
  }
}
export async function DELETE(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to manage GitHub." }, { status: 401 });
  const sql = getDb();
  // if (!sql) return NextResponse.json({ error: "Plugin database is not configured." }, { status: 503 });
  if (!sql) return NextResponse.json({ error: "GitHub is temporarily unavailable. Please try again later." }, { status: 503 });
  try {
    await sql`delete from xedrion_github_connections where account_id = ${user.userId}`;
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: "Could not disconnect GitHub." }, { status: 500 }); }
}
