import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function createPkcePair() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function matchesPkceChallenge(verifier, challenge) {
  if (typeof verifier !== "string" || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  if (typeof challenge !== "string" || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return false;
  return createHash("sha256").update(verifier).digest("base64url") === challenge;
}

export function constantTimeStringEqual(expected, actual) {
  if (typeof expected !== "string" || typeof actual !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}
