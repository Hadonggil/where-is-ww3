import type { TensionData, WW3LoaderApi } from "../../types/contracts";

interface CustomScenarioItem {
  id: string;
  title: string;
  delta: number;
  selected: boolean;
  superpower: boolean;
  impactType: string;
}

interface AppShellState {
  lang: string;
  activeTab: string;
  data: (TensionData & {
    what_if_scenarios?: Array<{ id: string; [key: string]: unknown }>;
  }) | null;
  selectedScenarios: Set<string>;
  customScenarios: CustomScenarioItem[];
  theaterFilter: string;
  searchQuery: string;
  reportsFilterTheater: string;
  reportsFilterOrg: string;
  reportsSearch: string;
  reportsLiveLoaded: boolean;
  reportsLiveAttempted?: boolean;
}

interface AppShellDeps {
  state?: AppShellState;
  dirtyTabs?: Set<string>;
  themeKey?: string;
  langKey?: string;
  el?: (id: string) => HTMLElement | null;
  clamp?: (val: number, min: number, max: number) => number;
  WW3Loader?: WW3LoaderApi;
  updateAlertToggleUi?: () => void;
  updateSfxToggleUi?: () => void;
  playTacSound?: (type?: string) => void;
  resolveTabFromLocation?: () => string;
  syncUrlState?: (pushHistory?: boolean) => void;
  syncRouteSeoMeta?: (tab: string) => void;
  fetchLiveReports?: (force?: boolean) => void;
  renderMarketTape?: () => void;
  renderTrendingTopics?: () => void;
  renderTodayDeltaStrip?: () => void;
  renderHero?: () => void;
  renderCivilianClarityBrief?: () => void;
  renderWatchlistCheckinSection?: () => void;
  renderReadinessQuickCheck?: () => void;
  renderReturnToTodayBanner?: () => void;
  renderDialBenchmarks?: () => void;
  renderJ2Watchlist?: () => void;
  renderOverviewWarRoom?: () => void;
  renderMarkers?: () => void;
  renderTrendSparkline?: () => void;
  renderTheatersAndChannels?: () => void;
  renderSignals?: () => void;
  renderReports?: () => void;
  renderWarMarketsBoard?: () => void;
  renderSimulator?: () => void;
  renderSurvivalPrep?: () => void;
  renderCommHud?: () => void;
}

(() => {
  let deps: AppShellDeps = {};
  const SUPPORTED_LANGS: string[] = ["en", "ko"];
  const tabScrollPos = new Map<string, number>();
  const defaultDirtyTabs = new Set<string>([
    "overview",
    "signals",
    "reports",
    "markets",
    "simulator",
    "prep",
    "map",
  ]);

  function getI18n(): Record<string, Record<string, string>> {
    return (window.WW3I18nBase?.I18N || { en: {}, ko: {} }) as Record<string, Record<string, string>>;
  }

  function getEl(id: string): HTMLElement | null {
    return deps.el ? deps.el(id) : document.getElementById(id);
  }

  function getClamp(val: number, min: number, max: number): number {
    if (deps.clamp) return deps.clamp(val, min, max);
    return Math.min(max, Math.max(min, val));
  }

  function getDirtyTabs(): Set<string> {
    return deps.dirtyTabs || defaultDirtyTabs;
  }

  function init(config: AppShellDeps = {}): void {
    deps = config || {};
    hydrateLocalePacks();
  }

  function getDefconLevel(score: unknown): number {
    const s = Number(score) || 0;
    if (s >= 85) return 1;
    if (s >= 65) return 2;
    if (s >= 45) return 3;
    if (s >= 25) return 4;
    return 5;
  }

  function formatDistanceToOutbreak(score: number): string {
    const lang = deps.state?.lang || "en";
    const i18n = getI18n();
    const remaining = Math.max(0, 100 - getClamp(score, 0, 100));
    if (remaining <= 0.05) {
      return i18n[lang]?.outbreakReached || i18n.en?.outbreakReached || "WW3 OUTBREAK THRESHOLD REACHED";
    }
    return lang === "ko"
      ? `선전포고(100p)까지 ${remaining.toFixed(1)}p 남음`
      : `${remaining.toFixed(1)} PTS TO WW3 DECLARATION`;
  }

  function getVerdictForScore(score: number): [string, string] {
    const lang = deps.state?.lang || "en";
    if (lang === "ko") {
      if (score >= 98)
        return ["3차 세계대전 개전 · 선전포고 임계 도달", "전면전 임계선(100p) 도달. 강대국 간 선전포고 및 직접 충돌이 현실화된 상태입니다."];
      if (score >= 85)
        return ["DEFCON 1 · 개전 직전 (총동원 단계)", "1939년 개전 전야 수준입니다. 비상 물자, 대피 경로 및 가족 연락망을 즉시 점검하세요."];
      if (score >= 65)
        return ["DEFCON 2 · 강대국 직접 대치 국면", "쿠바 미사일 위기급 대치 국면입니다. 연료·현금·비상식량 점검이 필요한 경고 구간입니다."];
      if (score >= 45)
        return ["DEFCON 3 · 대규모 지역전 격화", "2022년 우크라이나 침공 당시 수준의 충격파입니다. 에너지·해협 봉쇄 여부를 예의주시하세요."];
      if (score >= 25)
        return ["DEFCON 4 · 국지전 지속 (전면전 여유 구간)", "다중 전선에서 국지전과 군비 경쟁이 진행 중이나, 3차 대전(100p)까지는 아직 상당한 여력이 있습니다."];
      return ["DEFCON 5 · 글로벌 평화 상태", "강대국 간 직접 충돌 징후가 거의 없는 평시 상태입니다. 안심하고 일상을 유지하세요."];
    }
    if (score >= 98)
      return ["WW3 OUTBREAK · FORMAL DECLARATION", "100p threshold reached. Great-power war declarations & direct strategic clash active."];
    if (score >= 85)
      return ["DEFCON 1 · IMMINENT WAR DECLARATION", "Eve of global war (1939 level). Mobilization & nuclear posture near breaking point."];
    if (score >= 65)
      return ["DEFCON 2 · SUPERPOWER BRINKMANSHIP", "Cuban-Missile-grade standoff. Direct great-power confrontation & nuclear signaling."];
    if (score >= 45)
      return ["DEFCON 3 · MAJOR REGIONAL ESCALATION", "2022 Ukraine-scale shockwaves. Multi-theater kinetic strikes & supply-route disruption."];
    if (score >= 25)
      return ["DEFCON 4 · CONTAINED PROXY FRICTION", "Regional wars & arms buildup continue, but ~60 points of headroom remain before WW3."];
    return ["DEFCON 5 · GLOBAL PEACETIME", "Rare planetary calm. Great-power channels open; outbreak risk remains minimal."];
  }

  function formatRelativeTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "--";
    const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    const isKo = (deps.state?.lang || "en") === "ko";
    if (diffSec < 60) return isKo ? "방금 전" : "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return isKo ? `${diffMin}분 전` : `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return isKo ? `${diffHr}시간 전` : `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return isKo ? `${diffDay}일 전` : `${diffDay}d ago`;
  }

  function applyTheme(theme: unknown): void {
    const resolved = theme === "light" ? "light" : "dark";
    const themeKey = deps.themeKey || "ww3-theme";
    document.documentElement?.setAttribute?.("data-theme", resolved);
    try {
      localStorage.setItem(themeKey, resolved);
    } catch {}
    document.querySelectorAll?.("[data-theme-val]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.classList.toggle("is-active", htmlBtn.dataset?.themeVal === resolved);
    });
    const quickThemeBtn = getEl("btn-theme-quick");
    if (quickThemeBtn) {
      quickThemeBtn.textContent = resolved === "light" ? "LIGHT" : "DARK";
      quickThemeBtn.setAttribute("aria-pressed", String(resolved === "light"));
      quickThemeBtn.dataset.currentTheme = resolved;
    }
    if (deps.state?.data) deps.renderTrendSparkline?.();
    if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("ww3:themechange", { detail: { theme: resolved } }));
    }
  }

  function resolveSupportedLang(raw: unknown): string {
    const i18n = getI18n();
    const code = String(raw || "").toLowerCase().trim().split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(code) && i18n[code] ? code : "en";
  }

  function detectInitialLang(): string {
    const langKey = deps.langKey || "ww3-lang";
    const i18n = getI18n();
    try {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      if (urlLang) return resolveSupportedLang(urlLang);
    } catch {}
    try {
      const saved = localStorage.getItem(langKey);
      if (saved) return resolveSupportedLang(saved);
    } catch {}
    try {
      const primary = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || "en";
      const code = String(primary).toLowerCase().split(/[-_]/)[0];
      if (SUPPORTED_LANGS.includes(code) && i18n[code]) return code;
    } catch {}
    return "en";
  }

  function registerLocalePack(code: unknown, dictObj: Record<string, string> | null | undefined): boolean {
    const norm = String(code || "").toLowerCase().trim();
    if (!norm || !dictObj || typeof dictObj !== "object") return false;
    const i18n = getI18n();
    i18n[norm] = { ...(i18n.en || {}), ...(i18n[norm] || {}), ...dictObj };
    if (!SUPPORTED_LANGS.includes(norm)) SUPPORTED_LANGS.push(norm);
    return true;
  }

  function hydrateLocalePacks(): void {
    if (window.WW3_I18N_PACKS && typeof window.WW3_I18N_PACKS === "object") {
      Object.entries(window.WW3_I18N_PACKS).forEach(([k, v]) => registerLocalePack(k, v));
    }
  }

  hydrateLocalePacks();

  function applyLang(lang: unknown): void {
    const state = deps.state;
    const langKey = deps.langKey || "ww3-lang";
    const resolved = resolveSupportedLang(lang);
    if (state) state.lang = resolved;
    document.documentElement?.setAttribute?.("lang", resolved);
    document.documentElement?.setAttribute?.("dir", resolved === "ar" ? "rtl" : "ltr");
    try {
      localStorage.setItem(langKey, resolved);
    } catch {}
    if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("ww3:langchange", { detail: { lang: resolved } }));
    }
    document.querySelectorAll?.("[data-lang]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.classList.toggle("is-active", htmlBtn.dataset?.lang === resolved);
    });
    const langCodeEl = getEl("lang-current-code");
    if (langCodeEl) langCodeEl.textContent = resolved.toUpperCase();

    const i18n = getI18n();
    const dict = { ...(i18n.en || {}), ...(i18n[resolved] || {}) };
    const subtitleEl = getEl("site-subtitle");
    if (subtitleEl && dict.subtitle) subtitleEl.textContent = dict.subtitle;
    const dialLeft = getEl("dial-label-left");
    if (dialLeft && dict.dialLeft) dialLeft.textContent = dict.dialLeft;
    const dialRight = getEl("dial-label-right");
    if (dialRight && dict.dialRight) dialRight.textContent = dict.dialRight;
    const scaleLeft = getEl("scale-label-left");
    if (scaleLeft && dict.scaleLeft) scaleLeft.textContent = dict.scaleLeft;
    const scaleRight = getEl("scale-label-right");
    if (scaleRight && dict.scaleRight) scaleRight.textContent = dict.scaleRight;
    const feedbackBtn = getEl("btn-open-feedback");
    if (feedbackBtn) feedbackBtn.textContent = resolved === "ko" ? "피드백 보내기" : "Send Feedback";

    document.querySelectorAll?.("[data-i18n]").forEach((node) => {
      const htmlNode = node as HTMLElement;
      const key = htmlNode.dataset?.i18n;
      if (key && dict[key]) htmlNode.textContent = dict[key];
    });
    document.querySelectorAll?.("[data-i18n-placeholder]").forEach((node) => {
      const htmlNode = node as HTMLElement;
      const key = htmlNode.dataset?.i18nPlaceholder;
      if (key && dict[key]) htmlNode.setAttribute("placeholder", dict[key]);
    });
    document.querySelectorAll?.("[data-i18n-html]").forEach((node) => {
      const htmlNode = node as HTMLElement;
      const key = htmlNode.dataset?.i18nHtml;
      if (key && dict[key]) htmlNode.innerHTML = dict[key];
    });

    deps.updateAlertToggleUi?.();
    deps.updateSfxToggleUi?.();
    if (state?.data) renderAll();
  }

  function flushTabRender(tabName: string): void {
    const state = deps.state;
    const dirtyTabs = getDirtyTabs();
    if (!state?.data || !dirtyTabs.has(tabName)) return;
    dirtyTabs.delete(tabName);
    switch (tabName) {
      case "overview":
        deps.renderDialBenchmarks?.();
        deps.renderJ2Watchlist?.();
        deps.renderOverviewWarRoom?.();
        deps.renderMarkers?.();
        deps.renderTrendSparkline?.();
        deps.renderTheatersAndChannels?.();
        break;
      case "signals":
        deps.renderSignals?.();
        break;
      case "reports":
        deps.renderReports?.();
        break;
      case "markets":
        deps.renderWarMarketsBoard?.();
        break;
      case "simulator":
        deps.renderSimulator?.();
        break;
      case "prep":
        deps.renderSurvivalPrep?.();
        break;
      case "map":
        deps.renderTheatersAndChannels?.();
        break;
      default:
        break;
    }
  }

  function renderAll(): void {
    const state = deps.state;
    const dirtyTabs = getDirtyTabs();
    deps.renderMarketTape?.();
    deps.renderTrendingTopics?.();
    deps.renderTodayDeltaStrip?.();
    deps.renderHero?.();
    deps.renderCivilianClarityBrief?.();
    deps.renderWatchlistCheckinSection?.();
    deps.renderReadinessQuickCheck?.();
    deps.renderReturnToTodayBanner?.();
    ["overview", "signals", "reports", "markets", "simulator", "prep", "map"].forEach((t) => dirtyTabs.add(t));
    flushTabRender(state?.activeTab || "overview");
    deps.renderCommHud?.();
    if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("ww3:statechange"));
    }
  }

  function switchTab(tabName: string, updateUrl = true): void {
    const state = deps.state;
    if (!state) return;
    const loader = deps.WW3Loader || window.WW3Loader;
    const scrollToFronts = tabName === "theaters";
    const normalized = scrollToFronts ? "map" : tabName;
    const allowed = new Set(["overview", "map", "markets", "arsenal", "prep", "warroom", "signals", "reports", "simulator"]);
    if (normalized === "reports" && !state.reportsLiveLoaded && !state.reportsLiveAttempted) {
      deps.fetchLiveReports?.(false);
    }
    const resolved = allowed.has(normalized) ? normalized : "overview";
    const prevTab = state.activeTab;
    const tabChanged = resolved !== prevTab;
    if (tabChanged && prevTab) {
      tabScrollPos.set(prevTab, window.scrollY || 0);
    }
    if (updateUrl && tabChanged) {
      deps.playTacSound?.("click");
    }
    state.activeTab = resolved;
    if (document.body?.dataset) document.body.dataset.route = resolved;
    const tabsNav = document.querySelector?.(".tabs") as HTMLElement | null;
    const secondaryTabs = new Set(["markets", "arsenal", "simulator", "warroom"]);
    document.querySelectorAll?.(".tab-btn[data-tab]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      const active =
        htmlBtn.dataset?.tab === resolved ||
        (htmlBtn.dataset?.intelHub === "1" && (resolved === "signals" || resolved === "reports"));
      htmlBtn.classList.toggle("is-active", active);
      htmlBtn.setAttribute("aria-selected", String(active));
      if (active && !htmlBtn.classList.contains("is-menu-item") && window.innerWidth <= 960 && tabsNav) {
        const navRect = tabsNav.getBoundingClientRect();
        const btnRect = htmlBtn.getBoundingClientRect();
        if (btnRect.left < navRect.left + 2 || btnRect.right > navRect.right - 2) {
          htmlBtn.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        }
      }
    });
    const moreMenu = getEl("tabs-more-menu") as HTMLDetailsElement | null;
    const moreTrigger = getEl("tabs-more-trigger");
    if (moreTrigger) moreTrigger.classList.toggle("is-active", secondaryTabs.has(resolved));
    if (moreMenu && moreMenu.open) moreMenu.open = false;
    document.querySelectorAll?.(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.id !== `tab-${resolved}`);
    });
    const wantTrending = resolved === "overview" || resolved === "warroom";
    const hasTopics = Boolean(state.data?.trending_topics?.length);
    const showTrending = wantTrending && hasTopics;
    const subBar = getEl("subpage-status-bar");
    if (subBar) {
      subBar.classList.toggle("is-hidden", wantTrending);
    }
    const trendingBar = getEl("trending-topics-bar");
    if (trendingBar) {
      trendingBar.classList.toggle("is-hidden", !showTrending);
    }
    flushTabRender(resolved);
    if (resolved === "map") loader?.ensureMapModule?.().catch(() => {});
    else if (resolved === "arsenal") {
      loader?.ensureArsenalModule?.().then(() => {
        const arsenal = window.WW3Arsenal as { mount?: () => void } | undefined;
        arsenal?.mount?.();
      }).catch(() => {});
    } else if (resolved === "prep") loader?.ensureSheltersModule?.().catch(() => {});
    else if (resolved === "simulator") loader?.ensureWargameModule?.().catch(() => {});
    else if (resolved === "warroom") {
      loader?.ensureCommunityModule?.().catch(() => {});
      deps.fetchLiveReports?.(false);
      deps.renderCommHud?.();
    }
    if (updateUrl) {
      deps.syncUrlState?.(tabChanged);
      if (scrollToFronts) {
        const frontsEl = getEl("fronts-telemetry-section");
        if (frontsEl) {
          frontsEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (!tabChanged) {
        window.scrollTo?.({ top: 0, behavior: "smooth" });
      } else {
        const headerEl = document.querySelector?.(".header") as HTMLElement | null;
        const stickyAnchorY = headerEl ? Math.max(0, headerEl.offsetTop + headerEl.offsetHeight) : 0;
        if ((window.scrollY || 0) > stickyAnchorY) {
          window.scrollTo?.(0, stickyAnchorY);
        }
      }
    }
    deps.syncRouteSeoMeta?.(resolved);
    if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("ww3:tabchange", { detail: { tab: resolved } }));
    }
  }

  function resetSimulation(): void {
    const state = deps.state;
    if (!state) return;
    state.selectedScenarios.clear();
    state.customScenarios.forEach((c) => {
      c.selected = false;
    });
    renderAll();
    deps.syncUrlState?.();
  }

  function restoreUrlState(): void {
    const state = deps.state;
    if (!state) return;
    const params = new URLSearchParams(window.location.search);
    const rawScenarios = params.get("s");
    if (rawScenarios && state.data) {
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
      for (const id of rawScenarios.split(",").map((x) => x.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
    }
    const rawCustom = params.get("c");
    if (rawCustom) {
      const parsed: CustomScenarioItem[] = [];
      for (const chunk of rawCustom.split(";").slice(0, 5)) {
        const parts = chunk.split("|");
        if (parts.length >= 3) {
          const id = parts[0].trim() || `custom-${parsed.length + 1}`;
          const title = parts[1].trim().slice(0, 60);
          const delta = getClamp(Number.parseFloat(parts[2]), -25, 25);
          const selected = parts[3] !== "0";
          const superpower = parts[4] === "1";
          const impactType = ["energy", "finance", "global", "deesc"].includes(parts[5])
            ? parts[5]
            : delta < 0
              ? "deesc"
              : "global";
          if (title && !Number.isNaN(delta)) {
            parsed.push({ id, title, delta, selected, superpower, impactType });
          }
        }
      }
      state.customScenarios = parsed;
    }
    const requestedTab = deps.resolveTabFromLocation ? deps.resolveTabFromLocation() : "overview";
    const qTh = params.get("th");
    const qOrg = params.get("org");
    const qSearch = params.get("q");
    if (requestedTab === "signals") {
      if (qTh) state.theaterFilter = qTh;
      if (qSearch) {
        state.searchQuery = qSearch.slice(0, 60);
        const sigInput = getEl("signal-search") as HTMLInputElement | null;
        if (sigInput) sigInput.value = state.searchQuery;
      }
    } else if (requestedTab === "reports") {
      if (qTh) state.reportsFilterTheater = qTh;
      if (qOrg) state.reportsFilterOrg = qOrg;
      if (qSearch) {
        state.reportsSearch = qSearch.slice(0, 60);
        const repInput = getEl("reports-search") as HTMLInputElement | null;
        if (repInput) repInput.value = state.reportsSearch;
      }
    }
    if (document.body?.dataset) document.body.dataset.route = requestedTab;
    switchTab(requestedTab, false);
  }

  window.WW3AppShell = {
    SUPPORTED_LANGS,
    init,
    getDefconLevel,
    formatDistanceToOutbreak,
    getVerdictForScore,
    formatRelativeTime,
    applyTheme,
    resolveSupportedLang,
    detectInitialLang,
    registerLocalePack,
    applyLang,
    flushTabRender,
    renderAll,
    switchTab,
    resetSimulation,
    restoreUrlState,
  };
})();

export {};
