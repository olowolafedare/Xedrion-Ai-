import { NextRequest, NextResponse } from "next/server";
import { decryptToken } from "@/lib/auth/token-crypto";
import { GOOGLE_LOGIN_NOTICE_COOKIE } from "@/lib/auth/google-login-cookie";
import { isFreshGoogleLoginNotice } from "@/lib/auth/google-login-handoff.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const value = request.cookies.get(GOOGLE_LOGIN_NOTICE_COOKIE)?.value;
  const response = NextResponse.json({ notice: null }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(GOOGLE_LOGIN_NOTICE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  if (!value) return response;

  try {
    const notice = JSON.parse(decryptToken(value)) as { notice?: unknown; expiresAt?: unknown };
    if (isFreshGoogleLoginNotice(notice)) {
      const verifiedResponse = NextResponse.json(
        { notice: "google_account_not_found" },
        { headers: { "Cache-Control": "no-store" } },
      );
      verifiedResponse.cookies.set(GOOGLE_LOGIN_NOTICE_COOKIE, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
      return verifiedResponse;
    }
  } catch {
    // Invalid or expired notices are discarded without exposing details.
  }
  return response;
}
