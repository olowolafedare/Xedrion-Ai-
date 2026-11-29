import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptToken, encryptToken } from "@/lib/auth/token-crypto";

export type OAuthProvider = "github" | "google-drive";
export type OAuthState = { provider: OAuthProvider; accountId: string; state: string; verifier: string; issuedAt: number };

export function isOAuthProvider(value: string): value is OAuthProvider {
  return value === "github" || value === "google-drive";
}
export function providerConfigured(provider: OAuthProvider) {
  return provider === "github"
    ? Boolean(process.env.GITHUB_OAUTH_CLIENT_ID && process.env.GITHUB_OAUTH_CLIENT_SECRET)
    : Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET);
}
export function providerClientId(provider: OAuthProvider) {
  return provider === "github" ? process.env.GITHUB_OAUTH_CLIENT_ID! : process.env.GOOGLE_DRIVE_CLIENT_ID!;
}
export function providerClientSecret(provider: OAuthProvider) {
  return provider === "github" ? process.env.GITHUB_OAUTH_CLIENT_SECRET! : process.env.GOOGLE_DRIVE_CLIENT_SECRET!;
}
export function callbackUrl(origin: string, provider: OAuthProvider) {
  // Use the current host so the OAuth state cookie and callback share one origin,
  // including isolated preview deployments.
  return new URL(`/api/plugins/oauth/${provider}/callback`, origin).toString();
}
export function createOAuthState(provider: OAuthProvider, accountId: string): OAuthState {
  return { provider, accountId, state: randomBytes(32).toString("base64url"), verifier: randomBytes(48).toString("base64url"), issuedAt: Date.now() };
}
export function sealOAuthState(value: OAuthState) { return encryptToken(JSON.stringify(value)); }
export function openOAuthState(value: string | undefined, provider: OAuthProvider, accountId: string, state: string): OAuthState | null {
  if (!value || !state) return null;
  try {
    const parsed = JSON.parse(decryptToken(value)) as OAuthState;
    const expected = Buffer.from(parsed.state || "");
    const actual = Buffer.from(state);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    if (parsed.provider !== provider || parsed.accountId !== accountId || !parsed.verifier) return null;
    if (!Number.isFinite(parsed.issuedAt) || Date.now() - parsed.issuedAt > 10 * 60 * 1000 || parsed.issuedAt > Date.now() + 30_000) return null;
    return parsed;
  } catch { return null; }
}
export function pkceChallenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}
export function oauthCookieName(provider: OAuthProvider) { return `xedrion_plugin_oauth_${provider}`; }
export function oauthCookieOptions(provider: OAuthProvider) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: `/api/plugins/oauth/${provider}`, maxAge: 600 };
}
export function clearOAuthCookieOptions(provider: OAuthProvider) {
  return { ...oauthCookieOptions(provider), maxAge: 0, expires: new Date(0) };
}
