import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Call the central auth service directly on Vercel. The public xedruo.com hostname is behind Cloudflare, which currently challenges API requests and breaks server-to-server token exchange.
const AUTH_ORIGIN = (process.env.XEDRUO_AUTH_ORIGIN || "https://xedruo-platform.vercel.app").replace(/\/+$/, "");
const COMPANY_SLUG = "xedrion-ai";
const ALLOWED_PATHS = new Set([
  "countries",
  "oauth/exchange",
  "session/refresh",
  "session/validate",
  "session/logout",
  "identity/onboarding",
  "identity/me",
]);

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path = [] } = await context.params;
  const route = path.join("/");
  console.info("xedrion_auth_proxy_in", { method: request.method, route, origin: AUTH_ORIGIN });
  if (!ALLOWED_PATHS.has(route)) {
    return Response.json({ error: "not_found", message: "Unknown authentication route." }, { status: 404 });
  }

  const target = new URL(AUTH_ORIGIN + "/api/auth/" + path.map(encodeURIComponent).join("/"));
  request.nextUrl.searchParams.forEach((value, key) => target.searchParams.append(key, value));
  // The central gateway requires the registered company slug on GET metadata
  // routes (for example /countries and /identity/me), which have no JSON body.
  target.searchParams.set("companySlug", COMPANY_SLUG);

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const authorization = request.headers.get("authorization");
  if (authorization) headers.set("authorization", authorization);

  // The central gateway validates this against the registered Xedrion AI origin.
  // Using the request URL prevents a browser caller from choosing another origin.
  headers.set("origin", "https://xedrion-ai.vercel.app");
  headers.set("x-xedruo-company", COMPANY_SLUG);

  const body = request.method === "GET" || request.method === "HEAD"
    ? undefined
    : await request.arrayBuffer();

  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    console.info("xedrion_auth_proxy_upstream", { method: request.method, route, status: upstream.status, contentType: upstream.headers.get("content-type") || "unknown", requestId: upstream.headers.get("x-vercel-id") || null });
    const responseHeaders = new Headers();
    responseHeaders.set("content-type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
    responseHeaders.set("cache-control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch (error) {
    console.error("xedrion_auth_proxy_error", { method: request.method, route, error: error instanceof Error ? error.name : "unknown" });
    return Response.json(
      { error: "central_auth_unreachable", message: "Xedruo central authentication is temporarily unreachable. Please try again." },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
}

export const GET = forward;
export const POST = forward;
