/**
 * WHERE IS WW3? — Non-Linear What-If Simulation Projection Engine
 * Extracted from app.js into strict TypeScript for modular clarity & direct unit testing.
 */

export interface SimScenarioItem {
  id: string;
  title?: string;
  short_label?: string;
  short_label_ko?: string;
  delta: number;
  theater_id?: string;
  unlocks_cap?: boolean;
  pillars?: Record<string, number>;
  market_shocks?: {
    brent_pct?: number;
    krw_pct?: number;
    gold_pct?: number;
    vix_pts?: number;
  };
}

export interface CustomSimScenario {
  id: string;
  title: string;
  delta: number;
  selected: boolean;
  superpower?: boolean;
  impactType?: string;
}

export interface CustomImpactProfile {
  pillars: Record<string, number>;
  shocksPerPt: {
    brent_pct: number;
    krw_pct: number;
    gold_pct: number;
    vix_pts: number;
  };
}

export interface SimulationProjectionResult {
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

export interface SimEngineDeps {
  state: {
    data: {
      overall?: {
        score?: number;
        hard_cap?: number;
        pillar_map?: Record<string, number>;
      };
      what_if_scenarios?: SimScenarioItem[];
      prediction_markets?: unknown[];
      market_tape?: Array<{ symbol?: string; price?: number }>;
    } | null;
    selectedScenarios: Set<string>;
    customScenarios: CustomSimScenario[];
  };
  clamp: (val: number, min: number, max: number) => number;
  getStageForScore: (score: number) => number;
}

const PILLAR_MAX_MAP: Record<string, number> = {
  fronts: 25,
  superpower: 30,
  intel: 20,
  markets: 15,
  diplomacy: 10,
};

let deps: SimEngineDeps | null = null;

function init(nextDeps: SimEngineDeps | Record<string, unknown>): void {
  deps = nextDeps as SimEngineDeps;
}

function getCustomImpactProfiles(): Record<string, CustomImpactProfile> {
  const presets = (typeof window !== "undefined" ? window.WW3DomainPresets : null) as
    | { CUSTOM_IMPACT_PROFILES?: Record<string, CustomImpactProfile> }
    | null;
  if (presets?.CUSTOM_IMPACT_PROFILES) return presets.CUSTOM_IMPACT_PROFILES;
  return {
    global: {
      pillars: { fronts: 0.25, superpower: 0.25, intel: 0.2, markets: 0.2, diplomacy: 0.1 },
      shocksPerPt: { brent_pct: 1.0, krw_pct: 0.4, gold_pct: 0.5, vix_pts: 0.7 },
    },
  };
}

function computeSimulationProjection(): SimulationProjectionResult {
  const state = deps?.state;
  const clamp = deps?.clamp || ((v: number, min: number, max: number) => Math.min(max, Math.max(min, v)));
  const getStageForScore = deps?.getStageForScore || ((s: number) => (s >= 80 ? 5 : s >= 65 ? 4 : s >= 45 ? 3 : s >= 25 ? 2 : 1));
  const CUSTOM_IMPACT_PROFILES = getCustomImpactProfiles();

  const overall = state?.data?.overall || {};
  const baseScore = clamp(Number(overall.score) || 0, 0, 100);
  const hardCap = Number.isFinite(Number(overall.hard_cap)) ? Number(overall.hard_cap) : 55.0;
  const basePillarsRaw = overall.pillar_map || {};
  const pillarsBase: Record<string, number> = {
    fronts: Number(basePillarsRaw.fronts) || 0,
    superpower: Number(basePillarsRaw.superpower) || 0,
    intel: Number(basePillarsRaw.intel) || 0,
    markets: Number(basePillarsRaw.markets) || 0,
    diplomacy: Number(basePillarsRaw.diplomacy) || 0,
  };
  const pillarDeltas: Record<string, number> = { fronts: 0, superpower: 0, intel: 0, markets: 0, diplomacy: 0 };
  const shockTotals = { brent_pct: 0, krw_pct: 0, gold_pct: 0, vix_pts: 0 };

  let linearDelta = 0;
  let capUnlockedBySim = false;
  let activeCount = 0;
  let positiveCount = 0;
  const theaterCounts: Record<string, number> = {};

  for (const sc of state?.data?.what_if_scenarios || []) {
    if (!state?.selectedScenarios.has(sc.id)) continue;
    activeCount += 1;
    const d = Number(sc.delta) || 0;
    linearDelta += d;
    if (d > 0) {
      positiveCount += 1;
      const tid = sc.theater_id || "global";
      theaterCounts[tid] = (theaterCounts[tid] || 0) + 1;
    }
    if (sc.unlocks_cap) capUnlockedBySim = true;
    if (sc.pillars) {
      for (const k of Object.keys(pillarDeltas)) {
        pillarDeltas[k] += Number(sc.pillars[k]) || 0;
      }
    }
    if (sc.market_shocks) {
      shockTotals.brent_pct += Number(sc.market_shocks.brent_pct) || 0;
      shockTotals.krw_pct += Number(sc.market_shocks.krw_pct) || 0;
      shockTotals.gold_pct += Number(sc.market_shocks.gold_pct) || 0;
      shockTotals.vix_pts += Number(sc.market_shocks.vix_pts) || 0;
    }
  }

  for (const c of state?.customScenarios || []) {
    if (!c.selected) continue;
    activeCount += 1;
    const d = Number(c.delta) || 0;
    linearDelta += d;
    if (d > 0) {
      positiveCount += 1;
      const tid = c.impactType || "global";
      theaterCounts[tid] = (theaterCounts[tid] || 0) + 1;
    }
    if (c.superpower) capUnlockedBySim = true;
    const prof = CUSTOM_IMPACT_PROFILES[c.impactType || "global"] || CUSTOM_IMPACT_PROFILES.global;
    for (const k of Object.keys(pillarDeltas)) {
      pillarDeltas[k] += d * (prof.pillars[k] || 0.2);
    }
    shockTotals.brent_pct += d * prof.shocksPerPt.brent_pct;
    shockTotals.krw_pct += d * prof.shocksPerPt.krw_pct;
    shockTotals.gold_pct += d * prof.shocksPerPt.gold_pct;
    shockTotals.vix_pts += d * prof.shocksPerPt.vix_pts;
  }

  // Non-Linear Cascading Escalation Engine (Multi-front overstretch + same-theater spiral + alliance trigger)
  let cascadeBonus = 0;
  const cascadeReasonsEn: string[] = [];
  const cascadeReasonsKo: string[] = [];
  if (positiveCount >= 2 && linearDelta > 0) {
    const distinctTheaters = Object.keys(theaterCounts).length;
    if (distinctTheaters >= 3) {
      cascadeBonus += 6.5;
      cascadeReasonsEn.push("Multi-Front Overstretch (3+ theaters: +6.5p)");
      cascadeReasonsKo.push("다중 전선 동시 과부하 (3개+ 전선: +6.5p)");
    } else if (distinctTheaters === 2) {
      cascadeBonus += 3.0;
      cascadeReasonsEn.push("Cross-Theater Contagion (2 theaters: +3.0p)");
      cascadeReasonsKo.push("2개 전선 동시 확전 파급 (+3.0p)");
    }
    let sameTheaterExtras = 0;
    for (const cnt of Object.values(theaterCounts)) {
      if (cnt >= 2) sameTheaterExtras += cnt - 1;
    }
    if (sameTheaterExtras > 0) {
      const spiralPts = Math.min(5.0, sameTheaterExtras * 2.5);
      cascadeBonus += spiralPts;
      cascadeReasonsEn.push(`Same-Theater Escalation Spiral (+${spiralPts.toFixed(1)}p)`);
      cascadeReasonsKo.push(`단일 전선 연쇄 확전 스파이럴 (+${spiralPts.toFixed(1)}p)`);
    }
    if (capUnlockedBySim) {
      cascadeBonus += 3.5;
      cascadeReasonsEn.push("Alliance / Superpower Retaliation Cascade (+3.5p)");
      cascadeReasonsKo.push("동맹 자동개입·강대국 보복 연쇄 (+3.5p)");
    }
    cascadeBonus = Math.round(Math.min(15.0, cascadeBonus) * 10) / 10;
    if (cascadeBonus > 0) {
      pillarDeltas.fronts += cascadeBonus * 0.45;
      pillarDeltas.superpower += cascadeBonus * 0.35;
      pillarDeltas.markets += cascadeBonus * 0.2;
    }
  }

  const rawDelta = linearDelta + cascadeBonus;
  const hasSim = activeCount > 0;
  const baseAlreadyAboveCap = baseScore > hardCap + 0.05;
  const uncappedProj = clamp(baseScore + rawDelta, 0, 100);
  let projScore = uncappedProj;
  let capApplied = false;

  if (hasSim && rawDelta > 0 && !capUnlockedBySim && !baseAlreadyAboveCap && uncappedProj > hardCap) {
    projScore = hardCap;
    capApplied = true;
  }
  projScore = Math.round(projScore * 10) / 10;
  const effectiveDelta = Math.round((projScore - baseScore) * 10) / 10;

  const pillarsProjected: Record<string, number> = {};
  for (const k of Object.keys(pillarsBase)) {
    pillarsProjected[k] = Math.round(clamp(pillarsBase[k] + pillarDeltas[k], 0, PILLAR_MAX_MAP[k]) * 10) / 10;
  }

  const predMarkets = state?.data?.prediction_markets || [];
  const engine = typeof window !== "undefined" ? window.WW3ScoreEngine : undefined;
  const baseMktScore = clamp((pillarsBase.markets / 15) * 100, 0, 100);
  const projMktScore = clamp((pillarsProjected.markets / 15) * 100, 0, 100);
  const baseProbObj = engine?.computeImpliedProbability
    ? (engine.computeImpliedProbability(baseScore, baseMktScore, pillarsBase.superpower, predMarkets) as Record<string, unknown>)
    : null;
  const projProbObj = engine?.computeImpliedProbability
    ? (engine.computeImpliedProbability(projScore, projMktScore, pillarsProjected.superpower, predMarkets) as Record<string, unknown>)
    : null;
  const baseProb = Number.isFinite(Number(baseProbObj?.prob_12m_pct))
    ? Number(baseProbObj?.prob_12m_pct)
    : clamp(baseScore * 0.4, 1, 95);
  const projProb = Number.isFinite(Number(projProbObj?.prob_12m_pct))
    ? Number(projProbObj?.prob_12m_pct)
    : clamp(projScore * 0.4, 1, 95);

  const tape = state?.data?.market_tape || [];
  const findQuote = (sym: string, fallback: number): number => {
    const q = tape.find((item) => item.symbol === sym);
    return Number.isFinite(Number(q?.price)) ? Number(q?.price) : fallback;
  };
  const brentCur = findQuote("BZ=F", 83.0);
  const krwCur = findQuote("KRW=X", 1325.0);
  const goldCur = findQuote("GC=F", 3750.0);
  const vixCur = findQuote("^VIX", 23.0);

  const brentPct = Math.round(clamp(shockTotals.brent_pct, -35, 80) * 10) / 10;
  const krwPct = Math.round(clamp(shockTotals.krw_pct, -12, 25) * 10) / 10;
  const goldPct = Math.round(clamp(shockTotals.gold_pct, -20, 40) * 10) / 10;
  const vixPts = Math.round(clamp(shockTotals.vix_pts, -12, 45) * 10) / 10;

  const marketShocks = {
    brent: { current: brentCur, projected: Math.round(brentCur * (1 + brentPct / 100) * 100) / 100, pct: brentPct },
    krw: { current: krwCur, projected: Math.round(krwCur * (1 + krwPct / 100)), pct: krwPct },
    gold: { current: goldCur, projected: Math.round(goldCur * (1 + goldPct / 100)), pct: goldPct },
    vix: { current: vixCur, projected: Math.round(clamp(vixCur + vixPts, 10, 90) * 10) / 10, pts: vixPts },
  };

  return {
    baseScore,
    linearDelta: Math.round(linearDelta * 10) / 10,
    cascadeBonus,
    cascadeReasonsEn,
    cascadeReasonsKo,
    rawDelta: Math.round(rawDelta * 10) / 10,
    uncappedProj: Math.round(uncappedProj * 10) / 10,
    projScore,
    effectiveDelta,
    hardCap,
    capApplied,
    capUnlockedBySim,
    hasSim,
    activeCount,
    pillarsBase,
    pillarsProjected,
    baseProb,
    projProb,
    marketShocks,
    baseStage: getStageForScore(baseScore),
    projStage: getStageForScore(projScore),
  };
}

function getSimulatedDelta(): number {
  if (!deps?.state?.data) return 0;
  return computeSimulationProjection().effectiveDelta;
}

function getActiveScenarioCount(): number {
  const st = deps?.state;
  if (!st) return 0;
  return st.selectedScenarios.size + st.customScenarios.filter((c) => c.selected).length;
}

function getTheaterScenarioBoost(theaterId: string): number {
  const st = deps?.state;
  if (!st?.data) return 0;
  let boost = 0;
  for (const sc of st.data.what_if_scenarios || []) {
    if (st.selectedScenarios.has(sc.id) && sc.theater_id === theaterId) boost += sc.delta;
  }
  return boost;
}

function serializeCustomScenariosParam(): string {
  const st = deps?.state;
  if (!st) return "";
  return st.customScenarios
    .map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}|${c.superpower ? 1 : 0}|${c.impactType || "global"}`)
    .join(";");
}

if (typeof window !== "undefined") {
  window.WW3SimEngine = {
    init,
    computeSimulationProjection,
    getSimulatedDelta,
    getActiveScenarioCount,
    getTheaterScenarioBoost,
    serializeCustomScenariosParam,
  };
}

export {};
