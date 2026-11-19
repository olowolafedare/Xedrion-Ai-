import { NextResponse } from "next/server";
import { centralAuthLogout, CentralAuthError } from "@/lib/auth/central-auth";
import { centralAuthErrorResponse } from "@/lib/auth/http";
import { getCurrentSession, revokeCurrentSession } from "@/lib/auth/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const current = await getCurrentSession();
    try {
      if (
        current?.session.authMode === "central_auth" &&
        current.session.accessToken
      ) {
        await centralAuthLogout(current.session.accessToken);
      }
    } finally {
      await revokeCurrentSession();
    }
    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof CentralAuthError) {
      return centralAuthErrorResponse(error, {
        401: "Your session has expired.",
      });
    }
    console.error("Xedrion logout failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Unable to complete sign-out." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
