"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getXedruoAuth } from "@/lib/supabase-browser";

const shell = { minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 } as const;

export default function AuthFinish() {
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in securely…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const auth = getXedruoAuth();
    auth
      .handleCallback() // exchanges the PKCE code, then asks the Xedruo gateway for access
      .then((access) => router.replace(auth.nextPath(access)))
      .catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : "Sign-in could not be completed. Please try again.");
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
