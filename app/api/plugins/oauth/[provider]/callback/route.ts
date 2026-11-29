import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getDb } from "@/lib/db";
import { encryptToken } from "@/lib/auth/token-crypto";
import { readLimitedResponseText } from "@/lib/limited-response.mjs";
import {
  callbackUrl, clearOAuthCookieOptions, isOAuthProvider, oauthCookieName, openOAuthState,
  providerClientId, providerClientSecret
} from "@/lib/plugins/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type TokenReply = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string };
const MAX_OAUTH_RESPONSE_BYTES = 64 * 1024;

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await readLimitedResponseText(response, MAX_OAUTH_RESPONSE_BYTES);
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}
function finish(request: NextRequest, provider: string, result: string) {
  const response = NextResponse.redirect(new URL(`/?plugin_oauth=${encodeURIComponent(result)}&provider=${encodeURIComponent(provider)}`, request.nextUrl.origin));
  if (isOAuthProvider(provider)) response.cookies.set(oauthCookieName(provider), "", clearOAuthCookieOptions(provider));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Unsupported provider." }, { status: 404 });
  const user = await verifyUser(request);
  if (!user) return finish(request, provider, "signin_required");
  const code = request.nextUrl.searchParams.get("code") || "";
  const state = openOAuthState(request.cookies.get(oauthCookieName(provider))?.value, provider, user.userId, request.nextUrl.searchParams.get("state") || "");
  if (!code || !state || request.nextUrl.searchParams.has("error")) return finish(request, provider, "authorization_failed");
  const redirectUri = callbackUrl(request.nextUrl.origin, provider);
  try {
    const tokenResponse = await fetch(provider === "github" ? "https://github.com/login/oauth/access_token" : "https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(12_000),
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        client_id: providerClientId(provider), client_secret: providerClientSecret(provider), code,
        redirect_uri: redirectUri, code_verifier: state.verifier, grant_type: "authorization_code"
      })
    });
    const token = await readJson(tokenResponse) as TokenReply;
    if (!tokenResponse.ok || !token.access_token || token.error) return finish(request, provider, "token_exchange_failed");
    let profile: Record<string, unknown> = {};
    if (provider === "github") {
      const profileResponse = await fetch("https://api.github.com/user", { headers: { authorization: `Bearer ${token.access_token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" }, signal: AbortSignal.timeout(10_000) });
      if (!profileResponse.ok) return finish(request, provider, "profile_lookup_failed");
      profile = await readJson(profileResponse);
      if (!profile.id) return finish(request, provider, "profile_lookup_failed");
    } else {
      const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10_000) });
      if (!profileResponse.ok) return finish(request, provider, "profile_lookup_failed");
      profile = await readJson(profileResponse);
      if (!profile.sub) return finish(request, provider, "profile_lookup_failed");
    }
    const sql = getDb();
    if (!sql) return finish(request, provider, "service_unavailable");
    const providerUserId = String(provider === "github" ? profile.id : profile.sub);
    const email = typeof profile.email === "string" ? profile.email.slice(0, 320) : null;
    const displayName = String(profile.name || profile.login || profile.email || provider).slice(0, 200);
    const expiresAt = typeof token.expires_in === "number" && token.expires_in > 0 ? new Date(Date.now() + token.expires_in * 1000) : null;
    await sql`
      insert into xedrion_plugin_oauth_connections
        (account_id, provider, provider_user_id, email, display_name, access_token_encrypted, refresh_token_encrypted, token_expires_at, scopes)
      values
        (${user.userId}, ${provider}, ${providerUserId}, ${email}, ${displayName},
         ${encryptToken(token.access_token)}, ${token.refresh_token ? encryptToken(token.refresh_token) : null},
         ${expiresAt}, ${(token.scope || "").split(/[ ,]+/).filter(Boolean)})
      on conflict (account_id, provider) do update set
        provider_user_id = excluded.provider_user_id, email = excluded.email, display_name = excluded.display_name,
        access_token_encrypted = excluded.access_token_encrypted,
        refresh_token_encrypted = coalesce(excluded.refresh_token_encrypted, xedrion_plugin_oauth_connections.refresh_token_encrypted),
        token_expires_at = excluded.token_expires_at, scopes = excluded.scopes, updated_at = now()
    `;
    return finish(request, provider, "connected");
  } catch (error) {
    console.error("Plugin OAuth callback failed.", { provider, errorName: error instanceof Error ? error.name : "UnknownError" });
    return finish(request, provider, "connection_failed");
  }
}
