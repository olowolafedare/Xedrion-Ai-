"use client";

import { useEffect } from "react";

/**
 * The previous Multitag script and service worker could trigger intrusive
 * full-screen ad formats. Keep the chat usable while those formats are
 * replaced with controlled, dismissible placements.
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
