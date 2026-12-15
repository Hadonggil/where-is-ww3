/**
 * WHERE IS WW3? — Overview Theaters, War Room Sensor Strip, Theater Peek Modal,
 * J2 Pre-War Indicators (I&W), Dial Benchmarks & Today's Delta Strip.
 * Extracted from app.js into strict TypeScript.
 */

interface TheaterRecord {
  id: string;
  code?: string;
  name?: string;
  name_ko?: string;
  score: number;
  delta_24h?: number;
  status?: string;
  status_ko?: string;
  history?: number[];
}

interface ChannelRecord {
  id?: string;
  name?: string;
  name_ko?: string;
  score: number;
  delta_24h?: number;
  weight?: number;
  source_hint?: string;
  status?: string;
}

interface SignalRecord {
  id?: string;
  title?: string;
  url?: string;
  theater?: string;
  channel?: string;
  impact?: string;
  source_name?: string;
  timestamp?: string;
  verification_status?: string;
}

interface MarketRecord {
  symbol: string;
  label?: string;
  label_ko?: string;
  pct_change?: number;
}

interface OverviewTheatersDeps {
  state: {
    lang: string;
    activeMarkerId?: string;
    theaterFilter?: string;
    channelFilter?: string;
    activeTopic?: unknown;
    searchQuery?: string;
    sseConnected?: boolean;
    lastScoreAudit?: unknown;
    flashTelemetry?: {
      adsb_mil?: {
        ok?: boolean;
        total_military?: number;
        total_mil?: number;
        strategic_count?: number;
        isr_count?: number;
        theater_tanker_count?: number;
        alert_level?: string;
      };
      air_raid?: {
        ok?: boolean;
        ukraine?: { active_count?: number };
        israel?: { active_count?: number };
      };
    } | null;
    data: {
      overall?: {
        score?: number;
        delta_24h?: number;
        pillars?: Array<{ label?: string; label_ko?: string; score?: number; max?: number }>;
        layers?: { structural?: number; velocity?: number; superpower?: number };
        top_drivers?: Array<{ title?: string }>;
      };
      historical_markers?: Array<{ id: string; year: number | string; score: number }>;
      theaters?: TheaterRecord[];
      channels?: ChannelRecord[];
      signals?: SignalRecord[];
      market_tape?: MarketRecord[];
      seismic_events?: unknown[];
      physical_sensors?: {
        firms?: { ok?: boolean; total_hotspots?: number; total_high_frp?: number };
      } | null;
    } | null;
  };
  el: (id: string) => HTMLElement | null;
  tacIcon: (name: string) => string;
  escapeHtml: (val: unknown) => string;
  clamp: (val: number, min: number, max: number) => number;
  formatSigned: (val: unknown, suffix?: string) => string;
  formatRelativeTime: (iso: string) => string;
  getTheaterScenarioBoost: (theaterId: string) => number;
  buildMiniSparklineSvg: (values: number[] | undefined, color?: string, width?: number, height?: number) => string;
  renderMarkers: () => void;
  renderTrendingTopics: () => void;
  renderSignals: () => void;
  switchTab: (tabName: string, updateUrl?: boolean) => void;
  ZONE_TO_THEATER_CODE: Record<string, string>;
  WW3Loader: {
    ensureMapModule: () => Promise<unknown>;
  };
}

let deps: OverviewTheatersDeps | null = null;

function init(nextDeps: OverviewTheatersDeps | Record<string, unknown>): void {
  deps = nextDeps as OverviewTheatersDeps;
}

function renderDialBenchmarks(): void {
  if (!deps?.state?.data) return;
  const { state, el, clamp, renderMarkers } = deps;
  const data = state.data;
  if (!data) return;
  const g = el("dial-benchmarks");
  if (!g) return;
  g.innerHTML = "";
  for (const m of data.historical_markers || []) {
    const angleDeg = -180 + (clamp(m.score, 0, 100) / 100) * 180;
    const rad = (angleDeg * Math.PI) / 180;
    const cx = 180;
    const cy = 178;
    const r1 = 155;
    const r2 = 163;
    const rt = 175;
    const x1 = cx + r1 * Math.cos(rad);
    const y1 = cy + r1 * Math.sin(rad);
    const x2 = cx + r2 * Math.cos(rad);
    const y2 = cy + r2 * Math.sin(rad);
    const xt = cx + rt * Math.cos(rad);
    const yt = cy + rt * Math.sin(rad);

    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.innerHTML = `
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--line-strong)" stroke-width="1.5" />
      <text x="${xt.toFixed(1)}" y="${yt.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" class="dial-pin-label">'${String(m.year).slice(2)}</text>
    `;
    group.addEventListener("click", () => {
      state.activeMarkerId = m.id;
      renderMarkers();
    });
    g.appendChild(group);
  }
}

function renderTheatersAndChannels(): void {
  if (!deps?.state?.data) return;
  const {
    state,
    el,
    tacIcon,
    escapeHtml,
    clamp,
    formatSigned,
    getTheaterScenarioBoost,
    buildMiniSparklineSvg,
    renderTrendingTopics,
    renderSignals,
    switchTab,
    ZONE_TO_THEATER_CODE,
    WW3Loader,
  } = deps;
  const data = state.data;
  if (!data) return;
  const isKo = state.lang === "ko";
  const theaters = data.theaters || [];
  const thBadge = el("theater-count-badge");
  if (thBadge) thBadge.textContent = String(theaters.length || 5);
  const theaterEl = el("theater-list");
  if (theaterEl) {
    theaterEl.innerHTML = "";
    for (const th of theaters) {
      const boost = getTheaterScenarioBoost(th.id);
      const effective = clamp(th.score + boost, 0, 100);
      const boostNote = boost !== 0 ? ` → ${isKo ? "가상" : "SIM"} ${effective.toFixed(1)}%` : "";
      const tName = isKo && th.name_ko ? th.name_ko : th.name;
      const tStatus = isKo && th.status_ko ? th.status_ko : th.status;
      const mapBtnLabel = `${tacIcon("globe")}${isKo ? "지도 보기" : "View on Map"}`;
      const sigBtnLabel = `${tacIcon("radio")}${isKo ? "전선 징후" : "Front Intel"}`;
      const thSpark = buildMiniSparklineSvg(th.history, effective >= 65 ? "var(--accent)" : "var(--amber)", 92, 22);

      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(tName)}</span>
          <div class="row-actions-inline">
            ${thSpark}
            <span class="row-metric">${th.score.toFixed(1)}% (${formatSigned(th.delta_24h, "p")})${boostNote}</span>
            <button class="btn-chip" data-focus-zone="${escapeHtml(th.id)}" type="button">${mapBtnLabel}</button>
            <button class="btn-chip" data-front-signals="${escapeHtml(th.id)}" type="button">${sigBtnLabel}</button>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${effective >= 75 ? "is-high" : ""}" style="width: ${effective}%"></div>
        </div>
        <div class="row-desc">${escapeHtml(tStatus)}</div>
      `;
      theaterEl.appendChild(row);
    }

    theaterEl.querySelectorAll<HTMLElement>("[data-focus-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.focusZone;
        WW3Loader.ensureMapModule()
          .then(() => (window.WW3Map as { focusZone?: (z?: string) => void } | undefined)?.focusZone?.(zone))
          .catch(() => {});
      });
    });

    theaterEl.querySelectorAll<HTMLElement>("[data-front-signals]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rawId = btn.dataset.frontSignals || "ALL";
        const thId = ZONE_TO_THEATER_CODE[rawId] || rawId;
        state.theaterFilter = thId;
        state.channelFilter = "ALL";
        state.activeTopic = null;
        state.searchQuery = "";
        const searchEl = el("signal-search") as HTMLInputElement | null;
        if (searchEl) searchEl.value = "";
        el("channel-filters")
          ?.querySelectorAll<HTMLElement>(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll<HTMLElement>(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.th === thId));
        renderTrendingTopics();
        renderSignals();
        switchTab("signals");
      });
    });
  }

  const layersStrip = el("layers-breakdown-strip");
  if (layersStrip && Array.isArray(data.overall?.pillars) && data.overall.pillars.length) {
    const total = Number(data.overall.score || 0).toFixed(1);
    layersStrip.innerHTML =
      data.overall.pillars
        .map(
          (p) =>
            `<span class="stress-pill-item"><strong>${escapeHtml(isKo ? p.label_ko || p.label : p.label)}</strong> ${Number(p.score || 0).toFixed(1)}p <span class="mono-tag">/${Number(p.max || 0)}p</span></span>`
        )
        .join("") +
      `<span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>`;
  } else if (layersStrip && data.overall?.layers) {
    const ly = data.overall.layers;
    const total = Number(data.overall.score || 0).toFixed(1);
    layersStrip.innerHTML = `
      <span class="stress-pill-item"><strong>${isKo ? "1계층 · 구조적 마찰" : "L1 · STRUCTURAL"}</strong> ${Number(ly.structural || 0).toFixed(1)}p <span class="mono-tag">8–28p</span></span>
      <span class="stress-pill-item"><strong>${isKo ? "2계층 · 실시간 속도" : "L2 · VELOCITY"}</strong> ${Number(ly.velocity || 0).toFixed(1)}p <span class="mono-tag">2–34p</span></span>
      <span class="stress-pill-item"><strong>${isKo ? "3계층 · 강대국 직격" : "L3 · SUPERPOWER"}</strong> ${Number(ly.superpower || 0).toFixed(1)}p <span class="mono-tag">0–38p</span></span>
      <span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>
    `;
  }

  const channelEl = el("channel-list");
  if (channelEl) {
    channelEl.innerHTML = "";
    for (const ch of data.channels || []) {
      const cName = isKo && ch.name_ko ? ch.name_ko : ch.name;
      const badgeClass = ch.status === "SPIKE" ? "is-spike" : ch.status === "ACTIVE" ? "is-ok" : "";
      const weightWord = isKo ? "가중치" : "Weight";
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(cName)}</span>
          <span class="row-metric">${ch.score.toFixed(1)}% (${formatSigned(ch.delta_24h, "p")})</span>
        </div>
        <div class="channel-meta-row">
          <span>${escapeHtml(ch.source_hint)} · ${weightWord} ${Math.round((ch.weight || 0) * 100)}%</span>
          <span class="status-badge ${badgeClass}">${escapeHtml(ch.status)}</span>
        </div>
      `;
      channelEl.appendChild(row);
    }
  }
}

function renderOverviewWarRoom(): void {
  if (!deps?.state?.data) return;
  const { state, el, escapeHtml, clamp } = deps;
  const data = state.data;
  if (!data) return;
  const isKo = state.lang === "ko";

  const thTitle = el("overview-theaters-title");
  if (thTitle) thTitle.textContent = isKo ? "5대 전선 실시간 위험도" : "5 REGIONAL FRONTS · LIVE RISK";
  const shelterBtn = el("btn-overview-open-shelter");
  if (shelterBtn) shelterBtn.textContent = isKo ? "주변 대피소 찾기 →" : "Find Nearby Shelters →";
  const mapBtn = el("btn-overview-open-map");
  if (mapBtn) mapBtn.textContent = isKo ? "세계 지도·전력 보기 →" : "World Map & Forces →";
  const flashTitle = el("overview-flash-title");
  if (flashTitle) flashTitle.textContent = isKo ? "실시간 교차검증 속보 (TOP 5)" : "LIVE VERIFIED FLASH FEED (TOP 5)";

  const sensorStrip = el("overview-sensor-strip");
  if (sensorStrip) {
    const ft = state.flashTelemetry;
    const adsb = ft?.adsb_mil;
    const air = ft?.air_raid;
    const firms = data.physical_sensors?.firms;
    const sigs = data.signals || [];
    const confirmedCnt = sigs.filter((s) => s.verification_status === "CONFIRMED").length;
    const corrobCnt = sigs.filter((s) => s.verification_status === "CORROBORATED").length;

    const adsbTotal = adsb?.ok ? Number(adsb.total_military ?? adsb.total_mil ?? 0) : null;
    const adsbSpecial = adsb?.ok ? Number(adsb.strategic_count || 0) + Number(adsb.isr_count || 0) : 0;
    const adsbTankers = adsb?.ok ? Number(adsb.theater_tanker_count || 0) : 0;
    const adsbAlert = adsb?.alert_level === "HIGH" || adsb?.alert_level === "ELEVATED";

    const uaActive = Number(air?.ukraine?.active_count || 0);
    const ilActive = Number(air?.israel?.active_count || 0);
    const sirenActive = uaActive + ilActive > 0;

    const firmsTotal = firms?.ok ? Number(firms.total_hotspots || 0) : null;
    const firmsHigh = firms?.ok ? Number(firms.total_high_frp || 0) : 0;

    sensorStrip.innerHTML = `
      <div class="sensor-tile${adsbAlert ? " is-alert" : adsbTotal !== null ? " is-ok" : ""}">
        <div class="sensor-tile-head">
          <span class="sensor-tile-kicker">${isKo ? "ADS-B 군용기 레이더" : "ADS-B MIL RADAR"}</span>
          <span class="mono-tag">${adsb?.ok ? adsb.alert_level || "LIVE" : "SYNC"}</span>
        </div>
        <strong class="sensor-tile-val">${adsbTotal !== null ? (isKo ? `${adsbTotal}대 비행 중` : `${adsbTotal} Airborne`) : isKo ? "연결 대기" : "Connecting..."}</strong>
        <span class="sensor-tile-sub">${adsbTotal !== null ? (isKo ? `전략·정찰 ${adsbSpecial} · 전구 급유 ${adsbTankers}` : `Strat/ISR ${adsbSpecial} · Tankers ${adsbTankers}`) : isKo ? "adsb.lol 30초 실시간" : "adsb.lol 30s live"}</span>
      </div>
      <div class="sensor-tile${sirenActive ? " is-alert" : air?.ok ? " is-ok" : ""}">
        <div class="sensor-tile-head">
          <span class="sensor-tile-kicker">${isKo ? "실시간 공습경보" : "AIR RAID SIRENS"}</span>
          <span class="mono-tag">${sirenActive ? "ACTIVE" : air?.ok ? "CLEAR" : "SYNC"}</span>
        </div>
        <strong class="sensor-tile-val">${air?.ok ? (isKo ? `우크라 ${uaActive}주 · 이스라엘 ${ilActive}` : `UA ${uaActive} · IL ${ilActive}`) : isKo ? "연결 대기" : "Connecting..."}</strong>
        <span class="sensor-tile-sub">${sirenActive ? (isKo ? "실시간 공습경보 발령 중 (20초)" : "Live air-raid alerts active (20s)") : isKo ? "우크라·이스라엘 20초 감시" : "Ukraine & Israel 20s watch"}</span>
      </div>
      <div class="sensor-tile${firmsHigh >= 15 ? " is-alert" : firmsTotal !== null ? " is-ok" : ""}">
        <div class="sensor-tile-head">
          <span class="sensor-tile-kicker">${isKo ? "NASA 위성 열원" : "NASA FIRMS 24H"}</span>
          <span class="mono-tag">${firms?.ok ? "VIIRS" : "SYNC"}</span>
        </div>
        <strong class="sensor-tile-val">${firmsTotal !== null ? (isKo ? `열원 ${firmsTotal}건` : `${firmsTotal} Hotspots`) : isKo ? "동기화 중" : "Syncing..."}</strong>
        <span class="sensor-tile-sub">${firmsTotal !== null ? (isKo ? `고열원(화재·폭발) ${firmsHigh}건 탐지` : `${firmsHigh} high-FRP anomalies`) : isKo ? "분쟁지역 24H 열화상" : "Conflict zone thermal scan"}</span>
      </div>
      <div class="sensor-tile is-ok">
        <div class="sensor-tile-head">
          <span class="sensor-tile-kicker">${isKo ? "3단계 교차검증" : "INTEL VERIFICATION"}</span>
          <span class="mono-tag">${state.sseConnected ? "SSE" : "LIVE"}</span>
        </div>
        <strong class="sensor-tile-val">${isKo ? `확인 ${confirmedCnt} · 교차 ${corrobCnt}` : `${confirmedCnt} Conf · ${corrobCnt} Corrob`}</strong>
        <span class="sensor-tile-sub">${isKo ? `전체 ${sigs.length}건 중 오보·루머 자동 감쇠` : `Auto-filtered across ${sigs.length} signals`}</span>
      </div>
    `;
  }

  const theaterStrip = el("overview-theater-strip");
  if (theaterStrip) {
    const theaters = [...(data.theaters || [])].sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    theaterStrip.innerHTML = theaters
      .map((th) => {
        const score = Number(th.score || 0);
        const delta = Number(th.delta_24h || 0);
        const sign = delta > 0 ? "+" : "";
        const color = score >= 70 ? "#ef4444" : score >= 50 ? "#f59e0b" : "#38bdf8";
        const label = isKo && th.name_ko ? th.name_ko : th.name;
        return `
          <button type="button" class="theater-mini-card" data-overview-theater="${escapeHtml(th.id)}">
            <div class="theater-mini-top">
              <span class="theater-mini-name">${escapeHtml(label)}</span>
              <span class="theater-mini-score" style="color:${color}">${score.toFixed(1)}</span>
            </div>
            <div class="theater-mini-track"><div class="theater-mini-fill" style="width:${clamp(score, 4, 100)}%;background:${color}"></div></div>
            <span class="theater-mini-delta">24H ${sign}${delta.toFixed(1)}p</span>
          </button>
        `;
      })
      .join("");
    theaterStrip.querySelectorAll("[data-overview-theater]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const focusKey = btn.getAttribute("data-overview-theater");
        if (focusKey) openTheaterPeekModal(focusKey);
      });
    });
  }
}

function openTheaterPeekModal(theaterId: string): void {
  if (!deps?.state?.data) return;
  const { state, el, escapeHtml, clamp, formatRelativeTime, switchTab, renderSignals, WW3Loader } = deps;
  const data = state.data;
  if (!data) return;
  const dlg = el("theater-peek-dialog") as HTMLDialogElement | null;
  if (!dlg) return;
  const th = (data.theaters || []).find((t) => t.id === theaterId);
  if (!th) return;

  const isKo = state.lang === "ko";
  const score = Number(th.score || 0);
  const delta = Number(th.delta_24h || 0);
  const sign = delta > 0 ? "+" : "";
  const color = score >= 70 ? "#dc2626" : score >= 50 ? "#d97706" : "#0284c7";
  const name = isKo && th.name_ko ? th.name_ko : th.name;
  const statusText = isKo && th.status_ko ? th.status_ko : th.status || "";
  const peekMap = (typeof window !== "undefined" ? window.WW3DomainPresets?.THEATER_PEEK_META : undefined) as
    | Record<string, { tickers?: string[]; briefKo?: string; briefEn?: string }>
    | undefined;
  const meta = peekMap?.[th.id] || { tickers: ["BZ=F", "GC=F", "^VIX"], briefKo: "", briefEn: "" };

  const tapeBySym = new Map((data.market_tape || []).map((q) => [q.symbol, q]));
  const tickerHtml = (meta.tickers || [])
    .map((sym) => tapeBySym.get(sym))
    .filter((q): q is MarketRecord => Boolean(q))
    .map((q) => {
      const pct = Number(q.pct_change || 0);
      const pctSign = pct > 0 ? "+" : "";
      const pctCls = pct > 0.05 ? "is-pos" : pct < -0.05 ? "is-neg" : "is-flat";
      const shortLbl = isKo && q.label_ko ? q.label_ko.split("(")[0].trim() : q.symbol;
      return `
        <div class="tpeek-ticker">
          <span class="tpeek-ticker-name">${escapeHtml(shortLbl)}</span>
          <span class="tpeek-ticker-sym">${escapeHtml(q.symbol)}</span>
          <strong class="tpeek-ticker-pct ${pctCls}">${pctSign}${pct.toFixed(2)}%</strong>
        </div>
      `;
    })
    .join("");

  const thSignals = (data.signals || []).filter((s) => s.theater === th.code && s.channel !== "CH-02").slice(0, 3);
  const sigHtml = thSignals.length
    ? thSignals
        .map((s) => {
          const href = typeof s.url === "string" && /^https?:\/\//i.test(s.url) ? s.url : "";
          const titleEl = href
            ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="tpeek-sig-link">${escapeHtml(s.title)} ↗</a>`
            : `<span class="tpeek-sig-link">${escapeHtml(s.title)}</span>`;
          return `
            <li class="tpeek-sig-item">
              <div class="tpeek-sig-meta">
                <span class="impact-pill ${escapeHtml(s.impact || "MED")}">${escapeHtml(s.impact || "MED")}</span>
                <span>${escapeHtml(s.source_name || "")}</span>
                <span>·</span>
                <span>${escapeHtml(formatRelativeTime(s.timestamp || ""))}</span>
              </div>
              ${titleEl}
            </li>
          `;
        })
        .join("")
    : `<li class="tpeek-sig-empty">${isKo ? "현재 이 전선에 특이 속보가 없습니다." : "No urgent dispatches on this front right now."}</li>`;

  dlg.innerHTML = `
    <div class="tpeek-shell">
      <div class="tpeek-head">
        <div>
          <div class="tpeek-kicker">${escapeHtml(th.code || th.id)} · ${isKo ? "전선 퀵 브리프" : "FRONT QUICK BRIEF"}</div>
          <h2 class="tpeek-title">${escapeHtml(name)}</h2>
        </div>
        <button type="button" id="btn-close-tpeek" class="tpeek-close" aria-label="Close">✕</button>
      </div>

      <div class="tpeek-score-row">
        <div class="tpeek-score-num" style="color:${color}">${score.toFixed(1)}<span class="tpeek-score-den">/100</span></div>
        <div class="tpeek-score-meta">
          <span class="tpeek-status-pill" style="border-color:${color};color:${color}">${escapeHtml(statusText || (score >= 70 ? "HIGH" : score >= 50 ? "ELEVATED" : "GUARDED"))}</span>
          <span class="tpeek-delta">24H ${sign}${delta.toFixed(1)}p</span>
        </div>
      </div>
      <div class="tpeek-bar-track"><div class="tpeek-bar-fill" style="width:${clamp(score, 4, 100)}%;background:${color}"></div></div>

      <p class="tpeek-brief">${escapeHtml(isKo ? meta.briefKo : meta.briefEn)}</p>

      ${
        tickerHtml
          ? `<div class="tpeek-block">
              <div class="tpeek-block-label">${isKo ? "연관 전쟁 시장 · 반도체 지표" : "LINKED WAR MARKETS & SEMIS"}</div>
              <div class="tpeek-ticker-grid">${tickerHtml}</div>
            </div>`
          : ""
      }

      <div class="tpeek-block">
        <div class="tpeek-block-label">${isKo ? `최신 전선 시그널 (${thSignals.length})` : `LATEST FRONT SIGNALS (${thSignals.length})`}</div>
        <ul class="tpeek-sig-list">${sigHtml}</ul>
      </div>

      <div class="tpeek-foot">
        <button type="button" id="btn-tpeek-signals" class="btn-chip">${isKo ? "이 전선 시그널만 보기" : "Filter Signals"} →</button>
        <button type="button" id="btn-tpeek-map" class="btn-chip is-accent">${isKo ? "세계지도 · 전력 상세 보기" : "Open Map & Forces"} →</button>
      </div>
    </div>
  `;

  el("btn-close-tpeek")?.addEventListener("click", () => dlg.close?.());
  el("btn-tpeek-map")?.addEventListener("click", () => {
    dlg.close?.();
    switchTab("map", true);
    WW3Loader.ensureMapModule()
      .then(() => {
        (window.WW3Map as { focusZone?: (z?: string) => void } | undefined)?.focusZone?.(th.id);
      })
      .catch(() => {});
  });
  el("btn-tpeek-signals")?.addEventListener("click", () => {
    dlg.close?.();
    state.theaterFilter = th.code || "ALL";
    if (typeof document !== "undefined") {
      document.querySelectorAll<HTMLElement>("#theater-filters .filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.th === state.theaterFilter);
      });
    }
    switchTab("signals", true);
    renderSignals();
  });

  if (!dlg.dataset.backdropBound) {
    dlg.dataset.backdropBound = "1";
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close?.();
    });
  }

  if (typeof dlg.showModal === "function") {
    if (!dlg.open) dlg.showModal();
  } else {
    dlg.setAttribute("open", "open");
  }
}

function renderJ2Watchlist(): void {
  if (!deps?.state?.data) return;
  const { state, el, escapeHtml } = deps;
  const data = state.data;
  if (!data) return;
  const grid = el("j2-iw-grid");
  const sumEl = el("j2-iw-summary");
  const titleEl = el("j2-iw-title");
  const toggleBtn = el("btn-toggle-j2-iw");
  if (!grid || typeof window === "undefined" || !window.WW3ScoreEngine?.computeJ2Indicators) return;
  const isKo = state.lang === "ko";
  if (titleEl) {
    titleEl.textContent = isKo
      ? "J2 조기경보 10대 전조 체크리스트 (I&W)"
      : "J2 PRE-WAR INDICATORS & WARNINGS (I&W)";
  }
  const j2 = window.WW3ScoreEngine.computeJ2Indicators({
    signals: data.signals || [],
    marketTape: data.market_tape || [],
    seismicEvents: data.seismic_events || [],
    physicalSensors: data.physical_sensors || null,
    lastAudit: state.lastScoreAudit,
  }) as {
    triggered: number;
    watch: number;
    normal: number;
    items: Array<{
      code: string;
      status: string;
      title_ko: string;
      title_en: string;
      evidence_ko: string;
      evidence_en: string;
    }>;
  };
  if (sumEl) {
    sumEl.textContent = isKo
      ? `경보 ${j2.triggered} · 경계 ${j2.watch} · 정상 ${j2.normal}`
      : `ALERT ${j2.triggered} · WATCH ${j2.watch} · NOMINAL ${j2.normal}`;
    sumEl.className = `j2-iw-summary-pill ${j2.triggered >= 3 ? "is-critical" : j2.triggered >= 1 ? "is-warn" : "is-ok"}`;
  }
  if (toggleBtn) {
    const collapsed = grid.classList.contains("is-hidden");
    toggleBtn.textContent = collapsed ? (isKo ? "펼치기 ▾" : "Expand ▾") : isKo ? "접기 ▴" : "Collapse ▴";
    toggleBtn.setAttribute("aria-expanded", String(!collapsed));
  }
  const badgeMap: Record<string, string> = isKo
    ? { TRIGGERED: "경보", WATCH: "경계", NORMAL: "정상" }
    : { TRIGGERED: "ALERT", WATCH: "WATCH", NORMAL: "OK" };
  grid.innerHTML = (j2.items || [])
    .map((item) => {
      const stCls = item.status === "TRIGGERED" ? "is-triggered" : item.status === "WATCH" ? "is-watch" : "is-normal";
      return `
        <div class="j2-iw-card ${stCls}">
          <div class="j2-iw-top">
            <span class="j2-iw-code">${escapeHtml(item.code)}</span>
            <span class="j2-iw-badge ${stCls}">${escapeHtml(badgeMap[item.status] || item.status)}</span>
          </div>
          <div class="j2-iw-name">${escapeHtml(isKo ? item.title_ko : item.title_en)}</div>
          <div class="j2-iw-ev">${escapeHtml(isKo ? item.evidence_ko : item.evidence_en)}</div>
        </div>
      `;
    })
    .join("");
}

function renderTodayDeltaStrip(): void {
  if (!deps?.state?.data) return;
  const { state, el, escapeHtml } = deps;
  const data = state.data;
  if (!data) return;
  const bar = el("today-delta-strip");
  if (!bar) return;
  const isKo = state.lang === "ko";
  const overall = data.overall || {};
  const delta = Number(overall.delta_24h || 0);
  const deltaCls = delta > 0.05 ? "is-up" : delta < -0.05 ? "is-down" : "is-flat";
  const deltaStr = `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p`;
  const sortedTh = [...(data.theaters || [])].sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
  const hot = sortedTh[0];
  const hotLabel = hot ? `${isKo ? hot.name_ko || hot.name : hot.name} ${Number(hot.score || 0).toFixed(1)}` : "";
  const topDriver = (overall.top_drivers || [])[0];
  const driverTitle = topDriver?.title ? String(topDriver.title) : "";

  bar.innerHTML = `
    <span class="td-kicker">${isKo ? "24H 변화 요약" : "TODAY'S DELTA"}</span>
    <span class="td-pill ${deltaCls}">${escapeHtml(deltaStr)}</span>
    ${hotLabel ? `<span class="td-sep" aria-hidden="true">·</span><span class="td-front">${isKo ? "최고 전선" : "Lead Front"}: <strong>${escapeHtml(hotLabel)}</strong></span>` : ""}
    ${driverTitle ? `<span class="td-sep" aria-hidden="true">·</span><button type="button" class="td-driver-btn" id="btn-td-jump-drivers">${escapeHtml(driverTitle)}</button>` : ""}
  `;
  bar.classList.remove("is-hidden");
  el("btn-td-jump-drivers")?.addEventListener("click", () => {
    el("top-drivers-strip")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  });
}

if (typeof window !== "undefined") {
  window.WW3OverviewTheaters = {
    init,
    renderDialBenchmarks,
    renderTheatersAndChannels,
    renderOverviewWarRoom,
    openTheaterPeekModal,
    renderJ2Watchlist,
    renderTodayDeltaStrip,
  };
}

export {};
