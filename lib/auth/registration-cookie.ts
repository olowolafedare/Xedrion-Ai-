import "server-only";

import { decryptToken, encryptToken } from "./token-crypto";

export const REGISTRATION_COOKIE = "xedrion_registration_continuation";
export const REGISTRATION_COOKIE_MAX_AGE = 10 * 60;
export const REGISTRATION_COOKIE_PATH = "/api/auth";

type RegistrationCookie = {
  accountId: string;
  xedruoId: string;
  continuationToken: string;
  phoneNumber: string;
  expiresAt: number;
};

export function sealRegistration(input: Omit<RegistrationCookie, "expiresAt">) {
  return encryptToken(JSON.stringify({
    ...input,
    expiresAt: Date.now() + REGISTRATION_COOKIE_MAX_AGE * 1000,
  } satisfies RegistrationCookie));
}

export function openRegistration(value: string | undefined) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decryptToken(value)) as RegistrationCookie;
    if (
      typeof parsed.accountId !== "string" ||
      typeof parsed.xedruoId !== "string" ||
      typeof parsed.continuationToken !== "string" ||
      typeof parsed.phoneNumber !== "string" ||
      !/^\+[1-9]\d{7,14}$/.test(parsed.phoneNumber) ||
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now()
    ) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function registrationCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: REGISTRATION_COOKIE_PATH,
    maxAge: REGISTRATION_COOKIE_MAX_AGE,
  };
}

export function clearRegistrationCookieOptions() {
  return {
    ...registrationCookieOptions(),
    maxAge: 0,
  };
}

export function getXedrionOrigin() {
  const configured = process.env.XEDRION_APP_ORIGIN;
  if (!configured) throw new Error("XEDRION_APP_ORIGIN is not configured.");
  const url = new URL(configured);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("XEDRION_APP_ORIGIN must be an HTTPS origin.");
  }
  return url.origin;
}

export function registrationGoogleCallbackUrl() {
  return new URL("/api/auth/google/callback", getXedrionOrigin()).toString();
}
