"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";


export default function LegacySsoRoute() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/");
  }, [router]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#212121", color: "#f5f5f5", fontFamily: "sans-serif", padding: 24 }}>
      <p>Opening Xedrion AI…</p>
    </main>
  );
}
