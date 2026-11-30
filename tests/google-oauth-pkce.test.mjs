import test from "node:test";
import assert from "node:assert/strict";
import {
  createPkcePair,
  matchesPkceChallenge,
  constantTimeStringEqual,
} from "../lib/auth/google-pkce.mjs";

test("PKCE pair uses an S256 challenge accepted by the central gateway", () => {
  const { verifier, challenge } = createPkcePair();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(matchesPkceChallenge(verifier, challenge), true);
});

test("PKCE rejects a mismatched verifier and malformed values", () => {
  const pair = createPkcePair();
  assert.equal(matchesPkceChallenge(pair.verifier, createPkcePair().challenge), false);
  assert.equal(matchesPkceChallenge("short", pair.challenge), false);
  assert.equal(matchesPkceChallenge(pair.verifier, "not a challenge"), false);
});

test("OAuth state comparison accepts only an exact constant-time match", () => {
  assert.equal(constantTimeStringEqual("state-value", "state-value"), true);
  assert.equal(constantTimeStringEqual("state-value", "state-value-x"), false);
  assert.equal(constantTimeStringEqual("", ""), true);
  assert.equal(constantTimeStringEqual("x", null), false);
});
