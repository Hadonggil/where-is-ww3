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
  name_ko?: string;
  base_score?: number;
  score: number;
  delta_24h?: number;
  status?: string;
}

export interface RelatedSource {
  title?: string;
  source_name?: string;
  url?: string;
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
  source_type?: string;
  theater: TheaterCode | string;
  impact: ImpactLevel | string;
  severity?: string;
  severity_score?: number;
  transport?: string;
  timestamp: string;
  delta_effect?: number | string;
  corroboration?: number;
  official_corroboration?: string;
  flash?: boolean;
  verification_status?: VerificationStatus | string;
  verification_confidence?: number;
  related_sources?: RelatedSource[];
}

export interface MarketQuote {
  symbol: string;
  label?: string;
  label_ko?: string;
  category?: string;
  unit?: string;
  price: number;
  pct_change: number;
  prev_close?: number;
  z_score?: number;
  sparkline?: number[];
  [key: string]: unknown;
}

export interface TrendingTopic {
  id?: string;
  tag?: string;
  tag_ko?: string;
  theater?: TheaterCode | string;
  query?: string;
  mentions?: number;
  surge_pct?: number;
  heat?: "hot" | "warm" | string;
  [key: string]: unknown;
}

export interface PredictionMarketItem {
  id?: string;
  slug?: string;
  title?: string;
  yes_pct?: number;
  prob?: number;
  ww3_weight?: number;
  tier?: string;
  volume_24h?: number;
  liquidity?: number;
  [key: string]: unknown;
}

export interface SeismicEvent {
  id?: string;
  mag?: number;
  place?: string;
  lat?: number;
  lng?: number;
  depth_km?: number;
  time?: string;
  url?: string;
  event_type?: string;
  category?: "nuclear_watch" | "flashpoint_quake" | string;
  theater?: TheaterCode | string;
  watch_site?: string;
  watch_site_ko?: string;
  distance_km?: number | null;
  is_shallow?: boolean;
  is_explosion?: boolean;
}

export interface LiveCrisisItem {
  id?: string;
  date?: string;
  theater?: TheaterCode | string;
  severity?: "critical" | "high" | string;
  short_en?: string;
  short_ko?: string;
  title_en?: string;
  title_ko?: string;
  source_name?: string;
  source_url?: string;
  corroboration?: number;
  trigger_gate?: string;
  is_live?: boolean;
  [key: string]: unknown;
}

export interface PhysicalSensorsData {
  updated_at?: string;
  firms?: {
    ok?: boolean;
    source?: string;
    total_hotspots?: number;
    total_high_frp?: number;
    by_theater?: Record<string, { status?: string; count?: number; high_frp_count?: number; max_frp?: number }>;
    alerts?: Array<Record<string, unknown>>;
  };
  internet?: {
    ok?: boolean;
    source?: string;
    active_outages?: number;
    critical_count?: number;
    alerts?: Array<Record<string, unknown>>;
  };
  confirmed_theaters?: string[];
  sensor_health?: { online?: number; total?: number };
  [key: string]: unknown;
}

export interface PillarScoreItem {
  id: string;
  score: number;
  max: number;
  label: string;
  label_ko: string;
  short: string;
  short_ko: string;
  reason: string;
  reason_ko: string;
  basis: string;
  basis_ko: string;
}

export interface ImpliedProbabilityResult {
  prob: number;
  model_prob: number;
  polymarket_anchor?: number | null;
  polymarket_count?: number;
  source?: string;
  top_markets?: PredictionMarketItem[];
  horizon: string;
  regime: string;
  note_en?: string;
  note_ko?: string;
  term_structure: Array<{
    id: string;
    t?: number;
    label_en?: string;
    label_ko?: string;
    isAnchor?: boolean;
    prob: number;
    formatted: string;
    [k: string]: unknown;
  }>;
  [k: string]: unknown;
}

export interface FivePillarScoreResult {
  score: number;
  uncappedScore: number;
  capApplied: boolean;
  hardCap: number;
  points_to_ww3: number;
  implied_prob_12m: ImpliedProbabilityResult;
  pillars: PillarScoreItem[];
  pillarMap: Record<string, number>;
  layers: { structural: number; velocity: number; superpower: number };
  updatedTheaters: TheaterItem[];
  channels: Record<string, { score: number; status: string }>;
  audit: Record<string, unknown>;
}

export interface J2IndicatorItem {
  id: string;
  code: string;
  title_en: string;
  title_ko: string;
  status: "TRIGGERED" | "WATCH" | "NORMAL" | string;
  evidence_en: string;
  evidence_ko: string;
}

export interface J2IndicatorsResult {
  triggered: number;
  watch: number;
  normal: number;
  items: J2IndicatorItem[];
  auditCount: number;
}

export interface SimulationProjection {
  baseScore: number;
  linearDelta: number;
  cascadeBonus: number;
  cascadeReasonsEn: string[];
  cascadeReasonsKo: string[];
  rawDelta: number;
  uncappedProj: number;
  projScore: number;
  effectiveDelta: number;
  hardCap: number;
  capApplied: boolean;
  capUnlockedBySim: boolean;
  hasSim: boolean;
  activeCount: number;
  pillarsBase: Record<string, number>;
  pillarsProjected: Record<string, number>;
  baseProb: number;
  projProb: number;
  marketShocks: {
    brent: { current: number; projected: number; pct: number };
    krw: { current: number; projected: number; pct: number };
    gold: { current: number; projected: number; pct: number };
    vix: { current: number; projected: number; pts: number };
  };
  baseStage: number;
  projStage: number;
  [key: string]: unknown;
}

export interface TensionData {
  updated_at?: string;
  overall: {
    score: number;
    delta_24h?: number;
    tier?: string;
    hard_cap?: number;
    pillar_map?: Record<string, number>;
    top_drivers?: Array<Record<string, unknown>>;
    briefing_ko?: string;
    briefing_en?: string;
    [key: string]: unknown;
  };
  theaters?: TheaterItem[];
  signals?: SignalItem[];
  official_signals?: SignalItem[];
  live_signals?: SignalItem[];
  market_tape?: MarketQuote[];
  trending_topics?: TrendingTopic[];
  prediction_markets?: PredictionMarketItem[];
  seismic_events?: SeismicEvent[];
  live_crises?: LiveCrisisItem[];
  physical_sensors?: PhysicalSensorsData;
  what_if_scenarios?: Array<{
    id: string;
    title?: string;
    title_ko?: string;
    short_label?: string;
    short_label_ko?: string;
    delta?: number;
    tier?: string;
    theater?: string;
    superpower?: boolean;
    [key: string]: unknown;
  }>;
  think_tank_reports?: Array<Record<string, unknown>>;
  channels?: Array<Record<string, unknown>>;
  embassy_status?: Record<string, unknown>;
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
    WW3Map?: {
      init?: (opts?: Record<string, unknown>) => void;
      render?: (data?: TensionData | null) => void;
      focusTheater?: (theaterId: string) => void;
      setLang?: (lang: string) => void;
      [key: string]: unknown;
    };
    WW3MarketDossier?: {
      open?: (symbol: string, opts?: Record<string, unknown>) => void;
      close?: () => void;
      [key: string]: unknown;
    };
    WW3Wargame?: {
      init?: (opts?: Record<string, unknown>) => void;
      setSimMode?: (enabled: boolean) => void;
      setLang?: (lang: string) => void;
      [key: string]: unknown;
    };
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
      computeSimulationProjection: () => SimulationProjection;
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
    WW3Arsenal?: {
      init?: (opts?: Record<string, unknown>) => void;
      render?: () => void;
      setLang?: (lang: string) => void;
      [key: string]: unknown;
    };
    L?: Record<string, unknown>;
    LightweightCharts?: Record<string, unknown>;
    WW3ScoreEngine?: {
      computeFivePillarScore: (input?: Record<string, unknown>) => FivePillarScoreResult;
      computeImpliedProbability: (
        score: number,
        mktScore?: number,
        superpowerPts?: number,
        predMarkets?: unknown[]
      ) => ImpliedProbabilityResult;
      computeJ2Indicators: (input?: Record<string, unknown>) => J2IndicatorsResult;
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
      recalculateLiveScore: (triggerSource?: string) => FivePillarScoreResult | null;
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
      renderSimImpactDashboard: (proj: SimulationProjection | Record<string, unknown>) => void;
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
