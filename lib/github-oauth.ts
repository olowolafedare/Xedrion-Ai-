import "server-only";

import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(name + " is not configured.");
  return value;
}
export function githubOAuthConfig() {
  return {
    clientId: required("GITHUB_CLIENT_ID"),
    clientSecret: required("GITHUB_CLIENT_SECRET"),
    callbackUrl: process.env.GITHUB_OAUTH_CALLBACK_URL || new URL("/api/github/oauth/callback", process.env.XEDRION_APP_ORIGIN || "https://xedrion-ai.xedruo.com").toString(),
  };
}
function stateSecret() { return required("GITHUB_OAUTH_STATE_SECRET"); }
function encryptionKey() {
  const key = Buffer.from(required("XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  return key;
}
export function signOAuthState(state: string, accountId: string, expires: number) {
  const payload = [state, accountId, String(expires)].join(".");
  const signature = createHmac("sha256", stateSecret()).update(payload).digest("base64url");
  return payload + "." + signature;
}
export function verifyOAuthState(value: string, state: string, accountId: string) {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const [savedState, savedAccount, expiry, signature] = parts;
  const payload = [savedState, savedAccount, expiry].join(".");
  const expected = createHmac("sha256", stateSecret()).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, "base64url"); } catch { return false; }
  return savedState === state && savedAccount === accountId && Number(expiry) > Math.floor(Date.now() / 1000) &&
    actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function encryptGithubToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptGithubToken(value: string) {
  const [iv, tag, ciphertext] = value.split(".");
  if (!iv || !tag || !ciphertext) throw new Error("Stored GitHub connection is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}
