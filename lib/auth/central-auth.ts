import "server-only";

import { getCentralAuthCompanyApiKey } from "./central-auth-config.mjs";

const CENTRAL_AUTH_URL = process.env.XEDRUO_AUTH_ORIGIN || process.env.XEDRUO_CENTRAL_AUTH_URL;

export class CentralAuthError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfter: string | null = null,
    public readonly rateLimitHeaders: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = "CentralAuthError";
  }
}

function getCentralAuthUrl() {
  if (!CENTRAL_AUTH_URL) {
    throw new Error("XEDRUO_CENTRAL_AUTH_URL is not configured.");
  }
  const url = new URL(CENTRAL_AUTH_URL);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("XEDRUO_CENTRAL_AUTH_URL must be an origin or path without credentials.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Central Auth must use HTTPS in production.");
  }
  if (url.pathname.replace(/\/+$/, "") === "/api/auth") url.pathname = ""; if (url.pathname !== "/" && url.pathname !== "") throw new Error("XEDRUO_AUTH_ORIGIN must be the central issuer origin."); return url.origin;
}

async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("Origin", process.env.XEDRION_APP_ORIGIN || "https://xedrion-ai.vercel.app");
  headers.set("X-Xedruo-Company", process.env.XEDRION_COMPANY_SLUG || "xedrion-ai");
  const companyApiKey = getCentralAuthCompanyApiKey();
  if (companyApiKey) headers.set("X-Xedruo-Company-Key", companyApiKey);

  let response: Response;
  try {
    response = await fetch(`${getCentralAuthUrl()}${path}`, {
      ...options,
      headers,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    throw new CentralAuthError("Central Auth service is unavailable.", 502);
  }

  const responseText = await response.text();
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = responseText ? JSON.parse(responseText) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    if (response.ok) {
      throw new CentralAuthError("Central Auth returned an invalid response.", 502);
    }
  }

  if (!response.ok) {
    const message = typeof body.message === "string"
      ? body.message
      : typeof body.error === "string"
        ? body.error
        : "Central Auth request failed.";
    const rateLimitHeaders: Record<string, string> = {};
    for (const name of [
      "RateLimit",
      "RateLimit-Policy",
      "RateLimit-Limit",
      "RateLimit-Remaining",
      "RateLimit-Reset",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ]) {
      const value = response.headers.get(name);
      if (value) rateLimitHeaders[name] = value;
    }
    throw new CentralAuthError(
      message,
      response.status,
      response.headers.get("Retry-After"),
      rateLimitHeaders,
    );
  }

  return body as T;
}

export interface CentralAuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
}

export interface CentralAuthIdentity {
  id: string;
  legal_name?: string | null;
  xedruo_id: string;
  country_code: string | null;
  phone_e164: string | null;
  phone_verified_at: string | null;
  phone_verification_method: string | null;
  status: string;
  created_at: string;
  display_name: string | null;
  email: string | null;
  avatar_url: string | null;
}

export interface CentralAuthMeResult {
  user: CentralAuthIdentity;
}

export interface CentralAuthLoginResult {
  user: { id: string; xedruoId: string };
  tokens: CentralAuthTokens;
  session: { id: string; expiresAt: string };
}

export interface CentralAuthPendingRegistration {
  registrationPending: true;
  user: { id: string; xedruoId: string };
  continuationToken: string;
}

export interface CentralAuthRegistrationResult {
  user: {
    id: string;
    xedruoId: string;
    status: "pending_google_link";
  };
  registration: {
    status: "pending_google_link";
    continuationToken: string;
  };
}

export interface CentralAuthGoogleStartResult {
  authorizationUrl: string;
}

export interface CentralAuthGoogleExchangeResult {
  user: { id: string };
  tokens: CentralAuthTokens;
  session: { id: string; expiresAt: string };
}

export interface CentralAuthApplicationGoogleExchangeResult {
  identity: { id: string };
}

export interface CentralAuthApplicationGoogleErrorResult {
  verified: true;
  error: "google_account_not_linked";
  state: string;
}

export async function centralAuthRegister(input: {
  phoneNumber: string;
  countryCode: string;
  password: string;
  displayName: string;
}) {
  return authRequest<CentralAuthRegistrationResult>("/v1/auth/registration", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function centralAuthLogin(xedruoId: string, password: string) {
  return authRequest<CentralAuthLoginResult | CentralAuthPendingRegistration>(
    "/v1/auth/login",
    { method: "POST", body: JSON.stringify({ xedruoId, password }) },
  );
}

function accessTokenSubject(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new CentralAuthError("Central Auth returned an invalid access token.", 502);
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { sub?: unknown };
    if (typeof claims.sub !== "string" || !claims.sub.trim() || claims.sub.length > 200) throw new Error("missing subject");
    return claims.sub;
  } catch {
    throw new CentralAuthError("Central Auth returned an invalid access token.", 502);
  }
}

type CentralSessionWire = { access_token: string; refresh_token: string; token_type: "Bearer"; expires_in: number; refresh_expires_at: string };
function mapSession(session: CentralSessionWire): CentralAuthTokens & { refreshExpiresAt: string } {
  if (!session || typeof session.access_token !== "string" || typeof session.refresh_token !== "string" ||
      session.token_type !== "Bearer" || !Number.isFinite(session.expires_in) || session.expires_in <= 0 ||
      typeof session.refresh_expires_at !== "string" || !Number.isFinite(Date.parse(session.refresh_expires_at))) {
    throw new CentralAuthError("Central Auth returned an invalid session.", 502);
  }
  return { accessToken: session.access_token, refreshToken: session.refresh_token, tokenType: "Bearer", expiresIn: session.expires_in, refreshExpiresAt: session.refresh_expires_at };
}

export async function centralAuthMe(accessToken: string) {
  try {
    const accountId = accessTokenSubject(accessToken);
    const result = await authRequest<{ status: "granted" | "onboarding_required"; identity?: { xedruo_id?: string; country_code?: string | null; phone_e164?: string | null; legal_name?: string | null } | null }>("/api/auth/session/validate", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken },
      body: JSON.stringify({ companySlug: process.env.XEDRION_COMPANY_SLUG || "xedrion-ai" }),
    });
    if (result.status !== "granted" && result.status !== "onboarding_required") throw new CentralAuthError("Central Auth did not validate this session.", 401);
    return { user: {
      id: accountId, xedruo_id: result.identity?.xedruo_id ?? "",
      country_code: result.identity?.country_code ?? null,
      phone_e164: result.identity?.phone_e164 ?? null, phone_verified_at: null,
      phone_verification_method: null, status: "active", created_at: "",
      display_name: result.identity?.legal_name ?? null, email: null, avatar_url: null,
    } } satisfies CentralAuthMeResult;
  } catch (error) {
    if (!(error instanceof CentralAuthError) || ![401, 404, 405].includes(error.status)) throw error;
    return authRequest<CentralAuthMeResult>("/v1/auth/me", { headers: { Authorization: "Bearer " + accessToken } });
  }
}
export async function centralAuthRefresh(refreshToken: string) {
  try {
    const result = await authRequest<{ session: CentralSessionWire }>("/api/auth/session/refresh", {
      method: "POST",
      body: JSON.stringify({ companySlug: process.env.XEDRION_COMPANY_SLUG || "xedrion-ai", refreshToken }),
    });
    return mapSession(result.session);
  } catch (error) {
    if (!(error instanceof CentralAuthError) || ![401, 404, 405].includes(error.status)) throw error;
    return authRequest<CentralAuthTokens>("/v1/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken }) });
  }
}

export async function centralAuthLogout(accessToken: string) {
  try {
    return await authRequest<{ status: string }>("/api/auth/session/logout", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken },
      body: JSON.stringify({ companySlug: process.env.XEDRION_COMPANY_SLUG || "xedrion-ai" }),
    });
  } catch (error) {
    if (!(error instanceof CentralAuthError) || ![401, 404, 405].includes(error.status)) throw error;
    return authRequest<{ status: string }>("/v1/auth/logout", { method: "POST", headers: { Authorization: "Bearer " + accessToken } });
  }
}

export async function centralAuthGoogleLoginStart(input: { callbackUrl: string; state: string; codeChallenge: string }) {
  const result = await authRequest<{ authorization_url: string }>("/api/auth/google/start", {
    method: "POST",
    body: JSON.stringify({ companySlug: process.env.XEDRION_COMPANY_SLUG || "xedrion-ai", callbackUrl: input.callbackUrl, state: input.state, codeChallenge: input.codeChallenge }),
  });
  if (typeof result.authorization_url !== "string") throw new CentralAuthError("Central Auth returned no Google authorization URL.", 502);
  return { authorizationUrl: result.authorization_url };
}

export async function centralAuthGoogleLoginExchange(input: { code: string; codeVerifier: string; callbackUrl: string }) {
  const result = await authRequest<{ session: CentralSessionWire }>("/api/auth/oauth/exchange", {
    method: "POST",
    body: JSON.stringify({ companySlug: process.env.XEDRION_COMPANY_SLUG || "xedrion-ai", code: input.code, codeVerifier: input.codeVerifier, callbackUrl: input.callbackUrl }),
  });
  return { session: mapSession(result.session) };
}

/** Legacy registration-linking flow retained until the registration API is migrated. */
export async function centralAuthGoogleStart(input: { continuationToken: string; returnTo: string }) {
  return authRequest<CentralAuthGoogleStartResult>("/v1/oauth/google/start", { method: "POST", body: JSON.stringify(input) });
}

export async function centralAuthGoogleExchange(code: string) {
  return authRequest<CentralAuthGoogleExchangeResult>("/v1/oauth/google/exchange", { method: "POST", body: JSON.stringify({ code }) });
}
