"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

const shell = { minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 } as const;

export default function AuthFinish() {
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in securely…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const supabase = getSupabaseBrowserClient();
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");
    const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (oauthError) {
      setMessage("Google sign-in was cancelled or could not be completed. Please try again.");
      return;
    }
    if (!code) {
      setMessage("Sign-in did not return a valid confirmation code. Please try again.");
      return;
    }
    void supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      window.history.replaceState({}, "", url.pathname);
      if (error) throw error;
      router.replace("/");
    }).catch(() => {
      setMessage("Sign-in could not be completed. Please start again.");
    });
  }, [router]);

  return (
    <main style={shell}>
      <div style={{ textAlign: "center" }}>
        <p>{message}</p>
        {message !== "Signing you in securely…" && <Link href="/" style={{ color: "#9bbcff" }}>Back to Xedrion AI</Link>}
      </div>
    </main>
  );
}
