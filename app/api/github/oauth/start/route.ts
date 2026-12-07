import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { githubOAuthConfig, signOAuthState } from "@/lib/github-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to Xedrion before connecting GitHub." }, { status: 401 });
  try {
    const config = githubOAuthConfig();
    const state = randomBytes(32).toString("base64url");
    const expires = Math.floor(Date.now() / 1000) + 600;
    const signed = signOAuthState(state, user.userId, expires);
    const target = new URL("https://github.com/login/oauth/authorize");
    target.searchParams.set("client_id", config.clientId);
    target.searchParams.set("redirect_uri", config.callbackUrl);
    target.searchParams.set("scope", "read:user user:email repo");
    target.searchParams.set("state", state);
    const response = NextResponse.redirect(target);
    response.cookies.set("xedrion_github_oauth_state", signed, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
      path: "/api/github/oauth", maxAge: 600,
    });
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "GitHub OAuth is not configured." }, { status: 503 });
  }
}
