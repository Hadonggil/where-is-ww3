/**
 * WHERE IS WW3? — Unified 5-Pillar Absolute Outbreak Scoring Engine (v3.0)
 * Deterministic client-side engine mirrored with collector/scoring.py.
 * Eliminates 30-day rolling-median drift and recalculates all 5 pillars on every
 * live-intel, live-markets, or 24/7 WebSocket refresh.
 */

interface PillarMeta {
  id: string;
  max: number;
  label: string;
  label_ko: string;
  short: string;
  short_ko: string;
}

interface ScoreSignal {
  id?: string;
  title?: string;
  summary?: string;
  source_name?: string;
  source?: string;
  channel?: string;
  source_type?: string;
  corroboration?: number;
  verification_status?: string;
  official_corroboration?: string;
  theater?: string;
  timestamp?: string;
}

interface ScoreQuote {
  symbol?: string;
  pct_change?: number;
  price?: number;
  z_score?: number;
  sparkline?: number[];
}

interface ScoreSeismicEvent {
  category?: string;
  mag?: number;
  is_explosion?: boolean;
  is_shallow?: boolean;
}

interface ScoreTheater {
  id: string;
  base_score?: number;
  score?: number;
  [key: string]: unknown;
}

interface PhysicalSensorsInput {
  firms?: {
    total_hotspots?: number;
    by_theater?: Record<string, { status?: string }>;
  };
  internet?: {
    critical_count?: number;
    active_outages?: number;
  };
  sensor_health?: {
    online?: number;
    total?: number;
  };
  confirmed_theaters?: string[];
}

interface ScoringRubric {
  no_superpower_hard_cap?: number;
  superpower_unlock_threshold?: number;
  pillars?: PillarMeta[];
}

interface PredictionMarketInput {
  yes_pct?: number;
  ww3_weight?: number;
  tier?: string;
  volume_24h?: number;
  liquidity?: number;
  [key: string]: unknown;
}

interface SignalCluster {
  rep: ScoreSignal;
  members: ScoreSignal[];
  sources: Set<string>;
  tokens: Set<string>;
  theater: string;
  tsMs: number;
}

const DEFAULT_PILLARS_META: PillarMeta[] = [
  { id: "fronts", max: 25, label: "Multi-Front Conflict", label_ko: "다중 전선·교전 구조", short: "Fronts", short_ko: "전선 구조" },
  { id: "superpower", max: 30, label: "Great-Power & Nuclear", label_ko: "강대국 군사·핵 태세", short: "Superpower", short_ko: "강대국·핵" },
  { id: "intel", max: 20, label: "Live Wire & OSINT", label_ko: "실시간 외신·OSINT", short: "Wire/OSINT", short_ko: "외신·OSINT" },
  { id: "markets", max: 15, label: "War Market Stress", label_ko: "전쟁 시장 스트레스", short: "Markets", short_ko: "전쟁 시장" },
  { id: "diplomacy", max: 10, label: "Diplomatic & Maritime", label_ko: "외교·물류·민간 경보", short: "Diplo/Grid", short_ko: "외교·물류" },
];

const RHETORIC_PATTERNS: RegExp[] = [
  /\b(warns?|warning|could|might|may|would|if|bluster|boasts?|claims?|threatens?|vows?|urges?|calls? for|opinion|editorial|analysis|by 20\d\d|for 20\d\d|eyes?|seeks?|plans? to|risks?|leaves .* uneasy|guest opinion|why the|how a)\b/i,
  /(경고|가능성|우려|주장|전망|계획|추진|분석|논란)/,
];

const CONFIRMED_ACTION_PATTERNS: RegExp[] = [
  /\b(invoked|activated|declared war|signed mobilization|general mobilization order|detonated|nuclear detonation|struck|launched|hit by|killed|wounded|intercepted|shot down|blockaded|choked off|seized|sunk|cut subsea)\b/i,
  /(선전포고|총동원령 발동|핵실험 확인|직접 교전|격추|타격 확인|봉쇄 개시)/,
];

// Filter out denials, pre-notified routine drills, wargames & historical retrospectives
const NEGATION_OR_ROUTINE_PATTERNS: RegExp[] = [
  /\b(ruled out|rules out|not invoked|will not invoke|did not invoke|no plans to|denies?|denied|dismisses?|rejects? claims?|false alarm|hoax)\b/i,
  /\b(annual drill|scheduled drill|routine drill|scheduled exercise|routine exercise|joint exercise|wargame|tabletop exercise|simulated|simulation|training exercise)\b/i,
  /\b(anniversary|years ago|decades ago|history of|historical|cold war era|1945|1962|cuban missile crisis|hiroshima|nagasaki|documentary|book review)\b/i,
  /(부인|사실무근|계획 없어|배제|정례 훈련|연례 훈련|연합 훈련|모의 훈련|도상 훈련|기념일|주년|역사적|냉전 시절)/,
];

const SUPERPOWER_TERMS: Array<{ re: RegExp; weight: number; confirmedOnly: boolean }> = [
  { re: /\b(declaration of war|declared war|formal war)\b|선전포고/i, weight: 8.5, confirmedOnly: true },
  { re: /\barticle 5\b/i, weight: 7.0, confirmedOnly: false },
  { re: /\b(nuclear strike|nuclear detonation|tactical nuclear)\b|핵공격|핵폭발/i, weight: 8.0, confirmedOnly: false },
  { re: /\b(nato[- ]russia|direct clash|direct combat between)\b/i, weight: 6.0, confirmedOnly: false },
  { re: /\b(general mobilization|defcon [12])\b|총동원령/i, weight: 6.0, confirmedOnly: false },
  { re: /\b(icbm launch|full-scale invasion)\b/i, weight: 5.5, confirmedOnly: false },
  { re: /\b(strait blockade|naval blockade)\b/i, weight: 4.5, confirmedOnly: false },
];

const KINETIC_TERMS: Array<{ re: RegExp; weight: number }> = [
  { re: /\b(airstrikes?|missile strikes?|ballistic missiles?|hypersonic|shelling|bombardment)\b/i, weight: 2.2 },
  { re: /\b(drones?|drone strike|intercepted|air defense|warships?|aircraft carrier|submarine)\b/i, weight: 1.5 },
  { re: /\b(strikes?|killed|wounded|casualties|incursion|airspace|scrambled)\b/i, weight: 1.4 },
  { re: /\b(nuclear|warhead|enrichment|uranium|icbm|mobilization|blockade)\b/i, weight: 1.8 },
];

const DIPLO_MARITIME_TERMS: Array<{ re: RegExp; weight: number }> = [
  { re: /\b(ordered departure|authorized departure|evacuation|embassy evacuated)\b/i, weight: 2.4 },
  { re: /\b(level 4|do not travel|diplomatic alert)\b/i, weight: 1.1 },
  { re: /\b(strait of hormuz|bab al-mandab|red sea blockade|naval blockade|tanker|chokepoint)\b/i, weight: 1.8 },
  { re: /\b(subsea cable|undersea cable|power grid|blackout|cyberattack|gps jamming)\b/i, weight: 1.6 },
];

const DEESCALATION_RE = /\b(ceasefire|truce|peace deal|peace talks|armistice|de-escalation)\b/i;

const THEATER_CODE_TO_ID: Record<string, string> = {
  "ME-HORMUZ": "middle_east",
  "EU-EAST": "eastern_europe",
  "EA-STRAIT": "east_asia",
  "KR-DMZ": "korean_peninsula",
  "CYBER-GRID": "cyber_infra",
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function isRhetoricOnly(text: unknown): boolean {
  const str = String(text || "");
  const hasRhetoric = RHETORIC_PATTERNS.some((re) => re.test(str));
  const hasConfirmed = CONFIRMED_ACTION_PATTERNS.some((re) => re.test(str));
  return hasRhetoric && !hasConfirmed;
}

function isNegatedOrRoutine(text: unknown): boolean {
  const str = String(text || "");
  return NEGATION_OR_ROUTINE_PATTERNS.some((re) => re.test(str));
}

const ADMIRALTY_A_RE = /\b(reuters|associated press|ap news|afp|bbc|bloomberg|usgs|dod|pentagon|state\.gov|nato|un|iaea|firms|ioda|official)\b/i;
const ADMIRALTY_B_RE = /\b(financial times|wsj|wall street journal|new york times|nytimes|guardian|al jazeera|defense|janes|war zone|twz|csis|isw|rusi|sipri|economist|cnn|sky news|yonhap|nhk|kyodo)\b/i;

function getAdmiraltyCode(sig: ScoreSignal | null | undefined): {
  code: string;
  reliability: "A" | "B" | "C" | "D";
  credibility: 1 | 2 | 3 | 4;
  tier: "high" | "med" | "low";
  label_en: string;
  label_ko: string;
} {
  const src = String(sig?.source_name || sig?.source || "").toLowerCase();
  const ch = String(sig?.channel || "");
  const srcType = String(sig?.source_type || "").toLowerCase();
  const corrob = Math.max(1, Number(sig?.corroboration || 1));
  const vStatus = String(sig?.verification_status || "").toUpperCase();
  const text = `${sig?.title || ""} ${sig?.summary || ""}`;
  const rhetoric = isRhetoricOnly(text);
  const routine = isNegatedOrRoutine(text);
  const confirmedAct = CONFIRMED_ACTION_PATTERNS.some((re) => re.test(text));

  const offCorrob = String(sig?.official_corroboration || "").toUpperCase();
  const isOfficialCh = ch === "CH-05" || srcType === "official";

  let reliability: "A" | "B" | "C" | "D" = "C";
  if (isOfficialCh) {
    // Anti-propaganda guard: standalone official MoD claim is capped at B3/B4 until independently corroborated
    reliability = offCorrob === "CROSS_VERIFIED" || (corrob >= 2 && vStatus !== "UNVERIFIED_RUMOR") ? "A" : "B";
  } else if (ADMIRALTY_A_RE.test(src) || vStatus === "CONFIRMED") {
    reliability = "A";
  } else if (ADMIRALTY_B_RE.test(src) || ch === "CH-01" || ch === "CH-02") {
    reliability = "B";
  } else if (srcType === "telegram" || srcType === "reddit" || ch === "CH-04" || vStatus === "UNVERIFIED_RUMOR") {
    reliability = corrob >= 2 ? "C" : "D";
  } else {
    reliability = corrob >= 2 ? "B" : "C";
  }

  let credibility: 1 | 2 | 3 | 4 = 3;
  if (routine || vStatus === "UNVERIFIED_RUMOR") {
    credibility = 4;
  } else if (isOfficialCh) {
    credibility = offCorrob === "CROSS_VERIFIED" || corrob >= 2 ? 1 : rhetoric ? 4 : 3;
  } else if (vStatus === "CONFIRMED" || (confirmedAct && corrob >= 2 && !rhetoric)) {
    credibility = 1;
  } else if (vStatus === "CORROBORATED" || (confirmedAct && !rhetoric) || (!rhetoric && corrob >= 2)) {
    credibility = 2;
  } else if (rhetoric && corrob < 2) {
    credibility = 4;
  } else {
    credibility = 3;
  }

  const code = `${reliability}${credibility}`;
  const tier: "high" | "med" | "low" =
    (reliability === "A" || reliability === "B") && credibility <= 2
      ? "high"
      : credibility >= 4 || reliability === "D"
        ? "low"
        : "med";
  const relLabels: Record<"A" | "B" | "C" | "D", [string, string]> = {
    A: ["Completely Reliable", "최상위 공신력 출처"],
    B: ["Usually Reliable", "신뢰 외신·군사매체"],
    C: ["Fairly Reliable", "OSINT·복수 첩보원"],
    D: ["Unverified Source", "단독·미검증 출처"],
  };
  const credLabels: Record<1 | 2 | 3 | 4, [string, string]> = {
    1: ["Confirmed", "사실 확인됨"],
    2: ["Probably True", "개연성 높음"],
    3: ["Possibly True", "추가 확인 필요"],
    4: ["Doubtful / Routine", "루머·수사·정례훈련 감쇠"],
  };
  return {
    code,
    reliability,
    credibility,
    tier,
    label_en: `NATO ${code} · ${relLabels[reliability][0]} / ${credLabels[credibility][0]}`,
    label_ko: `NATO 첩보등급 ${code} · ${relLabels[reliability][1]} / ${credLabels[credibility][1]}`,
  };
}

function computeQuoteZScore(q: ScoreQuote | null | undefined, stressPct: number, minVol: number): number {
  if (Number.isFinite(Number(q?.z_score))) {
    return clamp(Number(q?.z_score), -4, 5);
  }
  const spark = Array.isArray(q?.sparkline) ? q.sparkline.map(Number).filter((v) => Number.isFinite(v) && v > 0) : [];
  if (spark.length < 4) {
    return clamp(stressPct / Math.max(0.25, minVol), -4, 5);
  }
  const rets: number[] = [];
  for (let i = 1; i < spark.length; i += 1) {
    rets.push(((spark[i] - spark[i - 1]) / spark[i - 1]) * 100);
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, r) => a + (r - mean) * (r - mean), 0) / Math.max(1, rets.length - 1);
  const std = Math.max(minVol, Math.sqrt(variance));
  return clamp((stressPct - mean) / std, -4, 5);
}

function computeMarketPillar(marketTape: ScoreQuote[] | unknown): {
  points: number;
  ch2Score: number;
  stressedCategories: number;
  sigmaShocks: number;
  maxZScore: number;
  status: string;
  reason: string;
  reason_ko: string;
} {
  const quotes: ScoreQuote[] = Array.isArray(marketTape) ? (marketTape as ScoreQuote[]) : [];
  if (!quotes.length) {
    return {
      points: 5.5,
      ch2Score: 38.0,
      stressedCategories: 0,
      sigmaShocks: 0,
      maxZScore: 0,
      status: "DEGRADED",
      reason: "Market tape offline (fallback baseline)",
      reason_ko: "시장 시세 오프라인 (기본값 유지)",
    };
  }

  const catStress: Record<string, number[]> = {};
  const stressedCats = new Set<string>();
  const SEMI_SYMS = new Set(["^SOX", "TSM", "005930.KS", "000660.KS", "ASML", "8035.T", "NVDA"]);
  const semiStressVals: number[] = [];
  let semiZShocks = 0;
  let semiMaxZ = 0;
  let semiStressed = false;
  let vixPts = 0;
  let sigmaShocks = 0;
  let maxZScore = 0;

  const recordZ = (z: number): number => {
    if (z > maxZScore) maxZScore = z;
    if (z >= 2.0) sigmaShocks += 1;
    return clamp((z - 0.4) / 2.6, 0, 1.35);
  };

  for (const q of quotes) {
    const sym = String(q.symbol || "");
    const pct = Number(q.pct_change || 0);
    const price = Number(q.price || 0);

    if (sym === "^VIX") {
      const z = computeQuoteZScore(q, pct, 4.0);
      const zStress = recordZ(z);
      const levelStress = clamp((price - 14.0) / 22.0, 0, 1.4);
      vixPts = clamp((levelStress * 0.55 + zStress * 0.45) * 3.5, 0, 3.8);
      if (price >= 21.0 || z >= 1.8) stressedCats.add("volatility");
    } else if (sym === "BZ=F" || sym === "CL=F") {
      const z = computeQuoteZScore(q, pct, 1.8);
      const zStress = recordZ(z);
      const levelStress = clamp((price - 74.0) / 46.0, 0, 1.2);
      const val = clamp((levelStress * 0.45 + zStress * 0.55) * 3.8, 0, 4.0);
      (catStress.energy ||= []).push(val);
      if (price >= 88.0 || z >= 1.8) stressedCats.add("energy");
    } else if (sym === "NG=F") {
      const z = computeQuoteZScore(q, pct, 2.5);
      const zStress = recordZ(z);
      (catStress.energy ||= []).push(clamp(zStress * 3.2, 0, 3.5));
      if (z >= 1.8) stressedCats.add("energy");
    } else if (sym === "ZW=F" || sym === "ZC=F" || sym === "DBA") {
      const z = computeQuoteZScore(q, pct, 1.5);
      const zStress = recordZ(z);
      (catStress.food ||= []).push(clamp(zStress * 2.8, 0, 3.0));
      if (z >= 1.8) stressedCats.add("food");
    } else if (sym === "GC=F" || sym === "PAXG-USD") {
      const z = computeQuoteZScore(q, pct, 0.9);
      const zStress = recordZ(z);
      (catStress.safe_haven ||= []).push(clamp(0.55 + zStress * 2.25, 0, 2.8));
      if (z >= 1.6) stressedCats.add("safe_haven");
    } else if (
      sym === "DX-Y.NYB" ||
      sym === "KRW=X" ||
      sym === "EURUSD=X" ||
      sym === "JPY=X" ||
      sym === "CNY=X" ||
      sym === "GBPUSD=X" ||
      sym === "CHF=X" ||
      sym === "TWD=X"
    ) {
      const invertedFx = sym === "EURUSD=X" || sym === "GBPUSD=X" || sym === "CHF=X" || sym === "JPY=X";
      const stressPct = invertedFx ? -pct : pct;
      const z = computeQuoteZScore(q, stressPct, 0.4);
      const zStress = recordZ(z);
      (catStress.currency ||= []).push(clamp(0.35 + zStress * 1.85, 0, 2.2));
      if (z >= 1.6) stressedCats.add("currency");
    } else if (sym === "ITA") {
      const z = computeQuoteZScore(q, pct, 1.0);
      const zStress = recordZ(z);
      (catStress.defense ||= []).push(clamp(0.35 + zStress * 1.65, 0, 2.0));
      if (z >= 1.6) stressedCats.add("defense");
    } else if (SEMI_SYMS.has(sym)) {
      // Inverse direction: sharp semiconductor sell-off signals supply-chain/war shock,
      // but only contributes to WW3 Market pillar when confirmed by kinetic/macro war assets.
      const stressPct = -pct;
      const z = computeQuoteZScore(q, stressPct, 1.8);
      if (z > semiMaxZ) semiMaxZ = z;
      if (z >= 2.0) semiZShocks += 1;
      const zStress = clamp((z - 0.4) / 2.6, 0, 1.35);
      semiStressVals.push(clamp(zStress * 2.1, 0, 2.2));
      if (z >= 1.8) semiStressed = true;
    }
    // Note: BTC-USD is displayed in the 24/7 market tape for liquidity reference only
    // and intentionally excluded from kinetic war-risk stress scoring.
  }

  // Cross-asset confirmation gate: block standalone AI-earnings/tech sell-offs from inflating WW3 score
  const kineticConfirmed =
    stressedCats.has("energy") ||
    stressedCats.has("safe_haven") ||
    stressedCats.has("defense") ||
    stressedCats.has("currency") ||
    stressedCats.has("food");

  if (kineticConfirmed && semiStressVals.length) {
    catStress.semiconductor = semiStressVals;
    if (semiMaxZ > maxZScore) maxZScore = semiMaxZ;
    sigmaShocks += semiZShocks;
    if (semiStressed) stressedCats.add("semiconductor");
  }

  const catSum = Object.values(catStress).reduce((acc, arr) => {
    const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
    return acc + mean;
  }, 0);

  // Dampen equity-only VIX spike if no commodity/FX confirms
  const nonVixCount = Array.from(stressedCats).filter((c) => c !== "volatility").length;
  const effectiveVix = nonVixCount === 0 ? vixPts * 0.55 : vixPts;
  const comovementBonus = stressedCats.size >= 3 ? Math.min(2.2, (stressedCats.size - 2) * 0.75) : 0;

  const points = round1(clamp(catSum + effectiveVix + comovementBonus, 0.5, 15.0));
  const ch2Score = round1(clamp((points / 15.0) * 100.0, 5.0, 98.0));
  const status = stressedCats.size >= 2 && ch2Score >= 68.0 ? "SPIKE" : "ACTIVE";

  return {
    points,
    ch2Score,
    stressedCategories: stressedCats.size,
    sigmaShocks,
    maxZScore: round1(maxZScore),
    status,
    reason: `${stressedCats.size} stressed asset class(es) · ${sigmaShocks} ≥2σ shock(s) across ${quotes.length} markets`,
    reason_ko: `${quotes.length}종 중 ${stressedCats.size}개 자산군 경계 · 2σ 이탈 ${sigmaShocks}종`,
  };
}

const CLUSTER_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "amid",
  "says", "said", "will", "are", "has", "have", "its", "new", "more", "than", "about",
  "near", "under", "between", "against", "report", "reports", "update", "breaking", "live",
]);

function tokenizeTitle(title: string): Set<string> {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\uac00-\ud7a3\s]/g, " ");
  const tokens = new Set<string>();
  for (const tok of cleaned.split(/\s+/)) {
    if (!tok || CLUSTER_STOPWORDS.has(tok)) continue;
    if (tok.length >= 3 || /^(us|uk|un|eu|nk|sk|ww3)$/.test(tok)) {
      tokens.add(tok);
    }
  }
  return tokens;
}

function clusterIntelSignals(nonMarketSigs: ScoreSignal[]): SignalCluster[] {
  const clusters: SignalCluster[] = [];
  for (const sig of nonMarketSigs) {
    const tokens = tokenizeTitle(sig.title || sig.summary || "");
    const tsMs = Date.parse(sig.timestamp || "");
    const theater = String(sig.theater || "GLOBAL");
    const sourceName = String(sig.source_name || sig.source || sig.channel || "unknown").toLowerCase();

    let matched: SignalCluster | null = null;
    for (const cl of clusters) {
      if (cl.theater !== "GLOBAL" && theater !== "GLOBAL" && cl.theater !== theater) continue;
      if (!Number.isNaN(tsMs) && !Number.isNaN(cl.tsMs) && Math.abs(tsMs - cl.tsMs) > 36 * 3600000) continue;
      let overlap = 0;
      for (const t of tokens) {
        if (cl.tokens.has(t)) overlap += 1;
      }
      const union = tokens.size + cl.tokens.size - overlap;
      const jaccard = union > 0 ? overlap / union : 0;
      if (jaccard >= 0.34 || overlap >= 3) {
        matched = cl;
        break;
      }
    }

    if (matched) {
      matched.members.push(sig);
      matched.sources.add(sourceName);
      for (const t of tokens) matched.tokens.add(t);
      const curText = `${matched.rep.title || ""} ${matched.rep.summary || ""}`;
      const newText = `${sig.title || ""} ${sig.summary || ""}`;
      const curScore = (isRhetoricOnly(curText) ? 0 : 2) + (matched.rep.channel === "CH-01" ? 1 : 0);
      const newScore = (isRhetoricOnly(newText) ? 0 : 2) + (sig.channel === "CH-01" ? 1 : 0);
      if (newScore > curScore) matched.rep = sig;
    } else {
      clusters.push({
        rep: sig,
        members: [sig],
        sources: new Set([sourceName]),
        tokens,
        theater,
        tsMs,
      });
    }
  }
  return clusters;
}

function computeIntelAndSuperpower(signals: ScoreSignal[] | unknown, seismicEvents: ScoreSeismicEvent[] | unknown) {
  const allSigs: ScoreSignal[] = Array.isArray(signals) ? (signals as ScoreSignal[]) : [];
  const nonMarketSigs = allSigs.filter((s) => s.channel !== "CH-02" && s.source_type !== "market");
  const clusters = clusterIntelSignals(nonMarketSigs);
  const duplicatesCollapsed = Math.max(0, nonMarketSigs.length - clusters.length);

  let wireKinetic = 0;
  let osintKinetic = 0;
  let attnKinetic = 0;
  let wireCount = 0;
  let osintCount = 0;
  let diploRaw = 0;
  let diploHits = 0;
  let superpowerConfirmed = 0;
  let superpowerRhetoric = 0;
  let rhetoricDampenedCount = 0;
  let confirmedTriggerCount = 0;
  const theaterLiveHeat: Record<string, number> = {
    middle_east: 0,
    eastern_europe: 0,
    east_asia: 0,
    korean_peninsula: 0,
    cyber_infra: 0,
  };

  const nowMs = Date.now();

  for (const cl of clusters) {
    const sig = cl.rep;
    const text = `${sig.title || ""} ${sig.summary || ""}`;
    const rhetoric = isRhetoricOnly(text);
    if (rhetoric) rhetoricDampenedCount += 1;

    // Recency decay: fresh <6h = 1.0, <24h = 0.85, <48h = 0.65, older = 0.45
    let recencyMult = 0.85;
    const tsMs = Date.parse(sig.timestamp || "");
    if (!Number.isNaN(tsMs)) {
      const ageHours = Math.max(0, (nowMs - tsMs) / 3600000);
      if (ageHours <= 6) recencyMult = 1.0;
      else if (ageHours <= 24) recencyMult = 0.85;
      else if (ageHours <= 48) recencyMult = 0.65;
      else recencyMult = 0.45;
    }

    // Unique-outlet confidence multiplier (1 event = 1 cluster; multi-outlet boosts confidence, not raw count)
    const corrob = Math.max(cl.sources.size, Number(sig.corroboration || 1));
    const corrobMult = corrob <= 1 ? 0.78 : corrob === 2 ? 1.0 : Math.min(1.25, 1.05 + (corrob - 2) * 0.1);

    const negatedOrRoutine = isNegatedOrRoutine(text);
    let kinetic = 0;
    for (const item of KINETIC_TERMS) {
      if (item.re.test(text)) kinetic += item.weight;
    }
    if (DEESCALATION_RE.test(text)) kinetic = Math.max(0, kinetic - 1.5);

    const rhetoricMult = negatedOrRoutine ? 0.15 : rhetoric ? 0.35 : 1.0;
    const weightedKinetic = kinetic * rhetoricMult * recencyMult * corrobMult;

    if (sig.channel === "CH-01") {
      wireCount += 1;
      wireKinetic += weightedKinetic;
    } else if (sig.channel === "CH-03") {
      osintCount += 1;
      osintKinetic += weightedKinetic * (sig.source_type === "telegram" ? 0.78 : 1.0);
    } else if (sig.channel === "CH-04") {
      attnKinetic += weightedKinetic * 0.75;
    }

    const thId = sig.theater ? THEATER_CODE_TO_ID[sig.theater] : undefined;
    if (thId && weightedKinetic > 0) {
      theaterLiveHeat[thId] += weightedKinetic;
    }

    // Diplomatic & Maritime / Grid pillar
    let dHit = 0;
    for (const item of DIPLO_MARITIME_TERMS) {
      if (item.re.test(text)) dHit += item.weight;
    }
    if (dHit > 0 && !negatedOrRoutine) {
      diploHits += 1;
      diploRaw += Math.min(3.0, dHit) * (rhetoric ? 0.4 : 1.0) * recencyMult;
    }

    // Superpower & Nuclear Posture pillar (never triggered by denials, routine drills, or history pieces)
    if (!negatedOrRoutine) {
      let spHit = 0;
      const spIsConfirmed = !rhetoric && (corrob >= 2 || CONFIRMED_ACTION_PATTERNS.some((re) => re.test(text)));
      for (const item of SUPERPOWER_TERMS) {
        if (item.re.test(text)) {
          if (item.confirmedOnly && !spIsConfirmed) {
            spHit += item.weight * 0.2;
          } else {
            spHit += item.weight;
          }
        }
      }
      if (spHit > 0) {
        if (spIsConfirmed) {
          confirmedTriggerCount += 1;
          superpowerConfirmed += Math.min(14.0, spHit * corrobMult * recencyMult);
        } else {
          superpowerRhetoric += Math.min(2.2, spHit * 0.3 * recencyMult);
        }
      }
    }
  }

  // USGS Nuclear-Watch Seismic check
  const seismic: ScoreSeismicEvent[] = Array.isArray(seismicEvents) ? (seismicEvents as ScoreSeismicEvent[]) : [];
  let nuclearSeismicPts = 0;
  for (const ev of seismic) {
    const mag = Number(ev.mag || 0);
    if (ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && mag >= 3.8))) {
      nuclearSeismicPts += ev.is_explosion ? 8.0 : 4.5;
      confirmedTriggerCount += 1;
    }
  }

  // Diminishing-returns absolute mapping (no 30-day rolling median!)
  const combinedIntelRaw = wireKinetic * 0.58 + osintKinetic * 0.42 + attnKinetic * 0.15;
  const intelPoints = round1(clamp(20.0 * (1.0 - Math.exp(-combinedIntelRaw / 42.0)), 1.0, 20.0));

  // Rhetoric-only superpower chatter is strictly capped at 3.5 pts so it cannot unlock the 55% Hard Cap!
  const rhetoricCapped = Math.min(3.5, superpowerRhetoric);
  const superpowerPoints = round1(clamp(superpowerConfirmed + nuclearSeismicPts + rhetoricCapped, 0.0, 30.0));

  const diplomacyPoints = round1(clamp(10.0 * (1.0 - Math.exp(-diploRaw / 14.0)), 0.5, 10.0));

  // Channel 0-100 telemetry equivalents (for 5 Fronts / Channels tab)
  const ch1Score = round1(clamp(100.0 * (1.0 - Math.exp(-wireKinetic / 48.0)), 8.0, 98.0));
  const ch3Score = round1(clamp(100.0 * (1.0 - Math.exp(-osintKinetic / 34.0)), 8.0, 98.0));
  const ch4Score = round1(clamp(100.0 * (1.0 - Math.exp(-attnKinetic / 16.0)), 6.0, 96.0));

  return {
    intelPoints,
    superpowerPoints,
    confirmedSuperpowerPts: round1(superpowerConfirmed + nuclearSeismicPts),
    confirmedTriggerCount,
    rhetoricDampenedCount,
    clusterCount: clusters.length,
    duplicatesCollapsed,
    diplomacyPoints,
    diploHits,
    wireCount,
    osintCount,
    ch1Score,
    ch3Score,
    ch4Score,
    theaterLiveHeat,
    intelReason: `${clusters.length} unique events (${duplicatesCollapsed} dupes collapsed · ${rhetoricDampenedCount} rhetoric dampened)`,
    intelReasonKo: `고유 사건 ${clusters.length}개 (중복 ${duplicatesCollapsed}건 제거 · 수사 ${rhetoricDampenedCount}건 감쇠)`,
    spReason:
      confirmedTriggerCount > 0
        ? `${confirmedTriggerCount} confirmed strategic trigger(s) active`
        : superpowerPoints > 0
          ? `Rhetoric/warning chatter only (capped ≤3.5p)`
          : `No direct great-power military/nuclear trigger`,
    spReasonKo:
      confirmedTriggerCount > 0
        ? `검증된 강대국·핵 트리거 ${confirmedTriggerCount}건 감지`
        : superpowerPoints > 0
          ? `경고·수사적 발언만 포착 (최대 3.5p 상한)`
          : `강대국 직접 교전·핵 태세 트리거 없음`,
    diploReason: `${diploHits} diplomatic, blockade & grid alert(s)`,
    diploReasonKo: `외교 철수·해협·인프라 경보 ${diploHits}건 반영`,
  };
}

function computeFrontsPillar(theaters: ScoreTheater[] | unknown, theaterLiveHeat: Record<string, number>) {
  const list: ScoreTheater[] = Array.isArray(theaters) ? (theaters as ScoreTheater[]) : [];
  if (!list.length) {
    return {
      points: 10.0,
      updatedTheaters: [] as Array<ScoreTheater & { score: number }>,
      activeFrontCount: 0,
      reason: "No theater telemetry",
      reason_ko: "전선 데이터 없음",
    };
  }

  const updatedTheaters = list.map((th) => {
    const base = Number.isFinite(Number(th.base_score)) ? Number(th.base_score) : Number(th.score || 30.0);
    const liveHeat = Number(theaterLiveHeat?.[th.id] || 0);
    const liveTarget = clamp(16.0 + 70.0 * (1.0 - Math.exp(-liveHeat / 18.0)), 12.0, 88.0);
    const blended = liveHeat > 0 ? round1(base * 0.65 + liveTarget * 0.35) : round1(base);
    return {
      ...th,
      base_score: round1(base),
      score: blended,
    };
  });

  const hotFronts = updatedTheaters.filter((t) => t.score >= 45.0).length;
  const smoothFrontBonus = Math.min(
    6.0,
    updatedTheaters.reduce((sum, t) => sum + clamp((t.score - 35.0) / 20.0, 0, 1) * 1.5, 0)
  );
  const avgTop3 =
    [...updatedTheaters]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .reduce((s, t) => s + t.score, 0) / Math.min(3, updatedTheaters.length);

  const rawFronts = (avgTop3 / 100.0) * 19.0 + smoothFrontBonus;
  const points = round1(clamp(rawFronts, 2.0, 25.0));

  return {
    points,
    updatedTheaters,
    activeFrontCount: hotFronts,
    reason: `${hotFronts} elevated front(s) · Top-3 avg ${avgTop3.toFixed(1)}%`,
    reason_ko: `고긴장 전선 ${hotFronts}곳 동시 활성 · 상위 3전선 평균 ${avgTop3.toFixed(1)}%`,
  };
}

const PHYSICAL_THEATER_TO_ID: Record<string, string> = {
  "ME-HORMUZ": "middle_east",
  "EU-EAST": "eastern_europe",
  "EA-TAIWAN": "east_asia",
  "EA-STRAIT": "east_asia",
  "KR-DMZ": "korean_peninsula",
};

function computePhysicalSensorCrossCheck(
  physicalSensors: PhysicalSensorsInput | null | undefined,
  theaterLiveHeat: Record<string, number>
) {
  if (!physicalSensors || typeof physicalSensors !== "object") {
    return {
      intelBonus: 0,
      diploBonus: 0,
      firmsHotspots: 0,
      firmsSurgeCorroborated: 0,
      netOutages: 0,
      netCritical: 0,
      confirmedTheaters: [] as string[],
      sensorsOnline: 0,
      sensorsTotal: 2,
    };
  }
  const firms = physicalSensors.firms || {};
  const internet = physicalSensors.internet || {};
  const health = physicalSensors.sensor_health || {};
  const byTheater = firms.by_theater || {};

  let firmsSurgeCorroborated = 0;
  const confirmedSet = new Set<string>(
    Array.isArray(physicalSensors.confirmed_theaters) ? physicalSensors.confirmed_theaters : []
  );

  for (const [code, stats] of Object.entries(byTheater)) {
    if (!stats || stats.status !== "SURGE") continue;
    const thId = PHYSICAL_THEATER_TO_ID[code];
    const osintHeat = thId ? Number(theaterLiveHeat?.[thId] || 0) : 0;
    if (osintHeat > 0) {
      firmsSurgeCorroborated += 1;
      confirmedSet.add(code);
    }
  }

  const intelBonus = round1(Math.min(1.5, firmsSurgeCorroborated * 0.75));
  const netCritical = Number(internet.critical_count || 0);
  const netOutages = Number(internet.active_outages || 0);
  const diploBonus = round1(Math.min(2.0, netCritical * 0.9 + Math.max(0, netOutages - netCritical) * 0.25));

  return {
    intelBonus,
    diploBonus,
    firmsHotspots: Number(firms.total_hotspots || 0),
    firmsSurgeCorroborated,
    netOutages,
    netCritical,
    confirmedTheaters: Array.from(confirmedSet),
    sensorsOnline: Number(health.online || 0),
    sensorsTotal: Number(health.total || 2),
  };
}

function computeImpliedProbability(
  score: number,
  marketScore = 50,
  superpowerPts = 0,
  predictionMarkets: PredictionMarketInput[] | unknown = []
) {
  const s = clamp(Number(score) || 0, 0, 100);
  const m = clamp(Number(marketScore) || 50, 0, 100);
  const sp = Math.max(0, Number(superpowerPts) || 0);

  const logistic = 100 / (1 + Math.exp(-0.082 * (s - 73)));
  const mktAdj = ((m - 50) / 50) * 1.5;
  const spAdj = sp >= 8 ? 3.5 : sp >= 4 ? 1.5 : 0;
  const modelProb = s >= 99.5 ? 99.0 : round1(clamp(logistic + mktAdj + spAdj, 0.5, 99.0));

  const validMarkets: PredictionMarketInput[] = Array.isArray(predictionMarkets)
    ? (predictionMarkets as PredictionMarketInput[]).filter(
        (pm) => pm && Number.isFinite(Number(pm.yes_pct)) && Number(pm.yes_pct) > 0
      )
    : [];
  let marketAnchor: number | null = null;
  let hasDirectTier1 = false;
  if (validMarkets.length > 0) {
    let wSum = 0;
    let wTotal = 0;
    for (const pm of validMarkets) {
      const yesPct = clamp(Number(pm.yes_pct), 0.1, 99.5);
      const ww3Weight = clamp(Number(pm.ww3_weight || 0.35), 0.1, 1.0);
      const implied = clamp(yesPct * ww3Weight, 0.2, 95.0);
      const tierMult = pm.tier === "ww3_nuclear" ? 2.5 : pm.tier === "superpower_clash" ? 1.5 : 0.8;
      if (pm.tier === "ww3_nuclear") hasDirectTier1 = true;
      const liqBase = Math.max(100, Number(pm.volume_24h || pm.liquidity || 1000));
      const w = Math.log10(liqBase) * tierMult;
      wSum += implied * w;
      wTotal += w;
    }
    if (wTotal > 0) {
      marketAnchor = round1(clamp(wSum / wTotal, 0.5, 95.0));
    }
  }

  const blendWeight = marketAnchor !== null ? (hasDirectTier1 ? 0.55 : 0.4) : 0;
  const prob =
    s >= 99.5
      ? 99.0
      : marketAnchor !== null
        ? round1(clamp(modelProb * (1 - blendWeight) + marketAnchor * blendWeight, 0.5, 99.0))
        : modelProb;

  let regime = "aligned";
  let noteEn = marketAnchor !== null ? `Polymarket ensemble (${validMarkets.length} live)` : "Index & 12M tail-risk aligned";
  let noteKo = marketAnchor !== null ? `Polymarket 실측 ${validMarkets.length}종 앙상블` : "지수·12개월 확률 동조 구간";

  if (s >= 65 || prob >= 35) {
    regime = "critical";
    noteEn = marketAnchor !== null ? `High tail-risk · Polymarket ${marketAnchor.toFixed(1)}%` : "High tail-risk · Direct clash regime";
    noteKo = marketAnchor !== null ? `고위험 구간 · Polymarket 앵커 ${marketAnchor.toFixed(1)}%` : "고위험 꼬리 리스크 · 직접 충돌 경계";
  } else if (m >= 60 && s < 55) {
    regime = "market_lead";
    noteEn = "Markets front-running OSINT index";
    noteKo = "시장이 OSINT 지수보다 선행 경계 중";
  } else if (s >= 35 && prob < 15 && m < 50) {
    regime = "deterrence";
    noteEn = marketAnchor !== null ? `Deterrence priced in · Polymarket ${marketAnchor.toFixed(1)}%` : "Deterrence priced in vs. index";
    noteKo = marketAnchor !== null ? `억제력 베팅 · Polymarket 앵커 ${marketAnchor.toFixed(1)}%` : "긴장 대비 억제력 유지에 베팅 중";
  }

  const p1y = clamp(prob / 100, 0.005, 0.99);
  const lambda1 = -Math.log(1 - p1y);
  const acuteBoost = s >= 80 ? 2.4 : s >= 65 ? 1.65 : sp >= 8 ? 1.45 : 1.0;
  const lambdaBase = 0.045 + (s / 100) * 0.075;
  const kappa = 0.45;

  const horizons = [
    { id: "24h", t: 1 / 365, label_en: "24H", label_ko: "당일", isAnchor: false },
    { id: "1m", t: 1 / 12, label_en: "1M", label_ko: "1개월", isAnchor: false },
    { id: "6m", t: 0.5, label_en: "6M", label_ko: "6개월", isAnchor: false },
    { id: "1y", t: 1.0, label_en: "1Y", label_ko: "1년", isAnchor: true },
    { id: "3y", t: 3.0, label_en: "3Y", label_ko: "3년", isAnchor: false },
    { id: "5y", t: 5.0, label_en: "5Y", label_ko: "5년", isAnchor: false },
  ];

  const termStructure = horizons.map((h) => {
    let cumHazard: number;
    if (h.t < 1) {
      cumHazard = lambda1 * h.t * (1 + (acuteBoost - 1) * (1 - h.t));
    } else if (h.t === 1) {
      cumHazard = lambda1;
    } else {
      const dt = h.t - 1;
      cumHazard = lambda1 + lambdaBase * dt + (lambda1 - lambdaBase) * ((1 - Math.exp(-kappa * dt)) / kappa);
    }
    const rawPct = (1 - Math.exp(-Math.max(0.0001, cumHazard))) * 100;
    const pct = h.t === 1 ? prob : clamp(rawPct, 0.01, 99.5);
    const formatted = pct < 0.1 ? `${pct.toFixed(2)}%` : `${pct.toFixed(1)}%`;
    return {
      id: h.id,
      t: h.t,
      label_en: h.label_en,
      label_ko: h.label_ko,
      isAnchor: h.isAnchor,
      prob: pct < 0.1 ? Number(pct.toFixed(2)) : round1(pct),
      formatted,
    };
  });

  return {
    prob,
    model_prob: modelProb,
    polymarket_anchor: marketAnchor,
    polymarket_count: validMarkets.length,
    source: marketAnchor !== null ? "polymarket_ensemble" : "model_only",
    top_markets: validMarkets.slice(0, 4),
    horizon: "12M",
    regime,
    note_en: noteEn,
    note_ko: noteKo,
    term_structure: termStructure,
  };
}

function computeFivePillarScore({
  signals,
  marketTape,
  seismicEvents,
  theaters,
  rubric,
  physicalSensors = null,
  triggerSource = "live",
}: {
  signals?: ScoreSignal[];
  marketTape?: ScoreQuote[];
  seismicEvents?: ScoreSeismicEvent[];
  theaters?: ScoreTheater[];
  rubric?: ScoringRubric | null;
  physicalSensors?: PhysicalSensorsInput | null;
  triggerSource?: string;
} = {}) {
  const hardCap = Number(rubric?.no_superpower_hard_cap ?? 55.0);
  const unlockThreshold = Number(rubric?.superpower_unlock_threshold ?? 4.0);
  const metaById = new Map((rubric?.pillars || DEFAULT_PILLARS_META).map((p) => [p.id, p]));

  const mkt = computeMarketPillar(marketTape);
  const intelSp = computeIntelAndSuperpower(signals, seismicEvents);
  const phys = computePhysicalSensorCrossCheck(physicalSensors, intelSp.theaterLiveHeat);
  const fronts = computeFrontsPillar(theaters, intelSp.theaterLiveHeat);

  const intelFinal = round1(clamp(intelSp.intelPoints + phys.intelBonus, 1.0, 20.0));
  const diploFinal = round1(clamp(intelSp.diplomacyPoints + phys.diploBonus, 0.5, 10.0));

  const intelReason =
    phys.intelBonus > 0
      ? `${intelSp.intelReason} · NASA FIRMS +${phys.intelBonus.toFixed(1)}p`
      : intelSp.intelReason;
  const intelReasonKo =
    phys.intelBonus > 0
      ? `${intelSp.intelReasonKo} · 위성 열원 교차검증 +${phys.intelBonus.toFixed(1)}p`
      : intelSp.intelReasonKo;
  const diploReason =
    phys.diploBonus > 0
      ? `${intelSp.diploReason} · IODA outages +${phys.diploBonus.toFixed(1)}p`
      : intelSp.diploReason;
  const diploReasonKo =
    phys.diploBonus > 0
      ? `${intelSp.diploReasonKo} · IODA 인터넷 단절 +${phys.diploBonus.toFixed(1)}p`
      : intelSp.diploReasonKo;

  const uncappedTotal = round1(fronts.points + intelSp.superpowerPoints + intelFinal + mkt.points + diploFinal);
  const capApplied = intelSp.confirmedSuperpowerPts < unlockThreshold && uncappedTotal > hardCap;
  const composite = round1(clamp(capApplied ? hardCap : uncappedTotal, 0.0, 100.0));
  const pointsToWw3 = round1(Math.max(0.0, 100.0 - composite));

  const pillars = [
    {
      id: "fronts",
      score: fronts.points,
      max: metaById.get("fronts")?.max ?? 25,
      label: metaById.get("fronts")?.label ?? "Multi-Front Conflict",
      label_ko: metaById.get("fronts")?.label_ko ?? "다중 전선·교전 구조",
      short: metaById.get("fronts")?.short ?? "Fronts",
      short_ko: metaById.get("fronts")?.short_ko ?? "전선 구조",
      reason: fronts.reason,
      reason_ko: fronts.reason_ko,
      basis: fronts.reason,
      basis_ko: fronts.reason_ko,
    },
    {
      id: "superpower",
      score: intelSp.superpowerPoints,
      max: metaById.get("superpower")?.max ?? 30,
      label: metaById.get("superpower")?.label ?? "Great-Power & Nuclear",
      label_ko: metaById.get("superpower")?.label_ko ?? "강대국 군사·핵 태세",
      short: metaById.get("superpower")?.short ?? "Superpower",
      short_ko: metaById.get("superpower")?.short_ko ?? "강대국·핵",
      reason: intelSp.spReason,
      reason_ko: intelSp.spReasonKo,
      basis: intelSp.spReason,
      basis_ko: intelSp.spReasonKo,
    },
    {
      id: "intel",
      score: intelFinal,
      max: metaById.get("intel")?.max ?? 20,
      label: metaById.get("intel")?.label ?? "Live Wire & OSINT",
      label_ko: metaById.get("intel")?.label_ko ?? "실시간 외신·OSINT",
      short: metaById.get("intel")?.short ?? "Wire/OSINT",
      short_ko: metaById.get("intel")?.short_ko ?? "외신·OSINT",
      reason: intelReason,
      reason_ko: intelReasonKo,
      basis: intelReason,
      basis_ko: intelReasonKo,
    },
    {
      id: "markets",
      score: mkt.points,
      max: metaById.get("markets")?.max ?? 15,
      label: metaById.get("markets")?.label ?? "War Market Stress",
      label_ko: metaById.get("markets")?.label_ko ?? "전쟁 시장 스트레스",
      short: metaById.get("markets")?.short ?? "Markets",
      short_ko: metaById.get("markets")?.short_ko ?? "전쟁 시장",
      reason: mkt.reason,
      reason_ko: mkt.reason_ko,
      basis: mkt.reason,
      basis_ko: mkt.reason_ko,
    },
    {
      id: "diplomacy",
      score: diploFinal,
      max: metaById.get("diplomacy")?.max ?? 10,
      label: metaById.get("diplomacy")?.label ?? "Diplomatic & Maritime",
      label_ko: metaById.get("diplomacy")?.label_ko ?? "외교·물류·민간 경보",
      short: metaById.get("diplomacy")?.short ?? "Diplo/Grid",
      short_ko: metaById.get("diplomacy")?.short_ko ?? "외교·물류",
      reason: diploReason,
      reason_ko: diploReasonKo,
      basis: diploReason,
      basis_ko: diploReasonKo,
    },
  ];

  const pillarMap = Object.fromEntries(pillars.map((p) => [p.id, p.score]));

  const layers = {
    structural: round1(fronts.points + diploFinal),
    velocity: round1(intelFinal + mkt.points),
    superpower: intelSp.superpowerPoints,
  };

  const impliedProb12m = computeImpliedProbability(composite, mkt.ch2Score, intelSp.superpowerPoints);

  return {
    score: composite,
    uncappedScore: uncappedTotal,
    capApplied,
    hardCap,
    points_to_ww3: pointsToWw3,
    implied_prob_12m: impliedProb12m,
    pillars,
    pillarMap,
    layers,
    updatedTheaters: fronts.updatedTheaters,
    channels: {
      news_gdelt: { score: intelSp.ch1Score, status: intelSp.ch1Score >= 75 ? "SPIKE" : "ACTIVE" },
      market_stress: { score: mkt.ch2Score, status: mkt.status },
      osint_maritime: { score: intelSp.ch3Score, status: intelSp.ch3Score >= 75 ? "SPIKE" : "ACTIVE" },
      public_attention: { score: intelSp.ch4Score, status: intelSp.ch4Score >= 75 ? "SPIKE" : "ACTIVE" },
    },
    audit: {
      updated_at: new Date().toISOString(),
      trigger_source: triggerSource,
      signal_count: Array.isArray(signals) ? signals.length : 0,
      cluster_count: intelSp.clusterCount,
      duplicates_collapsed: intelSp.duplicatesCollapsed,
      wire_count: intelSp.wireCount,
      osint_count: intelSp.osintCount,
      market_count: Array.isArray(marketTape) ? marketTape.length : 0,
      sigma_shocks: mkt.sigmaShocks,
      max_zscore: mkt.maxZScore,
      seismic_count: Array.isArray(seismicEvents) ? seismicEvents.length : 0,
      rhetoric_dampened: intelSp.rhetoricDampenedCount,
      confirmed_superpower_triggers: intelSp.confirmedTriggerCount,
      physical_firms_hotspots: phys.firmsHotspots,
      physical_net_outages: phys.netOutages,
      physical_confirmed_theaters: phys.confirmedTheaters,
      physical_sensors_online: phys.sensorsOnline,
      physical_sensors_total: phys.sensorsTotal,
      physical_intel_bonus: phys.intelBonus,
      physical_diplo_bonus: phys.diploBonus,
    },
  };
}

function computeJ2Indicators({
  signals = [],
  marketTape = [],
  seismicEvents = [],
  physicalSensors = null,
  lastAudit = null,
}: {
  signals?: ScoreSignal[];
  marketTape?: ScoreQuote[];
  seismicEvents?: ScoreSeismicEvent[];
  physicalSensors?: PhysicalSensorsInput | null;
  lastAudit?: { cluster_count?: number } | null;
} = {}) {
  const allSigs: ScoreSignal[] = Array.isArray(signals) ? signals : [];
  const nonMarketSigs = allSigs.filter((s) => s.channel !== "CH-02" && s.source_type !== "market");

  const scanSignals = (re: RegExp) => {
    let confirmed = 0;
    let watch = 0;
    let sample = "";
    for (const s of nonMarketSigs) {
      const text = `${s.title || ""} ${s.summary || ""}`;
      if (!re.test(text) || isNegatedOrRoutine(text)) continue;
      const rhetoric = isRhetoricOnly(text);
      const corrob = Math.max(1, Number(s.corroboration || 1));
      const vStatus = String(s.verification_status || "").toUpperCase();
      if (!sample) sample = String(s.title || "").slice(0, 68);
      if (
        !rhetoric &&
        (vStatus === "CONFIRMED" ||
          vStatus === "CORROBORATED" ||
          corrob >= 2 ||
          CONFIRMED_ACTION_PATTERNS.some((p) => p.test(text)))
      ) {
        confirmed += 1;
      } else {
        watch += 1;
      }
    }
    return { confirmed, watch, sample };
  };

  const seismic: ScoreSeismicEvent[] = Array.isArray(seismicEvents) ? seismicEvents : [];
  const nucSeismic = seismic.filter(
    (ev) => ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && Number(ev.mag || 0) >= 3.8))
  );
  const nucSig = scanSignals(/\b(nuclear strike|nuclear detonation|tactical nuclear|nuclear posture|nuclear alert|warhead|icbm launch|defcon [12])\b|핵공격|핵폭발|핵태세|전술핵/i);
  const spSig = scanSignals(/\b(declaration of war|declared war|article 5|nato[- ]russia|direct clash|direct combat between)\b|선전포고|나토 5조|강대국 직접 교전/i);
  const mobSig = scanSignals(/\b(general mobilization|mobilization order|conscription|reserve call[- ]up|martial law)\b|총동원령|예비군 소집|계엄령/i);
  const assetSig = scanSignals(/\b(carrier strike group|aircraft carrier|b-52|b-2|strategic bomber|ssbn|nuclear submarine|thaad deploy|forward deploy)\b|항모전단|전략폭격기|핵잠수함|전진배치/i);
  const evacSig = scanSignals(/\b(ordered departure|authorized departure|embassy evacuated|evacuation order|level 4|do not travel)\b|대사관 철수|소개령|여행금지/i);
  const chokeSig = scanSignals(/\b(strait of hormuz|bab al-mandab|taiwan strait|red sea blockade|naval blockade|sea mine|tanker struck|tanker seized)\b|호르무즈|바브엘만데브|대만해협|해상 봉쇄|기뢰|유조선 피격/i);
  const airSig = scanSignals(/\b(notam|airspace closed|airspace closure|air[- ]raid|missile barrage|mass drone strike|air defense activated)\b|공역 폐쇄|공습 경보|대규모 미사일/i);
  const cyberSig = scanSignals(/\b(subsea cable|undersea cable|power grid attack|grid blackout|national blackout|gps jamming|gps spoofing)\b|해저케이블|전력망 마비|GPS 재밍/i);

  const firms = physicalSensors?.firms || {};
  const firmsByTheater = firms.by_theater || {};
  const firmsSurges = Object.entries(firmsByTheater)
    .filter(([, st]) => st && st.status === "SURGE")
    .map(([k]) => k);
  const internet = physicalSensors?.internet || {};
  const netCritical = Number(internet.critical_count || 0);
  const netOutages = Number(internet.active_outages || 0);

  const mkt = computeMarketPillar(marketTape);

  const toStatus = (conf: number, wt: number) => (conf > 0 ? "TRIGGERED" : wt > 0 ? "WATCH" : "NORMAL");

  const items = [
    {
      id: "nuclear",
      code: "IW-01",
      title_en: "Nuclear Posture / Seismic",
      title_ko: "핵 태세·핵실험장 이상",
      status: nucSeismic.length > 0 || nucSig.confirmed > 0 ? "TRIGGERED" : nucSig.watch > 0 ? "WATCH" : "NORMAL",
      evidence_en: nucSeismic.length > 0 ? `${nucSeismic.length} nuclear-zone seismic event(s)` : nucSig.confirmed > 0 ? `${nucSig.confirmed} confirmed alert(s)` : nucSig.watch > 0 ? `${nucSig.watch} warning/chatter mention(s)` : "Nominal baseline",
      evidence_ko: nucSeismic.length > 0 ? `핵실험장 천발지진 ${nucSeismic.length}건` : nucSig.confirmed > 0 ? `핵 태세 경보 ${nucSig.confirmed}건 확인` : nucSig.watch > 0 ? `핵 관련 경고·동향 ${nucSig.watch}건` : "특이 동향 없음",
    },
    {
      id: "superpower",
      code: "IW-02",
      title_en: "Great-Power Clash / Art. 5",
      title_ko: "강대국 직접 교전·나토 5조",
      status: toStatus(spSig.confirmed, spSig.watch),
      evidence_en: spSig.confirmed > 0 ? `${spSig.confirmed} confirmed trigger(s)` : spSig.watch > 0 ? `${spSig.watch} unconfirmed watch item(s)` : "No direct clash",
      evidence_ko: spSig.confirmed > 0 ? `확정 트리거 ${spSig.confirmed}건 감지` : spSig.watch > 0 ? `관련 동향 ${spSig.watch}건 주시` : "직접 교전 징후 없음",
    },
    {
      id: "mobilization",
      code: "IW-03",
      title_en: "Mobilization & Reserves",
      title_ko: "총동원령·예비군 소집",
      status: toStatus(mobSig.confirmed, mobSig.watch),
      evidence_en: mobSig.confirmed > 0 ? `${mobSig.confirmed} active mobilization report(s)` : mobSig.watch > 0 ? `${mobSig.watch} chatter/policy watch` : "Peacetime posture",
      evidence_ko: mobSig.confirmed > 0 ? `동원·소집 보도 ${mobSig.confirmed}건` : mobSig.watch > 0 ? `동원 논의·경계 ${mobSig.watch}건` : "평시 동원 태세",
    },
    {
      id: "strategic_assets",
      code: "IW-04",
      title_en: "Strategic Asset Deployment",
      title_ko: "전략자산 전진배치",
      status: toStatus(assetSig.confirmed, assetSig.watch),
      evidence_en: assetSig.confirmed > 0 ? `${assetSig.confirmed} CSG/bomber/SSBN movement(s)` : assetSig.watch > 0 ? `${assetSig.watch} posture watch item(s)` : "Routine patrol",
      evidence_ko: assetSig.confirmed > 0 ? `항모·전략폭격기 등 전개 ${assetSig.confirmed}건` : assetSig.watch > 0 ? `전개 동향 ${assetSig.watch}건` : "통상 작전 배치",
    },
    {
      id: "evacuation",
      code: "IW-05",
      title_en: "Embassy Evac / Level 4",
      title_ko: "대사관 철수·여행금지",
      status: toStatus(evacSig.confirmed, evacSig.watch),
      evidence_en: evacSig.confirmed > 0 ? `${evacSig.confirmed} evacuation/departure alert(s)` : evacSig.watch > 0 ? `${evacSig.watch} advisory watch` : "No mass evac",
      evidence_ko: evacSig.confirmed > 0 ? `철수·소개 경보 ${evacSig.confirmed}건` : evacSig.watch > 0 ? `여행경보 동향 ${evacSig.watch}건` : "대규모 철수 없음",
    },
    {
      id: "chokepoint",
      code: "IW-06",
      title_en: "Maritime Chokepoints",
      title_ko: "해상 초크포인트 봉쇄",
      status: toStatus(chokeSig.confirmed, chokeSig.watch),
      evidence_en: chokeSig.confirmed > 0 ? `${chokeSig.confirmed} chokepoint/tanker incident(s)` : chokeSig.watch > 0 ? `${chokeSig.watch} maritime tension watch` : "Sea lanes open",
      evidence_ko: chokeSig.confirmed > 0 ? `해협·선박 위협 ${chokeSig.confirmed}건` : chokeSig.watch > 0 ? `해상 긴장 ${chokeSig.watch}건` : "주요 해협 통항 유지",
    },
    {
      id: "airspace",
      code: "IW-07",
      title_en: "Airspace NOTAM / Air-Raid",
      title_ko: "공역 폐쇄·공습 경보",
      status: toStatus(airSig.confirmed, airSig.watch),
      evidence_en: airSig.confirmed > 0 ? `${airSig.confirmed} closure/barrage alert(s)` : airSig.watch > 0 ? `${airSig.watch} air-defense watch` : "Civil air normal",
      evidence_ko: airSig.confirmed > 0 ? `공역 폐쇄·공습 ${airSig.confirmed}건` : airSig.watch > 0 ? `방공 경계 ${airSig.watch}건` : "민간 공역 정상",
    },
    {
      id: "firms",
      code: "IW-08",
      title_en: "GEOINT Thermal Surge",
      title_ko: "위성 열원 교전 급증",
      status: firmsSurges.length > 0 ? "TRIGGERED" : Number(firms.total_hotspots || 0) >= 40 ? "WATCH" : "NORMAL",
      evidence_en: firmsSurges.length > 0 ? `FIRMS SURGE: ${firmsSurges.join(", ")}` : `${Number(firms.total_hotspots || 0)} active hotspots`,
      evidence_ko: firmsSurges.length > 0 ? `FIRMS 열원 급증: ${firmsSurges.join(", ")}` : `관측 열원 ${Number(firms.total_hotspots || 0)}건`,
    },
    {
      id: "cyber_grid",
      code: "IW-09",
      title_en: "Cyber / IODA Grid Outage",
      title_ko: "통신망·전력망 단절",
      status: netCritical > 0 || cyberSig.confirmed > 0 ? "TRIGGERED" : netOutages > 0 || cyberSig.watch > 0 ? "WATCH" : "NORMAL",
      evidence_en: netCritical > 0 ? `${netCritical} critical IODA outage(s)` : cyberSig.confirmed > 0 ? `${cyberSig.confirmed} grid/cable incident(s)` : netOutages > 0 ? `${netOutages} minor net outage(s)` : "Grid nominal",
      evidence_ko: netCritical > 0 ? `IODA 심각 단절 ${netCritical}건` : cyberSig.confirmed > 0 ? `인프라·케이블 피해 ${cyberSig.confirmed}건` : netOutages > 0 ? `경미 단절 ${netOutages}건` : "통신·전력망 정상",
    },
    {
      id: "finint",
      code: "IW-10",
      title_en: "FININT Multi-Asset Shock",
      title_ko: "전쟁 시장 다중자산 충격",
      status: mkt.stressedCategories >= 3 || mkt.sigmaShocks >= 2 ? "TRIGGERED" : mkt.stressedCategories >= 1 || mkt.sigmaShocks >= 1 ? "WATCH" : "NORMAL",
      evidence_en: `${mkt.stressedCategories} stressed class(es) · ${mkt.sigmaShocks} ≥2σ`,
      evidence_ko: `${mkt.stressedCategories}개 자산군 경계 · 2σ 이탈 ${mkt.sigmaShocks}종`,
    },
  ];

  const triggered = items.filter((i) => i.status === "TRIGGERED").length;
  const watch = items.filter((i) => i.status === "WATCH").length;
  const normal = items.length - triggered - watch;
  return { triggered, watch, normal, items, auditCount: lastAudit?.cluster_count || nonMarketSigs.length };
}

if (typeof window !== "undefined") {
  window.WW3ScoreEngine = {
    computeFivePillarScore,
    computeImpliedProbability,
    computeJ2Indicators,
    isRhetoricOnly,
    isNegatedOrRoutine,
    getAdmiraltyCode,
    DEFAULT_PILLARS_META,
  };
}

export {};
