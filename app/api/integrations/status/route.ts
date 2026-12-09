import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function missingEnvironment(names: string[]) {
  return names.filter((name) => !process.env[name]?.trim());
}

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to check integration readiness." }, { status: 401 });
  const sql = getDb();
  // if (!sql) return NextResponse.json({ error: "Integration database is not configured." }, { status: 503 });
  if (!sql) return NextResponse.json({ error: "Integrations are temporarily unavailable. Please try again later." }, { status: 503 });

  try {
    const tables = await sql`select table_name from information_schema.tables
      where table_schema = 'public' and table_name = 'xedrion_provider_connections'`;
    const tableReady = tables.length > 0;
    const googleMissing = missingEnvironment([
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "XEDRION_INTEGRATION_STATE_SECRET",
      "XEDRION_INTEGRATION_ENCRYPTION_KEY",
    ]);
    const figmaMissing = missingEnvironment([
      "FIGMA_CLIENT_ID",
      "FIGMA_CLIENT_SECRET",
      "XEDRION_INTEGRATION_STATE_SECRET",
      "XEDRION_INTEGRATION_ENCRYPTION_KEY",
    ]);
    if (!tableReady) {
      googleMissing.push("migration:drizzle/0004_provider_connections.sql");
      figmaMissing.push("migration:drizzle/0004_provider_connections.sql");
    }
    // Old response: sent the missing secret names and migration path to the browser.
    // return NextResponse.json({
    //   databaseReady: tableReady,
    //   providers: {
    //     google: { ready: googleMissing.length === 0, missing: googleMissing },
    //     figma: { ready: figmaMissing.length === 0, missing: figmaMissing },
    //   },
    // });
    // Setup gaps are logged server-side only; the browser just learns whether each provider is available.
    if (googleMissing.length) console.warn("Google integration setup incomplete:", googleMissing.join(", "));
    if (figmaMissing.length) console.warn("Figma integration setup incomplete:", figmaMissing.join(", "));
    return NextResponse.json({
      databaseReady: tableReady,
      providers: {
        google: { ready: googleMissing.length === 0, missing: [] },
        figma: { ready: figmaMissing.length === 0, missing: [] },
      },
    });
  } catch {
    // return NextResponse.json({ error: "Could not verify integration setup." }, { status: 503 });
    return NextResponse.json({ error: "Integrations are temporarily unavailable. Please try again later." }, { status: 503 });
  }
}
