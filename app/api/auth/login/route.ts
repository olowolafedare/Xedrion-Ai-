import { NextRequest, NextResponse } from "next/server";
import { readLimitedJson, RequestBodyError } from "@/lib/request-body";
import {
  centralAuthLogin,
  centralAuthMe,
  CentralAuthError,
  type CentralAuthLoginResult,
  type CentralAuthPendingRegistration,
} from "@/lib/auth/central-auth";
import { centralAuthErrorResponse } from "@/lib/auth/http";
import { createSession } from "@/lib/auth/session-store";
import { migrateLegacyAccountData } from "@/lib/auth/legacy-account-migration";
import {
  REGISTRATION_COOKIE,
  registrationCookieOptions,
  sealRegistration,
} from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isPendingRegistration(
  result: CentralAuthLoginResult | CentralAuthPendingRegistration,
): result is CentralAuthPendingRegistration {
  return "registrationPending" in result && result.registrationPending === true;
}

export async function POST(request: NextRequest) {
  let body: Record<string, unknown> | null;
  try {
    const parsed = await readLimitedJson(request, 8 * 1024);
    body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const xedruoId = typeof body?.xedruoId === "string" ? body.xedruoId.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (xedruoId.length < 3 || xedruoId.length > 64 || !password || password.length > 1024) {
    return NextResponse.json(
      { error: "Enter a valid Xedruo ID and password." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await centralAuthLogin(xedruoId, password);
    if (isPendingRegistration(result)) {
      if (!result.user?.id || !result.user.xedruoId || !result.continuationToken) {
        throw new Error("Central Auth returned an invalid pending registration.");
      }
      const response = NextResponse.json(
        { success: true, next: "google_link", xedruoId: result.user.xedruoId },
        { headers: { "Cache-Control": "no-store" } },
      );
      response.cookies.set(
        REGISTRATION_COOKIE,
        sealRegistration({
          accountId: result.user.id,
          xedruoId: result.user.xedruoId,
          continuationToken: result.continuationToken,
        }),
        registrationCookieOptions(),
      );
      return response;
    }

    const active = result as CentralAuthLoginResult;
    if (
      !active.user?.id ||
      !active.user.xedruoId ||
      !active.tokens?.accessToken ||
      !active.tokens.refreshToken
    ) {
      throw new Error("Central Auth returned an invalid login response.");
    }
    const identity = await centralAuthMe(active.tokens.accessToken);
    if (identity.user?.id !== active.user.id) {
      throw new Error("Central Auth identity verification failed.");
    }

    await migrateLegacyAccountData(active.user.xedruoId, identity.user.id);
    const expiresAt = new Date(active.session?.expiresAt);
    if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new Error("Central Auth returned an invalid session expiry.");
    }

    await createSession({
      accountId: identity.user.id,
      accessToken: active.tokens.accessToken,
      refreshToken: active.tokens.refreshToken,
      accessTokenExpiresAt: new Date(Date.now() + active.tokens.expiresIn * 1000),
      expiresAt,
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CentralAuthError) {
      return centralAuthErrorResponse(error, {
        401: "Invalid Xedruo ID or password.",
        403: "Invalid Xedruo ID or password.",
      });
    }
    console.error("Xedrion Central Auth login failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Unable to complete sign-in. Please try again." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
