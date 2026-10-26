"use client";

import { useEffect } from "react";
import Script from "next/script";

export default function MonetagLoader() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("Monetag service worker registration failed:", error);
      });
    }
  }, []);

  return (
    <Script
      src="https://quge5.com/88/tag.min.js"
      data-zone="302446"
      strategy="afterInteractive"
      data-cfasync="false"
    />
  );
}
