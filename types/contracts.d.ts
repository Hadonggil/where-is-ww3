/**
 * Canonical Data & Module Contracts for WHERE IS WW3?
 * Shared single source of truth across frontend modules, tests, and Vercel APIs.
 */

export type SupportedLang = "en" | "de" | "pl" | "ar" | "ko";
export type TheaterCode = "GLOBAL" | "ME-HORMUZ" | "EU-EAST" | "EA-STRAIT" | "KR-DMZ" | "CYBER-GRID";
export type ImpactLevel = "HIGH" | "MED" | "LOW";
export type VerificationStatus = "CONFIRMED" | "CORROBORATED" | "SINGLE_SOURCE" | "UNVERIFIED_RUMOR";

export interface TheaterItem {
  id?: string;
  code?: TheaterCode;
  zone?: string;
  name?: string;
  score: number;
  delta_24h?: number;
}

export interface SignalItem {
  id: string;
  title: string;
  title_ko?: string;
  summary?: string;
  summary_ko?: string;
  url?: string;
  source_name: string;
  source?: string;
  channel: "CH-01" | "CH-02" | "CH-03" | "CH-04" | "CH-05" | string;
  theater: TheaterCode | string;
  impact: ImpactLevel | string;
  severity?: string;
  transport?: string;
  timestamp: string;
  delta_effect?: number | string;
  corroboration?: number;
  flash?: boolean;
  verification_status?: VerificationStatus | string;
  verification_confidence?: number;
}

export interface MarketQuote {
  symbol: string;
  price: number;
  pct_change: number;
  prev_close?: number;
  sparkline?: number[];
  [key: string]: unknown;
}

export interface TensionData {
  updated_at?: string;
  overall: {
    score: number;
    delta_24h?: number;
    tier?: string;
  };
  theaters?: TheaterItem[];
  signals?: SignalItem[];
  market_tape?: MarketQuote[];
  trending_topics?: Array<{ id?: string; mentions?: number; [key: string]: unknown }>;
  prediction_markets?: Array<{ id?: string; slug?: string; title?: string; yes_pct?: number; prob?: number; [key: string]: unknown }>;
  seismic_events?: Array<Record<string, unknown>>;
  live_crises?: Array<{ id?: string; date?: string; theater?: string; [key: string]: unknown }>;
  physical_sensors?: Record<string, unknown>;
}

export interface HouseholdProfile {
  people: number;
  horizon: 3 | 14 | 60;
  housing: "apartment" | "house";
  unit: "metric" | "us";
}

export interface SavedShelter {
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
}

export interface EmergencyCardData {
  household: string;
  rallyLocal: string;
  rallyFar: string;
  outContact: string;
  shelterNote: string;
  medicalNote: string;
}

export interface OfflineProtocol {
  id: string;
  tagEn: string;
  tagKo: string;
  titleEn: string;
  titleKo: string;
  ruleEn: string;
  ruleKo: string;
  stepsEn: string[];
  stepsKo: string[];
}

export interface TacticalOpsDeps {
  escapeHtml: (s: unknown) => string;
  formatDualClockShort: (iso: string) => string;
  getLang: () => SupportedLang | string;
  getStateData: () => TensionData | null;
  getOfflineProtocols: () => OfflineProtocol[];
  loadSavedSheltersForCard: () => SavedShelter[];
  loadEmergencyCardData: () => EmergencyCardData;
  loadPlannerState: () => HouseholdProfile;
  printOfflineEmergencyCard: (card: EmergencyCardData, planner: HouseholdProfile, isKo: boolean) => void;
  switchTab: (tabName: string) => void;
}

export interface WW3TacticalOpsApi {
  init: (config: TacticalOpsDeps) => void;
  openCrisisMode: (hazardId?: string) => void;
  closeCrisisMode: () => void;
  renderCrisisMode: () => void;
  renderWatchlistCheckinSection: () => void;
  buildSafetyCheckinMessage: (statusKey: string, customLoc: string, isKo: boolean) => string;
  loadRegionWatchlist: () => string[];
}

export interface SourceTierMeta {
  cls: "is-t1" | "is-t2" | "is-t3" | "is-t4";
  label: string;
  title: string;
}

export interface WW3FormattersApi {
  escapeHtml: (value: unknown) => string;
  safeHref: (url: unknown) => string;
  clamp: (val: number, min: number, max: number) => number;
  formatSigned: (val: unknown, suffix?: string) => string;
  formatTimestamp: (iso: string) => string;
  formatDualClockShort: (iso: string) => string;
  getSourceTierMeta: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => SourceTierMeta;
  detectDefaultUnit: () => "metric" | "us";
  normalizeHouseholdProfile: (raw: unknown, fallbackUnit?: "metric" | "us") => HouseholdProfile;
}

export interface LoaderOptions {
  silent?: boolean;
}

export interface WW3LoaderApi {
  ensureLeaflet: () => Promise<unknown>;
  ensureLightweightCharts: () => Promise<unknown>;
  ensureMapModule: (opts?: LoaderOptions) => Promise<unknown>;
  ensureSheltersModule: (opts?: LoaderOptions) => Promise<unknown>;
  ensureMarketDossierModule: (opts?: LoaderOptions) => Promise<unknown>;
  ensureWargameModule: (opts?: LoaderOptions) => Promise<unknown>;
  ensureCommunityModule: (opts?: LoaderOptions) => Promise<unknown>;
  ensureArsenalModule: (opts?: LoaderOptions) => Promise<unknown>;
}

export interface FlashAlertOptions {
  id?: string;
  title?: string;
  body?: string;
  ctaLabel?: string;
  targetTab?: string;
  autoDismissMs?: number;
  force?: boolean;
}

export interface LiveTelemetryState {
  lang: SupportedLang | string;
  activeTab: string;
  data: TensionData | null;
  supplies: unknown;
  prepFilterStage?: string;
  alertsEnabled: boolean;
  notifiedAlertKeys: Set<string>;
  wsConnected: boolean;
  sseConnected: boolean;
  lastSyncAt: number;
  lastFullFetchAt: number;
  lastWsRecalcAt: number;
  isSyncing: boolean;
  liveApiSupported: boolean;
  liveIntelApiSupported: boolean;
  initialMarketsSeeded: boolean;
  initialIntelSeeded: boolean;
  initialDeltaBaseScore: number | null;
  sessionBaselineScore: number | null;
  flashSymbols: Map<string, "up" | "down">;
  liveTickQueue: Map<string, { price: number; open: number }>;
  seenSignalIds: Set<string>;
  newSignalIds: Set<string>;
  wsInstance: WebSocket | null;
  wsReconnectTimer: number | null;
  wsFallbackTimer: number | null;
  sseInstance: EventSource | null;
  sseRetryDelayMs: number;
  flashTelemetry?: unknown;
  embassyStatus?: Record<string, unknown>;
}

export interface LiveTelemetryDeps {
  state?: LiveTelemetryState;
  dirtyTabs?: Set<string>;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (value: unknown) => string;
  formatSigned?: (value: unknown, suffix?: string) => string;
  formatMarketPrice?: (quote: MarketQuote) => string;
  buildMiniSparklineSvg?: (values: number[], color?: string, width?: number, height?: number) => string;
  getStageForScore?: (score: number) => number;
  detectActiveThreatAlerts?: (data: TensionData | null, supplies: unknown) => unknown[];
  playTacSound?: (kind: string) => void;
  updateAlertToggleUi?: () => void;
  recalculateLiveScore?: (source: string) => { score: number } | null | undefined | void;
  applyLang?: () => void;
  switchTab?: (tabName: string) => void;
  flushTabRender?: (tabName: string) => void;
  renderAll?: () => void;
  renderHero?: () => void;
  renderMarkers?: () => void;
  renderPillarBreakdown?: () => void;
  renderMarketTape?: () => void;
  renderSignals?: () => void;
  renderTrendingTopics?: () => void;
  renderTheatersAndChannels?: () => void;
  renderWarMarketsBoard?: () => void;
  renderSurvivalPrep?: () => void;
  renderEmbassyMonitor?: () => void;
}

export interface WW3LiveTelemetryApi {
  init: (deps?: LiveTelemetryDeps) => void;
  fireBreakingAlert: (opts?: FlashAlertOptions) => void;
  toggleBreakingAlerts: () => void;
  updateDocumentTitle: (activeScore: number, hasSim?: boolean) => void;
  updateLiveStatusUi: () => void;
  patchSingleQuoteInDom: (q: MarketQuote, dir?: "up" | "down" | null) => void;
  isWeekendMarketClosed: (dateObj?: Date) => boolean;
  applyLiveQuotesPayload: (liveQuotes: MarketQuote[], liveMarketRaw?: number) => void;
  apply24x7Tick: (symbol: string, spotPrice: number, openPrice24h?: number) => void;
  connect24x7BinanceStream: () => void;
  ingestFlashSignals: (incoming: SignalItem[], opts?: { triggerAlerts?: boolean }) => number;
  connectFlashEventStream: () => void;
  buildSignalPrepBtnHtml: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => string;
  fetchWithTimeout: (url: string, options?: RequestInit, timeoutMs?: number) => Promise<Response>;
  pollLiveMarketsAndData: (force?: boolean) => Promise<void>;
  pollLiveIntel: (force?: boolean) => Promise<void>;
  pollLiveSensors: (force?: boolean) => Promise<void>;
}

declare global {
  interface Window {
    WW3Formatters?: WW3FormattersApi;
    WW3Loader?: WW3LoaderApi;
    WW3LiveTelemetry?: WW3LiveTelemetryApi;
    WW3TacticalOps?: WW3TacticalOpsApi;
    WW3_I18N_PACKS?: Record<string, Record<string, string>>;
    WW3_WORKER_URL?: string;
    WW3Map?: unknown;
    WW3MarketDossier?: unknown;
    WW3Wargame?: unknown;
    WW3Community?: {
      ready?: Promise<unknown>;
      getPostsForTicker?: (symbol: string, name?: string) => unknown[];
      submitProWaitlist?: (payload: {
        features: string[];
        wtpTier: string;
        email: string | null;
        note: string;
        message: string;
        pageTab: string;
      }) => Promise<{ ok: boolean; error?: string }>;
    };
    WW3DomainPresets?: {
      SIM_COMBO_PRESETS?: unknown[];
      FALLBACK_THINK_TANK_REPORTS?: unknown[];
      THEATER_PEEK_META?: Record<string, Record<string, unknown>>;
      MARKET_INTEL_META?: Record<string, Record<string, unknown>>;
      [key: string]: unknown;
    };
    WW3WarMarkets?: {
      init: (deps?: Record<string, unknown>) => void;
      getTickerDiscussionCount: (symbol: string, name?: string) => number;
      refreshMarketDiscussionBadges: () => void;
      renderWarMarketsBoard: () => void;
    };
    WW3OverviewHero?: {
      init: (deps?: Record<string, unknown>) => void;
      THEATER_CODE_TO_ZONE: Record<string, string>;
      ZONE_TO_THEATER_CODE: Record<string, string>;
      renderPillarBreakdown: () => void;
      renderHero: () => void;
      buildMiniSparklineSvg: (values: number[], color?: string, width?: number, height?: number) => string;
      renderTopDrivers: () => void;
      renderCrowdMeter: () => void;
      renderHeroTriggers: (baseScore: number, activeScore: number, simDelta: number, hasSim: boolean) => void;
      renderMarkers: () => void;
      renderTrendSparkline: () => void;
    };
    WW3Signals?: {
      init: (deps?: Record<string, unknown>) => void;
      formatUtcShort: (ts: string) => string;
      inferSignalMarket: (sig: Partial<SignalItem> | null | undefined) => { sym: string; ko: string; en: string };
      showMapReturnToIntelChip: (itemId: string, sourceTab?: string) => void;
      cleanSignalSummary: (raw: unknown, title?: string) => string;
      buildSignalCardHtml: (sig: SignalItem, foldedSignals?: SignalItem[], isSelected?: boolean) => string;
      bindCiteButtons: (container: ParentNode | null) => void;
      renderTrendingTopics: () => void;
      renderSignals: () => void;
      normalizeReportTheater: (code: string) => string;
    };
    WW3SurvivalPrep?: {
      init: (deps?: Record<string, unknown>) => void;
      getEffectiveMarket: () => string;
      getStageForScore: (score: number) => number;
      buildPrepDisclosureText: (affiliate: Record<string, unknown> | null | undefined, isKo: boolean) => { hasAffiliate: boolean; text: string };
      openPrepGearDossier: (itemId: string | undefined) => void;
      detectActiveThreatAlerts: (data: Record<string, unknown> | null | undefined, supplies: Record<string, unknown> | null | undefined) => unknown[];
      renderSurvivalPrep: () => void;
    };
    WW3PrepAnalytics?: {
      getSummary: () => { total: number; byItem: Record<string, number>; byTier: Record<string, number>; recent: unknown[] };
      clear: () => void;
    };
    __ww3PrepClickBound?: boolean;
    WW3ProWaitlist?: {
      PRO_WAITLIST_KEY: string;
      PRO_FEATURE_OPTIONS: Array<{ id: string; en: string; ko: string; descEn: string; descKo: string }>;
      WTP_TIERS: Array<{ id: string; en: string; ko: string }>;
      sanitizeWaitlistInput: (raw: {
        features?: unknown;
        wtpTier?: unknown;
        email?: unknown;
        note?: unknown;
      }) => {
        features: string[];
        wtpTier: string;
        email: string;
        note: string;
      };
      buildWaitlistMessage: (input: { features?: unknown; wtpTier?: unknown; note?: unknown }) => string;
      loadWaitlistSubmission: () => {
        features: string[];
        wtpTier: string;
        email: string;
        note: string;
        savedAt: string;
        synced: boolean;
      } | null;
      saveWaitlistSubmission: (sub: {
        features: string[];
        wtpTier: string;
        email: string;
        note: string;
        savedAt: string;
        synced: boolean;
      }) => {
        features: string[];
        wtpTier: string;
        email: string;
        note: string;
        savedAt: string;
        synced: boolean;
      };
      openProWaitlistModal: () => void;
      initProWaitlist: () => void;
    };
    WW3Funnel?: {
      FUNNEL_STORAGE_KEY: string;
      sanitizeFunnelProps: (raw?: Record<string, unknown>) => Record<string, string | number | boolean>;
      track: (
        eventName: string,
        rawProps?: Record<string, unknown>
      ) => { ts: string; event: string; props: Record<string, string | number | boolean> } | null;
      getSummary: () => { version: 1; firstSeen: string; counts: Record<string, number>; recent: unknown[] };
      getConversionRates: () => {
        totalEvents: number;
        tabViews: number;
        simShares: number;
        proOpens: number;
        proSubmits: number;
        proSubmitRatePct: number;
        prepOutboundClicks: number;
        readinessMilestones: number;
        crisisModeOpens: number;
      };
      setBeaconEnabled: (enabled: boolean) => void;
      isBeaconEnabled: () => boolean;
      openDiagnostics: () => void;
      closeDiagnostics: () => void;
      reset: () => void;
      initFunnelTelemetry: () => void;
    };
    WW3SimEngine?: {
      init: (deps: Record<string, unknown>) => void;
      computeSimulationProjection: () => Record<string, unknown>;
      getSimulatedDelta: () => number;
      getActiveScenarioCount: () => number;
      getTheaterScenarioBoost: (theaterId: string) => number;
      serializeCustomScenariosParam: () => string;
    };
    WW3RouteShare?: {
      TAB_TO_PATH: Record<string, string>;
      PATH_TO_TAB: Record<string, string>;
      init: (deps: Record<string, unknown>) => void;
      resolveTabFromLocation: () => string;
      syncUrlState: (pushHistory?: boolean) => void;
      buildShareUrl: (forceSimulatorTab?: boolean) => string;
      buildShareSummaryText: () => string;
      openShareOnX: () => void;
      showAppToast: (msg: string, tone?: "info" | "ok" | "warn") => void;
      copyWithFeedback: (buttonEl: HTMLElement | null, text: string, copiedLabel?: string) => Promise<void>;
      downloadShareCardPng: () => void;
      syncRouteSeoMeta: (tab: string) => void;
    };
    WW3TacticalChrome?: {
      init: (deps: Record<string, unknown>) => void;
      playTacSound: (type?: string) => void;
      updateSfxToggleUi: () => void;
      toggleTacticalSfx: () => void;
      updateAlertToggleUi: () => void;
      syncOverviewLayoutChrome: () => void;
      initOverviewLayoutControls: () => void;
      openKbdShortcutsModal: () => void;
      initTacticalShortcuts: () => void;
      initUnifiedModalBehavior: () => void;
    };
    WW3OverviewTheaters?: {
      init: (deps: Record<string, unknown>) => void;
      renderDialBenchmarks: () => void;
      renderTheatersAndChannels: () => void;
      renderOverviewWarRoom: () => void;
      openTheaterPeekModal: (theaterId: string) => void;
      renderJ2Watchlist: () => void;
      renderTodayDeltaStrip: () => void;
    };
    WW3CommBridge?: {
      init: (deps: Record<string, unknown>) => void;
      getBriefingFeedData: () => { signals: unknown[]; reports: unknown[] };
      getComposerAttachables: () => { signals: unknown[]; reports: unknown[]; markets: unknown[] };
      renderCommHud: () => void;
    };
    WW3CivilianBrief?: {
      init: (deps?: Record<string, unknown>) => void;
      renderCivilianClarityBrief: () => void;
      renderReadinessQuickCheck: () => void;
      renderReturnToTodayBanner: () => void;
      openManifestoModal: () => void;
    };
    WW3AiAnalyst?: {
      init: (deps?: Record<string, unknown>) => void;
      renderAiStaticChrome: () => void;
      loadAiBriefing: (force?: boolean) => Promise<void>;
      submitAiQuestion: (questionText: string) => Promise<void>;
      renderEmbassyMonitor: () => void;
      initAiAnalyst: () => void;
    };
    WW3I18nBase?: {
      I18N?: Record<string, Record<string, string>>;
      THEATER_LABELS?: Record<string, Record<string, string>>;
      CHANNEL_BADGES?: Record<string, Record<string, string>>;
    };
    WW3ReadinessCatalog?: {
      READINESS_QUICKCHECK_ITEMS?: unknown[];
      OFFLINE_FIRST10_PROTOCOLS?: unknown[];
      PREP_ZERO_COST_ACTIONS?: unknown[];
      PREP_HAZARD_SCENARIOS?: unknown[];
      PREP_MARKETS?: Record<string, unknown>;
      PREP_LOADOUT_PACKS?: unknown[];
      PREP_CAT_ACCENT?: Record<string, string>;
    };
    gtag?: (...args: unknown[]) => void;
    plausible?: (eventName: string, options?: { props?: Record<string, unknown> }) => void;
    WW3Arsenal?: unknown;
    L?: unknown;
    LightweightCharts?: unknown;
    WW3ScoreEngine?: {
      computeFivePillarScore: (input?: Record<string, unknown>) => Record<string, unknown>;
      computeImpliedProbability: (
        score: number,
        mktScore?: number,
        superpowerPts?: number,
        predMarkets?: unknown[]
      ) => {
        prob: number;
        model_prob: number;
        horizon: string;
        regime: string;
        term_structure: Array<{ id: string; prob: number; formatted: string; [k: string]: unknown }>;
        [k: string]: unknown;
      };
      computeJ2Indicators: (input?: Record<string, unknown>) => Record<string, unknown>;
      isRhetoricOnly: (text: unknown) => boolean;
      isNegatedOrRoutine: (text: unknown) => boolean;
      getAdmiraltyCode: (sig: Partial<SignalItem> | null | undefined) => {
        code: string;
        reliability: string;
        credibility: number;
        tier: string;
        label_en: string;
        label_ko: string;
      };
      DEFAULT_PILLARS_META: Array<{ id: string; max: number; label: string; label_ko: string; short: string; short_ko: string }>;
    };
    WW3LiveScore?: {
      init: (deps?: Record<string, unknown>) => void;
      extractDriverTokens: (title: unknown) => Set<string>;
      isNearDuplicateSignal: (tokensA: Set<string>, tokensB: Set<string>) => boolean;
      dedupeTopDriverSignals: (signals: SignalItem[] | null | undefined, limit?: number) => SignalItem[];
      recalculateLiveScore: (triggerSource?: string) => Record<string, unknown> | null;
    };
    WW3MarketTape?: {
      init: (deps?: Record<string, unknown>) => void;
      formatMarketPrice: (q: Partial<MarketQuote> | null | undefined) => string;
      renderMarketTape: () => void;
    };
    WW3AppShell?: {
      SUPPORTED_LANGS: string[];
      init: (deps?: Record<string, unknown>) => void;
      getDefconLevel: (score: unknown) => number;
      formatDistanceToOutbreak: (score: number) => string;
      getVerdictForScore: (score: number) => [string, string];
      formatRelativeTime: (iso: string) => string;
      applyTheme: (theme: unknown) => void;
      resolveSupportedLang: (raw: unknown) => string;
      detectInitialLang: () => string;
      registerLocalePack: (code: unknown, dictObj: Record<string, string> | null | undefined) => boolean;
      applyLang: (lang: unknown) => void;
      flushTabRender: (tabName: string) => void;
      renderAll: () => void;
      switchTab: (tabName: string, updateUrl?: boolean) => void;
      resetSimulation: () => void;
      restoreUrlState: () => void;
    };
    WW3AppEvents?: {
      init: (deps?: Record<string, unknown>) => void;
      bindEvents: () => void;
    };
    WW3_I18N?: {
      getLang: () => string;
      setLang: (l: string) => void;
      supported: string[];
      registerPack: (code: unknown, dictObj: Record<string, string> | null | undefined) => boolean;
    };
    WW3App?: Record<string, unknown>;
    WW3Reports?: {
      init: (deps?: Record<string, unknown>) => void;
      fetchLiveReports: (force?: boolean) => void;
      selectReportById: (id: string, scrollIntoView?: boolean) => void;
      resetReportsFilters: (withToast?: boolean) => void;
      renderReports: () => void;
    };
    WW3Simulator?: {
      init: (deps?: Record<string, unknown>) => void;
      renderSimImpactDashboard: (proj: unknown) => void;
      renderSimulator: () => void;
    };
    WW3ReadinessPlanner?: {
      init: (deps?: Record<string, unknown>) => void;
      getPrepHazardById: (id: string) => unknown;
      loadZeroCostDoneSet: () => Set<string>;
      renderPrepZeroCostSection: () => void;
      renderPrepHazardBar: () => void;
      loadPlannerState: () => HouseholdProfile;
      savePlannerState: (pl: HouseholdProfile) => void;
      syncHouseholdProfile: (patch: Partial<HouseholdProfile>) => void;
      renderUnifiedHouseholdBar: () => void;
      loadSavedSheltersForCard: () => SavedShelter[];
      loadEmergencyCardData: () => EmergencyCardData;
      printOfflineEmergencyCard: (card: EmergencyCardData, planner: HouseholdProfile, isKo: boolean) => void;
      renderPrepPlannerSection: () => void;
      renderOfflineProtocolsSection: () => void;
      renderOfflineReadyBanner: () => void;
      renderPwaInstallBanner: () => void;
      initOfflineReadinessStatus: () => void;
    };
    setPrepSubtab?: (tab: string) => void;
  }
}
