import { NextResponse } from "next/server";
import { centralAuthGoogleLoginStart, CentralAuthError } from "@/lib/auth/central-auth";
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
    const callbackUrl = new URL("/auth/finish", getXedrionOrigin()).toString();
    const { transaction, sealed } = createGoogleLoginTransaction();
    const result = await centralAuthGoogleLoginStart({
      callbackUrl,
      state: transaction.state,
      codeChallenge: transaction.codeChallenge,
    });
    const authorizationUrl = new URL(result.authorizationUrl);
    if (authorizationUrl.protocol !== "https:" || authorizationUrl.hostname !== "accounts.google.com") {
      throw new Error("Central Auth returned an invalid Google authorization URL.");
    }

    const response = NextResponse.json(
      { authorizationUrl: authorizationUrl.toString() },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(GOOGLE_LOGIN_COOKIE, sealed, googleLoginCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof CentralAuthError) {
      return centralAuthErrorResponse(error, { 401: "Google sign-in is unavailable. Please try again." });
    }
    console.error("Xedrion Google login initiation failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Unable to start Google sign-in. Please try again." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
