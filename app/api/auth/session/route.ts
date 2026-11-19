import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getCurrentSession } from "@/lib/auth/session-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUser(request);
    if (!user) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const current = await getCurrentSession();
    if (!current) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({
      authenticated: true,
      accountId: user.userId,
      xedruoId: user.identity?.xedruo_id ?? null,
      displayName: user.identity?.display_name ?? null,
      email: user.identity?.email ?? null,
      expiresAt: current.session.expiresAt.toISOString(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Xedrion session validation failed.", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      { error: "Unable to validate your session." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
