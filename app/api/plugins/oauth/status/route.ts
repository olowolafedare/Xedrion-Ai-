import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getDb } from "@/lib/db";
import { isOAuthProvider, providerConfigured } from "@/lib/plugins/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to view integrations." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Plugin service is not configured." }, { status: 503 });
  try {
    const rows = await sql`select provider, email, display_name, created_at from xedrion_plugin_oauth_connections where account_id = ${user.userId}`;
    const connected = Object.fromEntries(rows.map((row: Record<string, unknown>) => [String(row.provider), { email: row.email, displayName: row.display_name, connectedAt: row.created_at }]));
    return NextResponse.json({
      providers: {
        github: { configured: providerConfigured("github"), connected: Boolean(connected.github), account: connected.github || null },
        "google-drive": { configured: providerConfigured("google-drive"), connected: Boolean(connected["google-drive"]), account: connected["google-drive"] || null },
        slack: { configured: false, connected: false },
        notion: { configured: false, connected: false },
        figma: { configured: false, connected: false },
        linear: { configured: false, connected: false },
        dropbox: { configured: false, connected: false }
      }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not load integration status." }, { status: 500 });
  }
}
