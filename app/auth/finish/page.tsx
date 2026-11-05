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
    const finish = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session?.user) throw new Error("Google sign-in did not create an active session.");

        const { data: identity, error: identityError } = await supabase
          .from("xedruo_identity")
          .select("xedruo_id,phone_e164,legal_name")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (identityError) throw identityError;
        if (cancelled) return;

        if (!identity?.xedruo_id || !identity?.phone_e164 || !identity?.legal_name) {
          router.replace("/onboarding");
          return;
        }
        router.replace("/");
      } catch (error) {
        if (!cancelled) {
          const detail = error instanceof Error ? error.message : "Please try signing in again.";
          setMessage("Sign-in could not be completed: " + detail);
        }
      }
    };

    void finish();
    return () => { cancelled = true; };
  }, [params, router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 }}>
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
