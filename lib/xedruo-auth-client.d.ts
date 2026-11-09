import type { SupabaseClient, Session, AuthChangeEvent, Subscription } from "@supabase/supabase-js";

export class XedruoAuthError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number);
}

export type XedruoAccess = {
  status: "granted" | "onboarding_required";
  missing?: string[];
  company: { slug: string; name: string };
  identity?: { xedruo_id: string | null; country_code: string | null; legal_name: string | null } | null;
  membership?: { id: unknown } | null;
};

export type XedruoAuthOptions = {
  supabaseUrl: string;
  supabasePublishableKey: string;
  gatewayUrl: string;
  companySlug: string;
  callbackPath?: string;
  onboardingPath?: string;
  dashboardPath?: string;
};

export function createXedruoAuth(options: XedruoAuthOptions): {
  supabase: SupabaseClient;
  companySlug: string;
  signInWithGoogle(opts?: { returnTo?: string; queryParams?: Record<string, string> }): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<XedruoAccess>;
  signInWithXedruoId(xedruoId: string, password: string): Promise<XedruoAccess>;
  signUpWithPassword(email: string, password: string): Promise<{ needsEmailConfirmation: boolean }>;
  handleCallback(): Promise<XedruoAccess>;
  getAccess(): Promise<XedruoAccess>;
  getIdentity(): Promise<{ identity: XedruoAccess["identity"]; missing: string[] }>;
  onboard(input: { countryCode: string; phoneE164: string; legalName: string }): Promise<XedruoAccess>;
  isPhoneVerified(phoneE164: string): Promise<boolean>;
  sendPhoneCode(phoneE164: string): Promise<void>;
  verifyPhoneCode(phoneE164: string, code: string): Promise<void>;
  nextPath(access: XedruoAccess): string;
  signOut(): Promise<void>;
  getSession(): Promise<{ data: { session: Session | null } }>;
  onAuthStateChange(cb: (event: AuthChangeEvent, session: Session | null) => void): { data: { subscription: Subscription } };
};
