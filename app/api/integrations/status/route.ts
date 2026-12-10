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
  if (!user) {
    return NextResponse.json({ error: "Sign in to check integration readiness." }, { status: 401 });
  }

  const sql = getDb();
  if (!sql) {
    return NextResponse.json(
      { error: "Integrations are temporarily unavailable. Please try again later." },
      { status: 503 },
    );
  }

  try {
    const tables = await sql`select table_name from information_schema.tables
      where table_schema = 'public'
      and table_name in ('xedrion_github_connections', 'xedrion_provider_connections')`;
    const available = new Set(tables.map((row) => String(row.table_name)));

    const githubMissing = missingEnvironment([
      "GITHUB_CLIENT_ID",
      "GITHUB_CLIENT_SECRET",
      "GITHUB_OAUTH_STATE_SECRET",
      "XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY",
    ]);
    if (!available.has("xedrion_github_connections")) {
      githubMissing.push("migration:drizzle/0003_github_connections.sql");
    }

    const googleMissing = missingEnvironment([
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "XEDRION_INTEGRATION_STATE_SECRET",
      "XEDRION_INTEGRATION_ENCRYPTION_KEY",
    ]);
    if (!available.has("xedrion_provider_connections")) {
      googleMissing.push("migration:drizzle/0004_provider_connections.sql");
    }

    const figmaMissing = missingEnvironment([
      "FIGMA_CLIENT_ID",
      "FIGMA_CLIENT_SECRET",
      "XEDRION_INTEGRATION_STATE_SECRET",
      "XEDRION_INTEGRATION_ENCRYPTION_KEY",
    ]);
    if (!available.has("xedrion_provider_connections")) {
      figmaMissing.push("migration:drizzle/0004_provider_connections.sql");
    }

    for (const [provider, missing] of [
      ["GitHub", githubMissing],
      ["Google Workspace", googleMissing],
      ["Figma", figmaMissing],
    ] as const) {
      if (missing.length > 0) {
        console.warn(provider + " integration setup incomplete:", missing.join(", "));
      }
    }

    return NextResponse.json({
      providers: {
        github: { ready: githubMissing.length === 0, missing: [] },
        google: { ready: googleMissing.length === 0, missing: [] },
        figma: { ready: figmaMissing.length === 0, missing: [] },
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Integrations are temporarily unavailable. Please try again later." },
      { status: 503 },
    );
  }
}
