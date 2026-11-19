import { NextRequest, NextResponse } from "next/server";
import {
  centralAuthApplicationGoogleExchange,
  CentralAuthError,
} from "@/lib/auth/central-auth";
import { createSession } from "@/lib/auth/session-store";
import {
  clearGoogleLoginCookieOptions,
  GOOGLE_LOGIN_COOKIE,
  matchesGoogleLoginState,
  openGoogleLoginTransaction,
} from "@/lib/auth/google-login-cookie";
import { getXedrionOrigin } from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const APPLICATION_SESSION_MS = 24 * 60 * 60 * 1000;

function redirectTo(path: string, clearPending = false) {
  const response = NextResponse.redirect(new URL(path, getXedrionOrigin()));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (clearPending) {
    response.cookies.set(GOOGLE_LOGIN_COOKIE, "", clearGoogleLoginCookieOptions());
  }
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  const state = request.nextUrl.searchParams.get("state");
  const pending = openGoogleLoginTransaction(
    request.cookies.get(GOOGLE_LOGIN_COOKIE)?.value,
  );
  if (!pending || !code || !matchesGoogleLoginState(pending.state, state)) {
    return redirectTo("/?auth_error=oauth_failed", true);
  }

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
