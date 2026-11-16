"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createXedruoAuth } from "@/src/lib/xedruo-auth-client";

const shell = { minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 } as const;

export default function AuthFinish() {
  const router = useRouter();
  const [message, setMessage] = useState("Completing your Xedruo sign-in…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void createXedruoAuth({ companySlug: "xedrion-ai", callbackPath: "/auth/finish" }).handleCallback()
      .then(() => router.replace("/"))
      .catch((error) => {
        // Surface only safe diagnostic metadata. Never display or log OAuth codes,
        // PKCE verifiers, tokens, cookies, email addresses, or personal details.
        if (error instanceof Error) {
          const diagnostic = error as Error & { code?: string; status?: number };
          const details = [
            diagnostic.code ? "Code: " + diagnostic.code : "",
            typeof diagnostic.status === "number" ? "HTTP: " + diagnostic.status : "",
          ].filter(Boolean).join(" · ");
          setMessage(error.message + (details ? " (" + details + ")" : ""));
        } else {
          setMessage("Sign-in could not be completed. Please start again.");
        }
      });
  }, [router]);

  return (
    <main style={shell}>
      <div style={{ textAlign: "center" }}>
        <p>{message}</p>
        {message !== "Completing your Xedruo sign-in…" && <Link href="/" style={{ color: "#9bbcff" }}>Back to Xedrion AI</Link>}
      </div>
    </main>
  );
}
