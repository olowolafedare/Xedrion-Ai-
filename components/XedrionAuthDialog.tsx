"use client";

import { useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

type Props = { open: boolean; onClose: () => void };

export default function XedrionAuthDialog({ open, onClose }: Props) {
  const [step, setStep] = useState<"start" | "login" | "register">("start");
  const [xedruoId, setXedruoId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  async function google() {
    setBusy(true);
    setError("");
    const { error: authError } = await getSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: new URL("/auth/finish", window.location.origin).toString(),
        queryParams: { prompt: "select_account" },
      },
    });
    if (authError) {
      setError(authError.message);
      setBusy(false);
    }
  }

  async function idLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error: invokeError } = await supabase.functions.invoke("xedruo-id-login", {
        body: { company_slug: "xedrion-ai", xedruo_id: xedruoId.trim().toUpperCase(), password },
      });
      if (invokeError) throw new Error(invokeError.message || "Xedruo ID sign-in failed.");
      if (!data?.access_token || !data?.refresh_token) throw new Error(data?.error || "Xedruo ID or password is incorrect.");
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      });
      if (sessionError) throw sessionError;
      setPassword("");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xedruo ID sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  const buttonStyle = { width: "100%", padding: "13px 14px", borderRadius: 10, border: "1px solid #555", background: "#242424", color: "#fff", fontWeight: 700, cursor: "pointer" as const };
  const fieldStyle = { width: "100%", padding: "13px 14px", borderRadius: 10, border: "1px solid #555", background: "#202020", color: "#fff", boxSizing: "border-box" as const };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="xedrion-auth-title" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(0,0,0,.76)", display: "grid", placeItems: "center", padding: 18 }}>
      <section style={{ width: "min(100%, 420px)", background: "#171717", color: "#fff", border: "1px solid #444", borderRadius: 18, padding: 24, boxShadow: "0 24px 80px rgba(0,0,0,.5)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <h2 id="xedrion-auth-title" style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
            {step === "start" ? "Welcome to Xedrion AI" : step === "login" ? "Continue login" : "Create account"}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} style={{ border: 0, background: "transparent", color: "#fff", fontSize: 26, cursor: "pointer" }}>×</button>
        </div>
        <p style={{ color: "#bbb", fontSize: 14, lineHeight: 1.6 }}>Your account is authenticated by Xedruo Identity. You will continue directly in Xedrion AI.</p>
        {error && <p role="alert" style={{ background: "#51252b", padding: 10, borderRadius: 8, fontSize: 13 }}>{error}</p>}
        {step === "start" && <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
          <button type="button" onClick={() => setStep("login")} style={buttonStyle}>Continue login</button>
          <button type="button" onClick={() => setStep("register")} style={{ ...buttonStyle, border: 0, background: "#2563eb" }}>Create account</button>
        </div>}
        {step === "login" && <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
          <button type="button" disabled={busy} onClick={() => void google()} style={{ ...buttonStyle, background: "#fff", color: "#171717" }}>{busy ? "Connecting…" : "Continue with Gmail"}</button>
          <div style={{ textAlign: "center", color: "#aaa", fontSize: 12 }}>OR</div>
          <form onSubmit={idLogin} style={{ display: "grid", gap: 10 }}>
            <input required aria-label="Xedruo ID" value={xedruoId} onChange={(event) => setXedruoId(event.target.value)} placeholder="Xedruo ID" style={fieldStyle} />
            <input required aria-label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" style={fieldStyle} />
            <button type="submit" disabled={busy} style={{ ...buttonStyle, border: 0, background: "#2563eb" }}>{busy ? "Signing in…" : "Continue with Xedruo ID"}</button>
          </form>
          <button type="button" onClick={() => { setError(""); setStep("register"); }} style={{ border: 0, background: "transparent", color: "#9bbcff", padding: 8 }}>Create account instead</button>
        </div>}
        {step === "register" && <div style={{ display: "grid", gap: 12, marginTop: 20 }}>
          <p style={{ color: "#ccc", fontSize: 13 }}>Create your account with Gmail. If you are new to Xedruo, your identity setup will continue on this Xedrion AI page.</p>
          <button type="button" disabled={busy} onClick={() => void google()} style={{ ...buttonStyle, border: 0, background: "#2563eb" }}>{busy ? "Connecting…" : "Create account with Gmail"}</button>
          <button type="button" onClick={() => { setError(""); setStep("login"); }} style={{ border: 0, background: "transparent", color: "#9bbcff", padding: 8 }}>Already have an account? Continue login</button>
        </div>}
      </section>
    </div>
  );
}
