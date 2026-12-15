const CACHE_NAME = "ww3-shell-v22";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/theme-institutional.css",
  "/src/core/i18n-base.js",
  "/src/core/formatters.js",
  "/src/core/loader.js",
  "/src/core/live-telemetry.js",
  "/src/data/readiness-catalog.js",
  "/src/data/domain-presets.js",
  "/src/features/reports.js",
  "/src/features/ai-analyst.js",
  "/src/features/war-markets.js",
  "/src/features/readiness-planner.js",
  "/src/features/survival-prep.js",
  "/src/features/simulator.js",
  "/src/features/signals.js",
  "/src/features/overview-hero.js",
  "/src/features/civilian-brief.js",
  "/i18n-eu.js",
  "/i18n-me.js",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/data/tension.json",
  "/data/supplies.json",
  "/data/supply_media.json",
  "/data/scoring_rubric.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Live APIs: always prefer network, fall back to cache if offline
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Navigation / HTML shell: bypass HTTP cache so fresh Vercel deployments never serve stale chunk refs
  const isHtmlNav =
    req.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname === "/index.html" ||
    /\.html$/i.test(url.pathname);

  if (isHtmlNav) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const direct = await caches.match(req);
          if (direct) return direct;
          return (await caches.match("/")) || (await caches.match("/index.html"));
        })
    );
    return;
  }

  // JS, CSS, and JSON: network-first; if a hashed /assets/* bundle 404s (deployment skew),
  // evict any cached HTML shell so a reload immediately picks up the live manifest.
  const isCodeOrData = /\.(?:js|css|json)$/i.test(url.pathname);

  if (isCodeOrData) {
    const isHashedAsset = url.pathname.startsWith("/assets/");
    event.respondWith(
      fetch(req, isHashedAsset ? undefined : { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          } else if (isHashedAsset && res && res.status === 404) {
            caches
              .open(CACHE_NAME)
              .then((cache) => Promise.all([cache.delete("/"), cache.delete("/index.html")]))
              .catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const direct = await caches.match(req);
          return direct || undefined;
        })
    );
    return;
  }

  // Static media (icons, supply/weapon photos, fonts): stale-while-revalidate for fast offline loading
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
