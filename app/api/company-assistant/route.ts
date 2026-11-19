import { NextRequest, NextResponse } from "next/server";
import { POST as searchPost } from "@/app/api/search/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-to-server API for Xedruo company products.
 * Configure XEDRION_COMPANY_API_KEY as a Cloudflare Workers secret (wrangler secret put).
 * Never expose this key in browser code or commit it to Git.
 */
export async function POST(request: NextRequest) {
  const expectedKey = process.env.XEDRION_COMPANY_API_KEY;
  if (!expectedKey) {
    return NextResponse.json(
      { error: "Company API is not configured. Set XEDRION_COMPANY_API_KEY in the Xedrion AI deployment." },
      { status: 503 },
    );
  }

  const suppliedKey = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
    || request.headers.get("x-api-key");
  if (!suppliedKey || suppliedKey.length !== expectedKey.length) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  let matches = 0;
  for (let i = 0; i < expectedKey.length; i++) matches |= suppliedKey.charCodeAt(i) ^ expectedKey.charCodeAt(i);
  if (matches !== 0) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }
  const body = payload as Record<string, unknown>;
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) return NextResponse.json({ error: "A non-empty query is required." }, { status: 400 });
  if (query.length > 18000) return NextResponse.json({ error: "Query exceeds the 18,000 character limit." }, { status: 400 });

  const internalRequest = new Request(new URL("/api/search", request.url), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      query,
      responseMode: ["normal", "report", "code"].includes(String(body.responseMode)) ? String(body.responseMode) : "normal",
      conversation: Array.isArray(body.conversation) ? body.conversation : [],
    }),
  });
  const response = await searchPost(internalRequest as NextRequest);
  const responseBody = await response.json().catch(() => ({ error: "Xedrion AI could not process this request." }));
  return NextResponse.json(responseBody, { status: response.status });
}
