"use client";

import { useState } from "react";
import { createXedruoAuth } from "@/src/lib/xedruo-auth-client";

type Props = { open: boolean; onClose: () => void };

export default function XedrionAuthDialog({ open, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open) return null;

  async function google() {
    setBusy(true);
    setError("");
    try {
      await createXedruoAuth({ companySlug: "xedrion-ai", callbackPath: "/auth/finish" }).signInWithGoogle();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Google sign-in failed.");
      setBusy(false);
    }
  }

  const buttonStyle = { width: "100%", padding: "13px 14px", borderRadius: 10, border: "1px solid #555", background: "#fff", color: "#171717", fontWeight: 700, cursor: "pointer" as const };
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="xedrion-auth-title" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,.76)", display: "grid", placeItems: "center", padding: 18 }}>
      <section style={{ width: "min(100%, 420px)", background: "#171717", color: "#fff", border: "1px solid #444", borderRadius: 18, padding: 24, boxShadow: "0 24px 80px rgba(0,0,0,.5)" }}>
        <h2 id="xedrion-auth-title" style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Welcome to Xedrion AI</h2>
        <p style={{ color: "#bbb", fontSize: 14, lineHeight: 1.6 }}>Sign in securely with your Google account. Your Xedruo identity and session are managed centrally, and you return to Xedrion AI.</p>
        {error && <p role="alert" style={{ background: "#51252b", padding: 10, borderRadius: 8, fontSize: 13 }}>{error}</p>}
        <button type="button" disabled={busy} onClick={() => void google()} style={{ ...buttonStyle, marginTop: 16 }}>{busy ? "Connecting…" : "Continue with Google"}</button>
        <button type="button" onClick={onClose} style={{ width: "100%", marginTop: 12, padding: 10, border: 0, background: "transparent", color: "#aaa", cursor: "pointer" }}>Close</button>
      </section>
    </div>
  );
}
