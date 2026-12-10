import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { searchCareersJobs } from "@/lib/careers-client";
import { isCareersPluginAdded } from "@/lib/careers-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WORKPLACES = new Set(["remote", "hybrid", "onsite"]);

/** Job search for the Xedruo Careers plugin card: reads the public Xedruo Careers jobs page. */
export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use Xedruo Careers." }, { status: 401 });
  if (!await isCareersPluginAdded(user.userId)) return NextResponse.json({ error: "Add Xedruo Careers first." }, { status: 403 });

  const params = request.nextUrl.searchParams;
  const workplace = params.get("workplace") || "";
  const result = await searchCareersJobs({
    q: (params.get("q") || "").slice(0, 100),
    location: (params.get("location") || "").slice(0, 100),
    workplace: WORKPLACES.has(workplace) ? workplace as "remote" | "hybrid" | "onsite" : null,
  });
  if (!result.ok) return NextResponse.json({ error: result.error, url: result.url }, { status: 502 });
  return NextResponse.json({ jobs: result.jobs.slice(0, 20), total: result.jobs.length, url: result.url });
}
