/**
 * WHERE IS WW3? — Core Dynamic Module & CDN Loader (Strict TypeScript, SRI & Toast Feedback)
 * Extracted from app.js to decouple lazy asset loading from application state.
 */
import type { LoaderOptions } from "../../types/contracts.d.ts";

interface LoaderMeta {
  tabId: string | null;
  shortEn: string;
  shortKo: string;
  labelEn: string;
  labelKo: string;
}

(() => {
  const cache = new Map<string, Promise<unknown>>();
  const resolvedKeys = new Set<string>();
  const activeLoads = new Map<string, LoaderMeta>();
  let toastEl: HTMLDivElement | null = null;
  let lastFailedRetry: (() => void) | null = null;

  const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
  const LEAFLET_CSS_SRI = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H";
  const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
  const LEAFLET_JS_SRI = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH";
  const LWC_JS = "https://unpkg.com/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js";
  const LWC_JS_SRI = "sha384-stKllnUqA9AD0gsKCuUtf5XlqAW7PwIgDagoNsTWkjkBmJ/GZ/uHTgEBxdLV2VSK";

  function isKoUi(): boolean {
    return document.documentElement.lang === "ko";
  }

  function ensureToastEl(): HTMLDivElement {
    if (toastEl && document.body.contains(toastEl)) return toastEl;
    toastEl = document.createElement("div");
    toastEl.id = "ww3-loader-toast";
    toastEl.className = "ww3-loader-toast is-hidden";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.body.appendChild(toastEl);
    return toastEl;
  }

  function hideToast(): void {
    if (!toastEl) return;
    toastEl.classList.add("is-hidden");
    toastEl.classList.remove("is-error");
    toastEl.innerHTML = "";
  }

  function showLoadingToast(meta: LoaderMeta): void {
    const node = ensureToastEl();
    const text = isKoUi() ? meta.labelKo : meta.labelEn;
    node.classList.remove("is-hidden", "is-error");
    node.innerHTML = `<span class="ww3-loader-spin" aria-hidden="true"></span><span class="ww3-loader-msg"></span>`;
    const msgEl = node.querySelector(".ww3-loader-msg");
    if (msgEl) msgEl.textContent = text;
  }

  function showErrorToast(meta: LoaderMeta, retryFn: () => void): void {
    const node = ensureToastEl();
    lastFailedRetry = retryFn;
    const ko = isKoUi();
    const label = ko ? meta.shortKo : meta.shortEn;
    node.classList.remove("is-hidden");
    node.classList.add("is-error");
    node.innerHTML = `
      <span class="ww3-loader-msg"></span>
      <button type="button" class="ww3-loader-retry">${ko ? "다시 시도" : "Retry"}</button>
      <button type="button" class="ww3-loader-close" aria-label="${ko ? "닫기" : "Dismiss"}">✕</button>
    `;
    const msgEl = node.querySelector(".ww3-loader-msg");
    if (msgEl) {
      msgEl.textContent = ko
        ? `${label} 로드 실패 · 네트워크를 확인해 주세요`
        : `Failed to load ${label} · Check connection`;
    }
    node.querySelector(".ww3-loader-retry")?.addEventListener("click", () => {
      const fn = lastFailedRetry;
      lastFailedRetry = null;
      hideToast();
      if (typeof fn === "function") fn();
    });
    node.querySelector(".ww3-loader-close")?.addEventListener("click", () => {
      lastFailedRetry = null;
      hideToast();
    });
  }

  function setTabLoadingState(tabId: string | null, loading: boolean): void {
    if (!tabId) return;
    const panel = document.getElementById(tabId);
    if (panel) panel.classList.toggle("is-module-loading", Boolean(loading));
  }

  function cached(key: string, factory: () => Promise<unknown> | unknown): Promise<unknown> {
    if (!cache.has(key)) {
      const p = Promise.resolve()
        .then(factory)
        .catch((err: unknown) => {
          cache.delete(key);
          throw err;
        });
      cache.set(key, p);
    }
    return cache.get(key) as Promise<unknown>;
  }

  function tracked(
    key: string,
    meta: LoaderMeta,
    factory: () => Promise<unknown> | unknown,
    opts: LoaderOptions = {}
  ): Promise<unknown> {
    if (resolvedKeys.has(key)) return Promise.resolve();
    const silent = Boolean(opts?.silent);
    let revealTimer: number | null = null;
    if (!silent) {
      activeLoads.set(key, meta);
      revealTimer = window.setTimeout(() => {
        if (activeLoads.has(key)) {
          setTabLoadingState(meta.tabId, true);
          showLoadingToast(meta);
        }
      }, 120);
    }
    return cached(key, factory)
      .then((val) => {
        resolvedKeys.add(key);
        if (revealTimer !== null) window.clearTimeout(revealTimer);
        activeLoads.delete(key);
        setTabLoadingState(meta.tabId, false);
        if (!silent) {
          const next = activeLoads.values().next().value;
          if (next) showLoadingToast(next);
          else if (!toastEl?.classList.contains("is-error")) hideToast();
        }
        return val;
      })
      .catch((err: unknown) => {
        if (revealTimer !== null) window.clearTimeout(revealTimer);
        activeLoads.delete(key);
        setTabLoadingState(meta.tabId, false);
        if (!silent) {
          showErrorToast(meta, () => {
            tracked(key, meta, factory, opts).catch(() => {});
          });
        }
        throw err;
      });
  }

  function loadStylesheet(href: string, integrity?: string): Promise<unknown> {
    return cached(
      `css:${href}`,
      () =>
        new Promise<void>((resolve, reject) => {
          if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) {
            resolve();
            return;
          }
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = href;
          if (integrity) {
            link.integrity = integrity;
            link.crossOrigin = "anonymous";
          }
          link.onload = () => resolve();
          link.onerror = () => reject(new Error(`Failed to load stylesheet: ${href}`));
          document.head.appendChild(link);
        })
    );
  }

  function loadScript(src: string, integrity?: string): Promise<unknown> {
    return cached(
      `js:${src}`,
      () =>
        new Promise<void>((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) {
            resolve();
            return;
          }
          const script = document.createElement("script");
          script.src = src;
          script.async = true;
          if (integrity) {
            script.integrity = integrity;
            script.crossOrigin = "anonymous";
          }
          script.onload = () => resolve();
          script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
          document.body.appendChild(script);
        })
    );
  }

  function ensureLeaflet(): Promise<unknown> {
    return cached("lib:leaflet", () =>
      Promise.all([
        loadStylesheet(LEAFLET_CSS, LEAFLET_CSS_SRI),
        window.L ? Promise.resolve() : loadScript(LEAFLET_JS, LEAFLET_JS_SRI),
      ])
    );
  }

  function ensureLightweightCharts(): Promise<unknown> {
    return cached("lib:lwc", () =>
      window.LightweightCharts ? Promise.resolve() : loadScript(LWC_JS, LWC_JS_SRI)
    );
  }

  function ensureMapModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:map",
      {
        tabId: "tab-map",
        shortEn: "World Map",
        shortKo: "세계지도",
        labelEn: "Loading world map & forces...",
        labelKo: "세계지도 · 군사력 모듈 불러오는 중...",
      },
      () => ensureLeaflet().then(() => (window.WW3Map ? undefined : loadScript("./map.js?v=20261283"))),
      opts
    );
  }

  function ensureSheltersModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:shelters",
      {
        tabId: "tab-prep",
        shortEn: "Shelter Finder",
        shortKo: "대피소 탐색기",
        labelEn: "Loading nearby shelter finder...",
        labelKo: "주변 대피소 탐색기 불러오는 중...",
      },
      () => Promise.all([ensureLeaflet(), loadScript("./shelters.js?v=20261214")]),
      opts
    );
  }

  function ensureMarketDossierModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:market-dossier",
      {
        tabId: null,
        shortEn: "Market Dossier",
        shortKo: "종목 도시에",
        labelEn: "Loading market dossier & charts...",
        labelKo: "종목 도시에 · 차트 불러오는 중...",
      },
      () =>
        ensureLightweightCharts().then(() =>
          window.WW3MarketDossier ? undefined : loadScript("./market-dossier.js?v=20261321")
        ),
      opts
    );
  }

  function ensureWargameModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:wargame",
      {
        tabId: "tab-simulator",
        shortEn: "Strategic Wargame",
        shortKo: "전략 워게임",
        labelEn: "Loading strategic wargame...",
        labelKo: "전략 워게임 모듈 불러오는 중...",
      },
      () => (window.WW3Wargame ? Promise.resolve() : loadScript("./wargame.js?v=20261206")),
      opts
    );
  }

  function ensureCommunityModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:community",
      {
        tabId: "tab-warroom",
        shortEn: "Community",
        shortKo: "커뮤니티",
        labelEn: "Loading community & auth...",
        labelKo: "커뮤니티 · 로그인 모듈 불러오는 중...",
      },
      () => {
        const url = new URL("/community.js?v=20261321", window.location.origin).href;
        return import(/* @vite-ignore */ url).then(() => window.WW3Community?.ready);
      },
      opts
    );
  }

  function ensureArsenalModule(opts?: LoaderOptions): Promise<unknown> {
    return tracked(
      "mod:arsenal",
      {
        tabId: "tab-arsenal",
        shortEn: "Weapons & Warfare",
        shortKo: "무기 · 현대전",
        labelEn: "Loading weapons arsenal...",
        labelKo: "무기 도감 · 현대전 모듈 불러오는 중...",
      },
      () => (window.WW3Arsenal ? Promise.resolve() : loadScript("./arsenal.js?v=20261329")),
      opts
    );
  }

  window.WW3Loader = {
    ensureLeaflet,
    ensureLightweightCharts,
    ensureMapModule,
    ensureSheltersModule,
    ensureMarketDossierModule,
    ensureWargameModule,
    ensureCommunityModule,
    ensureArsenalModule,
  };
})();
