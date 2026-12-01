import { NextResponse } from "next/server";
import { centralAuthApplicationGoogleStart, CentralAuthError } from "@/lib/auth/central-auth";
import { centralAuthErrorResponse } from "@/lib/auth/http";
import {
  createGoogleLoginTransaction,
  GOOGLE_LOGIN_COOKIE,
  googleLoginCookieOptions,
} from "@/lib/auth/google-login-cookie";
import { getXedrionOrigin } from "@/lib/auth/registration-cookie";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const callbackUri = new URL("/api/auth/google/login/callback", getXedrionOrigin()).toString();
    const { transaction, sealed } = createGoogleLoginTransaction();
    const result = await centralAuthApplicationGoogleStart(callbackUri, transaction.state);
    const authorizationUrl = new URL(result.authorizationUrl);
    if (authorizationUrl.protocol !== "https:") {
      throw new Error("Central Auth returned an invalid authorization URL.");
    }

    const response = NextResponse.json(
      { authorizationUrl: authorizationUrl.toString() },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(GOOGLE_LOGIN_COOKIE, sealed, googleLoginCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof CentralAuthError) {
      console.warn("Xedrion Google login initiation was rejected by Central Auth.", {
        status: error.status,
        message: error.message,
      });
      return centralAuthErrorResponse(error, {
        401: "Google sign-in is unavailable. Please try again.",
      });
    }
    console.error("Xedrion Google login initiation failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
    });
    return NextResponse.json(
      { error: "Unable to start Google sign-in. Please try again." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
