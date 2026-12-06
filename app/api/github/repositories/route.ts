import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { decryptGithubToken } from "@/lib/github-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to access GitHub repositories." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "GitHub connection storage is not configured." }, { status: 503 });
  const rows = await sql`select token_encrypted from xedrion_github_connections where account_id = ${user.userId} limit 1`;
  if (!rows[0]?.token_encrypted) return NextResponse.json({ error: "Connect your GitHub account first." }, { status: 404 });
  try {
    const token = decryptGithubToken(String(rows[0].token_encrypted));
    const api = new URL("https://api.github.com/user/repos");
    api.searchParams.set("sort", "updated");
    api.searchParams.set("per_page", "100");
    api.searchParams.set("affiliation", "owner,collaborator,organization_member");
    const result = await fetch(api, {
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!result.ok) return NextResponse.json({ error: result.status === 401 ? "GitHub authorization expired. Disconnect and reconnect." : "GitHub could not return your repositories." }, { status: result.status === 401 ? 401 : 502 });
    const repositories = await result.json();
    return NextResponse.json({ repositories: Array.isArray(repositories) ? repositories.map((repo: Record<string, unknown>) => ({
      id: repo.id, name: repo.name, full_name: repo.full_name, description: repo.description,
      html_url: repo.html_url, private: repo.private, default_branch: repo.default_branch,
      updated_at: repo.updated_at, open_issues_count: repo.open_issues_count,
      issues_url: typeof repo.html_url === "string" ? repo.html_url + "/issues" : null,
      pulls_url: typeof repo.html_url === "string" ? repo.html_url + "/pulls" : null,
    })) : [] });
  } catch {
    return NextResponse.json({ error: "Could not securely read the GitHub connection." }, { status: 500 });
  }
}
