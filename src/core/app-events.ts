import type { TensionData, WW3LoaderApi } from "../../types/contracts";

interface CustomScenarioItem {
  id: string;
  title: string;
  delta: number;
  selected: boolean;
  superpower: boolean;
  impactType: string;
}

interface AppEventsState {
  data: TensionData | null;
  supplies: unknown;
  userVote: number | null;
  channelFilter: string;
  theaterFilter: string;
  signalVerifyFilter: string;
  signalPlatformFilter: string;
  signalSort: string;
  signalHideMarkets: boolean;
  signalVisibleLimit: number;
  searchQuery: string;
  activeTopic: { theater?: string; [key: string]: unknown } | null;
  prepFilterStage: string;
  marketCatFilter: string;
  marketSort: string;
  marketViewMode: string;
  customScenarios: CustomScenarioItem[];
  pillarDetailsExpanded: boolean;
  probTermExpanded: boolean;
  lastSyncAt: number;
}

interface AppEventsDeps {
  state?: AppEventsState;
  voteKey?: string;
  el?: (id: string) => HTMLElement | null;
  clamp?: (val: number, min: number, max: number) => number;
  WW3Loader?: WW3LoaderApi;
  THEATER_CODE_TO_ZONE?: Record<string, string>;
  resolveTabFromLocation?: () => string;
  switchTab?: (tabName: string, updateUrl?: boolean) => void;
  applyTheme?: (theme: unknown) => void;
  applyLang?: (lang: unknown) => void;
  toggleClockMode?: () => void;
  openCrisisMode?: (hazardId?: string) => void;
  renderCrowdMeter?: (score?: number) => void;
  resetSimulation?: () => void;
  openShareOnX?: () => void;
  copyWithFeedback?: (buttonEl: HTMLElement | null, text: string, copiedLabel?: string) => void;
  buildShareUrl?: (forceSimulatorTab?: boolean) => string;
  buildShareSummaryText?: () => string;
  downloadShareCardPng?: () => void;
  renderSignals?: () => void;
  renderTrendingTopics?: () => void;
  detectActiveThreatAlerts?: (data: TensionData | null, supplies: unknown) => unknown[];
  renderSurvivalPrep?: () => void;
  toggleBreakingAlerts?: () => void;
  toggleTacticalSfx?: () => void;
  playTacSound?: (type?: string) => void;
  renderJ2Watchlist?: () => void;
  renderWarMarketsBoard?: () => void;
  renderAll?: () => void;
  syncUrlState?: (pushHistory?: boolean) => void;
  openManifestoModal?: () => void;
  renderPillarBreakdown?: () => void;
  renderHero?: () => void;
  pollLiveMarketsAndData?: (force?: boolean) => Promise<unknown> | void;
  pollLiveIntel?: (force?: boolean) => Promise<unknown> | void;
  pollLiveSensors?: (force?: boolean) => Promise<unknown> | void;
}

(() => {
  let deps: AppEventsDeps = {};

  function init(config: AppEventsDeps = {}): void {
    deps = config || {};
  }

  function getEl(id: string): HTMLElement | null {
    return deps.el ? deps.el(id) : document.getElementById(id);
  }

  function getClamp(val: number, min: number, max: number): number {
    if (deps.clamp) return deps.clamp(val, min, max);
    return Math.min(max, Math.max(min, val));
  }

  function bindEvents(): void {
    const state = deps.state;
    if (!state) return;
    const loader = deps.WW3Loader || window.WW3Loader;
    const voteKey = deps.voteKey || "ww3-crowd-vote";
    const theaterCodeToZone = deps.THEATER_CODE_TO_ZONE || {};

    const backToTopBtn = getEl("btn-back-to-top");
    if (backToTopBtn) {
      let scrollTicking = false;
      window.addEventListener(
        "scroll",
        () => {
          if (scrollTicking) return;
          scrollTicking = true;
          requestAnimationFrame(() => {
            backToTopBtn.classList.toggle("is-hidden", window.scrollY <= 560);
            scrollTicking = false;
          });
        },
        { passive: true }
      );
      backToTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    window.addEventListener("popstate", () => {
      deps.switchTab?.(deps.resolveTabFromLocation ? deps.resolveTabFromLocation() : "overview", false);
    });

    document.querySelectorAll?.("[data-theme-val]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => deps.applyTheme?.(htmlBtn.dataset?.themeVal));
    });

    getEl("btn-theme-quick")?.addEventListener("click", () => {
      const cur = document.documentElement?.getAttribute?.("data-theme") === "light" ? "light" : "dark";
      deps.applyTheme?.(cur === "light" ? "dark" : "light");
    });

    getEl("zulu-clock")?.addEventListener("click", () => {
      deps.toggleClockMode?.();
    });

    document.querySelectorAll?.("[data-lang]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        deps.applyLang?.(htmlBtn.dataset?.lang);
        const langMenu = getEl("lang-menu") as HTMLDetailsElement | null;
        if (langMenu) langMenu.open = false;
      });
    });

    getEl("btn-crisis-mode")?.addEventListener("click", () => {
      deps.openCrisisMode?.();
    });

    document.addEventListener("click", (e) => {
      const target = e.target as Node | null;
      const lm = getEl("lang-menu") as HTMLDetailsElement | null;
      if (lm && lm.open && target && !lm.contains(target)) lm.open = false;
      const sm = getEl("header-settings-menu") as HTMLDetailsElement | null;
      if (sm && sm.open && target && !sm.contains(target)) sm.open = false;
      const tm = getEl("tabs-more-menu") as HTMLDetailsElement | null;
      if (tm && tm.open && target && !tm.contains(target)) tm.open = false;
    });

    document.querySelectorAll?.(".tab-btn[data-tab]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        if (htmlBtn.dataset?.tab) deps.switchTab?.(htmlBtn.dataset.tab);
      });
    });

    document.querySelectorAll?.("[data-jump]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        if (htmlBtn.dataset?.jump) deps.switchTab?.(htmlBtn.dataset.jump);
      });
    });

    document.querySelectorAll?.(".crowd-btn").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        const val = Number(htmlBtn.dataset?.vote);
        state.userVote = val;
        try {
          localStorage.setItem(voteKey, String(val));
        } catch {}
        if (state.data) deps.renderCrowdMeter?.(state.data.overall.score);
        loader?.ensureCommunityModule?.().then(() => {
          if (typeof CustomEvent === "function" && typeof window.dispatchEvent === "function") {
            window.dispatchEvent(new CustomEvent("ww3:panicvote", { detail: { vote: val } }));
          }
        }).catch(() => {});
      });
    });

    const onReset = () => deps.resetSimulation?.();
    getEl("btn-reset-sim")?.addEventListener("click", onReset);
    getEl("btn-hero-reset")?.addEventListener("click", onReset);
    getEl("btn-main-sim-reset")?.addEventListener("click", onReset);
    getEl("subbar-reset-sim")?.addEventListener("click", onReset);

    const onShareX = () => deps.openShareOnX?.();
    getEl("btn-share-x")?.addEventListener("click", onShareX);
    getEl("btn-sim-share-x")?.addEventListener("click", onShareX);
    getEl("btn-hero-share-x")?.addEventListener("click", onShareX);

    getEl("btn-copy-sim-link")?.addEventListener("click", () =>
      deps.copyWithFeedback?.(getEl("btn-copy-sim-link"), deps.buildShareUrl ? deps.buildShareUrl(true) : "")
    );
    getEl("btn-hero-copy-link")?.addEventListener("click", () =>
      deps.copyWithFeedback?.(getEl("btn-hero-copy-link"), deps.buildShareUrl ? deps.buildShareUrl(true) : "")
    );
    getEl("btn-hero-copy")?.addEventListener("click", () =>
      deps.copyWithFeedback?.(getEl("btn-hero-copy"), deps.buildShareUrl ? deps.buildShareUrl(false) : "")
    );
    getEl("btn-copy-sim-text")?.addEventListener("click", () =>
      deps.copyWithFeedback?.(getEl("btn-copy-sim-text"), deps.buildShareSummaryText ? deps.buildShareSummaryText() : "")
    );

    const onPng = () => deps.downloadShareCardPng?.();
    getEl("btn-download-sim-img")?.addEventListener("click", onPng);
    getEl("btn-hero-png")?.addEventListener("click", onPng);

    getEl("channel-filters")?.querySelectorAll(".filter-btn").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        getEl("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("is-active"));
        htmlBtn.classList.add("is-active");
        state.channelFilter = htmlBtn.dataset?.ch || "ALL";
        if (state.channelFilter === "CH-02") state.signalHideMarkets = false;
        state.signalVisibleLimit = 25;
        deps.renderSignals?.();
      });
    });

    getEl("theater-filters")?.querySelectorAll(".filter-btn").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        getEl("theater-filters")?.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("is-active"));
        htmlBtn.classList.add("is-active");
        state.theaterFilter = htmlBtn.dataset?.th || "ALL";
        state.signalVisibleLimit = 25;
        deps.renderSignals?.();
      });
    });

    getEl("signal-sort-btns")?.querySelectorAll("[data-sig-sort]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        state.signalSort = htmlBtn.dataset?.sigSort || "latest";
        state.signalVisibleLimit = 25;
        deps.renderSignals?.();
      });
    });

    getEl("signal-platform-filters")?.querySelectorAll("[data-sig-pf]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        state.signalPlatformFilter = htmlBtn.dataset?.sigPf || "ALL";
        state.signalVisibleLimit = 25;
        deps.renderSignals?.();
      });
    });

    getEl("signal-verify-filters")?.querySelectorAll("[data-sig-vf]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        state.signalVerifyFilter = htmlBtn.dataset?.sigVf || "ALL";
        state.signalVisibleLimit = 25;
        deps.renderSignals?.();
      });
    });

    getEl("signal-hide-markets")?.addEventListener("change", (e) => {
      const input = e.target as HTMLInputElement | null;
      state.signalHideMarkets = Boolean(input?.checked);
      if (state.signalHideMarkets && state.channelFilter === "CH-02") {
        state.channelFilter = "ALL";
        getEl("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) => {
          const hb = b as HTMLElement;
          hb.classList.toggle("is-active", hb.dataset?.ch === "ALL");
        });
      }
      state.signalVisibleLimit = 25;
      deps.renderSignals?.();
    });

    getEl("btn-signals-reset")?.addEventListener("click", () => {
      state.channelFilter = "ALL";
      state.theaterFilter = "ALL";
      state.signalVerifyFilter = "ALL";
      state.searchQuery = "";
      state.activeTopic = null;
      state.signalVisibleLimit = 25;
      const sigSearch = getEl("signal-search") as HTMLInputElement | null;
      if (sigSearch) sigSearch.value = "";
      getEl("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) => {
        const hb = b as HTMLElement;
        hb.classList.toggle("is-active", hb.dataset?.ch === "ALL");
      });
      getEl("theater-filters")?.querySelectorAll(".filter-btn").forEach((b) => {
        const hb = b as HTMLElement;
        hb.classList.toggle("is-active", hb.dataset?.th === "ALL");
      });
      deps.renderTrendingTopics?.();
      deps.renderSignals?.();
    });

    getEl("btn-signals-load-more")?.addEventListener("click", () => {
      state.signalVisibleLimit += 25;
      deps.renderSignals?.();
    });

    let searchDebounceTimer: number | null = null;
    getEl("signal-search")?.addEventListener("input", (e) => {
      const input = e.target as HTMLInputElement | null;
      const val = input?.value || "";
      if (searchDebounceTimer !== null) window.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = window.setTimeout(() => {
        state.searchQuery = val;
        state.signalVisibleLimit = 25;
        if (state.activeTopic) {
          state.activeTopic = null;
          deps.renderTrendingTopics?.();
        }
        deps.renderSignals?.();
      }, 180);
    });

    getEl("btn-topic-clear")?.addEventListener("click", () => {
      state.activeTopic = null;
      state.searchQuery = "";
      const sigSearch = getEl("signal-search") as HTMLInputElement | null;
      if (sigSearch) sigSearch.value = "";
      deps.renderTrendingTopics?.();
      deps.renderSignals?.();
    });

    getEl("btn-topic-map")?.addEventListener("click", () => {
      const thKey = state.activeTopic?.theater || "";
      const zoneId = thKey ? theaterCodeToZone[thKey] || "global" : "global";
      loader?.ensureMapModule?.().then(() => {
        const mapApi = window.WW3Map as { focusZone?: (z: string) => void } | undefined;
        mapApi?.focusZone?.(zoneId);
      }).catch(() => {});
    });

    getEl("btn-overview-open-shelter")?.addEventListener("click", () => {
      deps.switchTab?.("prep", true);
      loader?.ensureSheltersModule?.().then(() => {
        const w = window as unknown as { setPrepSubtab?: (t: string) => void };
        w.setPrepSubtab?.("shelter");
      }).catch(() => {});
    });

    getEl("btn-topic-prep")?.addEventListener("click", () => {
      const alerts = deps.detectActiveThreatAlerts ? deps.detectActiveThreatAlerts(state.data, state.supplies) : [];
      state.prepFilterStage = alerts.length > 0 ? "threat" : "active";
      deps.renderSurvivalPrep?.();
      deps.switchTab?.("prep");
      loader?.ensureSheltersModule?.().then(() => {
        const w = window as unknown as { setPrepSubtab?: (t: string) => void };
        w.setPrepSubtab?.("kit");
      }).catch(() => {});
    });

    getEl("btn-overview-threat-prep")?.addEventListener("click", () => {
      state.prepFilterStage = "threat";
      deps.renderSurvivalPrep?.();
      deps.switchTab?.("prep");
      loader?.ensureSheltersModule?.().then(() => {
        const w = window as unknown as { setPrepSubtab?: (t: string) => void };
        w.setPrepSubtab?.("kit");
      }).catch(() => {});
    });

    getEl("btn-alert-toggle")?.addEventListener("click", () => deps.toggleBreakingAlerts?.());
    getEl("btn-sfx-toggle")?.addEventListener("click", () => deps.toggleTacticalSfx?.());
    getEl("btn-toggle-j2-iw")?.addEventListener("click", () => {
      const grid = getEl("j2-iw-grid");
      if (!grid) return;
      grid.classList.toggle("is-hidden");
      deps.playTacSound?.("click");
      deps.renderJ2Watchlist?.();
    });

    getEl("market-cat-filters")?.querySelectorAll("[data-mkt-cat]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        getEl("market-cat-filters")?.querySelectorAll("[data-mkt-cat]").forEach((b) => b.classList.remove("is-active"));
        htmlBtn.classList.add("is-active");
        state.marketCatFilter = htmlBtn.dataset?.mktCat || "ALL";
        deps.renderWarMarketsBoard?.();
      });
    });

    getEl("market-sort-btns")?.querySelectorAll("[data-mkt-sort]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        getEl("market-sort-btns")?.querySelectorAll("[data-mkt-sort]").forEach((b) => b.classList.remove("is-active"));
        htmlBtn.classList.add("is-active");
        state.marketSort = htmlBtn.dataset?.mktSort || "shock";
        deps.renderWarMarketsBoard?.();
      });
    });

    getEl("market-view-btns")?.querySelectorAll("[data-mkt-view]").forEach((btn) => {
      const htmlBtn = btn as HTMLElement;
      htmlBtn.addEventListener("click", () => {
        const mode = htmlBtn.dataset?.mktView === "table" ? "table" : "cards";
        state.marketViewMode = mode;
        try {
          localStorage.setItem("ww3-mkt-view", mode);
        } catch {}
        deps.renderWarMarketsBoard?.();
      });
    });

    const openDossier = (sym: string) => {
      loader?.ensureMarketDossierModule?.().then(() => {
        const md = window.WW3MarketDossier as { open?: (s: string) => void } | undefined;
        md?.open?.(sym);
      }).catch(() => {});
    };

    getEl("war-markets-grid")?.addEventListener("click", (e) => {
      const target = e.target as HTMLElement | null;
      const card = target?.closest?.("[data-card-sym]") as HTMLElement | null;
      if (card?.dataset?.cardSym) openDossier(card.dataset.cardSym);
    });

    getEl("war-markets-grid")?.addEventListener("keydown", (e) => {
      const ke = e as KeyboardEvent;
      if (ke.key !== "Enter" && ke.key !== " ") return;
      const target = ke.target as HTMLElement | null;
      const card = target?.closest?.("[data-card-sym]") as HTMLElement | null;
      if (card?.dataset?.cardSym) {
        ke.preventDefault();
        openDossier(card.dataset.cardSym);
      }
    });

    getEl("market-tape")?.addEventListener("click", (e) => {
      const target = e.target as HTMLElement | null;
      const item = target?.closest?.("[data-ticker-sym]") as HTMLElement | null;
      if (item?.dataset?.tickerSym) openDossier(item.dataset.tickerSym);
    });

    getEl("btn-auth-open")?.addEventListener("click", () => {
      const w = window as unknown as { WW3Auth?: { openAuthModal?: () => void } };
      if (w.WW3Auth) return;
      loader?.ensureCommunityModule?.().then(() => w.WW3Auth?.openAuthModal?.()).catch(() => {});
    });

    getEl("btn-open-feedback")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      loader?.ensureCommunityModule?.().then(() => {
        const comm = window.WW3Community as { openFeedbackModal?: () => void } | undefined;
        comm?.openFeedbackModal?.();
      }).catch(() => {});
    });

    getEl("btn-hero-discuss")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      loader?.ensureCommunityModule?.().then(() => {
        const comm = window.WW3Community as {
          openQuickDiscuss?: (opts: { attachSim: boolean; defaultMode: string }) => void;
        } | undefined;
        comm?.openQuickDiscuss?.({ attachSim: true, defaultMode: "scenario" });
      }).catch(() => {});
    });

    getEl("custom-scenario-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = getEl("custom-scenario-title") as HTMLInputElement | null;
      const deltaInput = getEl("custom-scenario-delta") as HTMLInputElement | null;
      const impactInput = getEl("custom-scenario-impact") as HTMLSelectElement | null;
      const spInput = getEl("custom-scenario-superpower") as HTMLInputElement | null;
      if (!titleInput || !deltaInput) return;
      const title = titleInput.value.trim().slice(0, 60);
      const delta = getClamp(Number.parseFloat(deltaInput.value), -25, 25);
      if (!title || Number.isNaN(delta)) return;
      if (state.customScenarios.length >= 5) state.customScenarios.shift();
      const impactType = impactInput?.value || (delta < 0 ? "deesc" : "global");
      const superpower = Boolean(spInput?.checked);
      state.customScenarios.push({
        id: `c${Date.now().toString(36)}`,
        title,
        delta: Math.round(delta * 10) / 10,
        selected: true,
        superpower,
        impactType,
      });
      titleInput.value = "";
      if (spInput) spInput.checked = false;
      deps.renderAll?.();
      deps.syncUrlState?.();
    });

    const dialog = getEl("methodology-dialog") as HTMLDialogElement | null;
    getEl("btn-methodology")?.addEventListener("click", () => dialog?.showModal?.());
    getEl("btn-manifesto")?.addEventListener("click", () => deps.openManifestoModal?.());
    getEl("btn-open-rubric-method")?.addEventListener("click", () => dialog?.showModal?.());
    getEl("btn-toggle-pillars")?.addEventListener("click", () => {
      state.pillarDetailsExpanded = !state.pillarDetailsExpanded;
      deps.renderPillarBreakdown?.();
    });
    getEl("btn-toggle-prob-term")?.addEventListener("click", () => {
      state.probTermExpanded = !state.probTermExpanded;
      deps.renderHero?.();
    });
    getEl("btn-close-modal")?.addEventListener("click", () => dialog?.close?.());
    dialog?.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close?.();
    });

    getEl("btn-refresh-now")?.addEventListener("click", () => {
      deps.playTacSound?.("ping");
      Promise.all([
        deps.pollLiveMarketsAndData?.(true),
        deps.pollLiveIntel?.(true),
        deps.pollLiveSensors?.(true),
      ]);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - state.lastSyncAt > 45000) {
        deps.pollLiveMarketsAndData?.(false);
      }
    });
  }

  window.WW3AppEvents = {
    init,
    bindEvents,
  };
})();

export {};
