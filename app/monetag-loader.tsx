"use client";

import { useEffect } from "react";

/**
 * Clean up the old MultiTag service worker. The current In-Page Push
 * bootstrap for zone 12130541 is included once in app/layout.tsx.
 */
export default function MonetagLoader() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        const workerUrl =
          registration.active?.scriptURL ||
          registration.waiting?.scriptURL ||
          registration.installing?.scriptURL ||
          "";

        if (workerUrl.includes("/sw.js") || workerUrl.includes("3nbf4.com")) {
          void registration.unregister();
        }
      }
    }).catch((error) => {
      console.error("Could not remove the old ad service worker:", error);
    });
  }, []);

  return null;
}
