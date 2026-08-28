/* Kameti online-only shell service worker.
 *
 * Policy:
 * - Versioned CACHE_NAME — bump PWA_CACHE_VERSION / CACHE_VERSION together.
 * - Never cache Supabase hosts, /auth paths, API-ish paths, or non-GET.
 * - Navigations: network-first; offline fallback → /offline.html.
 * - Static /_next/static/* and icons: stale-while-revalidate.
 * - Default: network-only.
 * - No background sync, no mutation queue.
 */
const CACHE_VERSION = "v1";
const CACHE_NAME = `kameti-shell-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

function isNeverCacheRequest(request, url) {
  if (request.method !== "GET") {
    return true;
  }

  const host = url.hostname.toLowerCase();
  // Never cache Supabase (or any *.supabase.*) authenticated/API traffic.
  if (host.includes("supabase")) {
    return true;
  }

  const path = url.pathname.toLowerCase();
  // Never cache auth routes or API-ish paths.
  if (
    path.includes("/auth") ||
    path.startsWith("/api/") ||
    path.includes("/rest/v1") ||
    path.includes("/functions/v1")
  ) {
    return true;
  }

  return false;
}

function isNavigationRequest(request) {
  return request.mode === "navigate" ||
    (request.method === "GET" &&
      request.headers.get("accept")?.includes("text/html"));
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/offline.html" ||
    url.pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(PRECACHE_URLS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("kameti-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (isNeverCacheRequest(request, url)) {
    // Network-only for mutations, auth, and Supabase.
    return;
  }

  if (isNavigationRequest(request)) {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          return fresh;
        } catch {
          const cache = await caches.open(CACHE_NAME);
          const offline = await cache.match("/offline.html");
          return (
            offline ??
            new Response("Offline", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }
      })(),
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              void cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached);
        return cached ?? networkPromise;
      })(),
    );
    return;
  }

  // Default: network-only (no cache).
});
