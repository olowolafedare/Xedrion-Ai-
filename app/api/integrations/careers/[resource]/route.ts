import { NextRequest, NextResponse } from "next/server";
import { verifyUser, UUID_PATTERN, type AuthedUser } from "@/lib/auth-server";
import { careersRequest } from "@/lib/careers-client";
import { careersIdentityId, isCareersPluginAdded } from "@/lib/careers-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Resource = "jobs" | "applications" | "saved-jobs";
const RESOURCES: Resource[] = ["jobs", "applications", "saved-jobs"];

/** Signed in, plugin added, and (for personal data) a Careers-compatible sign-in. */
async function access(request: NextRequest, resource: string, personal: boolean) {
  if (!RESOURCES.includes(resource as Resource)) return { error: NextResponse.json({ error: "Not found." }, { status: 404 }) } as const;
  const user: AuthedUser | null = await verifyUser(request);
  if (!user) return { error: NextResponse.json({ error: "Sign in to use Xedruo Careers." }, { status: 401 }) } as const;
  if (!await isCareersPluginAdded(user.userId)) {
    return { error: NextResponse.json({ error: "Add Xedruo Careers in the plugin marketplace first." }, { status: 403 }) } as const;
  }
  const identityId = careersIdentityId(user);
  if (personal && !identityId) {
    return { error: NextResponse.json({ error: "Your Careers data needs a Xedruo account sign-in. Sign out and sign in with your Xedruo account to see it." }, { status: 403 }) } as const;
  }
  return { identityId } as const;
}

function reply<T>(result: Awaited<ReturnType<typeof careersRequest<T>>>) {
  return result.ok
    ? NextResponse.json(result.data)
    : NextResponse.json({ error: result.error, ...(result.code ? { code: result.code } : {}) }, { status: result.status });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const a = await access(request, resource, resource !== "jobs");
  if ("error" in a) return a.error;
  if (resource === "jobs") {
    const search = request.nextUrl.searchParams;
    return reply(await careersRequest("jobs", {
      query: {
        q: search.get("q")?.slice(0, 200),
        location: search.get("location")?.slice(0, 80),
        workplace: search.get("workplace") || undefined,
        type: search.get("type") || undefined,
        page: search.get("page") || undefined,
        pageSize: search.get("pageSize") || undefined,
      },
    }));
  }
  return reply(await careersRequest(resource, { identityId: a.identityId }));
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (resource !== "saved-jobs") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const a = await access(request, resource, true);
  if ("error" in a) return a.error;
  const body = await request.json().catch(() => null) as { jobId?: unknown } | null;
  if (typeof body?.jobId !== "string" || !UUID_PATTERN.test(body.jobId)) return NextResponse.json({ error: "Choose a job to save." }, { status: 400 });
  return reply(await careersRequest("saved-jobs", { identityId: a.identityId, method: "POST", body: { jobId: body.jobId } }));
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (resource !== "saved-jobs") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const a = await access(request, resource, true);
  if ("error" in a) return a.error;
  const jobId = request.nextUrl.searchParams.get("jobId") || "";
  if (!UUID_PATTERN.test(jobId)) return NextResponse.json({ error: "Choose a job to remove." }, { status: 400 });
  return reply(await careersRequest("saved-jobs", { identityId: a.identityId, method: "DELETE", query: { jobId } }));
}
