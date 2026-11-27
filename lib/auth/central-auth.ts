import "server-only";

const CENTRAL_AUTH_URL = process.env.XEDRUO_CENTRAL_AUTH_URL;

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
  return url.toString().replace(/\/+$/, "");
}

async function authRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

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

export async function centralAuthMe(accessToken: string) {
  return authRequest<CentralAuthMeResult>("/v1/auth/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function centralAuthRefresh(refreshToken: string) {
  return authRequest<CentralAuthTokens>("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
  });
}

export async function centralAuthLogout(accessToken: string) {
  return authRequest<{ status: string }>("/v1/auth/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

export async function centralAuthGoogleStart(input: {
  continuationToken: string;
  returnTo: string;
}) {
  return authRequest<CentralAuthGoogleStartResult>("/v1/oauth/google/start", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function centralAuthGoogleExchange(code: string) {
  return authRequest<CentralAuthGoogleExchangeResult>("/v1/oauth/google/exchange", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

function getApplicationApiKey() {
  // Accept the older Vercel environment-variable spelling during migration.
  const key = process.env.XEDRUO_CENTRAL_AUTH_API_KEY || process.env.XEDRION_CENTRAL_AUTH_API_KEY;
  if (!key) throw new Error("XEDRUO_CENTRAL_AUTH_API_KEY is not configured.");
  return key;
}

export async function centralAuthApplicationGoogleStart(
  callbackUri: string,
  state: string,
) {
  return authRequest<CentralAuthGoogleStartResult>(
    "/v1/oauth/google/application/start",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${getApplicationApiKey()}` },
      body: JSON.stringify({ callbackUri, state }),
    },
  );
}

export async function centralAuthApplicationGoogleExchange(code: string) {
  return authRequest<CentralAuthApplicationGoogleExchangeResult>(
    "/v1/oauth/google/application/exchange",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${getApplicationApiKey()}` },
      body: JSON.stringify({ code }),
    },
  );
}

/** Consumes a Central Auth issued error handoff. The opaque token is single-use. */
export async function centralAuthApplicationGoogleErrorExchange(errorToken: string) {
  return authRequest<CentralAuthApplicationGoogleErrorResult>(
    "/v1/oauth/google/application/error/exchange",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${getApplicationApiKey()}` },
      body: JSON.stringify({ errorToken }),
    },
  );
}
