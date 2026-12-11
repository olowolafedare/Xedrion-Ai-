import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isFreshGoogleLoginNotice, isVerifiedUnknownGoogleAccount } from "../lib/auth/google-login-handoff.mjs";

const callback = await readFile(new URL("../app/api/auth/google/login/callback/route.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const dialog = await readFile(new URL("../components/XedrionAuthDialog.tsx", import.meta.url), "utf8");
const registrationStart = await readFile(new URL("../app/api/auth/google/start/route.ts", import.meta.url), "utf8");
const styles = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

test("verified unknown account produces only the normalized account-not-found notice", () => {
  assert.equal(isVerifiedUnknownGoogleAccount({ verified: true, error: "google_account_not_linked" }, true), true);
  assert.match(callback, /redirectTo\("\/", true, true\)/);
});

test("Create account opens the existing registration dialog in sign-up mode", () => {
  assert.match(page, /className="auth-result-create" onClick=\{\(\) => \{ setAuthError\(""\); setAuthDialogOpen\(true\); \}\}/);
  assert.match(page, /initialMode=\{accountNotFoundNotice \? "sign-up" : "sign-in"\}/);
  assert.match(dialog, /mode === "sign-up" \? "Create your Xedrion account"/);
});

test("the notification has a working dismiss control", () => {
  assert.match(page, /setAccountNotFoundNotice\(false\)/);
  assert.match(page, /aria-label="Dismiss notification"/);
});

test("unverified, mismatched, or arbitrary error results are rejected", () => {
  assert.equal(isVerifiedUnknownGoogleAccount({ verified: false, error: "google_account_not_linked" }, true), false);
  assert.equal(isVerifiedUnknownGoogleAccount({ verified: true, error: "google_account_not_linked" }, false), false);
  assert.equal(isVerifiedUnknownGoogleAccount({ verified: true, error: "account_not_found" }, true), false);
  assert.match(callback, /centralAuthApplicationGoogleErrorExchange\(errorToken\)/);
});

test("expired and already-consumed notices cannot be displayed again", () => {
  assert.equal(isFreshGoogleLoginNotice({ notice: "google_account_not_found", expiresAt: 999 }, 1000), false);
  assert.equal(isFreshGoogleLoginNotice(null, 1000), false);
  assert.match(page, /fetch\("\/api\/auth\/google\/login\/notice", \{[\s\S]*method: "POST"/);
});

test("successful Google login still exchanges the authorization code and creates a session", () => {
  assert.match(callback, /centralAuthApplicationGoogleExchange\(code\)/);
  assert.match(callback, /await createSession\(/);
});

test("Google registration still uses the existing Central Auth linking flow", () => {
  assert.match(registrationStart, /centralAuthGoogleStart\(/);
  assert.match(registrationStart, /continuationToken: registration\.continuationToken/);
  assert.match(dialog, /startGoogle\("\/api\/auth\/google\/start"\)/);
});

test("notification styles adapt to desktop and mobile viewport widths", () => {
  assert.match(styles, /\.auth-result-toast\{[^}]*position:fixed/);
  assert.match(styles, /@media\(max-width:600px\)\{\.auth-result-toast/);
});
