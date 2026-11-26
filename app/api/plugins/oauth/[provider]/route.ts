import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/lib/auth-server";
import { getDb } from "@/lib/db";
import { decryptToken } from "@/lib/auth/token-crypto";
import { isOAuthProvider, providerClientId, providerClientSecret } from "@/lib/plugins/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to disconnect integrations." }, { status: 401 });
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Unsupported integration." }, { status: 404 });
  const sql = getDb();
  if (!sql) return NextResponse.json({ error: "Plugin service is not configured." }, { status: 503 });
  const rows = await sql`select access_token_encrypted from xedrion_plugin_oauth_connections where account_id = ${user.userId} and provider = ${provider} limit 1`;
  const row = rows[0] as { access_token_encrypted: string } | undefined;
  if (!row) return NextResponse.json({ error: "This integration is not connected." }, { status: 404 });
  try {
    const token = decryptToken(row.access_token_encrypted);
    const revoke = provider === "google-drive"
      ? await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token }), signal: AbortSignal.timeout(10_000)
        })
      : await fetch(`https://api.github.com/applications/${encodeURIComponent(providerClientId(provider))}/grant`, {
          method: "DELETE",
          headers: {
            authorization: "Basic " + Buffer.from(providerClientId(provider) + ":" + providerClientSecret(provider)).toString("base64"),
            accept: "application/vnd.github+json", "content-type": "application/json", "x-github-api-version": "2022-11-28"
          },
          body: JSON.stringify({ access_token: token }), signal: AbortSignal.timeout(10_000)
        });
    if (!revoke.ok && revoke.status !== 404) {
      return NextResponse.json({ error: "The provider could not revoke access. The connection was kept so you can retry." }, { status: 502 });
    }
    await sql`delete from xedrion_plugin_oauth_connections where account_id = ${user.userId} and provider = ${provider}`;
    return NextResponse.json({ disconnected: true });
  } catch {
    return NextResponse.json({ error: "Could not safely disconnect this integration." }, { status: 502 });
  }
}
