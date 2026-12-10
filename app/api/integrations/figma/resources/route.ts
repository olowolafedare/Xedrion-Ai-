import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyUser } from "@/lib/auth-server";
import { decryptIntegrationToken, encryptIntegrationToken, providerConfig } from "@/lib/provider-oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StoredConnection = {
  access_token_encrypted: string;
  refresh_token_encrypted: string | null;
  expires_at: Date | string | null;
};

function readFigmaFileKey(raw: string): string {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("Paste a valid Figma file URL."); }
  if (
    url.protocol !== "https:" ||
    !["figma.com", "www.figma.com"].includes(url.hostname.toLowerCase()) ||
    url.username || url.password || (url.port && url.port !== "443")
  ) throw new Error("Only public HTTPS Figma file links are accepted.");
  const match = url.pathname.match(/^\/(?:design|file|proto|board|slides)\/([A-Za-z0-9_-]+)/);
  if (!match?.[1]) throw new Error("Use a Figma design, file, prototype, board or slides link.");
  return match[1];
}

async function getFigmaAccessToken(accountId: string) {
  const sql = getDb();
  // if (!sql) throw new Error("Integration database is not configured.");
  if (!sql) throw new Error("Figma is temporarily unavailable. Please try again later.");
  const rows = await sql`select access_token_encrypted, refresh_token_encrypted, expires_at
    from xedrion_provider_connections where account_id = ${accountId} and provider = 'figma' limit 1`;
  const row = rows[0] as StoredConnection | undefined;
  if (!row) throw new Error("Connect your Figma account first.");

  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  if (expiresAt && expiresAt < Date.now() + 5 * 60 * 1000) {
    if (!row.refresh_token_encrypted) throw new Error("Figma authorization expired. Disconnect and reconnect Figma.");
    const config = providerConfig("figma");
    const response = await fetch("https://api.figma.com/v1/oauth/refresh", {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: "Basic " + Buffer.from(config.clientId + ":" + config.clientSecret).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ refresh_token: decryptIntegrationToken(row.refresh_token_encrypted) }),
      signal: AbortSignal.timeout(15000),
    });
    const refreshed = await response.json().catch(() => ({})) as { access_token?: string; expires_in?: number };
    if (!response.ok || !refreshed.access_token) {
      throw new Error("Figma authorization expired. Reconnect Figma to continue.");
    }
    await sql`update xedrion_provider_connections
      set access_token_encrypted = ${encryptIntegrationToken(refreshed.access_token)},
          expires_at = ${new Date(Date.now() + (refreshed.expires_in || 7776000) * 1000)},
          updated_at = now()
      where account_id = ${accountId} and provider = 'figma'`;
    return refreshed.access_token;
  }
  return decryptIntegrationToken(row.access_token_encrypted);
}

export async function GET(request: NextRequest) {
  const user = await verifyUser(request);
  if (!user) return NextResponse.json({ error: "Sign in to access Figma files." }, { status: 401 });

  try {
    const fileKey = readFigmaFileKey(request.nextUrl.searchParams.get("url") || "");
    const token = await getFigmaAccessToken(user.userId);
    const response = await fetch("https://api.figma.com/v1/files/" + encodeURIComponent(fileKey) + "?depth=2", {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) {
      const message = response.status === 401
        ? "Figma authorization is no longer valid. Reconnect Figma."
        : response.status === 403
          // ? "Figma could not access this file. Check file sharing and the file_content:read permission."
          ? "Figma could not access this file. Make sure it is shared with your Figma account."
          : response.status === 404
            ? "Figma file not found or not shared with this account."
            : "Figma could not load this file right now.";
      return NextResponse.json({ error: message }, { status: response.status === 401 ? 401 : 502 });
    }

    const document = data.document && typeof data.document === "object"
      ? data.document as Record<string, unknown>
      : {};
    const pages = Array.isArray(document.children) ? document.children : [];
    const components = data.components && typeof data.components === "object" ? data.components as Record<string, unknown> : {};
    const styles = data.styles && typeof data.styles === "object" ? data.styles as Record<string, unknown> : {};
    return NextResponse.json({
      file: {
        key: fileKey,
        name: typeof data.name === "string" ? data.name : "Figma file",
        lastModified: typeof data.lastModified === "string" ? data.lastModified : null,
        thumbnailUrl: typeof data.thumbnailUrl === "string" ? data.thumbnailUrl : null,
        editorType: typeof data.editorType === "string" ? data.editorType : null,
        version: typeof data.version === "string" ? data.version : null,
        url: "https://www.figma.com/design/" + encodeURIComponent(fileKey),
        pages: pages.slice(0, 30).map((page) => {
          const item = page && typeof page === "object" ? page as Record<string, unknown> : {};
          return {
            id: typeof item.id === "string" ? item.id : "",
            name: typeof item.name === "string" ? item.name : "Untitled page",
            childCount: Array.isArray(item.children) ? item.children.length : 0,
          };
        }),
        componentsCount: Object.keys(components).length,
        stylesCount: Object.keys(styles).length,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not read the Figma file." }, { status: 400 });
  }
}
