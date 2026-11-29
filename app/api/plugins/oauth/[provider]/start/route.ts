import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import {
  callbackUrl, createOAuthState, isOAuthProvider, oauthCookieName, oauthCookieOptions,
  pkceChallenge, providerClientId, providerConfigured, sealOAuthState
} from "@/lib/plugins/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.redirect(new URL("/?plugin_oauth=signin_required", request.nextUrl.origin));
  const { provider: rawProvider } = await context.params;
  if (!isOAuthProvider(rawProvider)) return NextResponse.json({ error: "This integration is not supported yet." }, { status: 404 });
  if (!providerConfigured(rawProvider)) return NextResponse.redirect(new URL("/?plugin_oauth=provider_not_configured", request.nextUrl.origin));
  const state = createOAuthState(rawProvider, user.userId);
  const redirectUri = callbackUrl(request.nextUrl.origin, rawProvider);
  const authorize = rawProvider === "github"
    ? new URL("https://github.com/login/oauth/authorize")
    : new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.searchParams.set("client_id", providerClientId(rawProvider));
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("state", state.state);
  authorize.searchParams.set("code_challenge", pkceChallenge(state.verifier));
  authorize.searchParams.set("code_challenge_method", "S256");
  if (rawProvider === "github") {
    authorize.searchParams.set("scope", "read:user user:email");
    authorize.searchParams.set("allow_signup", "false");
  } else {
    authorize.searchParams.set("scope", "openid email profile https://www.googleapis.com/auth/drive.file");
    authorize.searchParams.set("access_type", "offline");
    authorize.searchParams.set("include_granted_scopes", "true");
    authorize.searchParams.set("prompt", "consent");
  }
  const response = NextResponse.redirect(authorize);
  response.cookies.set(oauthCookieName(rawProvider), sealOAuthState(state), oauthCookieOptions(rawProvider));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
