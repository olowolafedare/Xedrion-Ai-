import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { addAdomPlugin, isAdomPluginAdded, removeAdomPlugin } from "@/lib/adom-plugin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Adom Global Commerce plugin state for the signed-in account.
 * GET: { added }   POST: add the plugin   DELETE: remove it
 */
export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to use Adom Global Commerce." }, { status: 401 });
  return NextResponse.json({ added: await isAdomPluginAdded(user.userId) });
}

export async function POST(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to add Adom Global Commerce." }, { status: 401 });
  try {
    await addAdomPlugin(user.userId);
    return NextResponse.json({ added: true });
  } catch (error) {
    console.error("Could not add Adom Global Commerce plugin:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Adom Global Commerce could not be added. Please try again later." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to manage plugins." }, { status: 401 });
  try {
    await removeAdomPlugin(user.userId);
    return NextResponse.json({ added: false });
  } catch (error) {
    console.error("Could not remove Adom Global Commerce plugin:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Adom Global Commerce could not be removed. Please try again later." }, { status: 500 });
  }
}
