import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const callback = await readFile(new URL("../app/api/auth/google/login/callback/route.ts", import.meta.url), "utf8");
const start = await readFile(new URL("../app/api/auth/google/login/start/route.ts", import.meta.url), "utf8");
const finish = await readFile(new URL("../app/auth/finish/route.ts", import.meta.url), "utf8");
const registrationStart = await readFile(new URL("../app/api/auth/google/start/route.ts", import.meta.url), "utf8");
const registrationCallback = await readFile(new URL("../app/api/auth/google/callback/route.ts", import.meta.url), "utf8");
const centralAuth = await readFile(new URL("../lib/auth/central-auth.ts", import.meta.url), "utf8");
const cookie = await readFile(new URL("../lib/auth/google-login-cookie.ts", import.meta.url), "utf8");

test("Google login starts through the current central gateway with S256 PKCE", () => {
  assert.match(start, /centralAuthGoogleLoginStart\(/);
  assert.match(start, /codeChallenge: transaction\.codeChallenge/);
  assert.match(centralAuth, /"\/api\/auth\/google\/start"/);
  assert.match(cookie, /GOOGLE_LOGIN_COOKIE_PATH = "\/auth\/finish"/);
});

test("the callback uses the exact registered /auth/finish URL", () => {
  assert.match(start, /new URL\("\/auth\/finish", getXedrionOrigin\(\)\)/);
  assert.match(callback, /new URL\("\/auth\/finish", getXedrionOrigin\(\)\)/);
  assert.match(finish, /handleGoogleCallback\(request\)/);
});

test("callback validates state and exchanges the one-time code with the PKCE verifier", () => {
  assert.match(callback, /matchesGoogleLoginState\(pending\.state, state\)/);
  assert.match(callback, /centralAuthGoogleLoginExchange\(/);
  assert.match(callback, /codeVerifier: pending\.codeVerifier/);
  assert.match(centralAuth, /"\/api\/auth\/oauth\/exchange"/);
});

test("a central session is validated before the local session is persisted", () => {
  assert.match(callback, /await centralAuthMe\(tokens\.accessToken\)/);
  assert.match(callback, /authMode: "central_auth"/);
  assert.match(callback, /await createSession\(/);
});

test("existing Xedruo identities preserve their chat and plugin data", () => {
  assert.match(callback, /migrateLegacyAccountData\(validated\.user\.xedruo_id, accountId\)/);
  assert.match(centralAuth, /accessTokenSubject\(accessToken\)/);
});

test("legacy registration Google linking remains separate and available", () => {
  assert.match(registrationStart, /centralAuthGoogleStart\(/);
  assert.match(registrationStart, /continuationToken: registration\.continuationToken/);
  assert.match(registrationCallback, /centralAuthGoogleExchange\(code\)/);
  assert.match(centralAuth, /"\/v1\/oauth\/google\/start"/);
  assert.match(centralAuth, /"\/v1\/oauth\/google\/exchange"/);
});

test("existing v1 sessions retain a compatibility fallback during migration", () => {
  assert.match(centralAuth, /"\/v1\/auth\/me"/);
  assert.match(centralAuth, /"\/v1\/auth\/refresh"/);
  assert.match(centralAuth, /"\/v1\/auth\/logout"/);
});
