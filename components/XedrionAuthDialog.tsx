"use client";

import { useState, type FormEvent } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
};

type AuthMode = "sign-in" | "sign-up";

const countries = [
  { code: "NG", name: "Nigeria", dialCode: "234" },
  { code: "GH", name: "Ghana", dialCode: "233" },
  { code: "KE", name: "Kenya", dialCode: "254" },
  { code: "ZA", name: "South Africa", dialCode: "27" },
  { code: "GB", name: "United Kingdom", dialCode: "44" },
  { code: "US", name: "United States", dialCode: "1" },
  { code: "CA", name: "Canada", dialCode: "1" },
  { code: "IN", name: "India", dialCode: "91" },
  { code: "AE", name: "United Arab Emirates", dialCode: "971" },
] as const;

export default function XedrionAuthDialog({ open, onClose, onAuthenticated }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [xedruoId, setXedruoId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  if (!open) return null;

  async function startGoogle(path: "/api/auth/google/login/start" | "/api/auth/google/start") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Google sign-in could not be started.");
      }
      if (typeof payload.authorizationUrl !== "string" || !payload.authorizationUrl.startsWith("https://")) {
        throw new Error("Central Auth returned an invalid Google authorization URL.");
      }
      window.location.assign(payload.authorizationUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Google sign-in failed.");
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        mode === "sign-in" ? "/api/auth/login" : "/api/auth/register",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mode === "sign-in"
            ? { xedruoId, password }
            : { displayName, countryCode, phoneNumber, password }),
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Authentication failed.");

      if (payload.next === "google_link") {
        await startGoogle("/api/auth/google/start");
        return;
      }
      onAuthenticated();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authentication failed.");
      setBusy(false);
    }
  }

  const buttonStyle = { width: "100%", padding: "13px 14px", borderRadius: 10, border: "1px solid #555", background: "#fff", color: "#171717", fontWeight: 700, cursor: "pointer" as const };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="xedrion-auth-title" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,.76)", display: "grid", placeItems: "center", padding: 18 }}>
      <section style={{ width: "min(100%, 420px)", background: "#171717", color: "#fff", border: "1px solid #444", borderRadius: 18, padding: 24, boxShadow: "0 24px 80px rgba(0,0,0,.5)" }}>
        <h2 id="xedrion-auth-title" style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
          {mode === "sign-up" ? "Create your Xedrion account" : "Welcome to Xedrion AI"}
        </h2>
        <p style={{ color: "#bbb", fontSize: 14, lineHeight: 1.6 }}>
          Xedruo Central Auth manages your identity and password. Google linking is required to complete registration.
        </p>
        {mode === "sign-in" && (
          <p style={{ color: "#999", fontSize: 12, lineHeight: 1.5 }}>
            If you used Xedrion before, sign in once with your Xedruo ID and password to connect your saved chats and plugins.
          </p>
        )}
        {error && <p role="alert" style={{ background: "#51252b", padding: 10, borderRadius: 8, fontSize: 13 }}>{error}</p>}
        {mode === "sign-in" && (
          <button type="button" disabled={busy} onClick={() => void startGoogle("/api/auth/google/login/start")} style={{ ...buttonStyle, marginTop: 16 }}>
            {busy ? "Connecting…" : "Continue with Google"}
          </button>
        )}
        <form onSubmit={(event) => void submit(event)} style={{ display: "grid", gap: 12, marginTop: 16 }}>
          {mode === "sign-in" ? (
            <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
              Xedruo ID
              <input required autoComplete="username" value={xedruoId} onChange={(event) => setXedruoId(event.target.value)} placeholder="Enter your country-prefixed Xedruo ID" style={{ padding: 12, borderRadius: 9 }} />
            </label>
          ) : (
            <>
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                Full name
                <input required autoComplete="name" maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: 10 }}>
                <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                  Country
                  <select required value={countryCode} onChange={(event) => setCountryCode(event.target.value)} style={{ padding: 12, borderRadius: 9 }}>
                    {countries.map((country) => <option key={country.code} value={country.code}>{country.name} (+{country.dialCode})</option>)}
                  </select>
                </label>
                <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                  Phone number
                  <input required type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
                </label>
              </div>
            </>
          )}
          <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
            Password
            <input required minLength={mode === "sign-up" ? 8 : undefined} maxLength={1024} type="password" autoComplete={mode === "sign-up" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
          </label>
          <button type="submit" disabled={busy} style={{ ...buttonStyle, background: "#6366f1", color: "#fff", border: 0 }}>
            {busy ? "Please wait…" : mode === "sign-up" ? "Create account and link Google" : "Sign in with Xedruo ID"}
          </button>
        </form>
        <button
          type="button"
          disabled={busy}
          onClick={() => { setMode((current) => current === "sign-in" ? "sign-up" : "sign-in"); setError(""); }}
          style={{ width: "100%", marginTop: 12, padding: 10, border: 0, background: "transparent", color: "#9bbcff", cursor: "pointer" }}
        >
          {mode === "sign-up" ? "Already have an account? Sign in" : "Create an account"}
        </button>
        <button type="button" onClick={onClose} style={{ width: "100%", padding: 10, border: 0, background: "transparent", color: "#aaa", cursor: "pointer" }}>Close</button>
      </section>
    </div>
  );
}
