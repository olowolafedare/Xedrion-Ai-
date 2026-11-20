import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";


function getEncryptionKey() {
  const encoded = process.env.XEDRION_SESSION_ENCRYPTION_KEY;

  if (!encoded) {
    throw new Error("XEDRION_SESSION_ENCRYPTION_KEY is not configured.");
  }

  const key = /^[0-9a-fA-F]{64}$/.test(encoded)
    ? Buffer.from(encoded, "hex")
    : Buffer.from(encoded, "base64");

  if (key.length !== 32) {
    console.error("Xedrion encryption key format diagnostic", {
      configured: true,
      length: encoded.length,
      isHex: /^[0-9a-fA-F]{64}$/.test(encoded),
      base64DecodedBytes: Buffer.from(encoded, "base64").length,
      hexDecodedBytes: /^[0-9a-fA-F]+$/.test(encoded)
        ? Buffer.from(encoded, "hex").length
        : null,
    });

    throw new Error(
      "XEDRION_SESSION_ENCRYPTION_KEY must decode to 32 bytes."
    );
  }

  return key;
}


export function encryptToken(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), ciphertext.toString("base64")].join(".");
}

export function decryptToken(payload: string) {
  const [iv, authTag, ciphertext] = payload.split(".");
  if (!iv || !authTag || !ciphertext) throw new Error("Invalid encrypted token format.");
  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

export function deriveSessionCookieToken(idempotencyKey: string) {
  const key = Buffer.from(hkdfSync(
    "sha256",
    getEncryptionKey(),
    Buffer.from("Xedrion AI session cookie derivation"),
    Buffer.from("v1"),
    32,
  ));
  return createHmac("sha256", key)
    .update("xedrion-session-cookie:v1\0", "utf8")
    .update(idempotencyKey, "utf8")
    .digest("base64url");
}
