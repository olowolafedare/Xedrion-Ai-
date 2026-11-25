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

export async function verifyUser(_request?: Request): Promise<AuthedUser | null> {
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
