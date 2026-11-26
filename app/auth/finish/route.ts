import { NextRequest, NextResponse } from "next/server";
import { GET as handleGoogleCallback } from "@/app/api/auth/google/login/callback/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleGoogleCallback(request);
}
