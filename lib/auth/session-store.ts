import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { decryptToken, deriveSessionCookieToken, encryptToken } from "./token-crypto";

export const SESSION_COOKIE = "xedrion_session";
export type SessionAuthMode = "central_auth" | "local_application_google";

type SessionRow = {
  id: string;
  account_id: string;
  auth_mode: SessionAuthMode;
  session_token_hash: string;
  access_token_encrypted: string | null;
  refresh_token_encrypted: string | null;
  access_token_expires_at: Date | string | null;
  expires_at: Date | string;
  revoked_at: Date | string | null;
};

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function asDate(value: Date | string | null) {
  return value === null ? null : value instanceof Date ? value : new Date(value);
}

function cookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

function requireDb() {
  const db = getDb();
  if (!db) throw new Error("DATABASE_URL is not configured.");
  return db;
}

export type CurrentSession = {
  accountId: string;
  session: {
    id: string;
    authMode: SessionAuthMode;
    accessToken: string | null;
    refreshToken: string | null;
    accessTokenExpiresAt: Date | null;
    expiresAt: Date;
  };
};

export async function createSession(input: {
  accountId: string;
  authMode?: SessionAuthMode;
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiresAt?: Date;
  expiresAt: Date;
  userAgent?: string | null;
  idempotencyKey?: string;
}) {
  if (!input.accountId || input.accountId.length > 200) {
    throw new Error("A valid Central Auth account ID is required.");
  }
  if (input.expiresAt <= new Date()) throw new Error("Cannot create an expired session.");

  const authMode = input.authMode ?? "central_auth";
  if (
    authMode === "central_auth" &&
    (!input.accessToken || !input.refreshToken || !input.accessTokenExpiresAt)
  ) {
    throw new Error("Central Auth sessions require access and refresh tokens.");
  }
  if (
    authMode === "central_auth" &&
    (!Number.isFinite(input.accessTokenExpiresAt!.getTime()) ||
      input.accessTokenExpiresAt! <= new Date())
  ) {
    throw new Error("Central Auth returned an invalid access-token expiry.");
  }

  const cookieToken = input.idempotencyKey
    ? deriveSessionCookieToken(input.idempotencyKey)
    : randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(cookieToken);
  const db = requireDb();
  const rows = await db`
    insert into xedrion_sessions (
      account_id, auth_mode, session_token_hash, access_token_encrypted,
      refresh_token_encrypted, access_token_expires_at, expires_at, user_agent
    ) values (
      ${input.accountId},
      ${authMode},
      ${tokenHash},
      ${authMode === "central_auth" ? encryptToken(input.accessToken!) : null},
      ${authMode === "central_auth" ? encryptToken(input.refreshToken!) : null},
      ${authMode === "central_auth" ? input.accessTokenExpiresAt! : null},
      ${input.expiresAt},
      ${input.userAgent?.slice(0, 512) ?? null}
    )
    on conflict (session_token_hash) do nothing
    returning id, expires_at`;

  let sessionExpiresAt = input.expiresAt;
  if (!rows.length) {
    const existing = input.idempotencyKey
      ? await db`
          select id, account_id, revoked_at, expires_at
          from xedrion_sessions where session_token_hash = ${tokenHash} limit 1`
      : [];
    const row = existing[0] as {
      account_id: string;
      revoked_at: Date | string | null;
      expires_at: Date | string;
    } | undefined;
    const expiresAt = row ? asDate(row.expires_at) : null;
    if (
      !row ||
      row.account_id !== input.accountId ||
      row.revoked_at !== null ||
      !expiresAt ||
      expiresAt <= new Date()
    ) throw new Error("Unable to create an idempotent Xedrion session.");
    sessionExpiresAt = expiresAt;
  } else {
    const inserted = rows[0] as { id: string; expires_at: Date | string };
    sessionExpiresAt = asDate(inserted.expires_at)!;
  }

  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE, cookieToken, cookieOptions(sessionExpiresAt));
  } catch (error) {
    if (rows.length) {
      const inserted = rows[0] as { id: string };
      await db`
        update xedrion_sessions set revoked_at = now(), updated_at = now()
        where id = ${inserted.id}`;
    }
    throw error;
  }
}

export async function getCurrentSession(): Promise<CurrentSession | null> {
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!cookieToken) return null;

  const tokenHash = hashSessionToken(cookieToken);
  const db = requireDb();
  const rows = await db`
    select id, account_id, auth_mode, session_token_hash, access_token_encrypted,
      refresh_token_encrypted, access_token_expires_at, expires_at, revoked_at
    from xedrion_sessions
    where session_token_hash = ${tokenHash}
      and revoked_at is null
      and expires_at > now()
    limit 1`;
  const row = rows[0] as SessionRow | undefined;
  if (!row) return null;

  await db`update xedrion_sessions set last_used_at = now() where id = ${row.id}`;
  const authMode = row.auth_mode === "local_application_google"
    ? "local_application_google"
    : "central_auth";
  return {
    accountId: row.account_id,
    session: {
      id: row.id,
      authMode,
      accessToken: authMode === "central_auth" && row.access_token_encrypted
        ? decryptToken(row.access_token_encrypted)
        : null,
      refreshToken: authMode === "central_auth" && row.refresh_token_encrypted
        ? decryptToken(row.refresh_token_encrypted)
        : null,
      accessTokenExpiresAt: authMode === "central_auth"
        ? asDate(row.access_token_expires_at)
        : null,
      expiresAt: asDate(row.expires_at)!,
    },
  };
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(SESSION_COOKIE)?.value;
  cookieStore.set(SESSION_COOKIE, "", {
    ...cookieOptions(new Date(0)),
    maxAge: 0,
  });
  if (!cookieToken) return;

  const tokenHash = hashSessionToken(cookieToken);
  await requireDb()`
    update xedrion_sessions
    set revoked_at = now(), updated_at = now()
    where session_token_hash = ${tokenHash} and revoked_at is null`;
}

export async function updateSessionTokens(input: {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}) {
  if (!Number.isFinite(input.expiresIn) || input.expiresIn <= 0) {
    throw new Error("Central Auth returned an invalid token expiry.");
  }
  const rows = await requireDb()`
    update xedrion_sessions
    set access_token_encrypted = ${encryptToken(input.accessToken)},
      refresh_token_encrypted = ${encryptToken(input.refreshToken)},
      access_token_expires_at = ${new Date(Date.now() + input.expiresIn * 1000)},
      updated_at = now()
    where id = ${input.sessionId}
      and auth_mode = 'central_auth'
      and revoked_at is null
      and expires_at > now()
    returning id`;
  if (!rows.length) throw new Error("Session expired or revoked during token refresh.");
}
