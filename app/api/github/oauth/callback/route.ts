import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { encryptGithubToken, githubOAuthConfig, verifyOAuthState } from "@/lib/github-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const savedState = request.cookies.get("xedrion_github_oauth_state")?.value || "";
  const responseUrl = new URL("/?github=error", request.url);
  const response = (target: URL) => {
    const result = NextResponse.redirect(target);
    result.cookies.delete("xedrion_github_oauth_state");
    return result;
  };
  if (url.searchParams.has("error")) return response(new URL("/?github=cancelled", request.url));
  if (!code || !state) return response(responseUrl);
  const user = await verifyUser(request);
  if (!user || !verifyOAuthState(savedState, state, user.userId)) return response(responseUrl);
  try {
    const config = githubOAuthConfig();
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, code, redirect_uri: config.callbackUrl }),
      signal: AbortSignal.timeout(15000),
    });
    const tokenData = await tokenResponse.json() as { access_token?: string; token_type?: string; scope?: string; error?: string };
    if (!tokenResponse.ok || !tokenData.access_token || tokenData.token_type?.toLowerCase() !== "bearer") throw new Error("GitHub authorization could not be completed.");
    const profileResponse = await fetch("https://api.github.com/user", {
      headers: { Authorization: "Bearer " + tokenData.access_token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!profileResponse.ok) throw new Error("Could not read the authorized GitHub account.");
    const profile = await profileResponse.json() as { login?: string; id?: number };
    if (!profile.login || !profile.id) throw new Error("GitHub returned an invalid account profile.");
    const sql = getDb();
    if (!sql) throw new Error("GitHub connection storage is not configured.");
    await sql`
      insert into xedrion_github_connections (account_id, github_user_id, github_login, token_encrypted, scopes, updated_at)
      values (${user.userId}, ${String(profile.id)}, ${profile.login}, ${encryptGithubToken(tokenData.access_token)}, ${tokenData.scope || ""}, now())
      on conflict (account_id) do update set github_user_id = excluded.github_user_id,
        github_login = excluded.github_login, token_encrypted = excluded.token_encrypted,
        scopes = excluded.scopes, updated_at = now()
    `;
    return response(new URL("/?github=connected", request.url));
  } catch {
    return response(responseUrl);
  }
}
