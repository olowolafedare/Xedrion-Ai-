import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { githubCallbackUrl, githubOAuthConfigured } from "@/lib/github-oauth";
import { createHmac, randomBytes } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.redirect(new URL("/?pluginError=signin", request.url));
  if (!githubOAuthConfigured()) return NextResponse.redirect(new URL("/?pluginError=github_config", request.url));
  const clientId = process.env.GITHUB_CLIENT_ID!;
  const nonce = randomBytes(32).toString("hex");\n  const state = nonce + "." + createHmac("sha256", process.env.GITHUB_CLIENT_SECRET!).update(user.userId + ":" + nonce).digest("hex");
  const redirect = new URL("https://github.com/login/oauth/authorize");
  redirect.searchParams.set("client_id", clientId);
  redirect.searchParams.set("redirect_uri", githubCallbackUrl(request.nextUrl.origin));
  redirect.searchParams.set("scope", "read:user repo");
  redirect.searchParams.set("state", state);
  const response = NextResponse.redirect(redirect);
  response.cookies.set("xedrion_github_oauth_state", nonce, {
    httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: 600,
  });
  return response;
}
