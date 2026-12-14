import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { adomOrigin, searchAdom } from "@/lib/adom-client";
import { isAdomPluginAdded } from "@/lib/adom-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Product search for the Adom Global Commerce plugin card: reads Adom's public products API. */
export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use Adom Global Commerce." }, { status: 401 });
  if (!await isAdomPluginAdded(user.userId)) return NextResponse.json({ error: "Add Adom Global Commerce first." }, { status: 403 });

  const params = request.nextUrl.searchParams;
  const result = await searchAdom({
    q: (params.get("q") || "").slice(0, 100),
    location: (params.get("location") || "").slice(0, 100),
  });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json({ products: result.products.slice(0, 20), total: result.products.length, url: adomOrigin() });
}
