import { NextRequest, NextResponse } from "next/server";
import { POST as runCrawl } from "../../crawl/route";
import { isExplicitlyEnabled } from "@/lib/egress-flags";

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
  if (!isExplicitlyEnabled(process.env.XEDRION_CRAWLER_ENABLED)) {
    return NextResponse.json({ error: "Crawler network access is disabled until outbound egress protections are verified." }, { status: 503 });
  }
  if (!crawlSecret) {
    return NextResponse.json({ error: "XEDRION_CRAWL_SECRET is not configured." }, { status: 503 });
  }

  // Call the crawler in-process: no network hop and no self-request through the public URL.
  const crawlRequest = new NextRequest(new URL("/api/crawl", request.url), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-crawl-secret": crawlSecret },
    body: JSON.stringify({
      seeds: [
        "https://www.wikipedia.org/",
        "https://www.nasa.gov/",
        "https://www.gov.uk/",
      ],
    }),
  });
  const response = await runCrawl(crawlRequest);
  const payload = await response.json().catch(() => ({ error: "Crawler returned a non-JSON response." }));
  return NextResponse.json({ scheduled: true, crawlStatus: response.status, result: payload }, { status: response.ok ? 200 : 502 });
}
