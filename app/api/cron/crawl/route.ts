import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const crawlSecret = process.env.XEDRION_CRAWL_SECRET;
  const authorization = request.headers.get("authorization");
  if (!cronSecret || authorization !== "Bearer " + cronSecret) {
    return NextResponse.json({ error: "Unauthorized scheduled crawl." }, { status: 401 });
  }
  if (!crawlSecret) {
    return NextResponse.json({ error: "XEDRION_CRAWL_SECRET is not configured." }, { status: 503 });
  }

  const baseUrl = new URL("/api/crawl", request.url);
  const response = await fetch(baseUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-crawl-secret": crawlSecret },
    body: JSON.stringify({
      seeds: [
        "https://www.wikipedia.org/",
        "https://www.nasa.gov/",
        "https://www.gov.uk/",
      ],
    }),
    signal: AbortSignal.timeout(55000),
  });
  const payload = await response.json().catch(() => ({ error: "Crawler returned a non-JSON response." }));
  return NextResponse.json({ scheduled: true, crawlStatus: response.status, result: payload }, { status: response.ok ? 200 : 502 });
}
