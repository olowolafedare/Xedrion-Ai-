import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { encryptGithubToken, githubCallbackUrl, githubOAuthConfigured } from "@/lib/github-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const destination = new URL("/", request.url);
  destination.searchParams.set("plugin", "github");
  const state = request.nextUrl.searchParams.get("state") || "";
  const savedState = request.cookies.get("xedrion_github_oauth_state")?.value || "";
  const clearCookie = (response: NextResponse) => { response.cookies.set("xedrion_github_oauth_state", "", { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 0 }); return response; };
  const user = await verifyUser(request);
  if (!user) {
    destination.searchParams.set("pluginError", "signin");
    return clearCookie(NextResponse.redirect(destination));
  }
  const [nonce, signature] = state.split(".");
  const expected = createHmac("sha256", process.env.GITHUB_CLIENT_SECRET || "missing").update(user.userId + ":" + (nonce || "")).digest("hex");
  const validSignature = Boolean(signature && signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected)));
  if (!nonce || !savedState || nonce !== savedState || !validSignature) {
    destination.searchParams.set("pluginError", "github_state");
    return clearCookie(NextResponse.redirect(destination));
  }
  if (!githubOAuthConfigured()) {
    destination.searchParams.set("pluginError", "github_config");
    return clearCookie(NextResponse.redirect(destination));
  }
  const code = request.nextUrl.searchParams.get("code");
  if (!code || request.nextUrl.searchParams.has("error")) {
    destination.searchParams.set("pluginError", "github_denied");
    return clearCookie(NextResponse.redirect(destination));
  }
  try {
    const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code, redirect_uri: githubCallbackUrl(request.nextUrl.origin) }),
      cache: "no-store",
    });
    const tokenPayload = await tokenResponse.json() as { access_token?: string; error?: string };
    if (!tokenResponse.ok || !tokenPayload.access_token) throw new Error(tokenPayload.error || "GitHub authorization failed.");
    const profileResponse = await fetch("https://api.github.com/user", { headers: { Authorization: "Bearer " + tokenPayload.access_token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "Xedrion-AI" }, cache: "no-store" });
    if (!profileResponse.ok) throw new Error("Could not read your GitHub profile.");
    const profile = await profileResponse.json() as { login?: string; avatar_url?: string; id?: number };
    if (!profile.login) throw new Error("GitHub did not return an account name.");
    const sql = getDb();
    if (!sql) throw new Error("Plugin database is not configured.");
    const encrypted = encryptGithubToken(tokenPayload.access_token);
    await sql`
      insert into xedrion_github_connections (account_id, github_login, github_user_id, avatar_url, access_token_encrypted, scopes, connected_at, updated_at)
      values (${user.userId}, ${profile.login}, ${String(profile.id || "")}, ${profile.avatar_url || null}, ${encrypted}, 'read:user repo', now(), now())
      on conflict (account_id) do update set github_login = excluded.github_login, github_user_id = excluded.github_user_id,
      avatar_url = excluded.avatar_url, access_token_encrypted = excluded.access_token_encrypted, scopes = excluded.scopes, connected_at = now(), updated_at = now()
    `;
    destination.searchParams.set("githubConnected", "1");
  } catch {
    destination.searchParams.set("pluginError", "github_connect");
  }
  return clearCookie(NextResponse.redirect(destination));
}
