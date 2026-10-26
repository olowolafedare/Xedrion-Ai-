"use client";

import { useEffect } from "react";

/**
 * Load the user's Monetag In-Page Push tag without adding a service worker
 * or restoring the old MultiTag integration.
 */
export default function MonetagLoader() {
  useEffect(() => {
    const selector = 'script[data-zone="12130541"][src="https://nap5k.com/tag.min.js"]';
    if (!document.querySelector(selector)) {
      const script = document.createElement("script");
      script.dataset.zone = "12130541";
      script.src = "https://nap5k.com/tag.min.js";
      script.async = true;
      (document.body || document.documentElement).appendChild(script);
    }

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
