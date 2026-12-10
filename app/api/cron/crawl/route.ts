import { NextRequest, NextResponse } from "next/server";
import { POST as runCrawl } from "../../crawl/route";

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

  // Call the crawler in-process: no network hop and no self-request through the public URL.
  const crawlRequest = new NextRequest(new URL("/api/crawl", request.url), {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-crawl-secret": crawlSecret },
    body: JSON.stringify({
      seeds: [
        "https://www.wikipedia.org/",
        "https://www.nasa.gov/",
        "https://www.gov.uk/",
        "https://www.bbc.com/news",
        "https://www.bbc.com/sport",
        "https://apnews.com/",
        "https://www.reuters.com/world/",
        "https://www.espn.com/",
        "https://www.nba.com/",
        "https://www.fifa.com/",
        "https://people.com/",
        "https://variety.com/",
        "https://techcrunch.com/",
        "https://www.who.int/news",
        "https://www.weather.gov/",
      ],
    }),
  });
  const response = await runCrawl(crawlRequest);
  const payload = await response.json().catch(() => ({ error: "Crawler returned a non-JSON response." }));
  return NextResponse.json({ scheduled: true, crawlStatus: response.status, result: payload }, { status: response.ok ? 200 : 502 });
}
