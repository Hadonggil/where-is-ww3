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
  summary?: string;
  url?: string;
  source_name: string;
  channel: "CH-01" | "CH-02" | "CH-03" | "CH-04" | "CH-05" | string;
  theater: TheaterCode | string;
  impact: ImpactLevel | string;
  timestamp: string;
  delta_effect?: number | string;
  corroboration?: number;
  flash?: boolean;
  verification_status?: VerificationStatus | string;
  verification_confidence?: number;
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
  market_tape?: Array<{ symbol: string; price?: number; change_pct?: number }>;
  prediction_markets?: Array<Record<string, unknown>>;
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

export interface WW3FormattersApi {
  escapeHtml: (value: unknown) => string;
  safeHref: (url: unknown) => string;
  clamp: (val: number, min: number, max: number) => number;
  formatSigned: (val: number, suffix?: string) => string;
  formatTimestamp: (iso: string) => string;
  formatDualClockShort: (iso: string) => string;
  getSourceTierMeta: (sig: Partial<SignalItem>, isKo: boolean) => { cls: string; label: string; title: string };
  detectDefaultUnit: () => "metric" | "us";
  normalizeHouseholdProfile: (raw: unknown, fallbackUnit?: "metric" | "us") => HouseholdProfile;
}

export interface WW3LoaderApi {
  ensureLeaflet: () => Promise<unknown>;
  ensureLightweightCharts: () => Promise<unknown>;
  ensureMapModule: (opts?: { silent?: boolean }) => Promise<unknown>;
  ensureSheltersModule: (opts?: { silent?: boolean }) => Promise<unknown>;
  ensureMarketDossierModule: (opts?: { silent?: boolean }) => Promise<unknown>;
  ensureWargameModule: (opts?: { silent?: boolean }) => Promise<unknown>;
  ensureCommunityModule: (opts?: { silent?: boolean }) => Promise<unknown>;
  ensureArsenalModule: (opts?: { silent?: boolean }) => Promise<unknown>;
}

declare global {
  interface Window {
    WW3Formatters?: WW3FormattersApi;
    WW3Loader?: WW3LoaderApi;
    WW3TacticalOps?: WW3TacticalOpsApi;
    WW3_I18N_PACKS?: Record<string, Record<string, string>>;
    WW3ScoreEngine?: {
      computeFivePillarScore: (...args: unknown[]) => Record<string, unknown>;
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
      computeJ2Indicators: (...args: unknown[]) => Record<string, unknown>;
      isRhetoricOnly: (text: string) => boolean;
      isNegatedOrRoutine: (text: string) => boolean;
      getAdmiraltyCode: (sig: Partial<SignalItem>) => { code: string; tier: string; label_en: string; label_ko: string } | null;
      DEFAULT_PILLARS_META: Array<{ id: string; max: number; label: string; label_ko: string }>;
    };
  }
}
