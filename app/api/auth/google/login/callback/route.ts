import { NextRequest, NextResponse } from "next/server";
import { centralAuthGoogleLoginExchange, centralAuthMe, CentralAuthError } from "@/lib/auth/central-auth";
import { createSession } from "@/lib/auth/session-store";
import { migrateLegacyAccountData } from "@/lib/auth/legacy-account-migration";
import {
  clearGoogleLoginCookieOptions,
  GOOGLE_LOGIN_COOKIE,
  matchesGoogleLoginState,
  openGoogleLoginTransaction,
} from "@/lib/auth/google-login-cookie";
import { getXedrionOrigin } from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(path: string, clearPending = false) {
  const response = NextResponse.redirect(new URL(path, getXedrionOrigin()));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (clearPending) response.cookies.set(GOOGLE_LOGIN_COOKIE, "", clearGoogleLoginCookieOptions());
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  const state = request.nextUrl.searchParams.get("state");
  const pending = openGoogleLoginTransaction(request.cookies.get(GOOGLE_LOGIN_COOKIE)?.value);

  if (!pending || !matchesGoogleLoginState(pending.state, state) || !code || code.length > 4096) {
    return redirectTo("/?auth_error=oauth_failed", true);
  }

  try {
    const callbackUrl = new URL("/auth/finish", getXedrionOrigin()).toString();
    const exchanged = await centralAuthGoogleLoginExchange({
      code,
      codeVerifier: pending.codeVerifier,
      callbackUrl,
    });
    const tokens = exchanged.session;
    const expiresAt = new Date(tokens.refreshExpiresAt);
    const accessTokenExpiresAt = new Date(Date.now() + tokens.expiresIn * 1000);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new Error("Central Auth returned an invalid refresh-session expiry.");
    }

    // Validate the company-scoped central session before persisting a local session.
    const validated = await centralAuthMe(tokens.accessToken);
    const accountId = validated.user.id;
    if (!accountId || accountId.length > 200) throw new Error("Central Auth returned no canonical account ID.");

    // Preserve chat history and plugin ownership for an existing Xedruo identity.
    if (validated.user.xedruo_id) {
      await migrateLegacyAccountData(validated.user.xedruo_id, accountId);
    }

    await createSession({
      accountId,
      authMode: "central_auth",
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt,
      expiresAt,
      userAgent: request.headers.get("user-agent"),
    });
    return redirectTo("/", true);
  } catch (error) {
    if (error instanceof CentralAuthError) {
      console.warn("Xedrion Google login callback rejected by Central Auth.", { status: error.status });
    } else {
      console.error("Xedrion Google login callback failed.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return redirectTo("/?auth_error=oauth_failed", true);
  }
}
