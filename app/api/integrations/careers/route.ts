import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { careersRequest, isCareersConfigured, type CareersMe } from "@/lib/careers-client";
import { addCareersPlugin, careersIdentityId, isCareersPluginAdded, removeCareersPlugin } from "@/lib/careers-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Xedruo Careers plugin state for the signed-in account.
 * GET: { available, added, personal, me }   POST: add the plugin   DELETE: remove it
 */
export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use Xedruo Careers." }, { status: 401 });
  const available = isCareersConfigured();
  const added = available && await isCareersPluginAdded(user.userId);
  const identityId = careersIdentityId(user);
  if (!added || !identityId) {
    return NextResponse.json({ available, added, personal: Boolean(identityId), me: null });
  }
  const me = await careersRequest<CareersMe>("me", { identityId });
  return NextResponse.json({
    available, added, personal: true,
    me: me.ok ? me.data : null,
    ...(me.ok ? {} : { error: me.error }),
  });
}

export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to add Xedruo Careers." }, { status: 401 });
  if (!isCareersConfigured()) return NextResponse.json({ error: "Xedruo Careers is temporarily unavailable. Please try again later." }, { status: 503 });
  try {
    await addCareersPlugin(user.userId);
    return NextResponse.json({ added: true });
  } catch (error) {
    console.error("Could not add Xedruo Careers plugin:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Xedruo Careers could not be added. Please try again later." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to manage plugins." }, { status: 401 });
  try {
    await removeCareersPlugin(user.userId);
    return NextResponse.json({ added: false });
  } catch (error) {
    console.error("Could not remove Xedruo Careers plugin:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Xedruo Careers could not be removed. Please try again later." }, { status: 500 });
  }
}
