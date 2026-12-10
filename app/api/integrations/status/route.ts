import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function missingEnvironment(names: string[]) {
  return names.filter((name) => !process.env[name]?.trim());
}

function addSharedSecretIssues(missing: string[]) {
  const stateSecret = process.env.XEDRION_INTEGRATION_STATE_SECRET;
  if (stateSecret && Buffer.byteLength(stateSecret, "utf8") < 32) {
    missing.push("XEDRION_INTEGRATION_STATE_SECRET (must contain at least 32 bytes)");
  }

  const encodedKey = process.env.XEDRION_INTEGRATION_ENCRYPTION_KEY;
  if (encodedKey) {
    const normalized = encodedKey.trim();
    const decodedKey = Buffer.from(normalized, "base64");
    const canonicalBase64 = decodedKey.toString("base64");
    if (
      decodedKey.length !== 32 ||
      canonicalBase64.replace(/=+$/, "") !== normalized.replace(/=+$/, "")
    ) {
      missing.push("XEDRION_INTEGRATION_ENCRYPTION_KEY (must be Base64-encoded 32 bytes)");
    }
  }
}

function addFigmaCallbackIssue(missing: string[]) {
  try {
    const origin = process.env.XEDRION_APP_ORIGIN || "https://xedrion-ai.xedruo.com";
    const expectedCallback = new URL("/api/integrations/figma/oauth/callback", origin).toString();
    const configuredCallback = process.env.FIGMA_OAUTH_CALLBACK_URL || expectedCallback;
    if (configuredCallback !== expectedCallback) {
      missing.push("FIGMA_OAUTH_CALLBACK_URL (must exactly match " + expectedCallback + ")");
    }
  } catch {
    missing.push("XEDRION_APP_ORIGIN (must be a valid URL for the production app)");
  }
}

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to check integration readiness." }, { status: 401 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Integration database is not configured." }, { status: 503 });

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

    addSharedSecretIssues(googleMissing);
    addSharedSecretIssues(figmaMissing);
    addFigmaCallbackIssue(figmaMissing);

    if (!tableReady) {
      googleMissing.push("migration:drizzle/0004_provider_connections.sql");
      figmaMissing.push("migration:drizzle/0004_provider_connections.sql");
    }
    return NextResponse.json({
      databaseReady: tableReady,
      providers: {
        google: { ready: googleMissing.length === 0, missing: googleMissing },
        figma: { ready: figmaMissing.length === 0, missing: figmaMissing },
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not verify integration setup." }, { status: 503 });
  }
}
