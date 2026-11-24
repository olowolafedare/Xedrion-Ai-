import { NextRequest, NextResponse } from "next/server";
import {
  centralAuthApplicationGoogleErrorExchange,
  centralAuthApplicationGoogleExchange,
  CentralAuthError,
} from "@/lib/auth/central-auth";
import { createSession } from "@/lib/auth/session-store";
import { encryptToken } from "@/lib/auth/token-crypto";
import { isVerifiedUnknownGoogleAccount } from "@/lib/auth/google-login-handoff.mjs";
import {
  clearGoogleLoginCookieOptions,
  GOOGLE_LOGIN_COOKIE,
  GOOGLE_LOGIN_NOTICE_COOKIE,
  matchesGoogleLoginState,
  openGoogleLoginTransaction,
} from "@/lib/auth/google-login-cookie";
import { getXedrionOrigin } from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const APPLICATION_SESSION_MS = 24 * 60 * 60 * 1000;
function redirectTo(path: string, clearPending = false, accountNotFound = false) {
  const response = NextResponse.redirect(new URL(path, getXedrionOrigin()));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (clearPending) {
    response.cookies.set(GOOGLE_LOGIN_COOKIE, "", clearGoogleLoginCookieOptions());
  }
  if (accountNotFound) {
    response.cookies.set(
      GOOGLE_LOGIN_NOTICE_COOKIE,
      encryptToken(JSON.stringify({ notice: "google_account_not_found", expiresAt: Date.now() + 60_000 })),
      { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 },
    );
  }
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  const handoffError = request.nextUrl.searchParams.get("error");
  const errorToken = request.nextUrl.searchParams.get("error_token")?.trim() ?? "";
  const state = request.nextUrl.searchParams.get("state");
  const pending = openGoogleLoginTransaction(
    request.cookies.get(GOOGLE_LOGIN_COOKIE)?.value,
  );
  if (!pending || !matchesGoogleLoginState(pending.state, state)) {
    return redirectTo("/?auth_error=oauth_failed", true);
  }

  if (handoffError) {
    if (handoffError.length > 160 || !errorToken || errorToken.length > 4096) {
      return redirectTo("/?auth_error=oauth_failed", true);
    }
    try {
      const verified = await centralAuthApplicationGoogleErrorExchange(errorToken);
      if (!isVerifiedUnknownGoogleAccount(
        verified,
        matchesGoogleLoginState(pending.state, verified.state),
      )) {
        return redirectTo("/?auth_error=oauth_failed", true);
      }
      return redirectTo("/", true, true);
    } catch (error) {
      if (error instanceof CentralAuthError) {
        console.warn("Xedrion Google login error handoff rejected by Central Auth.", {
          status: error.status,
        });
      } else {
        console.error("Xedrion Google login error handoff verification failed.", {
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      }
      return redirectTo("/?auth_error=oauth_failed", true);
    }
  }

  if (!code) return redirectTo("/?auth_error=oauth_failed", true);

  try {
    const exchanged = await centralAuthApplicationGoogleExchange(code);
    const accountId = exchanged.identity?.id?.trim();
    if (!accountId || accountId.length > 200) {
      throw new Error("Central Auth returned no canonical account ID.");
    }
    await createSession({
      accountId,
      authMode: "local_application_google",
      expiresAt: new Date(Date.now() + APPLICATION_SESSION_MS),
      userAgent: request.headers.get("user-agent"),
    });
    return redirectTo("/", true);
  } catch (error) {
    if (error instanceof CentralAuthError) {
      console.warn("Xedrion Google login callback rejected by Central Auth.", {
        status: error.status,
      });
    } else {
      console.error("Xedrion Google login callback failed.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return redirectTo("/?auth_error=oauth_failed", true);
  }
}
