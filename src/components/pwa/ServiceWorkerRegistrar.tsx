"use client";

import { useEffect } from "react";

function shouldRegisterServiceWorker(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  if (!("serviceWorker" in navigator)) {
    return false;
  }
  // Skip under Vitest / automated unit tests.
  if (typeof process !== "undefined" && process.env.VITEST) {
    return false;
  }
  if (process.env.NODE_ENV === "test") {
    return false;
  }
  return true;
}

/** Registers the online-only shell service worker (production and local verification). */
export function ServiceWorkerRegistrar(): null {
  useEffect(() => {
    if (!shouldRegisterServiceWorker()) {
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        if (cancelled) {
          return;
        }
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      } catch (error: unknown) {
        console.error("Service worker registration failed.", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
