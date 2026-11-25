"use client";

import { useEffect, useState, type FormEvent } from "react";
import { REGISTRATION_COUNTRIES } from "@/lib/auth/registration-phone";

type Props = {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
  errorMessage?: string;
  initialMode?: AuthMode;
};

type AuthMode = "sign-in" | "sign-up";

export default function XedrionAuthDialog({
  open,
  onClose,
  onAuthenticated,
  errorMessage = "",
  initialMode = "sign-in",
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [xedruoId, setXedruoId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError("");
    }
  }, [open, initialMode]);

  if (!open) return null;

  function close() {
    setPassword("");
    onClose();
  }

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
      const signingIn = mode === "sign-in";
      const response = await fetch(signingIn ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signingIn
          ? { xedruoId, password }
          : { displayName, countryCode, phoneNumber, password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Authentication failed.");

      if (payload.next === "google_link") {
        await startGoogle("/api/auth/google/start");
        return;
      }

      setPassword("");
      onAuthenticated();
      close();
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
          {mode === "sign-up" ? "Create an account to save your chats and connect tools." : "Sign in with your Xedruo ID and password, or continue with Google."}
        </p>
        {(error || errorMessage) && <p role="alert" style={{ background: "#51252b", padding: 10, borderRadius: 8, fontSize: 13 }}>{error || errorMessage}</p>}

        {mode === "sign-in" && (
          <>
            <form onSubmit={(event) => void submit(event)} style={{ display: "grid", gap: 12, marginTop: 16 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                Xedruo ID
                <input required minLength={3} maxLength={64} autoComplete="username" value={xedruoId} onChange={(event) => setXedruoId(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                Password
                <input required maxLength={1024} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
              </label>
              <button type="submit" disabled={busy} style={{ ...buttonStyle, background: "#6366f1", color: "#fff", border: 0 }}>
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <button type="button" disabled={busy} onClick={() => void startGoogle("/api/auth/google/login/start")} style={{ ...buttonStyle, marginTop: 12 }}>
              {busy ? "Connecting…" : "Continue with Google"}
            </button>
          </>
        )}

        {mode === "sign-up" && (
          <form onSubmit={(event) => void submit(event)} style={{ display: "grid", gap: 12, marginTop: 16 }}>
            <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
              Full name
              <input required autoComplete="name" maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: 10 }}>
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                Country
                <select required value={countryCode} onChange={(event) => setCountryCode(event.target.value)} style={{ padding: 12, borderRadius: 9 }}>
                  {REGISTRATION_COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.name} (+{country.dialCode})</option>)}
                </select>
              </label>
              <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
                Phone number
                <input required type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
              </label>
            </div>
            <label style={{ display: "grid", gap: 6, fontSize: 14 }}>
              Password
              <input required minLength={8} maxLength={1024} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 12, borderRadius: 9 }} />
            </label>
            <button type="submit" disabled={busy} style={{ ...buttonStyle, background: "#6366f1", color: "#fff", border: 0 }}>
              {busy ? "Please wait…" : "Create account and link Google"}
            </button>
          </form>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={() => { setMode((current) => current === "sign-in" ? "sign-up" : "sign-in"); setError(""); setPassword(""); }}
          style={{ width: "100%", marginTop: 12, padding: 10, border: 0, background: "transparent", color: "#9bbcff", cursor: "pointer" }}
        >
          {mode === "sign-up" ? "Already have an account? Sign in" : "Create an account"}
        </button>
        <button type="button" onClick={close} disabled={busy} style={{ width: "100%", padding: 10, border: 0, background: "transparent", color: "#aaa", cursor: "pointer" }}>Close</button>
      </section>
    </div>
  );
}
