"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createXedruoAuth } from "./xedruo-auth-client";

type XedruoAuth = ReturnType<typeof createXedruoAuth>;
let auth: XedruoAuth | null = null;

/**
 * Xedrion AI signs users in through the shared Xedruo auth gateway.
 * Sign-in starts and ends on this app's own origin (PKCE; the callback is /auth/finish).
 * The platform only validates identity and access; it never redirects the user.
 */
export function getXedruoAuth(): XedruoAuth {
  if (auth) return auth;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Account sign-in is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel.");
  auth = createXedruoAuth({
    supabaseUrl: url,
    supabasePublishableKey: key,
    gatewayUrl: `${url}/functions/v1/xedruo-auth-gateway`,
    companySlug: "xedrion-ai",
    callbackPath: "/auth/finish",
    onboardingPath: "/onboarding",
    dashboardPath: "/",
  });
  return auth;
}

// Single Supabase client for the whole app (same session as the auth flow).
export function getSupabaseBrowserClient(): SupabaseClient {
  return getXedruoAuth().supabase;
}
