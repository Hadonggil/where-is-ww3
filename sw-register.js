(() => {
  if (typeof window === "undefined" || window.__WW3_SW_REG_INIT__) return;
  window.__WW3_SW_REG_INIT__ = true;

  const RECOVER_KEY = "ww3_chunk_recover_ts";
  const RECOVER_COOLDOWN_MS = 30000;

  function triggerOneTimeRecovery() {
    try {
      const last = Number(window.sessionStorage.getItem(RECOVER_KEY) || "0");
      const now = Date.now();
      if (now - last < RECOVER_COOLDOWN_MS) return;
      window.sessionStorage.setItem(RECOVER_KEY, String(now));
    } catch {
      // sessionStorage unavailable (private mode); avoid reload loop
      return;
    }

    const cleanupTasks = [];
    if ("caches" in window && window.caches?.keys) {
      cleanupTasks.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => {})
      );
    }
    if ("serviceWorker" in navigator && navigator.serviceWorker?.getRegistrations) {
      cleanupTasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.update().catch(() => {}))))
          .catch(() => {})
      );
    }

    Promise.all(cleanupTasks).finally(() => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("_r", String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    });
  }

  // Self-heal if a stale cached HTML shell references a 404 hashed bundle under /assets/
  window.addEventListener(
    "error",
    (event) => {
      const target = event && event.target;
      if (!target || target === window) return;
      const tag = String(target.tagName || "").toUpperCase();
      if (tag !== "SCRIPT" && tag !== "LINK") return;
      const ref = String(target.src || target.href || "");
      if (/\/assets\/[^/?#]+\.(?:js|css)(?:[?#]|$)/i.test(ref)) {
        triggerOneTimeRecovery();
      }
    },
    true
  );

  // Clean up one-time cache-buster query param after a successful boot
  try {
    const cleanUrl = new URL(window.location.href);
    if (cleanUrl.searchParams.has("_r")) {
      cleanUrl.searchParams.delete("_r");
      window.history.replaceState(null, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }
  } catch {
    // ignore history errors
  }

  if (
    "serviceWorker" in navigator &&
    (window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }
})();
