import { NextRequest, NextResponse } from "next/server";
import {
  centralAuthGoogleExchange,
  centralAuthMe,
  CentralAuthError,
} from "@/lib/auth/central-auth";
import { createSession } from "@/lib/auth/session-store";
import { migrateLegacyAccountData } from "@/lib/auth/legacy-account-migration";
import {
  clearRegistrationCookieOptions,
  getXedrionOrigin,
  openRegistration,
  REGISTRATION_COOKIE,
} from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function redirectTo(path: string, clearRegistration = false) {
  const response = NextResponse.redirect(new URL(path, getXedrionOrigin()));
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (clearRegistration) {
    response.cookies.set(REGISTRATION_COOKIE, "", clearRegistrationCookieOptions());
  }
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  const registration = openRegistration(request.cookies.get(REGISTRATION_COOKIE)?.value);
  if (!code || !registration) {
    return redirectTo("/?auth_error=oauth_failed");
  }

  try {
    const exchanged = await centralAuthGoogleExchange(code);
    if (
      exchanged.user?.id !== registration.accountId ||
      !exchanged.tokens?.accessToken ||
      !exchanged.tokens.refreshToken
    ) {
      throw new Error("Central Auth returned an invalid registration exchange.");
    }

    const identity = await centralAuthMe(exchanged.tokens.accessToken);
    if (identity.user?.id !== registration.accountId) {
      throw new Error("Central Auth identity did not match the registration.");
    }

    await migrateLegacyAccountData(registration.xedruoId, identity.user.id);
    const expiresAt = new Date(exchanged.session?.expiresAt);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new Error("Central Auth returned an invalid session expiry.");
    }

    await createSession({
      accountId: identity.user.id,
      accessToken: exchanged.tokens.accessToken,
      refreshToken: exchanged.tokens.refreshToken,
      accessTokenExpiresAt: new Date(Date.now() + exchanged.tokens.expiresIn * 1000),
      expiresAt,
      userAgent: request.headers.get("user-agent"),
      idempotencyKey: registration.continuationToken,
    });
    return redirectTo("/", true);
  } catch (error) {
    if (error instanceof CentralAuthError) {
      console.warn("Xedrion Google registration callback rejected by Central Auth.", {
        status: error.status,
      });
    } else {
      console.error("Xedrion Google registration callback failed.", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
    return redirectTo("/?auth_error=oauth_failed");
  }
}
