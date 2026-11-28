import "server-only";

import {
  centralAuthMe,
  centralAuthRefresh,
  CentralAuthError,
  type CentralAuthIdentity,
} from "./auth/central-auth";
import {
  getCurrentSession,
  revokeCurrentSession,
  updateSessionTokens,
} from "./auth/session-store";

export type AuthedUser = {
  userId: string;
  identity: CentralAuthIdentity | null;
};

async function refreshAccessToken(input: {
  sessionId: string;
  refreshToken: string;
}) {
  const tokens = await centralAuthRefresh(input.refreshToken);
  await updateSessionTokens({
    sessionId: input.sessionId,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
  });
  return tokens.accessToken;
}

// The Android app signs in through the Xedruo gateway (xedruo.com/api/auth), so its token is checked there.
const GATEWAY_ORIGIN = (process.env.XEDRUO_GATEWAY_URL || "https://xedruo.com").replace(/\/+$/, "");
const COMPANY_SLUG = "xedrion-ai";

async function verifyGatewayToken(token: string): Promise<AuthedUser | null> {
  const response = await fetch(`${GATEWAY_ORIGIN}/api/auth/session/validate`, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=UTF-8",
      Origin: process.env.XEDRION_APP_ORIGIN || "https://xedrion-ai.xedruo.com",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ companySlug: COMPANY_SLUG }),
    cache: "no-store",
  });
  if ([401, 403, 404].includes(response.status)) return null;
  if (!response.ok) throw new Error(`Gateway validation failed (${response.status}).`);
  const data = (await response.json().catch(() => null)) as { status?: string; identity?: { xedruo_id?: unknown } } | null;
  const id = typeof data?.identity?.xedruo_id === "string" ? data.identity.xedruo_id.trim() : "";
  if (data?.status !== "granted" || !id || id.length > 200) return null;
  return { userId: id, identity: null };
}

async function verifyBearerUser(request: Request): Promise<AuthedUser | null> {
  const header = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(\S{20,4096})$/i.exec(header);
  if (!match) return null;
  const token = match[1];
  try {
    const result = await centralAuthMe(token);
    if (result.user?.id) return { userId: result.user.id, identity: result.user };
  } catch (error) {
    if (!(error instanceof CentralAuthError && [401, 403, 404].includes(error.status))) throw error;
  }
  // Not a token from the central auth service: try the gateway the app signs in with.
  return verifyGatewayToken(token);
}

export async function verifyUser(request?: Request): Promise<AuthedUser | null> {
  // The Android app has no cookie; it sends its Xedruo access token as a Bearer token instead.
  if (request?.headers.get("authorization")) return verifyBearerUser(request);
  const current = await getCurrentSession();
  if (!current) return null;

  if (current.session.authMode === "local_application_google") {
    return { userId: current.accountId, identity: null };
  }

  const { accessTokenExpiresAt, accessToken, refreshToken } = current.session;
  if (!accessToken || !refreshToken || !accessTokenExpiresAt) {
    await revokeCurrentSession();
    return null;
  }

  let token = accessToken;
  let refreshed = false;
  try {
    if (accessTokenExpiresAt.getTime() <= Date.now() + 60_000) {
      token = await refreshAccessToken({
        sessionId: current.session.id,
        refreshToken,
      });
      refreshed = true;
    }

    let result;
    try {
      result = await centralAuthMe(token);
    } catch (error) {
      if (
        error instanceof CentralAuthError &&
        error.status === 401 &&
        !refreshed
      ) {
        token = await refreshAccessToken({
          sessionId: current.session.id,
          refreshToken,
        });
        result = await centralAuthMe(token);
      } else {
        throw error;
      }
    }

    if (!result.user?.id || result.user.id !== current.accountId) {
      await revokeCurrentSession();
      return null;
    }
    return { userId: current.accountId, identity: result.user };
  } catch (error) {
    if (
      error instanceof CentralAuthError &&
      [401, 403, 404].includes(error.status)
    ) {
      await revokeCurrentSession();
      return null;
    }
    throw error;
  }
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
