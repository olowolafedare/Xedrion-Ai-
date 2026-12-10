import "server-only";

/**
 * The single place Xedrion talks to Xedruo Careers (hireuo.xedruo.com) for the
 * "Xedruo Careers" plugin. Calls go server-to-server to Careers' partner API
 * (/api/partner/xedrion/v1/*) with HIREUO_PARTNER_API_KEY, which must match the
 * key on the Careers Worker. Never import this from browser code.
 */

const DEFAULT_ORIGIN = "https://hireuo.xedruo.com";
const TIMEOUT_MS = 12_000;

import type { CareersApplication, CareersJob, CareersMe } from "@/lib/careers-types";

export type { CareersApplication, CareersJob, CareersMe };

export type CareersResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string };

const UNAVAILABLE = "Xedruo Careers is temporarily unavailable. Please try again later.";

function config() {
  const key = process.env.HIREUO_PARTNER_API_KEY?.trim();
  if (!key) return null;
  const origin = (process.env.XEDRUO_CAREERS_ORIGIN?.trim() || DEFAULT_ORIGIN).replace(/\/+$/, "");
  return { key, origin };
}

/** Where Xedruo Careers lives, for links such as "create your career profile". */
export function careersOrigin(): string {
  return (process.env.XEDRUO_CAREERS_ORIGIN?.trim() || DEFAULT_ORIGIN).replace(/\/+$/, "");
}

export function isCareersConfigured(): boolean {
  return config() !== null;
}

export async function careersRequest<T>(
  path: string,
  options: { identityId?: string | null; method?: "GET" | "POST" | "DELETE"; query?: Record<string, string | undefined>; body?: unknown } = {},
): Promise<CareersResult<T>> {
  const settings = config();
  if (!settings) {
    console.error("HIREUO_PARTNER_API_KEY is not configured; the Xedruo Careers plugin is off.");
    return { ok: false, status: 503, error: UNAVAILABLE };
  }

  const url = new URL("/api/partner/xedrion/v1/" + path.replace(/^\/+/, ""), settings.origin);
  for (const [name, value] of Object.entries(options.query || {})) {
    if (value) url.searchParams.set(name, value);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        authorization: "Bearer " + settings.key,
        accept: "application/json",
        ...(options.identityId ? { "x-xedruo-identity": options.identityId } : {}),
        ...(options.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (error) {
    console.error("Xedruo Careers request failed:", error instanceof Error ? error.message : error);
    return { ok: false, status: 502, error: UNAVAILABLE };
  }

  const payload = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!response.ok) {
    if (response.status === 401 || response.status === 503 || response.status >= 500) {
      // Key mismatch or Careers-side setup problem: log it, show users a plain message.
      console.error("Xedruo Careers partner API returned", response.status);
      return { ok: false, status: response.status === 401 ? 502 : response.status, error: UNAVAILABLE };
    }
    return {
      ok: false,
      status: response.status,
      error: typeof payload?.error === "string" ? payload.error : "Xedruo Careers could not complete this request.",
      code: typeof payload?.code === "string" ? payload.code : undefined,
    };
  }
  return { ok: true, data: (payload || {}) as T };
}
