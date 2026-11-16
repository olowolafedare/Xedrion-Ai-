import type { NextRequest } from "next/server";

function authOrigin() {
  return (process.env.XEDRUO_AUTH_ORIGIN || "https://xedruo.com").replace(/\/$/, "");
}
const COMPANY_SLUG = "xedrion-ai";
const CACHE_TTL_MS = 30_000;
const CACHE_MAX = 500;

const cache = new Map<string, { userId: string; expires: number }>();

export type AuthedUser = { userId: string };

export function bearerToken(request: NextRequest): string {
  return (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
}

/**
 * Verifies the caller's Xedruo session by asking the central authentication
 * gateway (the same /session/validate call the web client uses) and returns the
 * stable Xedruo account id. Returns null for missing or invalid sessions.
 */
export async function verifyUser(request: NextRequest): Promise<AuthedUser | null> {
  const token = bearerToken(request);
  if (!token || token.length > 8192) return null;

  const hit = cache.get(token);
  if (hit && hit.expires > Date.now()) return { userId: hit.userId };

  try {
    // The gateway only answers requests whose Origin matches this app's registered origin.
    const appOrigin = (process.env.XEDRION_APP_ORIGIN || new URL(request.url).origin).replace(/\/$/, "");
    const response = await fetch(authOrigin() + "/api/auth/session/validate", {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8", Authorization: "Bearer " + token, Origin: appOrigin },
      body: JSON.stringify({ companySlug: COMPANY_SLUG }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => null)) as { identity?: { xedruo_id?: unknown } } | null;
    const id = data?.identity?.xedruo_id;
    if (typeof id !== "string" && typeof id !== "number") return null;
    const userId = String(id).trim();
    if (!userId || userId.length > 200) return null;

    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(token, { userId, expires: Date.now() + CACHE_TTL_MS });
    return { userId };
  } catch {
    return null;
  }
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
