/**
 * WHERE IS WW3? — War Room Community HUD & Composer Feed Bridge
 * Extracted from app.js into strict TypeScript.
 */

interface CommSignalRecord {
  id?: string;
  title?: string;
  summary?: string;
  url?: string;
  source_name?: string;
  source?: string;
  theater?: string;
  channel?: string;
  impact?: string;
  verification?: string;
  timestamp?: string;
  published_at?: string;
}

interface CommReportRecord {
  id?: string;
  title?: string;
  summary?: string;
  excerpt?: string;
  url?: string;
  org_name?: string;
  org?: string;
  theater?: string;
  is_portal_only?: boolean;
  published_at?: string;
  date?: string;
}

interface CommMarketRecord {
  symbol?: string;
  label?: string;
  label_ko?: string;
  price?: number;
  pct_change?: number;
  category?: string;
}

interface CommBridgeDeps {
  state: {
    lang: string;
    data: {
      score?: number;
      current_score?: number;
      delta_24h?: number;
      theaters?: Array<{ id: string; score?: number }>;
      signals?: CommSignalRecord[];
      think_tank_reports?: CommReportRecord[];
      market_tape?: CommMarketRecord[];
    } | null;
  };
  el: (id: string) => HTMLElement | null;
  escapeHtml: (val: unknown) => string;
  safeHref: (url: unknown) => string;
  cleanSignalSummary: (raw: unknown, title?: string) => string;
  theaterLabel: (code: string) => string;
  getDefconLevel: (score: number) => number;
  switchTab: (tabName: string, updateUrl?: boolean) => void;
}

let deps: CommBridgeDeps | null = null;

function init(nextDeps: CommBridgeDeps | Record<string, unknown>): void {
  deps = nextDeps as CommBridgeDeps;
}

function getBriefingFeedData(): {
  signals: Array<{
    id: string;
    title: string;
    summary: string;
    url: string;
    source: string;
    theater: string;
    impact: string;
    verification: string;
    timestamp: string;
  }>;
  reports: Array<{
    id: string;
    title: string;
    summary: string;
    url: string;
    source: string;
    theater: string;
    timestamp: string;
  }>;
} {
  if (!deps) return { signals: [], reports: [] };
  const { state, cleanSignalSummary, safeHref } = deps;
  const rawSignals = Array.isArray(state.data?.signals) ? state.data.signals : [];
  const sevRank: Record<string, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
  const verRank: Record<string, number> = { CONFIRMED: 3, CORROBORATED: 2, VERIFIED: 2, SINGLE: 1 };
  const signals = rawSignals
    .filter((s) => s && s.title && s.channel !== "CH-02")
    .sort((a, b) => {
      const sDiff = (sevRank[String(b.impact || "").toUpperCase()] || 0) - (sevRank[String(a.impact || "").toUpperCase()] || 0);
      if (sDiff !== 0) return sDiff;
      const vDiff =
        (verRank[String(b.verification || "").toUpperCase()] || 0) -
        (verRank[String(a.verification || "").toUpperCase()] || 0);
      if (vDiff !== 0) return vDiff;
      return String(b.timestamp || b.published_at || "").localeCompare(String(a.timestamp || a.published_at || ""));
    })
    .slice(0, 6)
    .map((s, idx) => ({
      id: s.id || `sig-${idx}`,
      title: String(s.title || "").trim(),
      summary: cleanSignalSummary(s.summary, s.title),
      url: safeHref(s.url),
      source: s.source_name || s.source || "OSINT",
      theater: s.theater || "GLOBAL",
      impact: String(s.impact || "MEDIUM").toUpperCase(),
      verification: String(s.verification || "SINGLE").toUpperCase(),
      timestamp: s.timestamp || s.published_at || new Date().toISOString(),
    }));

  const hasSnapshotReports = Array.isArray(state.data?.think_tank_reports) && state.data.think_tank_reports.length > 0;
  const fallbackReports =
    (typeof window !== "undefined" ? (window.WW3DomainPresets?.FALLBACK_THINK_TANK_REPORTS as CommReportRecord[] | undefined) : undefined) || [];
  const rawReports = hasSnapshotReports ? state.data?.think_tank_reports || [] : fallbackReports;
  const reports = rawReports
    .filter((r) => r && r.title && !r.is_portal_only)
    .slice(0, 4)
    .map((r, idx) => ({
      id: r.id || `rep-${idx}`,
      title: String(r.title || "").trim(),
      summary: cleanSignalSummary(r.summary || r.excerpt || "", r.title),
      url: safeHref(r.url),
      source: r.org_name || r.org || "Defense Report",
      theater: r.theater || "GLOBAL",
      timestamp: r.published_at || r.date || new Date().toISOString(),
    }));

  return { signals, reports };
}

function getComposerAttachables(): {
  signals: Array<{
    id: string;
    title: string;
    source: string;
    theater: string;
    impact: string;
    url: string;
    timestamp: string;
  }>;
  reports: Array<{
    id: string;
    title: string;
    source: string;
    theater: string;
    url: string;
    timestamp: string;
  }>;
  markets: Array<{
    symbol: string;
    label: string;
    price: number;
    pct_change: number;
    category: string;
  }>;
} {
  if (!deps) return { signals: [], reports: [], markets: [] };
  const { state, safeHref } = deps;
  const isKo = state.lang === "ko";
  const rawSignals = Array.isArray(state.data?.signals) ? state.data.signals : [];
  const signals = rawSignals
    .filter((s) => s && s.title && s.channel !== "CH-02")
    .slice(0, 30)
    .map((s, idx) => ({
      id: s.id || `sig-${idx}`,
      title: String(s.title || "").trim(),
      source: s.source_name || s.source || "OSINT",
      theater: s.theater || "GLOBAL",
      impact: String(s.impact || "MEDIUM").toUpperCase(),
      url: safeHref(s.url),
      timestamp: s.timestamp || s.published_at || "",
    }));

  const hasSnapshotReports = Array.isArray(state.data?.think_tank_reports) && state.data.think_tank_reports.length > 0;
  const fallbackReports =
    (typeof window !== "undefined" ? (window.WW3DomainPresets?.FALLBACK_THINK_TANK_REPORTS as CommReportRecord[] | undefined) : undefined) || [];
  const rawReports = hasSnapshotReports ? state.data?.think_tank_reports || [] : fallbackReports;
  const reports = rawReports
    .filter((r) => r && r.title && !r.is_portal_only)
    .slice(0, 15)
    .map((r, idx) => ({
      id: r.id || `rep-${idx}`,
      title: String(r.title || "").trim(),
      source: r.org_name || r.org || "Defense Report",
      theater: r.theater || "GLOBAL",
      url: safeHref(r.url),
      timestamp: r.published_at || r.date || "",
    }));

  const rawMarkets = Array.isArray(state.data?.market_tape) ? state.data.market_tape : [];
  const markets = [...rawMarkets]
    .filter((q) => q && q.symbol && Number.isFinite(Number(q.price)))
    .sort((a, b) => Math.abs(Number(b.pct_change || 0)) - Math.abs(Number(a.pct_change || 0)))
    .map((q) => ({
      symbol: String(q.symbol),
      label: isKo && q.label_ko ? String(q.label_ko) : String(q.label || q.symbol),
      price: Number(q.price),
      pct_change: Number(q.pct_change || 0),
      category: String(q.category || "market"),
    }));

  return { signals, reports, markets };
}

function renderCommHud(): void {
  if (!deps?.state?.data) return;
  const { state, el, escapeHtml, theaterLabel, getDefconLevel, switchTab } = deps;
  const hud = el("comm-hud-bar");
  if (!hud) return;
  const isKo = state.lang === "ko";
  const ww3App = typeof window !== "undefined" ? (window as unknown as { WW3App?: { getSimulationSnapshot?: () => { activeScore?: number } } }).WW3App : undefined;
  const snap = ww3App?.getSimulationSnapshot?.();
  const activeScore = Number(snap?.activeScore ?? state.data?.score ?? state.data?.current_score ?? 0);
  const delta24h = Number(state.data?.delta_24h ?? 0);
  const defcon = typeof getDefconLevel === "function" ? getDefconLevel(activeScore) : 4;
  const probText = (el("pulse-prob-val")?.textContent || "").trim();
  const deltaStr = `${delta24h >= 0 ? "+" : ""}${delta24h.toFixed(1)}p`;
  const deltaCls = delta24h > 0.2 ? "is-up" : delta24h < -0.2 ? "is-down" : "is-flat";
  const activeFilter = (el("warroom-th-filter") as HTMLSelectElement | null)?.value || "ALL";

  const theaters = [...(state.data?.theaters || [])]
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
    .slice(0, 5);

  const shortThNames: Record<string, string> = {
    "ME-HORMUZ": isKo ? "중동" : "ME",
    "EU-EAST": isKo ? "유럽" : "EU",
    "EA-STRAIT": isKo ? "대만" : "TW",
    "KR-DMZ": isKo ? "한반도" : "KR",
    "CYBER-GRID": isKo ? "사이버" : "CYBER",
  };

  const theaterChipsHtml = theaters
    .map((th) => {
      const sc = Number(th.score || 0);
      const sev = sc >= 65 ? "is-high" : sc >= 45 ? "is-mid" : "is-low";
      const lbl = shortThNames[th.id] || (typeof theaterLabel === "function" ? theaterLabel(th.id) : th.id);
      const isSelected = activeFilter === th.id;
      return `<button type="button" class="comm-hud-th-chip ${sev} ${isSelected ? "is-active" : ""}" data-hud-theater="${escapeHtml(th.id)}" title="${escapeHtml(isKo ? `${lbl} 전선 글 필터` : `Filter ${lbl} theater posts`)}"><span class="hud-th-name">${escapeHtml(lbl)}</span><strong class="hud-th-score">${sc.toFixed(0)}</strong></button>`;
    })
    .join("");

  hud.innerHTML = `
    <div class="comm-hud-metrics">
      <span class="comm-hud-live"><span class="live-dot" aria-hidden="true"></span>${isKo ? "전쟁 위기 지수" : "OUTBREAK INDEX"}</span>
      <strong class="comm-hud-score">${activeScore.toFixed(1)}<span class="comm-hud-unit">/100</span></strong>
      <span class="comm-hud-delta ${deltaCls}">24H ${escapeHtml(deltaStr)}</span>
      <span class="comm-hud-defcon is-defcon-${defcon}">DEFCON ${defcon}</span>
      ${probText && probText !== "--" ? `<span class="comm-hud-prob">12M ${escapeHtml(probText)}</span>` : ""}
    </div>
    <div class="comm-hud-theaters" role="group" aria-label="${escapeHtml(isKo ? "5대 전선 빠른 필터" : "5 regional fronts quick filter")}">
      ${theaterChipsHtml}
    </div>
    <div class="comm-hud-actions">
      <button type="button" class="btn-chip is-accent comm-hud-status-btn" data-hud-jump="overview">${isKo ? "상세 계기판 →" : "Full Status →"}</button>
    </div>
  `;

  hud.querySelectorAll<HTMLElement>("[data-hud-theater]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.hudTheater || "ALL";
      const cur = (el("warroom-th-filter") as HTMLSelectElement | null)?.value || "ALL";
      const next = cur === code ? "ALL" : code;
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("ww3:commfiltertheater", { detail: { theater: next } }));
      }
      renderCommHud();
    });
  });
  hud.querySelector("[data-hud-jump]")?.addEventListener("click", () => switchTab("overview"));
}

if (typeof window !== "undefined") {
  window.WW3CommBridge = {
    init,
    getBriefingFeedData,
    getComposerAttachables,
    renderCommHud,
  };
}

export {};
