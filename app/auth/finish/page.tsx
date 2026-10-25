"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

function AuthFinishContent() {
  const params = useSearchParams();
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in securely…");

  useEffect(() => {
    const code = params.get("code");
    if (!code) {
      setMessage("The Google sign-in link is missing. Please try again.");
      return;
    }

    let cancelled = false;
    getSupabaseBrowserClient().auth.exchangeCodeForSession(code).then(({ error }) => {
      if (cancelled) return;
      if (error) {
        setMessage("Sign-in failed: " + error.message);
        return;
      }
      router.replace("/");
    });

    return () => {
      cancelled = true;
    };
  }, [params, router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif" }}>
      <p>{message}</p>
    </main>
  );
}

export default function AuthFinish() {
  return (
    <Suspense fallback={<main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif" }}><p>Finishing sign-in…</p></main>}>
      <AuthFinishContent />
    </Suspense>
  );
}
