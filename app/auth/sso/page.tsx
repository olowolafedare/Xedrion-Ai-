"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

function SsoContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [message, setMessage] = useState("Connecting your Xedruo account to Xedrion AI…");

  useEffect(() => {
    let active = true;
    const finish = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const accessToken = hash.get("access_token");
        const refreshToken = hash.get("refresh_token");

        if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }

        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!session?.user) throw new Error("The platform did not provide an active Xedruo session. Please sign in again.");

        const { data: identity, error: identityError } = await supabase
          .from("xedruo_identity")
          .select("xedruo_id,phone_e164")
          .eq("user_id", session.user.id)
          .maybeSingle();
        if (identityError) throw identityError;
        if (!active) return;

        if (!identity?.xedruo_id || !identity?.phone_e164) {
          router.replace("/onboarding");
          return;
        }
        router.replace("/");
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Xedruo sign-in could not be completed.");
      }
    };
    void finish();
    return () => { active = false; };
  }, [params, router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 }}>
      <div style={{ maxWidth: 460, textAlign: "center" }}>
        <strong style={{ letterSpacing: 2 }}>XEDRION AI</strong>
        <p>{message}</p>
        <Link href="/" style={{ color: "#c4b5fd" }}>Return to Xedrion AI</Link>
      </div>
    </main>
  );
}

export default function AuthSso() {
  return (
    <Suspense fallback={<main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5" }}>Connecting…</main>}>
      <SsoContent />
    </Suspense>
  );
}
