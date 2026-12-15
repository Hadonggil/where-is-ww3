import type {
  EmergencyCardData,
  FivePillarScoreResult,
  FlashAlertOptions,
  HouseholdProfile,
  MarketQuote,
  OfflineProtocol,
  SavedShelter,
  SignalItem,
  SimulationProjection,
  TensionData,
} from "../types/contracts";

interface CustomScenarioItem {
  id: string;
  title: string;
  delta: number;
  selected: boolean;
  superpower: boolean;
  impactType: string;
}

interface AppState {
  data: (TensionData & {
    what_if_scenarios?: Array<{ id: string; title?: string; short_label?: string; [key: string]: unknown }>;
    signals?: SignalItem[];
  }) | null;
  supplies: Record<string, unknown> | null;
  supplyMedia?: Record<string, unknown> | null;
  lang: string;
  activeTab: string;
  selectedScenarios: Set<string>;
  customScenarios: CustomScenarioItem[];
  simTierFilter: string;
  simTheaterFilter: string;
  activeMarkerId: string;
  channelFilter: string;
  theaterFilter: string;
  searchQuery: string;
  signalVerifyFilter: string;
  signalPlatformFilter: string;
  signalSort: string;
  signalHideMarkets: boolean;
  signalVisibleLimit: number;
  selectedSignalId?: string;
  userVote: number | null;
  ownedSupplies: Set<string>;
  prepMarket: string | null;
  prepMode: string;
  prepCustomScore: number | null;
  prepFilterStage: string;
  prepHouseholdSize: number;
  prepCategoryFilter: string;
  prepMissingOnly: boolean;
  prepLoadoutPack: string | null;
  reportsFilterOrg: string;
  reportsFilterTheater: string;
  reportsFilterTopic: string;
  reportsFilterRecent7d?: boolean;
  reportsSavedOnly?: boolean;
  reportsSearch: string;
  reportsSort: string;
  reportsLiveLoaded: boolean;
  reportsLiveLoading: boolean;
  marketCatFilter: string;
  marketSort: string;
  marketViewMode: string;
  flashSymbols: Map<string, "up" | "down">;
  wsConnected: boolean;
  wsInstance: WebSocket | null;
  wsFallbackTimer: number | null;
  sseConnected: boolean;
  sseInstance: EventSource | null;
  sseRetryDelayMs: number;
  flashTelemetry: unknown;
  lastSyncAt: number;
  lastFullFetchAt: number;
  liveApiSupported: boolean;
  isSyncing: boolean;
  liveTickQueue: Map<string, { price: number; open: number }>;
  initialDeltaBaseScore: number | null;
  activeTopic: { theater?: string; [key: string]: unknown } | null;
  liveIntelApiSupported: boolean;
  seenSignalIds: Set<string>;
  newSignalIds: Set<string>;
  alertsEnabled: boolean;
  sfxEnabled: boolean;
  lastDefconLevel: number | null;
  notifiedAlertKeys: Set<string>;
  initialIntelSeeded: boolean;
  initialMarketsSeeded: boolean;
  sessionBaselineScore: number | null;
  rubric: Record<string, unknown> | null;
  lastScoreAudit: unknown;
  prevLiveScore: number | null;
  lastWsRecalcAt: number;
  pillarDetailsExpanded: boolean;
  probTermExpanded: boolean;
}

(() => {
  const DATA_URL = "./data/tension.json";
  const SUPPLIES_URL = "./data/supplies.json";
  const SUPPLY_MEDIA_URL = "./data/supply_media.json";
  const RUBRIC_URL = "./data/scoring_rubric.json";
  const THEME_KEY = "ww3-theme";
  const LANG_KEY = "ww3-lang";
  const VOTE_KEY = "ww3-crowd-vote";
  const PREP_OWNED_KEY = "ww3-prep-owned";
  const PREP_PLANNER_KEY = "ww3-prep-planner";
  const PREP_MARKET_KEY = "ww3-prep-market";
  const PREP_HOUSEHOLD_KEY = "ww3-prep-household";
  const ALERT_KEY = "ww3-alerts-enabled";
  const SFX_KEY = "ww3-sfx-enabled";

  const WW3Loader = window.WW3Loader;
  const THEATER_LABELS = window.WW3I18nBase?.THEATER_LABELS || { en: {}, ko: {} };
  const CHANNEL_BADGES = window.WW3I18nBase?.CHANNEL_BADGES || { en: {}, ko: {} };

  const state: AppState = {
    data: null,
    supplies: null,
    lang: "en",
    activeTab: "overview",
    selectedScenarios: new Set<string>(),
    customScenarios: [],
    simTierFilter: "ALL",
    simTheaterFilter: "ALL",
    activeMarkerId: "ukraine_2022",
    channelFilter: "ALL",
    theaterFilter: "ALL",
    searchQuery: "",
    signalVerifyFilter: "ALL",
    signalPlatformFilter: "ALL",
    signalSort: "latest",
    signalHideMarkets: true,
    signalVisibleLimit: 25,
    userVote: null,
    ownedSupplies: new Set<string>(),
    prepMarket: null,
    prepMode: "live",
    prepCustomScore: null,
    prepFilterStage: "active",
    prepHouseholdSize: 1,
    prepCategoryFilter: "ALL",
    prepMissingOnly: false,
    prepLoadoutPack: null,
    reportsFilterOrg: "all",
    reportsFilterTheater: "all",
    reportsFilterTopic: "all",
    reportsSearch: "",
    reportsSort: "latest",
    reportsLiveLoaded: false,
    reportsLiveLoading: false,
    marketCatFilter: "ALL",
    marketSort: "shock",
    marketViewMode: localStorage.getItem("ww3-mkt-view") === "table" ? "table" : "cards",
    flashSymbols: new Map<string, "up" | "down">(),
    wsConnected: false,
    wsInstance: null,
    wsFallbackTimer: null,
    sseConnected: false,
    sseInstance: null,
    sseRetryDelayMs: 5000,
    flashTelemetry: null,
    lastSyncAt: 0,
    lastFullFetchAt: 0,
    liveApiSupported: !window.location.hostname.endsWith(".github.io"),
    isSyncing: false,
    liveTickQueue: new Map<string, { price: number; open: number }>(),
    initialDeltaBaseScore: null,
    activeTopic: null,
    liveIntelApiSupported: !window.location.hostname.endsWith(".github.io"),
    seenSignalIds: new Set<string>(),
    newSignalIds: new Set<string>(),
    alertsEnabled: false,
    sfxEnabled: false,
    lastDefconLevel: null,
    notifiedAlertKeys: new Set<string>(),
    initialIntelSeeded: false,
    initialMarketsSeeded: false,
    sessionBaselineScore: null,
    rubric: null,
    lastScoreAudit: null,
    prevLiveScore: null,
    lastWsRecalcAt: 0,
    pillarDetailsExpanded: false,
    probTermExpanded: false,
  };

  const el = (id: string): HTMLElement | null => document.getElementById(id);
  const tacIcon = (name: string): string => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;

  const fmt = window.WW3Formatters!;
  const {
    escapeHtml,
    safeHref,
    clamp,
    formatSigned,
    formatTimestamp,
    formatDualClockShort,
    getSourceTierMeta,
    detectDefaultUnit,
    normalizeHouseholdProfile,
  } = fmt;

  function theaterLabel(code: string): string {
    const map = THEATER_LABELS[state.lang] || THEATER_LABELS.en || {};
    return map[code] || String(code || "");
  }

  const PREP_MARKETS = (window.WW3ReadinessCatalog?.PREP_MARKETS || {}) as Record<string, unknown>;

  function _ensureSurvivalPrepInit(): void {
    window.WW3SurvivalPrep?.init({
      state,
      el,
      tacIcon,
      escapeHtml,
      clamp,
      formatSigned,
      computeSimulationProjection,
      buildShareUrl,
      copyWithFeedback,
      showAppToast,
      syncUrlState,
      syncHouseholdProfile,
      getPrepHazardById,
      renderAll,
      renderPrepZeroCostSection,
      renderPrepHazardBar,
      renderPrepPlannerSection,
      renderOfflineProtocolsSection,
    });
  }
  function getStageForScore(score: number): number { _ensureSurvivalPrepInit(); return window.WW3SurvivalPrep?.getStageForScore(score) || 1; }
  function openPrepGearDossier(itemId?: string): void { _ensureSurvivalPrepInit(); window.WW3SurvivalPrep?.openPrepGearDossier(itemId); }
  function detectActiveThreatAlerts(data: TensionData | null, supplies: Record<string, unknown> | null): unknown[] {
    _ensureSurvivalPrepInit();
    return window.WW3SurvivalPrep?.detectActiveThreatAlerts(data as unknown as Record<string, unknown>, supplies) || [];
  }
  function renderSurvivalPrep(): void { _ensureSurvivalPrepInit(); window.WW3SurvivalPrep?.renderSurvivalPrep(); }

  const _dirtyTabs = new Set<string>(["overview", "signals", "reports", "markets", "simulator", "prep", "map"]);

  function _ensureAppShellInit(): void {
    window.WW3AppShell?.init({
      state, dirtyTabs: _dirtyTabs, themeKey: THEME_KEY, langKey: LANG_KEY, el, clamp, WW3Loader,
      updateAlertToggleUi, updateSfxToggleUi, playTacSound, resolveTabFromLocation, syncUrlState, syncRouteSeoMeta,
      fetchLiveReports, renderMarketTape, renderTrendingTopics, renderTodayDeltaStrip, renderHero,
      renderCivilianClarityBrief, renderWatchlistCheckinSection, renderReadinessQuickCheck, renderReturnToTodayBanner,
      renderDialBenchmarks, renderJ2Watchlist, renderOverviewWarRoom, renderMarkers, renderTrendSparkline,
      renderTheatersAndChannels, renderSignals, renderReports, renderWarMarketsBoard, renderSimulator, renderSurvivalPrep, renderCommHud,
    });
  }
  const SUPPORTED_LANGS = window.WW3AppShell?.SUPPORTED_LANGS || ["en", "ko"];
  function getDefconLevel(score: unknown): number { return window.WW3AppShell?.getDefconLevel(score) || 5; }
  function formatDistanceToOutbreak(score: number): string { _ensureAppShellInit(); return window.WW3AppShell?.formatDistanceToOutbreak(score) || ""; }
  function getVerdictForScore(score: number): [string, string] { _ensureAppShellInit(); return window.WW3AppShell?.getVerdictForScore(score) || ["", ""]; }
  function formatRelativeTime(iso: string): string { _ensureAppShellInit(); return window.WW3AppShell?.formatRelativeTime(iso) || "--"; }
  function applyTheme(theme: unknown): void { _ensureAppShellInit(); window.WW3AppShell?.applyTheme(theme); }
  function detectInitialLang(): string { _ensureAppShellInit(); return window.WW3AppShell?.detectInitialLang() || "en"; }
  function registerLocalePack(code: unknown, dictObj: Record<string, string> | null | undefined): boolean {
    return window.WW3AppShell?.registerLocalePack(code, dictObj) || false;
  }
  function applyLang(lang: unknown): void { _ensureAppShellInit(); window.WW3AppShell?.applyLang(lang); }
  function flushTabRender(tabName: string): void { _ensureAppShellInit(); window.WW3AppShell?.flushTabRender(tabName); }
  function renderAll(): void { _ensureAppShellInit(); window.WW3AppShell?.renderAll(); }
  function switchTab(tabName: string, updateUrl = true): void { _ensureAppShellInit(); window.WW3AppShell?.switchTab(tabName, updateUrl); }
  function resetSimulation(): void { _ensureAppShellInit(); window.WW3AppShell?.resetSimulation(); }
  function restoreUrlState(): void { _ensureAppShellInit(); window.WW3AppShell?.restoreUrlState(); }

  function _ensureSimEngineInit(): void {
    window.WW3SimEngine?.init({ state, clamp, getStageForScore });
  }
  function computeSimulationProjection(): Partial<SimulationProjection> {
    _ensureSimEngineInit();
    return window.WW3SimEngine?.computeSimulationProjection() || {};
  }
  function getActiveScenarioCount(): number { _ensureSimEngineInit(); return window.WW3SimEngine?.getActiveScenarioCount() || 0; }
  function getTheaterScenarioBoost(theaterId: string): number { _ensureSimEngineInit(); return window.WW3SimEngine?.getTheaterScenarioBoost(theaterId) || 0; }
  function serializeCustomScenariosParam(): string { _ensureSimEngineInit(); return window.WW3SimEngine?.serializeCustomScenariosParam() || ""; }

  function _ensureRouteShareInit(): void {
    window.WW3RouteShare?.init({
      state,
      el,
      formatSigned,
      formatTimestamp,
      formatDistanceToOutbreak,
      getVerdictForScore,
      computeSimulationProjection,
      serializeCustomScenariosParam,
    });
  }
  function resolveTabFromLocation(): string { _ensureRouteShareInit(); return window.WW3RouteShare?.resolveTabFromLocation() || "overview"; }
  function syncUrlState(pushHistory = false): void { _ensureRouteShareInit(); window.WW3RouteShare?.syncUrlState(pushHistory); }
  function buildShareUrl(forceSimulatorTab = false): string { _ensureRouteShareInit(); return window.WW3RouteShare?.buildShareUrl(forceSimulatorTab) || ""; }
  function buildShareSummaryText(): string { _ensureRouteShareInit(); return window.WW3RouteShare?.buildShareSummaryText() || ""; }
  function openShareOnX(): void { _ensureRouteShareInit(); window.WW3RouteShare?.openShareOnX(); }
  function showAppToast(msg: string, tone: "info" | "ok" | "warn" = "info"): void { _ensureRouteShareInit(); window.WW3RouteShare?.showAppToast(msg, tone); }
  function copyWithFeedback(buttonEl: HTMLElement | null, text: string, copiedLabel = "Copied!"): Promise<void> | void {
    _ensureRouteShareInit();
    return window.WW3RouteShare?.copyWithFeedback(buttonEl, text, copiedLabel);
  }
  function downloadShareCardPng(): void { _ensureRouteShareInit(); window.WW3RouteShare?.downloadShareCardPng(); }
  function syncRouteSeoMeta(tab: string): void { _ensureRouteShareInit(); window.WW3RouteShare?.syncRouteSeoMeta(tab); }

  function _ensureMarketTapeInit(): void {
    window.WW3MarketTape?.init({ state, el, escapeHtml, patchSingleQuoteInDom });
  }
  function formatMarketPrice(q: Partial<MarketQuote> | null | undefined): string {
    return window.WW3MarketTape?.formatMarketPrice(q) || "$0.00";
  }
  function renderMarketTape(): void { _ensureMarketTapeInit(); window.WW3MarketTape?.renderMarketTape(); }

  function _ensureOverviewTheatersInit(): void {
    window.WW3OverviewTheaters?.init({
      state, el, tacIcon, escapeHtml, clamp, formatSigned, formatRelativeTime,
      getTheaterScenarioBoost, buildMiniSparklineSvg, renderMarkers,
      renderTrendingTopics, renderSignals, switchTab, ZONE_TO_THEATER_CODE, WW3Loader,
    });
  }
  function renderDialBenchmarks(): void { _ensureOverviewTheatersInit(); window.WW3OverviewTheaters?.renderDialBenchmarks(); }
  function renderTheatersAndChannels(): void { _ensureOverviewTheatersInit(); window.WW3OverviewTheaters?.renderTheatersAndChannels(); }
  function renderOverviewWarRoom(): void { _ensureOverviewTheatersInit(); window.WW3OverviewTheaters?.renderOverviewWarRoom(); }
  function renderJ2Watchlist(): void { _ensureOverviewTheatersInit(); window.WW3OverviewTheaters?.renderJ2Watchlist(); }
  function renderTodayDeltaStrip(): void { _ensureOverviewTheatersInit(); window.WW3OverviewTheaters?.renderTodayDeltaStrip(); }

  const signalUiRef: {
    visibleIds: string[];
    clusterById: Map<string, unknown>;
    renderInspector: ((item: unknown) => void) | null;
  } = { visibleIds: [], clusterById: new Map(), renderInspector: null };

  function selectSignalById(id: string, scrollIntoView = false): void {
    const listEl = el("signal-list");
    if (!id || !listEl || !signalUiRef.clusterById.has(id)) return;
    state.selectedSignalId = id;
    listEl.querySelectorAll(".signal-card.is-selected").forEach((c) => c.classList.remove("is-selected"));
    const card = listEl.querySelector(`.signal-card[data-sig-id="${CSS.escape(id)}"]`);
    if (card) {
      card.classList.add("is-selected");
      if (scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (typeof signalUiRef.renderInspector === "function") {
      signalUiRef.renderInspector(signalUiRef.clusterById.get(id));
    }
  }

  function _ensureLiveScoreInit(): void {
    window.WW3LiveScore?.init({ state });
  }
  function extractDriverTokens(title: unknown): Set<string> { return window.WW3LiveScore?.extractDriverTokens(title) || new Set(); }
  function dedupeTopDriverSignals(signals: SignalItem[] | null | undefined, limit = 3): SignalItem[] {
    return window.WW3LiveScore?.dedupeTopDriverSignals(signals, limit) || [];
  }
  function recalculateLiveScore(triggerSource = "live"): FivePillarScoreResult | null {
    _ensureLiveScoreInit();
    return window.WW3LiveScore?.recalculateLiveScore(triggerSource) || null;
  }

  const THEATER_CODE_TO_ZONE = window.WW3OverviewHero?.THEATER_CODE_TO_ZONE || {};
  const ZONE_TO_THEATER_CODE = window.WW3OverviewHero?.ZONE_TO_THEATER_CODE || {};

  function _ensureOverviewHeroInit(): void {
    window.WW3OverviewHero?.init({
      state, el, tacIcon, escapeHtml, clamp, formatSigned, formatTimestamp,
      formatDistanceToOutbreak, getVerdictForScore, getDefconLevel, getActiveScenarioCount,
      computeSimulationProjection, dedupeTopDriverSignals, playTacSound, updateDocumentTitle,
      renderOverviewWarRoom, renderAll, syncUrlState,
    });
  }
  function renderPillarBreakdown(): void { _ensureOverviewHeroInit(); window.WW3OverviewHero?.renderPillarBreakdown(); }
  function renderHero(): void { _ensureOverviewHeroInit(); window.WW3OverviewHero?.renderHero(); }
  function buildMiniSparklineSvg(values: number[], color?: string, width?: number, height?: number): string {
    _ensureOverviewHeroInit();
    return window.WW3OverviewHero?.buildMiniSparklineSvg(values, color, width, height) || "";
  }
  function renderCrowdMeter(): void { _ensureOverviewHeroInit(); window.WW3OverviewHero?.renderCrowdMeter(); }
  function renderMarkers(): void { _ensureOverviewHeroInit(); window.WW3OverviewHero?.renderMarkers(); }
  function renderTrendSparkline(): void { _ensureOverviewHeroInit(); window.WW3OverviewHero?.renderTrendSparkline(); }

  function _ensureSignalsInit(): void {
    window.WW3Signals?.init({
      state,
      signalUiRef,
      el,
      tacIcon,
      escapeHtml,
      safeHref,
      theaterLabel,
      formatRelativeTime,
      formatTimestamp,
      formatDualClockShort,
      getSourceTierMeta,
      extractDriverTokens,
      buildSignalPrepBtnHtml,
      selectSignalById,
      openPrepGear,
      submitAiQuestion,
      switchTab,
      syncUrlState,
      renderReports,
      THEATER_CODE_TO_ZONE,
      CHANNEL_BADGES,
      THEATER_LABELS,
      WW3Loader,
    });
  }
  function normalizeReportTheater(code: string): string { return window.WW3Signals?.normalizeReportTheater(code) || code || "GLOBAL"; }
  function inferSignalMarket(sig: Partial<SignalItem> | null | undefined) { _ensureSignalsInit(); return window.WW3Signals?.inferSignalMarket(sig); }
  function cleanSignalSummary(raw: unknown, title = ""): string { _ensureSignalsInit(); return window.WW3Signals?.cleanSignalSummary(raw, title) || ""; }
  function bindCiteButtons(container: ParentNode | null): void { _ensureSignalsInit(); window.WW3Signals?.bindCiteButtons(container); }
  function renderTrendingTopics(): void { _ensureSignalsInit(); window.WW3Signals?.renderTrendingTopics(); }
  function renderSignals(): void { _ensureSignalsInit(); window.WW3Signals?.renderSignals(); }

  function _ensureWarMarketsInit(): void {
    window.WW3WarMarkets?.init({
      state,
      el,
      tacIcon,
      escapeHtml,
      clamp,
      formatSigned,
      formatMarketPrice,
      buildMiniSparklineSvg,
      isWeekendMarketClosed,
      switchTab,
      renderSignals,
      renderTrendingTopics,
      WW3Loader,
    });
  }
  function renderWarMarketsBoard(): void { _ensureWarMarketsInit(); window.WW3WarMarkets?.renderWarMarketsBoard(); }

  function _ensureSimulatorInit(): void {
    window.WW3Simulator?.init({
      state,
      el,
      escapeHtml,
      clamp,
      formatSigned,
      computeSimulationProjection,
      playTacSound,
      renderAll,
      switchTab,
      syncUrlState,
      copyWithFeedback,
    });
  }
  function renderSimulator(): void { _ensureSimulatorInit(); window.WW3Simulator?.renderSimulator(); }

  function _ensureReportsInit(): void {
    window.WW3Reports?.init({
      state,
      el,
      tacIcon,
      escapeHtml,
      formatRelativeTime,
      formatTimestamp,
      showAppToast,
      syncUrlState,
      copyWithFeedback,
      bindCiteButtons,
      inferSignalMarket,
      THEATER_LABELS,
    });
  }
  function fetchLiveReports(force = false): void { _ensureReportsInit(); window.WW3Reports?.fetchLiveReports(force); }
  function selectReportById(id: string, scrollIntoView = false): void { _ensureReportsInit(); window.WW3Reports?.selectReportById(id, scrollIntoView); }
  function renderReports(): void { _ensureReportsInit(); window.WW3Reports?.renderReports(); }

  function toggleClockMode(): void {
    clockMode = clockMode === "zulu" ? "local" : "zulu";
    try { localStorage.setItem("ww3_clock_mode", clockMode); } catch {}
    updateZuluClock();
  }

  function bindEvents(): void {
    window.WW3AppEvents?.init({
      state, voteKey: VOTE_KEY, el, clamp, WW3Loader, THEATER_CODE_TO_ZONE,
      resolveTabFromLocation, switchTab, applyTheme, applyLang, toggleClockMode,
      openCrisisMode, renderCrowdMeter, resetSimulation, openShareOnX, copyWithFeedback,
      buildShareUrl, buildShareSummaryText, downloadShareCardPng, renderSignals,
      renderTrendingTopics, detectActiveThreatAlerts, renderSurvivalPrep,
      toggleBreakingAlerts, toggleTacticalSfx, playTacSound, renderJ2Watchlist,
      renderWarMarketsBoard, renderAll, syncUrlState, openManifestoModal,
      renderPillarBreakdown, renderHero, pollLiveMarketsAndData, pollLiveIntel, pollLiveSensors,
    });
    window.WW3AppEvents?.bindEvents();
  }

  function _ensureTacticalChromeInit(): void {
    window.WW3TacticalChrome?.init({
      state,
      sfxStorageKey: SFX_KEY,
      signalUiRef,
      el,
      escapeHtml,
      switchTab,
      selectSignalById,
      selectReportById,
      renderEmbassyMonitor,
    });
  }
  function playTacSound(type = "click"): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.playTacSound(type); }
  function updateSfxToggleUi(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.updateSfxToggleUi(); }
  function toggleTacticalSfx(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.toggleTacticalSfx(); }
  function updateAlertToggleUi(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.updateAlertToggleUi(); }
  function syncOverviewLayoutChrome(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.syncOverviewLayoutChrome(); }
  function initOverviewLayoutControls(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.initOverviewLayoutControls(); }
  function initTacticalShortcuts(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.initTacticalShortcuts(); }
  function initUnifiedModalBehavior(): void { _ensureTacticalChromeInit(); window.WW3TacticalChrome?.initUnifiedModalBehavior(); }

  function _ensureLiveTelemetryInit(): void {
    window.WW3LiveTelemetry?.init({
      state: state as unknown as Parameters<NonNullable<typeof window.WW3LiveTelemetry>["init"]>[0] extends { state?: infer S } ? S : never,
      dirtyTabs: _dirtyTabs,
      el, escapeHtml, formatSigned, formatMarketPrice, buildMiniSparklineSvg,
      getStageForScore,
      detectActiveThreatAlerts: (d, s) => detectActiveThreatAlerts(d, s as Record<string, unknown> | null),
      playTacSound, updateAlertToggleUi,
      recalculateLiveScore: (src) => recalculateLiveScore(src) as { score: number } | null,
      applyLang: () => applyLang(state.lang),
      switchTab, flushTabRender, renderAll,
      renderHero, renderMarkers, renderPillarBreakdown, renderMarketTape, renderSignals,
      renderTrendingTopics, renderTheatersAndChannels, renderWarMarketsBoard,
      renderSurvivalPrep, renderEmbassyMonitor,
    });
  }
  function fireBreakingAlert(opts?: FlashAlertOptions): void { _ensureLiveTelemetryInit(); window.WW3LiveTelemetry?.fireBreakingAlert(opts); }
  function toggleBreakingAlerts(): void { _ensureLiveTelemetryInit(); window.WW3LiveTelemetry?.toggleBreakingAlerts(); }
  function updateDocumentTitle(activeScore: number, hasSim?: boolean): void {
    _ensureLiveTelemetryInit();
    window.WW3LiveTelemetry?.updateDocumentTitle(activeScore, hasSim);
  }
  function updateLiveStatusUi(): void { _ensureLiveTelemetryInit(); window.WW3LiveTelemetry?.updateLiveStatusUi(); }
  function patchSingleQuoteInDom(q: MarketQuote, dir?: "up" | "down" | null): void {
    _ensureLiveTelemetryInit();
    window.WW3LiveTelemetry?.patchSingleQuoteInDom(q, dir);
  }
  function isWeekendMarketClosed(d?: Date): boolean {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry?.isWeekendMarketClosed(d) || false;
  }
  function apply24x7Tick(sym: string, p: number, pct?: number): void {
    _ensureLiveTelemetryInit();
    window.WW3LiveTelemetry?.apply24x7Tick(sym, p, pct);
  }
  function connect24x7BinanceStream(): void { _ensureLiveTelemetryInit(); window.WW3LiveTelemetry?.connect24x7BinanceStream(); }
  function connectFlashEventStream(): void { _ensureLiveTelemetryInit(); window.WW3LiveTelemetry?.connectFlashEventStream(); }
  function buildSignalPrepBtnHtml(sig: Partial<SignalItem> | null | undefined, isKo: boolean): string {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry?.buildSignalPrepBtnHtml(sig, isKo) || "";
  }
  function fetchWithTimeout(url: string, opts?: RequestInit, ms?: number): Promise<Response> {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry!.fetchWithTimeout(url, opts, ms);
  }
  function pollLiveMarketsAndData(force = false): Promise<void> | void {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry?.pollLiveMarketsAndData(force);
  }
  function pollLiveIntel(force = false): Promise<void> | void {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry?.pollLiveIntel(force);
  }
  function pollLiveSensors(force = false): Promise<void> | void {
    _ensureLiveTelemetryInit();
    return window.WW3LiveTelemetry?.pollLiveSensors(force);
  }

  window.WW3_I18N = {
    getLang: () => state.lang,
    setLang: (l: string) => applyLang(l),
    supported: SUPPORTED_LANGS,
    registerPack: registerLocalePack,
  };

  async function init(): Promise<void> {
    const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    const savedLang = detectInitialLang();
    const savedVote = localStorage.getItem(VOTE_KEY);
    if (savedVote) state.userVote = Number(savedVote);
    const savedMarket = localStorage.getItem(PREP_MARKET_KEY);
    if (savedMarket && PREP_MARKETS[savedMarket]) state.prepMarket = savedMarket;
    const savedHousehold = Number(localStorage.getItem(PREP_HOUSEHOLD_KEY));
    const initPl = loadPlannerState();
    if (!localStorage.getItem(PREP_PLANNER_KEY) && Number.isFinite(savedHousehold) && savedHousehold >= 1 && savedHousehold <= 8) {
      initPl.people = savedHousehold;
      savePlannerState(initPl);
    } else {
      state.prepHouseholdSize = clamp(Number(initPl.people) || 2, 1, 8);
    }
    try {
      const savedOwned = JSON.parse(localStorage.getItem(PREP_OWNED_KEY) || "[]");
      if (Array.isArray(savedOwned)) state.ownedSupplies = new Set(savedOwned);
    } catch {
      state.ownedSupplies = new Set();
    }

    state.alertsEnabled = localStorage.getItem(ALERT_KEY) === "1";
    state.sfxEnabled = localStorage.getItem(SFX_KEY) === "1";

    applyTheme(savedTheme);
    applyLang(savedLang);
    bindEvents();

    try {
      const [res, supRes, supMediaRes, rubRes] = await Promise.all([
        fetchWithTimeout(DATA_URL, { cache: "no-store" }, 10000),
        fetch(SUPPLIES_URL).catch(() => null),
        fetch(SUPPLY_MEDIA_URL).catch(() => null),
        fetch(RUBRIC_URL).catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      state.lastFullFetchAt = Date.now();
      state.lastSyncAt = Date.now();
      if (supRes && supRes.ok) {
        state.supplies = await supRes.json();
      }
      if (supMediaRes && supMediaRes.ok) {
        state.supplyMedia = await supMediaRes.json();
      }
      if (rubRes && rubRes.ok) {
        state.rubric = await rubRes.json();
      }
      recalculateLiveScore("initial");
      state.sessionBaselineScore = Number(state.data?.overall?.score || 0);
      for (const s of state.data?.signals || []) {
        state.seenSignalIds.add(s.id);
      }
      restoreUrlState();
      renderAll();
      const initSearch = new URLSearchParams(window.location.search);
      const initHash = window.location.hash || "";
      if (
        initSearch.has("post") ||
        initHash.includes("access_token=") ||
        initHash.includes("error_description=")
      ) {
        WW3Loader?.ensureCommunityModule().catch(() => {});
      } else if (localStorage.getItem("sb-bzavagqandxrwltaatme-auth-token")) {
        const loadAuthIdle = () => WW3Loader?.ensureCommunityModule({ silent: true }).catch(() => {});
        if (typeof window.requestIdleCallback === "function") {
          window.requestIdleCallback(loadAuthIdle, { timeout: 2500 });
        } else {
          window.setTimeout(loadAuthIdle, 1500);
        }
      }
      updateLiveStatusUi();
      updateZuluClock();

      let lastVisiblePollAt = Date.now();
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        updateLiveStatusUi();
        updateZuluClock();
      }, 1000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible" || state.liveTickQueue.size === 0) return;
        for (const [sym, info] of state.liveTickQueue.entries()) {
          apply24x7Tick(sym, info.price, info.open);
        }
        state.liveTickQueue.clear();
      }, 1500);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        lastVisiblePollAt = Date.now();
        pollLiveMarketsAndData(false);
      }, 45000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        lastVisiblePollAt = Date.now();
        pollLiveIntel(false);
      }, 60000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        pollLiveSensors(false);
      }, 900000);

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          updateLiveStatusUi();
          updateZuluClock();
          if (Date.now() - lastVisiblePollAt > 45000) {
            lastVisiblePollAt = Date.now();
            pollLiveMarketsAndData(false);
            pollLiveIntel(false);
          }
        }
      });

      connect24x7BinanceStream();
      connectFlashEventStream();
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true), pollLiveSensors(false)]);
    } catch (err) {
      const headlineEl = el("reality-headline");
      const msg = err instanceof Error ? err.message : String(err);
      if (headlineEl) headlineEl.textContent = `Failed to load telemetry (${msg})`;
    }
  }

  function _ensureCommBridgeInit(): void {
    window.WW3CommBridge?.init({
      state, el, escapeHtml, safeHref, cleanSignalSummary, theaterLabel, getDefconLevel, switchTab,
    });
  }
  function getBriefingFeedData() { _ensureCommBridgeInit(); return window.WW3CommBridge?.getBriefingFeedData() || { signals: [], reports: [] }; }
  function getComposerAttachables() { _ensureCommBridgeInit(); return window.WW3CommBridge?.getComposerAttachables() || { signals: [], reports: [], markets: [] }; }
  function renderCommHud(): void { _ensureCommBridgeInit(); window.WW3CommBridge?.renderCommHud(); }

  function openPrepGear({ itemId = null, packId = null }: { itemId?: string | null; packId?: string | null } = {}): void {
    switchTab("prep", true);
    if (typeof window.setPrepSubtab === "function") {
      window.setPrepSubtab("kit");
    } else {
      el("prep-pane-kit")?.classList.remove("is-hidden");
      el("prep-pane-shelter")?.classList.add("is-hidden");
    }
    if (packId) {
      state.prepLoadoutPack = packId;
      state.prepCategoryFilter = "ALL";
      renderSurvivalPrep();
    }
    if (itemId) {
      requestAnimationFrame(() => openPrepGearDossier(itemId));
    }
  }

  window.WW3App = {
    getBriefingFeedData,
    getComposerAttachables,
    getLang: () => state.lang,
    getTheme: () => document.documentElement.getAttribute("data-theme") || "dark",
    getData: () => state.data,
    getFlashTelemetry: () => state.flashTelemetry,
    formatMarketPrice,
    switchTab: (tab: string) => switchTab(tab, true),
    openPrepGear,
    openMarketDossier: (sym: string) =>
      WW3Loader?.ensureMarketDossierModule().then(() => {
        const md = window.WW3MarketDossier as { open?: (s: string) => void } | undefined;
        md?.open?.(sym);
      }).catch(() => {}),
    focusWeaponOnMap: (wid: string, title = "") => {
      switchTab("map", true);
      return WW3Loader?.ensureMapModule().then(() => {
        const mapApi = window.WW3Map as { focusWeaponRange?: (w: string, t: string) => void } | undefined;
        mapApi?.focusWeaponRange?.(wid, title);
      }).catch(() => {});
    },
    ensureCommunity: () => WW3Loader?.ensureCommunityModule(),
    showToast: showAppToast,
    openSignalsTheater: (theaterCode?: string) => {
      state.theaterFilter = theaterCode ? normalizeReportTheater(theaterCode) : "ALL";
      state.channelFilter = "ALL";
      state.signalVisibleLimit = 40;
      switchTab("signals", true);
      renderSignals();
    },
    openReportsTheater: (theaterCode?: string) => {
      const mapped = theaterCode === "EA-STRAIT" ? "EA-TAIWAN" : (theaterCode === "CYBER-GRID" ? "CYBER-SEA" : (theaterCode || "all"));
      state.reportsFilterTheater = mapped;
      state.reportsFilterOrg = "all";
      state.reportsFilterTopic = "all";
      state.reportsFilterRecent7d = false;
      state.reportsSavedOnly = false;
      switchTab("reports", true);
      renderReports();
    },
    askAiAnalyst: (promptText: string) => {
      const q = String(promptText || "").trim();
      if (!q) return;
      switchTab("overview", true);
      const input = el("ai-ask-input") as HTMLInputElement | null;
      if (input) input.value = q;
      const sec = document.querySelector(".ai-analyst-section");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
      submitAiQuestion(q);
    },
    triggerBreakingAlert: fireBreakingAlert,
    getThreatAlerts: () => detectActiveThreatAlerts(state.data, state.supplies),
    getSimulationSnapshot: () => {
      if (!state.data) return { hasSim: false, baseScore: 40, activeScore: 40, scenarioIds: [], scenarioLabels: [] };
      const proj = computeSimulationProjection();
      const baseScore = Number(proj.baseScore ?? 40);
      const hasSim = Boolean(proj.hasSim);
      const activeScore = hasSim ? Number(proj.projScore ?? baseScore) : baseScore;
      const scenarioIds = Array.from(state.selectedScenarios);
      const scenarioLabels = (state.data.what_if_scenarios || [])
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => sc.short_label || sc.title || sc.id);
      return { hasSim, baseScore, activeScore, scenarioIds, scenarioLabels };
    },
    loadScenarioIds: (idsCsv: string) => {
      if (!state.data) return;
      state.selectedScenarios.clear();
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
      for (const id of String(idsCsv).split(",").map((s) => s.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
      renderAll();
      syncUrlState();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  };

  window.addEventListener("ww3:weaponsready", () => {
    if (state.data) renderSignals();
  });

  let clockMode: "local" | "zulu" = (() => {
    try { return localStorage.getItem("ww3_clock_mode") === "local" ? "local" : "zulu"; }
    catch { return "zulu"; }
  })();

  function updateZuluClock(): void {
    const node = el("zulu-clock");
    if (!node) return;
    const now = new Date();
    if (clockMode === "local") {
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const ss = String(now.getSeconds()).padStart(2, "0");
      const tzTag = now.getTimezoneOffset() === -540 ? "KST" : "LOC";
      node.textContent = `${tzTag} ${hh}:${mm}:${ss}`;
      node.classList.add("is-local");
    } else {
      const hh = String(now.getUTCHours()).padStart(2, "0");
      const mm = String(now.getUTCMinutes()).padStart(2, "0");
      const ss = String(now.getUTCSeconds()).padStart(2, "0");
      node.textContent = `ZULU ${hh}:${mm}:${ss}Z`;
      node.classList.remove("is-local");
    }
  }

  function _ensureAiAnalystInit(): void {
    window.WW3AiAnalyst?.init({
      state,
      el,
      escapeHtml,
      syncOverviewLayoutChrome,
      initOverviewLayoutControls,
    });
  }
  function submitAiQuestion(questionText: string): Promise<void> | void {
    _ensureAiAnalystInit();
    return window.WW3AiAnalyst?.submitAiQuestion(questionText);
  }
  function renderEmbassyMonitor(): void { _ensureAiAnalystInit(); window.WW3AiAnalyst?.renderEmbassyMonitor(); }
  function initAiAnalyst(): void { _ensureAiAnalystInit(); window.WW3AiAnalyst?.initAiAnalyst(); }

  function _ensureCivilianBriefInit(): void {
    window.WW3CivilianBrief?.init({ state, el, escapeHtml, switchTab });
  }
  function renderCivilianClarityBrief(): void { _ensureCivilianBriefInit(); window.WW3CivilianBrief?.renderCivilianClarityBrief(); }
  function renderReadinessQuickCheck(): void { _ensureCivilianBriefInit(); window.WW3CivilianBrief?.renderReadinessQuickCheck(); }
  function renderReturnToTodayBanner(): void { _ensureCivilianBriefInit(); window.WW3CivilianBrief?.renderReturnToTodayBanner(); }
  function openManifestoModal(): void { _ensureCivilianBriefInit(); window.WW3CivilianBrief?.openManifestoModal(); }

  function _ensureReadinessPlannerInit(): void {
    window.WW3ReadinessPlanner?.init({
      state,
      el,
      escapeHtml,
      detectDefaultUnit,
      normalizeHouseholdProfile,
      showAppToast,
      copyWithFeedback,
      switchTab,
      renderSurvivalPrep,
      updateLiveStatusUi,
    });
  }
  function getPrepHazardById(id: string) { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.getPrepHazardById(id) || null; }
  function renderPrepZeroCostSection(): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.renderPrepZeroCostSection(); }
  function renderPrepHazardBar(): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.renderPrepHazardBar(); }
  function loadPlannerState(): HouseholdProfile {
    _ensureReadinessPlannerInit();
    return (
      window.WW3ReadinessPlanner?.loadPlannerState() || {
        people: 2,
        horizon: 3,
        housing: "apartment",
        unit: detectDefaultUnit(),
      }
    );
  }
  function savePlannerState(pl: HouseholdProfile): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.savePlannerState(pl); }
  function syncHouseholdProfile(patch: Partial<HouseholdProfile>): void {
    _ensureReadinessPlannerInit();
    window.WW3ReadinessPlanner?.syncHouseholdProfile(patch);
  }
  function loadSavedSheltersForCard(): SavedShelter[] {
    _ensureReadinessPlannerInit();
    return window.WW3ReadinessPlanner?.loadSavedSheltersForCard() || [];
  }
  function loadEmergencyCardData(): EmergencyCardData {
    _ensureReadinessPlannerInit();
    return (
      window.WW3ReadinessPlanner?.loadEmergencyCardData() || {
        household: "",
        rallyLocal: "",
        rallyFar: "",
        outContact: "",
        shelterNote: "",
        medicalNote: "",
      }
    );
  }
  function printOfflineEmergencyCard(card: EmergencyCardData, planner: HouseholdProfile, isKo: boolean): void {
    _ensureReadinessPlannerInit();
    window.WW3ReadinessPlanner?.printOfflineEmergencyCard(card, planner, isKo);
  }
  function renderPrepPlannerSection(): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.renderPrepPlannerSection(); }
  function renderOfflineProtocolsSection(): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.renderOfflineProtocolsSection(); }
  function initOfflineReadinessStatus(): void { _ensureReadinessPlannerInit(); window.WW3ReadinessPlanner?.initOfflineReadinessStatus(); }

  /* Phase 2-1 & 3-1 Bridge -> tactical-ops.ts (window.WW3TacticalOps) */
  function openCrisisMode(hazardId?: string): void {
    window.WW3TacticalOps?.openCrisisMode?.(hazardId);
  }
  function renderWatchlistCheckinSection(): void {
    window.WW3TacticalOps?.renderWatchlistCheckinSection?.();
  }
  if (window.WW3TacticalOps?.init) {
    window.WW3TacticalOps.init({
      escapeHtml,
      formatDualClockShort,
      getLang: () => state.lang,
      getStateData: () => state.data,
      getOfflineProtocols: () => (window.WW3ReadinessCatalog?.OFFLINE_FIRST10_PROTOCOLS || []) as OfflineProtocol[],
      loadSavedSheltersForCard,
      loadEmergencyCardData,
      loadPlannerState,
      printOfflineEmergencyCard,
      switchTab,
    });
  }

  initOfflineReadinessStatus();
  initUnifiedModalBehavior();
  initTacticalShortcuts();
  initAiAnalyst();
  init();
})();

export {};
