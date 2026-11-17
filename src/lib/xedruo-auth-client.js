// Xedrion AI company-side client for the central Neon authentication gateway.
export class XedruoAuthError extends Error {
  constructor(code, message, status = 0) { super(message); this.name = "XedruoAuthError"; this.code = code; this.status = status; }
}
const DEFAULT_AUTH_ORIGIN = "https://xedruo-platform.vercel.app";
const b64url = (bytes) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};
const randomToken = (size = 32) => { const bytes = new Uint8Array(size); crypto.getRandomValues(bytes); return b64url(bytes); };
const sha256 = async (value) => b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
const safePath = (value) => typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : null;

export function createXedruoAuth({ companySlug = "xedrion-ai", callbackPath = "/auth/finish", callbackUrl: callbackUrlOverride, authOrigin = DEFAULT_AUTH_ORIGIN, storage = typeof window !== "undefined" ? window.sessionStorage : null } = {}) {
  if (typeof window === "undefined" || !storage) throw new Error("XedruoAuth must be initialized in a browser.");
  const slug = String(companySlug).trim().toLowerCase();
  // Keep browser requests same-origin; the server route securely proxies to the central Xedruo gateway.
  const api = "/api/xedruo-auth";
  const key = "xedruo.central." + slug;
  const verifierKey = key + ".pkce";
  const stateKey = key + ".oauth-state";
  const returnKey = key + ".return";
  const callbackUrl = callbackUrlOverride || new URL(callbackPath, "https://xedrion-ai.vercel.app").toString();
  // OAuth may return in a fresh tab on some mobile browsers. Keep a short-lived
  // same-origin backup so the PKCE verifier/state survive that tab boundary.
  const backup = (() => { try { return window.localStorage; } catch { return null; } })();
  const backupSet = (name, value) => {
    try { backup?.setItem(name, JSON.stringify({ value, expiresAt: Date.now() + 10 * 60 * 1000 })); } catch {}
    try { document.cookie = encodeURIComponent(name) + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=600; SameSite=Lax; Secure"; } catch {}
  };
  const backupGet = (name) => {
    try {
      const item = JSON.parse(backup?.getItem(name) || "null");
      if (!item || item.expiresAt < Date.now() || typeof item.value !== "string") { backup?.removeItem(name); return null; }
      return item.value;
    } catch {}
    try {
      const prefix = encodeURIComponent(name) + "=";
      const cookie = document.cookie.split("; ").find((part) => part.startsWith(prefix));
      return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
    } catch { return null; }
  };
  const clearOAuthState = () => {
    for (const name of [verifierKey, stateKey]) {
      try { storage.removeItem(name); } catch {}
      try { backup?.removeItem(name); } catch {}
      try { document.cookie = encodeURIComponent(name) + "=; Path=/; Max-Age=0; SameSite=Lax; Secure"; } catch {}
    }
  };
  const read = () => { try { return JSON.parse(storage.getItem(key) || "null"); } catch { return null; } };
  const save = (session) => storage.setItem(key, JSON.stringify(session));
  async function request(path, { method = "GET", token, body } = {}) {
    let response;
    try {
      response = await fetch(api + path, {
        method,
        headers: { ...(body ? { "Content-Type": "application/json" } : {}), "X-Xedruo-Company": slug, ...(token ? { Authorization: "Bearer " + token } : {}) },
        ...(body ? { body: JSON.stringify({ ...body, companySlug: slug }) } : {}),
        cache: "no-store",
      });
    } catch { throw new XedruoAuthError("network_error", "Could not reach Xedruo authentication.", 0); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new XedruoAuthError(data.error || "request_failed", data.message || "Authentication request failed.", response.status);
    return data;
  }
  async function signInWithGoogle({ returnTo } = {}) {
    const verifier = randomToken();
    const state = randomToken();
    const challenge = await sha256(verifier);
    storage.setItem(verifierKey, verifier);
    storage.setItem(stateKey, state);
    backupSet(verifierKey, verifier);
    backupSet(stateKey, state);
    const path = safePath(returnTo);
    if (path) storage.setItem(returnKey, path); else storage.removeItem(returnKey);
    // Company keeps the Get Started action; the shared authentication UI is
    // rendered only by the Xedruo Platform, with a signed company callback.
    const startUrl = new URL("/customer-auth", authOrigin);
    startUrl.search = new URLSearchParams({ companySlug: slug, callbackUrl, state, codeChallenge: challenge }).toString();
    window.location.assign(startUrl.toString());
  }
  async function handleCallback() {
    const url = new URL(window.location.href);
    const googleCode = url.searchParams.get("code");
    const googleState = url.searchParams.get("state");
    if (url.searchParams.has("error") || url.searchParams.has("error_description")) throw new XedruoAuthError("oauth_failed", "Google sign-in was cancelled or could not be completed.", 400);
    if (!googleCode || !googleState) throw new XedruoAuthError("missing_callback_data", "Google did not return the required sign-in code and state.", 400);
    const verifier = storage.getItem(verifierKey) || backupGet(verifierKey);
    const expectedState = storage.getItem(stateKey) || backupGet(stateKey);
    if (!verifier && !expectedState) throw new XedruoAuthError("oauth_state_missing", "Xedrion could not recover this browser's sign-in session. Please restart sign-in.", 400);
    if (!verifier) throw new XedruoAuthError("oauth_verifier_missing", "Xedrion could not recover the PKCE verifier for this sign-in.", 400);
    if (!expectedState) throw new XedruoAuthError("oauth_state_missing", "Xedrion could not recover the original sign-in state.", 400);
    if (googleState !== expectedState) throw new XedruoAuthError("oauth_state_invalid", "The sign-in response could not be verified.", 400);
    // Google returns to Xedruo's single central callback. Xedruo then redirects
    // this short-lived authorization code to this company's registered callback.
    const exchanged = await request("/oauth/exchange", { method: "POST", body: { code: googleCode, codeVerifier: verifier, callbackUrl } });
    const session = exchanged.session;
    if (!session?.access_token || !session?.refresh_token) throw new XedruoAuthError("invalid_session", "Xedruo did not return a valid company session.", 502);
    save({ access_token: session.access_token, refresh_token: session.refresh_token, expires_at: Date.now() + Number(session.expires_in || 900) * 1000 });
    clearOAuthState();
    window.history.replaceState({}, "", url.pathname);
    return { ...session, returnTo: safePath(storage.getItem(returnKey)) };
  }
  async function freshSession() {
    let session = read();
    if (!session?.access_token) throw new XedruoAuthError("unauthenticated", "Sign in required.", 401);
    if (session.expires_at && session.expires_at <= Date.now() + 30000) {
      const rotated = await request("/session/refresh", { method: "POST", body: { refreshToken: session.refresh_token } });
      if (!rotated.session?.access_token || !rotated.session?.refresh_token) { storage.removeItem(key); throw new XedruoAuthError("invalid_refresh_token", "Your session expired. Please sign in again.", 401); }
      session = { access_token: rotated.session.access_token, refresh_token: rotated.session.refresh_token, expires_at: Date.now() + Number(rotated.session.expires_in || 900) * 1000 };
      save(session);
    }
    return session;
  }
  // Returns a valid access token (refreshing it when close to expiry) without a validate round trip.
  async function getAccessToken() {
    return (await freshSession()).access_token;
  }
  async function getAccess() {
    const session = await freshSession();
    return request("/session/validate", { method: "POST", token: session.access_token, body: {} });
  }
  async function signOut() {
    const session = read();
    try { if (session?.access_token) await request("/session/logout", { method: "POST", token: session.access_token, body: {} }); }
    finally { storage.removeItem(key); clearOAuthState(); storage.removeItem(returnKey); }
  }
  return { companySlug: slug, callbackUrl, signInWithGoogle, handleCallback, getAccess, getAccessToken, signOut, getSession: read, consumeReturnTo: () => { const path = safePath(storage.getItem(returnKey)); storage.removeItem(returnKey); return path; } };
}
