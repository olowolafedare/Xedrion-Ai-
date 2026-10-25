import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const origin = url.origin;
  if (code) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) {
      return NextResponse.redirect(new URL("/?auth_error=auth_not_configured", origin));
    }
    // OAuth PKCE exchange is handled in the browser client; return to the app
    // so its persisted Supabase session can be restored from the callback URL.
    return NextResponse.redirect(new URL("/?auth=complete", origin));
  }
  return NextResponse.redirect(new URL("/?auth_error=missing_code", origin));
}
