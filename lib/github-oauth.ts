import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function keyBytes() {
  const raw = process.env.XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  // if (key.length !== 32) throw new Error("GitHub token encryption is not configured. Set XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY to a base64-encoded 32-byte key.");
  if (key.length !== 32) {
    console.error("GitHub token encryption is not configured. Set XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY to a base64-encoded 32-byte key.");
    throw new Error("GitHub is temporarily unavailable. Please try again later.");
  }
  return key;
}
export function encryptGithubToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptGithubToken(value: string) {
  const [ivText, tagText, dataText] = value.split(".");
  if (!ivText || !tagText || !dataText) throw new Error("Stored GitHub connection is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), Buffer.from(ivText, "base64"));
  decipher.setAuthTag(Buffer.from(tagText, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64")), decipher.final()]).toString("utf8");
}
export function githubOAuthConfigured() {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && process.env.XEDRION_GITHUB_TOKEN_ENCRYPTION_KEY);
}
export function githubCallbackUrl(origin: string) {
  return new URL("/api/plugins/github/callback", origin).toString();
}
