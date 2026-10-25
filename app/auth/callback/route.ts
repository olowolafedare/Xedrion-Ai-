import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/?auth_error=missing_code", url.origin));
  return NextResponse.redirect(new URL("/auth/finish?code=" + encodeURIComponent(code), url.origin));
}
