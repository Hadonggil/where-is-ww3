/**
 * WHERE IS WW3? — URL Routing, Route SEO/OG Meta, Clipboard Toast & Share Card Export
 * Extracted from app.js into strict TypeScript.
 */

import type { SimulationProjectionResult } from "./sim-engine";

const TAB_TO_PATH: Record<string, string> = {
  overview: "/",
  prep: "/prep",
  map: "/map",
  signals: "/intel",
  arsenal: "/arsenal",
  markets: "/markets",
  simulator: "/simulator",
  reports: "/reports",
  warroom: "/warroom",
};

const PATH_TO_TAB: Record<string, string> = {
  "/": "overview",
  "/status": "overview",
  "/overview": "overview",
  "/readiness": "prep",
  "/prep": "prep",
  "/map": "map",
  "/markets": "markets",
  "/arsenal": "arsenal",
  "/warfare": "arsenal",
  "/intel": "signals",
  "/signals": "signals",
  "/reports": "reports",
  "/simulator": "simulator",
  "/community": "warroom",
  "/warroom": "warroom",
};

export interface RouteShareDeps {
  state: {
    lang: string;
    activeTab: string;
    theaterFilter?: string;
    searchQuery?: string;
    reportsFilterTheater?: string;
    reportsFilterOrg?: string;
    reportsSearch?: string;
    selectedScenarios: Set<string>;
    customScenarios: Array<{
      id: string;
      title: string;
      delta: number;
      selected: boolean;
      superpower?: boolean;
      impactType?: string;
    }>;
    data: {
      updated_at?: string;
      overall?: { delta_24h?: number };
      what_if_scenarios?: Array<{
        id: string;
        title?: string;
        short_label?: string;
        short_label_ko?: string;
        delta?: number;
      }>;
    } | null;
  };
  el: (id: string) => HTMLElement | null;
  formatSigned: (val: unknown, suffix?: string) => string;
  formatTimestamp: (iso: string) => string;
  formatDistanceToOutbreak: (score: number) => string;
  getVerdictForScore: (score: number) => [string, string];
  computeSimulationProjection: () => SimulationProjectionResult;
  serializeCustomScenariosParam: () => string;
}

let deps: RouteShareDeps | null = null;
let appToastTimer: ReturnType<typeof setTimeout> | null = null;

function init(nextDeps: RouteShareDeps | Record<string, unknown>): void {
  deps = nextDeps as RouteShareDeps;
}

function resolveTabFromLocation(): string {
  if (typeof window === "undefined" || !window.location) return "overview";
  const cleanPath = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
  if (PATH_TO_TAB[cleanPath]) return PATH_TO_TAB[cleanPath];
  const params = new URLSearchParams(window.location.search || "");
  return params.get("tab") || "overview";
}

function syncUrlState(pushHistory = false): void {
  if (!deps || typeof window === "undefined" || !window.location || !window.history) return;
  const { state, serializeCustomScenariosParam } = deps;
  const existingPost = new URLSearchParams(window.location.search || "").get("post");
  const params = new URLSearchParams();
  if (state.activeTab === "warroom" && existingPost) params.set("post", existingPost);
  if (state.activeTab === "signals") {
    if (state.theaterFilter && state.theaterFilter !== "ALL") params.set("th", state.theaterFilter);
    if (state.searchQuery && state.searchQuery.trim()) params.set("q", state.searchQuery.trim().slice(0, 60));
  } else if (state.activeTab === "reports") {
    if (state.reportsFilterTheater && state.reportsFilterTheater !== "all") params.set("th", state.reportsFilterTheater);
    if (state.reportsFilterOrg && state.reportsFilterOrg !== "all") params.set("org", state.reportsFilterOrg);
    if (state.reportsSearch && state.reportsSearch.trim()) params.set("q", state.reportsSearch.trim().slice(0, 60));
  }
  if (state.selectedScenarios.size > 0) params.set("s", Array.from(state.selectedScenarios).join(","));
  if (state.customScenarios.length > 0) {
    params.set("c", serializeCustomScenariosParam());
  }
  const targetPath = TAB_TO_PATH[state.activeTab] || "/";
  const qs = params.toString();
  const nextUrl = qs ? `${targetPath}?${qs}` : targetPath;
  const curUrl = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === curUrl) return;
  if (pushHistory) {
    window.history.pushState({ tab: state.activeTab }, "", nextUrl);
  } else {
    window.history.replaceState({ tab: state.activeTab }, "", nextUrl);
  }
}

function buildShareUrl(forceSimulatorTab = false): string {
  if (!deps || typeof window === "undefined" || !window.location) return "";
  const { state, serializeCustomScenariosParam } = deps;
  const params = new URLSearchParams();
  if (forceSimulatorTab) params.set("tab", "simulator");
  if (state.selectedScenarios.size > 0) params.set("s", Array.from(state.selectedScenarios).join(","));
  if (state.customScenarios.length > 0) {
    params.set("c", serializeCustomScenariosParam());
  }
  const qs = params.toString();
  return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ""}`;
}

function buildShareSummaryText(): string {
  if (!deps?.state?.data) return "";
  const { state, computeSimulationProjection, formatDistanceToOutbreak, formatSigned } = deps;
  const proj = computeSimulationProjection();
  const baseScore = proj.baseScore;
  const simDelta = proj.effectiveDelta;
  const projScore = proj.projScore;
  const distLabel = formatDistanceToOutbreak(projScore);
  const titles = [
    ...(state.data?.what_if_scenarios || [])
      .filter((sc) => state.selectedScenarios.has(sc.id))
      .map((sc) => (state.lang === "ko" && sc.short_label_ko ? sc.short_label_ko : sc.short_label || sc.title || sc.id)),
    ...state.customScenarios.filter((c) => c.selected).map((c) => c.title),
  ];
  if (titles.length === 0) {
    return `WHERE IS WW3? Global Tension Index is ${baseScore.toFixed(1)}/100 (${distLabel}). Prepare calmly — live today with gratitude, not fear.\n${buildShareUrl(false)}`;
  }
  return `WHERE IS WW3? What-If [${titles.join(" + ")}]: Global Tension Index ${baseScore.toFixed(1)} → ${projScore.toFixed(1)}/100 (${formatSigned(simDelta, "p")}).\nExplore & prepare calmly: ${buildShareUrl(true)}`;
}

function openShareOnX(): void {
  if (typeof window === "undefined") return;
  const text = buildShareSummaryText();
  const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function showAppToast(msg: string, tone: "info" | "ok" | "warn" = "info"): void {
  if (!deps) return;
  const toast = deps.el("app-toast");
  if (!toast || !msg) return;
  toast.textContent = String(msg);
  toast.classList.remove("is-hidden", "is-ok", "is-warn");
  if (tone === "ok") toast.classList.add("is-ok");
  else if (tone === "warn") toast.classList.add("is-warn");
  if (appToastTimer) clearTimeout(appToastTimer);
  appToastTimer = setTimeout(() => {
    toast.classList.add("is-hidden");
  }, 2400);
}

async function copyWithFeedback(buttonEl: HTMLElement | null, text: string, copiedLabel = "Copied!"): Promise<void> {
  if (!buttonEl) return;
  const original = buttonEl.textContent;
  let copied = false;
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof window !== "undefined" && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }
  if (!copied && typeof document !== "undefined") {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    document.body.removeChild(area);
  }
  buttonEl.textContent = copied ? copiedLabel : "Failed";
  if (copied) buttonEl.classList.add("is-copied");
  const isKo = deps?.state?.lang === "ko";
  showAppToast(copied ? copiedLabel : isKo ? "복사 실패" : "Copy failed", copied ? "ok" : "warn");
  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      buttonEl.textContent = original;
      buttonEl.classList.remove("is-copied");
    }, 1700);
  }
}

function downloadShareCardPng(): void {
  if (!deps?.state?.data || typeof document === "undefined") return;
  const { state, computeSimulationProjection, formatDistanceToOutbreak, getVerdictForScore, formatSigned, formatTimestamp } = deps;
  const data = state.data;
  if (!data) return;
  const proj = computeSimulationProjection();
  const baseScore = proj.baseScore;
  const simDelta = proj.effectiveDelta;
  const hasSim = proj.hasSim;
  const activeScore = hasSim ? proj.projScore : baseScore;
  const distLabel = formatDistanceToOutbreak(activeScore);
  const [tierText, realityText] = getVerdictForScore(activeScore);

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#0b0d10";
  ctx.fillRect(0, 0, 1200, 630);

  ctx.fillStyle = "#12161b";
  ctx.strokeStyle = "#2b3543";
  ctx.lineWidth = 2;
  ctx.fillRect(44, 44, 1112, 542);
  ctx.strokeRect(44, 44, 1112, 542);

  ctx.fillStyle = "#ef4444";
  ctx.font = "700 22px 'IBM Plex Mono', monospace";
  ctx.fillText("WHERE IS WW3? · 0% PEACE → 100% WW3 OUTBREAK", 88, 104);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 112px 'Space Grotesk', sans-serif";
  ctx.fillText(`${activeScore.toFixed(1)}%`, 88, 236);

  ctx.fillStyle = "#f59e0b";
  ctx.font = "600 28px 'IBM Plex Mono', monospace";
  const subMetric = hasSim
    ? `BASE ${baseScore.toFixed(1)}% → SIMULATED (${formatSigned(simDelta, "p")}) · ${distLabel}`
    : `24H ${formatSigned(data.overall?.delta_24h, "p")} · ${distLabel}`;
  ctx.fillText(subMetric, 88, 286);

  ctx.fillStyle = "#1e2530";
  ctx.fillRect(88, 322, 1024, 20);
  ctx.fillStyle = activeScore >= 65 ? "#ef4444" : "#f59e0b";
  ctx.fillRect(88, 322, (1024 * activeScore) / 100, 20);

  ctx.fillStyle = "#f1f5f9";
  ctx.font = "700 26px 'Space Grotesk', sans-serif";
  ctx.fillText(tierText, 88, 392);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "400 22px sans-serif";
  ctx.fillText(realityText.slice(0, 88), 88, 430);

  const activeTitles = [
    ...(data.what_if_scenarios || [])
      .filter((sc) => state.selectedScenarios.has(sc.id))
      .map((sc) => `${sc.short_label || sc.title || sc.id} (${formatSigned(sc.delta, "p")})`),
    ...state.customScenarios.filter((c) => c.selected).map((c) => `${c.title} (${formatSigned(c.delta, "p")})`),
  ];
  if (activeTitles.length > 0) {
    ctx.fillStyle = "#ef4444";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText(`TRIGGERS: ${activeTitles.slice(0, 3).join("  +  ")}`, 88, 488);
  }

  ctx.fillStyle = "#64748b";
  ctx.font = "500 17px 'IBM Plex Mono', monospace";
  ctx.fillText(`UPDATED ${formatTimestamp(data.updated_at || "")} · OSINT + DEFENSE + WAR-RISK MARKETS`, 88, 546);

  const link = document.createElement("a");
  link.download = `where-is-ww3-${activeScore.toFixed(1)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

const ROUTE_SEO_META: Record<
  string,
  { path: string; titleKo: string; titleEn: string; descKo: string; descEn: string }
> = {
  overview: {
    path: "/",
    titleKo: "WHERE IS WW3? — 글로벌 지정학 직시 & 민간 복합재난 대비 OS",
    titleEn: "WHERE IS WW3? — Global Geopolitical & All-Hazards Readiness OS",
    descKo: "공포 대신 차분한 대비. 실시간 글로벌 긴장 상태, 역사적 선례, 0원 기본 대비 체크리스트와 72시간~60일 가족 생존 설계를 제공합니다.",
    descEn: "Calm, data-driven global geopolitical awareness and civilian all-hazards readiness OS. Live tension signals, historical parallels, zero-cost checklists, and 72h–60d household planning.",
  },
  map: {
    path: "/map",
    titleKo: "글로벌 전선 지도 · 무기 사거리 레이더 | WHERE IS WW3?",
    titleEn: "Global Theater Map & Missile Range Radar | WHERE IS WW3?",
    descKo: "전 세계 5대 분쟁 전선, 해협 봉쇄, 실시간 군용기·해군·지진 센서 및 미사일 사거리 링을 지도에서 추적합니다.",
    descEn: "Interactive global conflict map with live ADS-B, naval, seismic sensors, chokepoints, and missile range rings.",
  },
  markets: {
    path: "/markets",
    titleKo: "전쟁 리스크 시장 · 방산주 · 원자재 도시에 | WHERE IS WW3?",
    titleEn: "War-Risk Markets, Defense Stocks & Commodities | WHERE IS WW3?",
    descKo: "국제유가, 금, 천연가스, 글로벌 방산주·반도체 핵심 종목의 지정학 민감도와 실시간 시세를 분석합니다.",
    descEn: "Real-time war-risk market telemetry covering oil, gold, defense primes, semiconductors, and geopolitical impact dossiers.",
  },
  arsenal: {
    path: "/arsenal",
    titleKo: "무기 체계 · 현대전 인텔 도감 (77종) | WHERE IS WW3?",
    titleEn: "Weapons Arsenal & Modern Warfare Intelligence (77 Systems) | WHERE IS WW3?",
    descKo: "글로벌 77종 핵심 미사일·드론·방공체계 제원, 창 vs 방패 요격 비용비, 5대 현대전 교리와 실전 전장 인텔을 제공합니다.",
    descEn: "77 global weapon systems, offense-vs-defense cost asymmetry, 5 modern warfare domains, and live battlefield intelligence.",
  },
  prep: {
    path: "/prep",
    titleKo: "민간 복합재난 대비 · 72h~60d 가족 계산기 & 대피소 | WHERE IS WW3?",
    titleEn: "All-Hazards Readiness, 72h–60d Family Planner & Shelters | WHERE IS WW3?",
    descKo: "비용 0원 기본 대비 체크리스트, 4대 재난(정전·공급망·자연재난·충돌) 가이드, 72시간~60일 가족 계산기와 100% 로컬 오프라인 비상 카드를 제공합니다.",
    descEn: "Zero-cost baseline checklists, All-Hazards readiness guides (FEMA/MSB/BBK aligned), 72h–60d household calculator, local-only offline emergency cards, and global shelter finder.",
  },
  warroom: {
    path: "/warroom",
    titleKo: "워룸 라운지 · 대비 공유 & 지정학 검증 | WHERE IS WW3?",
    titleEn: "War Room Lounge — Readiness Sharing & OSINT Verification | WHERE IS WW3?",
    descKo: "과장과 공포 없이 글로벌 정세를 교차 검증하고, 각자의 현실적인 대비 세팅과 현장 소식을 차분히 나누는 라운지입니다.",
    descEn: "Grounded global lounge to cross-check geopolitical signals and share practical household readiness setups without panic.",
  },
  signals: {
    path: "/signals",
    titleKo: "실시간 OSINT 속보 · 전장 시그널 피드 | WHERE IS WW3?",
    titleEn: "Live OSINT Wire & Escalation Signals | WHERE IS WW3?",
    descKo: "글로벌 국방·안보·외교 속보와 이상 징후 시그널을 실시간으로 교차 검증합니다.",
    descEn: "Live corroborated OSINT headlines, defense wire alerts, and escalation signal feed.",
  },
  reports: {
    path: "/reports",
    titleKo: "싱크탱크 분석 리포트 (CSIS·ISW·RAND·IISS) | WHERE IS WW3?",
    titleEn: "Think-Tank Intelligence Reports (CSIS, ISW, RAND, IISS) | WHERE IS WW3?",
    descKo: "주요 국제 안보 싱크탱크의 최신 지정학·군사 분석 리포트를 한눈에 확인합니다.",
    descEn: "Curated geopolitical and defense analysis reports from leading international think tanks.",
  },
  simulator: {
    path: "/simulator",
    titleKo: "What-If 확전 워게임 시뮬레이터 | WHERE IS WW3?",
    titleEn: "What-If Escalation Lab & Strategic Wargame | WHERE IS WW3?",
    descKo: "호르무즈 봉쇄·대만 해협·나토 충돌 등 4대 분쟁 시나리오의 확전 경로와 시장 충격을 시뮬레이션합니다.",
    descEn: "Interactive branching wargame and What-If shock calculator modeling global conflict escalation.",
  },
};

function syncRouteSeoMeta(tab: string): void {
  if (!deps || typeof document === "undefined") return;
  const { state, computeSimulationProjection } = deps;
  const isKo = state.lang === "ko";
  const m = ROUTE_SEO_META[tab] || ROUTE_SEO_META.overview;
  const titleText = isKo ? m.titleKo : m.titleEn;
  const descText = isKo ? m.descKo : m.descEn;
  if (tab !== "overview") {
    document.title = titleText;
  }
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute("content", descText);
  const ogTitleEl = document.querySelector('meta[property="og:title"]');
  if (ogTitleEl) ogTitleEl.setAttribute("content", titleText);
  const ogDescEl = document.querySelector('meta[property="og:description"]');
  if (ogDescEl) ogDescEl.setAttribute("content", descText);
  const twTitleEl = document.querySelector('meta[name="twitter:title"]');
  if (twTitleEl) twTitleEl.setAttribute("content", titleText);
  const twDescEl = document.querySelector('meta[name="twitter:description"]');
  if (twDescEl) twDescEl.setAttribute("content", descText);
  const ogImgEl = document.querySelector('meta[property="og:image"]');
  const twImgEl = document.querySelector('meta[name="twitter:image"]');
  const origin =
    typeof window !== "undefined" && window.location?.origin?.startsWith("http")
      ? window.location.origin
      : "https://where-is-ww3.vercel.app";
  let ogImgUrl = `${origin}/api/og`;
  if (tab === "prep") {
    ogImgUrl = `${origin}/api/og?mode=readiness`;
  } else if (tab === "simulator" && state.data) {
    const proj = computeSimulationProjection();
    const mk = proj.marketShocks;
    const p = new URLSearchParams({
      mode: "sim",
      base: proj.baseScore.toFixed(1),
      score: proj.projScore.toFixed(1),
      prob: proj.projProb.toFixed(1),
      stage: String(proj.projStage),
      brent: mk.brent.pct.toFixed(1),
      krw: mk.krw.pct.toFixed(1),
      gold: mk.gold.pct.toFixed(1),
      vix: mk.vix.pts.toFixed(1),
    });
    if (proj.hasSim && proj.capUnlockedBySim) p.set("cap", "1");
    if (state.selectedScenarios.size > 0) p.set("s", Array.from(state.selectedScenarios).slice(0, 4).join(","));
    ogImgUrl = `${origin}/api/og?${p.toString()}`;
  }
  if (ogImgEl) ogImgEl.setAttribute("content", ogImgUrl);
  if (twImgEl) twImgEl.setAttribute("content", ogImgUrl);
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl && typeof window !== "undefined" && window.location?.origin?.startsWith("http")) {
    canonEl.setAttribute("href", `${window.location.origin}${m.path}`);
  }
}

if (typeof window !== "undefined") {
  window.WW3RouteShare = {
    TAB_TO_PATH,
    PATH_TO_TAB,
    init,
    resolveTabFromLocation,
    syncUrlState,
    buildShareUrl,
    buildShareSummaryText,
    openShareOnX,
    showAppToast,
    copyWithFeedback,
    downloadShareCardPng,
    syncRouteSeoMeta,
  };
}

export {};
