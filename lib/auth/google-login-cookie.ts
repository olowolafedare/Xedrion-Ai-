import "server-only";

import { randomBytes } from "node:crypto";
import { constantTimeStringEqual, createPkcePair, matchesPkceChallenge } from "./google-pkce.mjs";
import { decryptToken, encryptToken } from "./token-crypto";

export const GOOGLE_LOGIN_COOKIE = "xedrion_google_login";
export const GOOGLE_LOGIN_MAX_AGE = 10 * 60;
export const GOOGLE_LOGIN_COOKIE_PATH = "/auth/finish";
export const GOOGLE_LOGIN_NOTICE_COOKIE = "xedrion_google_login_notice";

type GoogleLoginTransaction = { state: string; codeVerifier: string; codeChallenge: string; expiresAt: number };

export function createGoogleLoginTransaction() {
  const { verifier: codeVerifier, challenge: codeChallenge } = createPkcePair();
  const transaction = {
    state: randomBytes(32).toString("base64url"),
    codeVerifier,
    codeChallenge,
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
      !matchesPkceChallenge(parsed.codeVerifier, parsed.codeChallenge) ||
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
  return constantTimeStringEqual(expected, returned);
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
