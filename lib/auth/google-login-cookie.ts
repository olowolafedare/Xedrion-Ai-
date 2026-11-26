import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptToken, encryptToken } from "./token-crypto";

export const GOOGLE_LOGIN_COOKIE = "xedrion_google_login";
export const GOOGLE_LOGIN_MAX_AGE = 10 * 60;
export const GOOGLE_LOGIN_COOKIE_PATH = "/auth/finish";
export const GOOGLE_LOGIN_NOTICE_COOKIE = "xedrion_google_login_notice";

type GoogleLoginTransaction = { state: string; codeVerifier: string; codeChallenge: string; expiresAt: number };

export function createGoogleLoginTransaction() {
  const codeVerifier = randomBytes(32).toString("base64url");
  const transaction = {
    state: randomBytes(32).toString("base64url"),
    codeVerifier,
    codeChallenge: createHash("sha256").update(codeVerifier).digest("base64url"),
    expiresAt: Date.now() + GOOGLE_LOGIN_MAX_AGE * 1000,
  };
  return { transaction, sealed: encryptToken(JSON.stringify(transaction)) };
}

export function openGoogleLoginTransaction(value: string | undefined) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decryptToken(value)) as GoogleLoginTransaction;
    if (
      typeof parsed.state !== "string" ||
      parsed.state.length < 32 ||
      typeof parsed.codeVerifier !== "string" ||
      !/^[A-Za-z0-9._~-]{43,128}$/.test(parsed.codeVerifier) ||
      typeof parsed.codeChallenge !== "string" ||
      !/^[A-Za-z0-9_-]{43,128}$/.test(parsed.codeChallenge) ||
      createHash("sha256").update(parsed.codeVerifier).digest("base64url") !== parsed.codeChallenge ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now()
    ) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function matchesGoogleLoginState(expected: string, returned: string | null) {
  if (!returned || returned.length < 32 || returned.length > 200) return false;
  const expectedBytes = Buffer.from(expected);
  const returnedBytes = Buffer.from(returned);
  return expectedBytes.length === returnedBytes.length &&
    timingSafeEqual(expectedBytes, returnedBytes);
}

export function googleLoginCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: GOOGLE_LOGIN_COOKIE_PATH,
    maxAge: GOOGLE_LOGIN_MAX_AGE,
  };
}

export function clearGoogleLoginCookieOptions() {
  return { ...googleLoginCookieOptions(), maxAge: 0 };
}
