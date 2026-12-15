(() => {
  const DATA_URL = "./data/tension.json";
  const SUPPLIES_URL = "./data/supplies.json";
  const SUPPLY_MEDIA_URL = "./data/supply_media.json";
  const RUBRIC_URL = "./data/scoring_rubric.json";
  const THEME_KEY = "ww3-theme";
  const LANG_KEY = "ww3-lang";
  const VOTE_KEY = "ww3-crowd-vote";
  const PREP_OWNED_KEY = "ww3-prep-owned";
  const PREP_ZERO_COST_KEY = "ww3-prep-zero-cost";
  const PREP_PLANNER_KEY = "ww3-prep-planner";
  const PREP_EMG_CARD_KEY = "ww3-offline-emg-card";
  const PREP_MARKET_KEY = "ww3-prep-market";
  const PREP_HOUSEHOLD_KEY = "ww3-prep-household";
  const ALERT_KEY = "ww3-alerts-enabled";
  const SFX_KEY = "ww3-sfx-enabled";

  const WW3Loader = window.WW3Loader;

  const I18N = window.WW3I18nBase.I18N;

  const THEATER_LABELS = window.WW3I18nBase.THEATER_LABELS;

  const CHANNEL_BADGES = window.WW3I18nBase.CHANNEL_BADGES;

  const state = {
    data: null,
    supplies: null,
    lang: "en",
    activeTab: "overview",
    selectedScenarios: new Set(),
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
    ownedSupplies: new Set(),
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
    flashSymbols: new Map(),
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
    liveTickQueue: new Map(),
    initialDeltaBaseScore: null,
    activeTopic: null,
    liveIntelApiSupported: !window.location.hostname.endsWith(".github.io"),
    seenSignalIds: new Set(),
    newSignalIds: new Set(),
    alertsEnabled: false,
    sfxEnabled: false,
    lastDefconLevel: null,
    notifiedAlertKeys: new Set(),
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

  const el = (id) =>document.getElementById(id);
  const tacIcon = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;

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
  } = window.WW3Formatters;

  function theaterLabel(code) {
    const map = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
    return map[code] || String(code || "");
  }

  const PREP_MARKETS = window.WW3ReadinessCatalog.PREP_MARKETS;
  const PREP_MARKET_ORDER = ["us", "eu", "uk", "jp", "kr", "global"];

  function _ensureSurvivalPrepInit() {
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
  function getStageForScore(score) { _ensureSurvivalPrepInit(); return window.WW3SurvivalPrep?.getStageForScore(score) || 1; }
  function openPrepGearDossier(itemId) { _ensureSurvivalPrepInit(); return window.WW3SurvivalPrep?.openPrepGearDossier(itemId); }
  function detectActiveThreatAlerts(data, supplies) { _ensureSurvivalPrepInit(); return window.WW3SurvivalPrep?.detectActiveThreatAlerts(data, supplies) || []; }
  function renderSurvivalPrep() { _ensureSurvivalPrepInit(); return window.WW3SurvivalPrep?.renderSurvivalPrep(); }

  function formatDistanceToOutbreak(score) {
    const remaining = Math.max(0, 100 - clamp(score, 0, 100));
    if (remaining <= 0.05) {
      return I18N[state.lang].outbreakReached;
    }
    return state.lang === "ko"
      ? `선전포고(100p)까지 ${remaining.toFixed(1)}p 남음`
      : `${remaining.toFixed(1)} PTS TO WW3 DECLARATION`;
  }

  function getVerdictForScore(score) {
    if (state.lang === "ko") {
      if (score >= 98)
        return ["3차 세계대전 개전 · 선전포고 임계 도달", "전면전 임계선(100p) 도달. 강대국 간 선전포고 및 직접 충돌이 현실화된 상태입니다."];
      if (score >= 85)
        return ["DEFCON 1 · 개전 직전 (총동원 단계)", "1939년 개전 전야 수준입니다. 비상 물자, 대피 경로 및 가족 연락망을 즉시 점검하세요."];
      if (score >= 65)
        return ["DEFCON 2 · 강대국 직접 대치 국면", "쿠바 미사일 위기급 대치 국면입니다. 연료·현금·비상식량 점검이 필요한 경고 구간입니다."];
      if (score >= 45)
        return ["DEFCON 3 · 대규모 지역전 격화", "2022년 우크라이나 침공 당시 수준의 충격파입니다. 에너지·해협 봉쇄 여부를 예의주시하세요."];
      if (score >= 25)
        return ["DEFCON 4 · 국지전 지속 (전면전 여유 구간)", "다중 전선에서 국지전과 군비 경쟁이 진행 중이나, 3차 대전(100p)까지는 아직 상당한 여력이 있습니다."];
      return ["DEFCON 5 · 글로벌 평화 상태", "강대국 간 직접 충돌 징후가 거의 없는 평시 상태입니다. 안심하고 일상을 유지하세요."];
    }
    if (score >= 98)
      return ["WW3 OUTBREAK · FORMAL DECLARATION", "100p threshold reached. Great-power war declarations & direct strategic clash active."];
    if (score >= 85)
      return ["DEFCON 1 · IMMINENT WAR DECLARATION", "Eve of global war (1939 level). Mobilization & nuclear posture near breaking point."];
    if (score >= 65)
      return ["DEFCON 2 · SUPERPOWER BRINKMANSHIP", "Cuban-Missile-grade standoff. Direct great-power confrontation & nuclear signaling."];
    if (score >= 45)
      return ["DEFCON 3 · MAJOR REGIONAL ESCALATION", "2022 Ukraine-scale shockwaves. Multi-theater kinetic strikes & supply-route disruption."];
    if (score >= 25)
      return ["DEFCON 4 · CONTAINED PROXY FRICTION", "Regional wars & arms buildup continue, but ~60 points of headroom remain before WW3."];
    return ["DEFCON 5 · GLOBAL PEACETIME", "Rare planetary calm. Great-power channels open; outbreak risk remains minimal."];
  }


  function applyTheme(theme) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeVal === resolved);
    });
    const quickThemeBtn = el("btn-theme-quick");
    if (quickThemeBtn) {
      quickThemeBtn.textContent = resolved === "light" ? "LIGHT" : "DARK";
      quickThemeBtn.setAttribute("aria-pressed", String(resolved === "light"));
      quickThemeBtn.dataset.currentTheme = resolved;
    }
    if (state.data) renderTrendSparkline();
    window.dispatchEvent(new CustomEvent("ww3:themechange", { detail: { theme: resolved } }));
  }

  const SUPPORTED_LANGS = ["en", "ko"];

  function resolveSupportedLang(raw) {
    const code = String(raw || "").toLowerCase().trim().split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(code) && I18N[code] ? code : "en";
  }

  function detectInitialLang() {
    try {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      if (urlLang) return resolveSupportedLang(urlLang);
    } catch {}
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved) return resolveSupportedLang(saved);
    } catch {}
    try {
      const primary = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || "en";
      const code = String(primary).toLowerCase().split(/[-_]/)[0];
      if (SUPPORTED_LANGS.includes(code) && I18N[code]) return code;
    } catch {}
    return "en";
  }

  function registerLocalePack(code, dictObj) {
    const norm = String(code || "").toLowerCase().trim();
    if (!norm || !dictObj || typeof dictObj !== "object") return false;
    I18N[norm] = { ...I18N.en, ...(I18N[norm] || {}), ...dictObj };
    if (!SUPPORTED_LANGS.includes(norm)) SUPPORTED_LANGS.push(norm);
    return true;
  }

  if (window.WW3_I18N_PACKS && typeof window.WW3_I18N_PACKS === "object") {
    Object.entries(window.WW3_I18N_PACKS).forEach(([k, v]) => registerLocalePack(k, v));
  }

  function applyLang(lang) {
    const resolved = resolveSupportedLang(lang);
    state.lang = resolved;
    document.documentElement.setAttribute("lang", resolved);
    document.documentElement.setAttribute("dir", resolved === "ar" ? "rtl" : "ltr");
    try { localStorage.setItem(LANG_KEY, resolved); } catch {}
    window.dispatchEvent(new CustomEvent("ww3:langchange", { detail: { lang: resolved } }));
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.lang === resolved);
    });
    const langCodeEl = el("lang-current-code");
    if (langCodeEl) langCodeEl.textContent = resolved.toUpperCase();

    const dict = { ...I18N.en, ...(I18N[resolved] || {}) };
    el("site-subtitle").textContent = dict.subtitle;
    if (el("dial-label-left")) el("dial-label-left").textContent = dict.dialLeft;
    if (el("dial-label-right")) el("dial-label-right").textContent = dict.dialRight;
    if (el("scale-label-left")) el("scale-label-left").textContent = dict.scaleLeft;
    if (el("scale-label-right")) el("scale-label-right").textContent = dict.scaleRight;
    if (el("btn-open-feedback")) el("btn-open-feedback").textContent = resolved === "ko" ? "피드백 보내기" : "Send Feedback";
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.dataset.i18n;
      if (dict[key]) node.textContent = dict[key];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const key = node.dataset.i18nPlaceholder;
      if (dict[key]) node.setAttribute("placeholder", dict[key]);
    });
    document.querySelectorAll("[data-i18n-html]").forEach((node) => {
      const key = node.dataset.i18nHtml;
      if (dict[key]) node.innerHTML = dict[key];
    });

    updateAlertToggleUi();
    updateSfxToggleUi();
    if (state.data) renderAll();
  }

  function _ensureSimEngineInit() {
    window.WW3SimEngine?.init({ state, clamp, getStageForScore });
  }
  function computeSimulationProjection() { _ensureSimEngineInit(); return window.WW3SimEngine?.computeSimulationProjection(); }
  function getSimulatedDelta() { _ensureSimEngineInit(); return window.WW3SimEngine?.getSimulatedDelta() || 0; }
  function getActiveScenarioCount() { _ensureSimEngineInit(); return window.WW3SimEngine?.getActiveScenarioCount() || 0; }
  function getTheaterScenarioBoost(theaterId) { _ensureSimEngineInit(); return window.WW3SimEngine?.getTheaterScenarioBoost(theaterId) || 0; }
  function serializeCustomScenariosParam() { _ensureSimEngineInit(); return window.WW3SimEngine?.serializeCustomScenariosParam() || ""; }

  function _ensureRouteShareInit() {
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
  function resolveTabFromLocation() { _ensureRouteShareInit(); return window.WW3RouteShare?.resolveTabFromLocation() || "overview"; }
  function syncUrlState(pushHistory = false) { _ensureRouteShareInit(); return window.WW3RouteShare?.syncUrlState(pushHistory); }
  function buildShareUrl(forceSimulatorTab = false) { _ensureRouteShareInit(); return window.WW3RouteShare?.buildShareUrl(forceSimulatorTab) || ""; }
  function buildShareSummaryText() { _ensureRouteShareInit(); return window.WW3RouteShare?.buildShareSummaryText() || ""; }
  function openShareOnX() { _ensureRouteShareInit(); return window.WW3RouteShare?.openShareOnX(); }
  function showAppToast(msg, tone = "info") { _ensureRouteShareInit(); return window.WW3RouteShare?.showAppToast(msg, tone); }
  function copyWithFeedback(buttonEl, text, copiedLabel = "Copied!") { _ensureRouteShareInit(); return window.WW3RouteShare?.copyWithFeedback(buttonEl, text, copiedLabel); }
  function downloadShareCardPng() { _ensureRouteShareInit(); return window.WW3RouteShare?.downloadShareCardPng(); }
  function syncRouteSeoMeta(tab) { _ensureRouteShareInit(); return window.WW3RouteShare?.syncRouteSeoMeta(tab); }

  function formatMarketPrice(q) {
    const p = Number(q.price || 0);
    if (q.unit === "cents") return `${p.toFixed(2)}¢`;
    if (q.unit === "krw" || q.unit === "krw_stock" || q.symbol === "KRW=X" || String(q.symbol || "").endsWith(".KS")) {
      return `₩${Math.round(p).toLocaleString("en-US")}`;
    }
    if (q.unit === "jpy_int" || String(q.symbol || "").endsWith(".T")) return `¥${Math.round(p).toLocaleString("en-US")}`;
    if (q.unit === "eur") return `€${p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (q.unit === "gbp_p") return `£${(p / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (q.unit === "sek") return `${p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kr`;
    if (q.unit === "jpy" || q.symbol === "JPY=X") return `¥${p.toFixed(2)}`;
    if (q.unit === "cny" || q.symbol === "CNY=X") return `¥${p.toFixed(4)}`;
    if (q.unit === "twd" || q.symbol === "TWD=X") return `NT$${p.toFixed(2)}`;
    if (q.unit === "eurusd" || q.symbol === "EURUSD=X") return `$${p.toFixed(4)}`;
    if (q.unit === "gbpusd" || q.symbol === "GBPUSD=X") return `$${p.toFixed(4)}`;
    if (q.unit === "chf" || q.symbol === "CHF=X") return `CHF ${p.toFixed(4)}`;
    if (q.unit === "index" || q.symbol === "^VIX" || q.symbol === "DX-Y.NYB" || q.symbol === "^SOX") {
      return p >= 1000 ? p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : p.toFixed(2);
    }
    if (q.symbol === "BTC-USD") return `$${Math.round(p).toLocaleString("en-US")}`;
    return `$${p.toFixed(2)}`;
  }

  function renderMarketTape() {
    const tape = state.data.market_tape || [];
    const wrap = el("market-tape");
    if (!tape.length) {
      wrap.innerHTML = `<span class="ticker-loading">Market telemetry offline</span>`;
      return;
    }
    const existingNodes = wrap.querySelectorAll("[data-ticker-sym]");
    if (
      existingNodes.length === tape.length &&
      wrap.dataset.lang === state.lang &&
      tape.every((q) =>wrap.querySelector(`[data-ticker-sym="${q.symbol}"]`))
    ) {
      for (const q of tape) {
        patchSingleQuoteInDom(q, state.flashSymbols.get(q.symbol) || null);
      }
      return;
    }
    wrap.dataset.lang = state.lang;
    wrap.innerHTML = tape
      .map((q) => {
        const sign = q.pct_change >= 0 ? "+" : "";
        const dirClass = q.pct_change >= 0 ? "ticker-up" : "ticker-down";
        const flashDir = state.flashSymbols.get(q.symbol);
        const flashClass = flashDir === "up" ? "tick-flash-up" : flashDir === "down" ? "tick-flash-down" : "";
        const priceStr = formatMarketPrice(q);
        const shortName = (state.lang === "ko" && q.label_ko ? q.label_ko : q.label)
          .replace(" Crude Oil", "")
          .replace(" Futures", "")
          .replace(" (CBOT)", "")
          .replace(" (24/7 Liquidity)", "")
          .replace(" (24/7 유동성)", "")
          .replace("Weekend War Gold (PAXG 24/7)", "PAXG Gold 24/7")
          .replace("주말 24/7 전쟁 금 (PAXG)", "주말 금 PAXG")
          .replace(" Exchange Rate", "")
          .replace(" 환율", "")
          .replace("US Dollar Index ", "")
          .replace("CBOE Volatility Index", "VIX")
          .replace("US Aerospace & Defense ETF", "Defense ETF")
          .replace("PHLX Semiconductor Index (SOX)", "SOX")
          .replace("필라델피아 반도체 지수 (SOX)", "SOX")
          .replace("TSMC ADR (Taiwan Foundry)", "TSMC")
          .replace("TSMC (대만 파운드리)", "TSMC")
          .replace("Samsung Electronics (Korea Fab)", "Samsung")
          .replace("삼성전자 (한반도 반도체)", "삼성전자")
          .replace("SK Hynix (HBM AI Memory)", "SK Hynix")
          .replace("SK하이닉스 (HBM AI 메모리)", "SK하이닉스")
          .replace("ASML Holding (EU EUV Lithography)", "ASML")
          .replace("ASML (유럽 EUV 노광장비)", "ASML")
          .replace("Tokyo Electron (Japan Fab Tools)", "Tokyo Elec")
          .replace("도쿄일렉트론 (일본 반도체 장비)", "도쿄일렉트론")
          .replace("NVIDIA (AI & Defense Compute)", "NVDA")
          .replace("엔비디아 (AI·군사 연산)", "엔비디아");
        const openHint = state.lang === "ko" ? `${shortName} 차트·도시에 열기` : `Open ${shortName} chart & dossier`;
        return `<button type="button" class="ticker-item ${flashClass}" data-ticker-sym="${escapeHtml(q.symbol)}" title="${escapeHtml(openHint)}" aria-label="${escapeHtml(openHint)}"><span class="ticker-sym">${escapeHtml(shortName)}</span> <strong>${priceStr}</strong> <span class="ticker-pct ${dirClass}">${sign}${Number(q.pct_change).toFixed(2)}%</span></button>`;
      })
      .join("");
  }

  function renderDialBenchmarks() {
    const g = el("dial-benchmarks");
    g.innerHTML = "";
    for (const m of state.data.historical_markers || []) {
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

  const DRIVER_STOPWORDS = new Set([
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "live",
    "news", "says", "said", "after", "amid", "war", "update", "updates", "report",
    "new", "has", "have", "are", "was", "were", "will", "its", "his", "her",
  ]);

  const DRIVER_TOKEN_CACHE = new Map();
  const signalUiRef = { visibleIds: [], clusterById: new Map(), renderInspector: null };

  function extractDriverTokens(title) {
    const key = String(title || "");
    const cached = DRIVER_TOKEN_CACHE.get(key);
    if (cached) return cached;
    const raw = key.toLowerCase().replace(/[^a-z0-9가-힣\s]/g, " ");
    const tokens = new Set();
    for (const w of raw.split(/\s+/)) {
      if (w.length >= 3 && !DRIVER_STOPWORDS.has(w)) tokens.add(w);
    }
    if (DRIVER_TOKEN_CACHE.size > 600) DRIVER_TOKEN_CACHE.clear();
    DRIVER_TOKEN_CACHE.set(key, tokens);
    return tokens;
  }

  function selectSignalById(id, scrollIntoView = false) {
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

  function isNearDuplicateSignal(tokensA, tokensB) {
    if (!tokensA.size || !tokensB.size) return false;
    let overlap = 0;
    for (const t of tokensA) {
      if (tokensB.has(t)) overlap += 1;
    }
    const denom = Math.min(tokensA.size, tokensB.size);
    return denom > 0 && overlap / denom >= 0.45;
  }

  function dedupeTopDriverSignals(signals, limit = 3) {
    const sorted = [...(signals || [])].sort(
      (a, b) => Number(b.severity_score || 0) - Number(a.severity_score || 0)
    );
    const picked = [];
    const pickedTokens = [];
    for (const s of sorted) {
      const tok = extractDriverTokens(s.title);
      if (pickedTokens.some((prev) => isNearDuplicateSignal(prev, tok))) continue;
      picked.push(s);
      pickedTokens.push(tok);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  function recalculateLiveScore(triggerSource = "live") {
    if (!state.data || !window.WW3ScoreEngine) return null;
    const prevScore = Number(state.data.overall?.score ?? 0);
    const res = window.WW3ScoreEngine.computeFivePillarScore({
      signals: state.data.signals || [],
      marketTape: state.data.market_tape || [],
      seismicEvents: state.data.seismic_events || [],
      theaters: state.data.theaters || [],
      rubric: state.rubric,
      physicalSensors: state.data.physical_sensors || null,
      triggerSource,
    });
    if (!res) return null;

    if (state.initialDeltaBaseScore === null) {
      const prevDelta = Number(state.data.overall?.delta_24h || 0);
      state.initialDeltaBaseScore = res.score - prevDelta;
    }
    state.prevLiveScore = prevScore;
    state.lastScoreAudit = res.audit;

    if (Array.isArray(res.updatedTheaters) && res.updatedTheaters.length) {
      state.data.theaters = res.updatedTheaters;
    }

    const nextDelta = Math.round((res.score - state.initialDeltaBaseScore) * 10) / 10;
    const sortedTh = [...(state.data.theaters || [])].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
    const topTh = sortedTh[0];
    const sigCount = (state.data.signals || []).length;
    const signedDelta = `${nextDelta >= 0 ? "+" : ""}${nextDelta.toFixed(1)}p`;

    state.data.overall = {
      ...(state.data.overall || {}),
      score: res.score,
      uncapped_score: res.uncappedScore,
      cap_applied: res.capApplied,
      hard_cap: res.hardCap,
      points_to_ww3: res.points_to_ww3,
      pillars: res.pillars,
      pillar_map: res.pillarMap,
      layers: res.layers,
      delta_24h: nextDelta,
      briefing: `WW3 Outbreak Index stands at ${res.score.toFixed(1)} / 100 (${res.points_to_ww3.toFixed(1)}p below 100p War Declaration · 24H ${signedDelta})${topTh ? `, led by ${topTh.name}` : ""}. Tracking ${sigCount} verified signals across wire, defense press, OSINT, and war-risk markets.`,
      briefing_ko: `현재 3차 세계대전 개전 지수는 ${res.score.toFixed(1)}점(100p 선전포고 임계까지 ${res.points_to_ww3.toFixed(1)}p 여유 · 24H ${signedDelta})${topTh ? `이며 '${topTh.name_ko || topTh.name}' 전선이 가장 뜨겁습니다.` : "입니다."} 외신·군사 전문지·OSINT·시장에서 검증된 ${sigCount}건의 징후를 실시간 추적 중입니다.`,
    };

    if (Array.isArray(state.data.channels) && res.channels) {
      for (const ch of state.data.channels) {
        const chVal = res.channels[ch.id];
        if (chVal !== undefined && chVal !== null) {
          const nextScore = typeof chVal === "object" ? Number(chVal.score) : Number(chVal);
          if (Number.isFinite(nextScore)) {
            ch.score = nextScore;
          }
          ch.status =
            typeof chVal === "object" && chVal.status
              ? chVal.status
              : Number(ch.score || 0) >= 75
                ? "SPIKE"
                : Number(ch.score || 0) >= 45
                  ? "ACTIVE"
                  : "BASELINE";
        }
      }
    }

    const rankedSignals = dedupeTopDriverSignals(state.data.signals || [], 3);
    if (rankedSignals.length) {
      state.data.overall.top_drivers = rankedSignals.map((s, idx) => ({
        rank: idx + 1,
        title: s.title,
        theater: s.theater || "GLOBAL",
        delta_effect: s.delta_effect || `+${(Number(s.severity_score || 12) / 25).toFixed(1)}`,
        url: s.url || "#",
        reason_tag: s.corroboration >1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name || "LIVE",
        reason_tag_ko: s.corroboration >1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name || "LIVE",
      }));
    }
    return res;
  }

  const THEATER_CODE_TO_ZONE = window.WW3OverviewHero?.THEATER_CODE_TO_ZONE || {};
  const ZONE_TO_THEATER_CODE = window.WW3OverviewHero?.ZONE_TO_THEATER_CODE || {};

  function _ensureOverviewHeroInit() {
    window.WW3OverviewHero?.init({
      state, el, tacIcon, escapeHtml, clamp, formatSigned, formatTimestamp,
      formatDistanceToOutbreak, getVerdictForScore, getDefconLevel, getActiveScenarioCount,
      computeSimulationProjection, dedupeTopDriverSignals, playTacSound, updateDocumentTitle,
      renderOverviewWarRoom, renderAll, syncUrlState,
    });
  }
  function renderPillarBreakdown() { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.renderPillarBreakdown(); }
  function renderHero() { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.renderHero(); }
  function buildMiniSparklineSvg(...args) { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.buildMiniSparklineSvg(...args) || ''; }
  function renderCrowdMeter() { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.renderCrowdMeter(); }
  function renderMarkers() { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.renderMarkers(); }
  function renderTrendSparkline() { _ensureOverviewHeroInit(); return window.WW3OverviewHero?.renderTrendSparkline(); }


  function formatRelativeTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "--";
    const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    const isKo = state.lang === "ko";
    if (diffSec < 60) return isKo ? "방금 전" : "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return isKo ? `${diffMin}분 전` : `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return isKo ? `${diffHr}시간 전` : `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return isKo ? `${diffDay}일 전` : `${diffDay}d ago`;
  }

  function _ensureSignalsInit() {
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
  function normalizeReportTheater(code) { return window.WW3Signals?.normalizeReportTheater(code) || code || 'GLOBAL'; }
  function inferSignalMarket(sig) { _ensureSignalsInit(); return window.WW3Signals?.inferSignalMarket(sig); }
  function cleanSignalSummary(raw, title = '') { _ensureSignalsInit(); return window.WW3Signals?.cleanSignalSummary(raw, title) || ''; }
  function bindCiteButtons(container) { _ensureSignalsInit(); return window.WW3Signals?.bindCiteButtons(container); }
  function renderTrendingTopics() { _ensureSignalsInit(); return window.WW3Signals?.renderTrendingTopics(); }
  function renderSignals() { _ensureSignalsInit(); return window.WW3Signals?.renderSignals(); }

  function _ensureWarMarketsInit() {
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
  function getTickerDiscussionCount(symbol, name) { _ensureWarMarketsInit(); return window.WW3WarMarkets?.getTickerDiscussionCount(symbol, name) || 0; }
  function refreshMarketDiscussionBadges() { _ensureWarMarketsInit(); return window.WW3WarMarkets?.refreshMarketDiscussionBadges(); }
  function renderWarMarketsBoard() { _ensureWarMarketsInit(); return window.WW3WarMarkets?.renderWarMarketsBoard(); }

  function renderTheatersAndChannels() {
    const isKo = state.lang === "ko";
    const theaters = state.data.theaters || [];
    const thBadge = el("theater-count-badge");
    if (thBadge) thBadge.textContent = String(theaters.length || 5);
    const theaterEl = el("theater-list");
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

    theaterEl.querySelectorAll("[data-focus-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.focusZone;
        WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusZone?.(zone)).catch(() => {});
      });
    });

    theaterEl.querySelectorAll("[data-front-signals]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rawId = btn.dataset.frontSignals || "ALL";
        const thId = ZONE_TO_THEATER_CODE[rawId] || rawId;
        state.theaterFilter = thId;
        state.channelFilter = "ALL";
        state.activeTopic = null;
        state.searchQuery = "";
        if (el("signal-search")) el("signal-search").value = "";
        el("channel-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.th === thId));
        renderTrendingTopics();
        renderSignals();
        switchTab("signals");
      });
    });

    const layersStrip = el("layers-breakdown-strip");
    if (layersStrip && Array.isArray(state.data.overall?.pillars) && state.data.overall.pillars.length) {
      const total = Number(state.data.overall.score || 0).toFixed(1);
      layersStrip.innerHTML =
        state.data.overall.pillars
          .map(
            (p) =>
              `<span class="stress-pill-item"><strong>${escapeHtml(isKo ? p.label_ko || p.label : p.label)}</strong> ${Number(p.score || 0).toFixed(1)}p <span class="mono-tag">/${Number(p.max || 0)}p</span></span>`
          )
          .join("") +
        `<span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>`;
    } else if (layersStrip && state.data.overall?.layers) {
      const ly = state.data.overall.layers;
      const total = Number(state.data.overall.score || 0).toFixed(1);
      layersStrip.innerHTML = `
        <span class="stress-pill-item"><strong>${isKo ? "1계층 · 구조적 마찰" : "L1 · STRUCTURAL"}</strong> ${Number(ly.structural || 0).toFixed(1)}p <span class="mono-tag">8–28p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "2계층 · 실시간 속도" : "L2 · VELOCITY"}</strong> ${Number(ly.velocity || 0).toFixed(1)}p <span class="mono-tag">2–34p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "3계층 · 강대국 직격" : "L3 · SUPERPOWER"}</strong> ${Number(ly.superpower || 0).toFixed(1)}p <span class="mono-tag">0–38p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>
      `;
    }

    const channelEl = el("channel-list");
    channelEl.innerHTML = "";
    for (const ch of state.data.channels || []) {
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
          <span>${escapeHtml(ch.source_hint)} · ${weightWord} ${Math.round(ch.weight * 100)}%</span>
          <span class="status-badge ${badgeClass}">${escapeHtml(ch.status)}</span>
        </div>
      `;
      channelEl.appendChild(row);
    }
  }

  function _ensureSimulatorInit() {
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
  function renderSimImpactDashboard(proj) { _ensureSimulatorInit(); return window.WW3Simulator?.renderSimImpactDashboard(proj); }
  function renderSimulator() { _ensureSimulatorInit(); return window.WW3Simulator?.renderSimulator(); }

  function _ensureReportsInit() {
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
  function fetchLiveReports(force = false) { _ensureReportsInit(); return window.WW3Reports?.fetchLiveReports(force); }
  function selectReportById(id, scrollIntoView = false) { _ensureReportsInit(); return window.WW3Reports?.selectReportById(id, scrollIntoView); }
  function resetReportsFilters(withToast = true) { _ensureReportsInit(); return window.WW3Reports?.resetReportsFilters(withToast); }
  function renderReports() { _ensureReportsInit(); return window.WW3Reports?.renderReports(); }

  function renderOverviewWarRoom() {
    if (!state.data) return;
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
      const firms = state.data.physical_sensors?.firms;
      const sigs = state.data.signals || [];
      const confirmedCnt = sigs.filter((s) =>s.verification_status === "CONFIRMED").length;
      const corrobCnt = sigs.filter((s) =>s.verification_status === "CORROBORATED").length;

      const adsbTotal = adsb?.ok ? Number(adsb.total_military ?? adsb.total_mil ?? 0) : null;
      const adsbSpecial = adsb?.ok ? Number(adsb.strategic_count || 0) + Number(adsb.isr_count || 0) : 0;
      const adsbTankers = adsb?.ok ? Number(adsb.theater_tanker_count || 0) : 0;
      const adsbAlert = adsb?.alert_level === "HIGH" || adsb?.alert_level === "ELEVATED";

      const uaActive = Number(air?.ukraine?.active_count || 0);
      const ilActive = Number(air?.israel?.active_count || 0);
      const sirenActive = uaActive + ilActive >0;

      const firmsTotal = firms?.ok ? Number(firms.total_hotspots || 0) : null;
      const firmsHigh = firms?.ok ? Number(firms.total_high_frp || 0) : 0;

      sensorStrip.innerHTML = `
        <div class="sensor-tile${adsbAlert ? " is-alert" : adsbTotal !== null ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "ADS-B 군용기 레이더" : "ADS-B MIL RADAR"}</span>
            <span class="mono-tag">${adsb?.ok ? (adsb.alert_level || "LIVE") : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${adsbTotal !== null ? (isKo ? `${adsbTotal}대 비행 중` : `${adsbTotal} Airborne`) : (isKo ? "연결 대기" : "Connecting...")}</strong>
          <span class="sensor-tile-sub">${adsbTotal !== null ? (isKo ? `전략·정찰 ${adsbSpecial} · 전구 급유 ${adsbTankers}` : `Strat/ISR ${adsbSpecial} · Tankers ${adsbTankers}`) : (isKo ? "adsb.lol 30초 실시간" : "adsb.lol 30s live")}</span>
        </div>
        <div class="sensor-tile${sirenActive ? " is-alert" : air?.ok ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "실시간 공습경보" : "AIR RAID SIRENS"}</span>
            <span class="mono-tag">${sirenActive ? "ACTIVE" : air?.ok ? "CLEAR" : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${air?.ok ? (isKo ? `우크라 ${uaActive}주 · 이스라엘 ${ilActive}` : `UA ${uaActive} · IL ${ilActive}`) : (isKo ? "연결 대기" : "Connecting...")}</strong>
          <span class="sensor-tile-sub">${sirenActive ? (isKo ? "실시간 공습경보 발령 중 (20초)" : "Live air-raid alerts active (20s)") : (isKo ? "우크라·이스라엘 20초 감시" : "Ukraine & Israel 20s watch")}</span>
        </div>
        <div class="sensor-tile${firmsHigh >= 15 ? " is-alert" : firmsTotal !== null ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "NASA 위성 열원" : "NASA FIRMS 24H"}</span>
            <span class="mono-tag">${firms?.ok ? "VIIRS" : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${firmsTotal !== null ? (isKo ? `열원 ${firmsTotal}건` : `${firmsTotal} Hotspots`) : (isKo ? "동기화 중" : "Syncing...")}</strong>
          <span class="sensor-tile-sub">${firmsTotal !== null ? (isKo ? `고열원(화재·폭발) ${firmsHigh}건 탐지` : `${firmsHigh} high-FRP anomalies`) : (isKo ? "분쟁지역 24H 열화상" : "Conflict zone thermal scan")}</span>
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
      const theaters = [...(state.data.theaters || [])].sort((a, b) =>Number(b.score || 0) - Number(a.score || 0));
      theaterStrip.innerHTML = theaters
        .map((th) => {
          const score = Number(th.score || 0);
          const delta = Number(th.delta_24h || 0);
          const sign = delta >0 ? "+" : "";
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

  const THEATER_PEEK_META = window.WW3DomainPresets.THEATER_PEEK_META;

  function openTheaterPeekModal(theaterId) {
    const dlg = el("theater-peek-dialog");
    if (!dlg || !state.data) return;
    const th = (state.data.theaters || []).find((t) =>t.id === theaterId);
    if (!th) return;

    const isKo = state.lang === "ko";
    const score = Number(th.score || 0);
    const delta = Number(th.delta_24h || 0);
    const sign = delta >0 ? "+" : "";
    const color = score >= 70 ? "#dc2626" : score >= 50 ? "#d97706" : "#0284c7";
    const name = isKo && th.name_ko ? th.name_ko : th.name;
    const statusText = isKo && th.status_ko ? th.status_ko : th.status || "";
    const meta = THEATER_PEEK_META[th.id] || { tickers: ["BZ=F", "GC=F", "^VIX"], briefKo: "", briefEn: "" };

    const tapeBySym = new Map((state.data.market_tape || []).map((q) => [q.symbol, q]));
    const tickerHtml = meta.tickers
      .map((sym) =>tapeBySym.get(sym))
      .filter(Boolean)
      .map((q) => {
        const pct = Number(q.pct_change || 0);
        const pctSign = pct >0 ? "+" : "";
        const pctCls = pct >0.05 ? "is-pos" : pct < -0.05 ? "is-neg" : "is-flat";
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

    const thSignals = (state.data.signals || [])
      .filter((s) =>s.theater === th.code && s.channel !== "CH-02")
      .slice(0, 3);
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
                  <span>${escapeHtml(formatRelativeTime(s.timestamp))}</span>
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

    el("btn-close-tpeek")?.addEventListener("click", () =>dlg.close());
    el("btn-tpeek-map")?.addEventListener("click", () => {
      dlg.close();
      switchTab("map", true);
      WW3Loader.ensureMapModule().then(() => {
        window.WW3Map?.focusZone?.(th.id);
      }).catch(() => {});
    });
    el("btn-tpeek-signals")?.addEventListener("click", () => {
      dlg.close();
      state.theaterFilter = th.code || "ALL";
      document.querySelectorAll("#theater-filters .filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.th === state.theaterFilter);
      });
      switchTab("signals", true);
      renderSignals();
    });

    if (!dlg.dataset.backdropBound) {
      dlg.dataset.backdropBound = "1";
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
    }

    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
  }

  function renderJ2Watchlist() {
    const grid = el("j2-iw-grid");
    const sumEl = el("j2-iw-summary");
    const titleEl = el("j2-iw-title");
    const toggleBtn = el("btn-toggle-j2-iw");
    if (!grid || !state.data || !window.WW3ScoreEngine?.computeJ2Indicators) return;
    const isKo = state.lang === "ko";
    if (titleEl) {
      titleEl.textContent = isKo
        ? "J2 조기경보 10대 전조 체크리스트 (I&W)"
        : "J2 PRE-WAR INDICATORS & WARNINGS (I&W)";
    }
    const j2 = window.WW3ScoreEngine.computeJ2Indicators({
      signals: state.data.signals || [],
      marketTape: state.data.market_tape || [],
      seismicEvents: state.data.seismic_events || [],
      physicalSensors: state.data.physical_sensors || null,
      lastAudit: state.lastScoreAudit,
    });
    if (sumEl) {
      sumEl.textContent = isKo
        ? `경보 ${j2.triggered} · 경계 ${j2.watch} · 정상 ${j2.normal}`
        : `ALERT ${j2.triggered} · WATCH ${j2.watch} · NOMINAL ${j2.normal}`;
      sumEl.className = `j2-iw-summary-pill ${j2.triggered >= 3 ? "is-critical" : j2.triggered >= 1 ? "is-warn" : "is-ok"}`;
    }
    if (toggleBtn) {
      const collapsed = grid.classList.contains("is-hidden");
      toggleBtn.textContent = collapsed ? (isKo ? "펼치기 ▾" : "Expand ▾") : (isKo ? "접기 ▴" : "Collapse ▴");
      toggleBtn.setAttribute("aria-expanded", String(!collapsed));
    }
    const badgeMap = isKo
      ? { TRIGGERED: "경보", WATCH: "경계", NORMAL: "정상" }
      : { TRIGGERED: "ALERT", WATCH: "WATCH", NORMAL: "OK" };
    grid.innerHTML = j2.items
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

  const _dirtyTabs = new Set(["overview", "signals", "reports", "markets", "simulator", "prep", "map"]);

  function flushTabRender(tabName) {
    if (!state.data || !_dirtyTabs.has(tabName)) return;
    _dirtyTabs.delete(tabName);
    switch (tabName) {
      case "overview":
        renderDialBenchmarks();
        renderJ2Watchlist();
        renderOverviewWarRoom();
        renderMarkers();
        renderTrendSparkline();
        renderTheatersAndChannels();
        break;
      case "signals":
        renderSignals();
        break;
      case "reports":
        renderReports();
        break;
      case "markets":
        renderWarMarketsBoard();
        break;
      case "simulator":
        renderSimulator();
        break;
      case "prep":
        renderSurvivalPrep();
        break;
      case "map":
        renderTheatersAndChannels();
        break;
      default:
        break;
    }
  }

  function renderTodayDeltaStrip() {
    const bar = el("today-delta-strip");
    if (!bar || !state.data) return;
    const isKo = state.lang === "ko";
    const overall = state.data.overall || {};
    const delta = Number(overall.delta_24h || 0);
    const deltaCls = delta > 0.05 ? "is-up" : delta < -0.05 ? "is-down" : "is-flat";
    const deltaStr = `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p`;
    const sortedTh = [...(state.data.theaters || [])].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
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

  function renderAll() {
    renderMarketTape();
    renderTrendingTopics();
    renderTodayDeltaStrip();
    renderHero();
    renderCivilianClarityBrief();
    renderWatchlistCheckinSection();
    renderReadinessQuickCheck();
    renderReturnToTodayBanner();
    ["overview", "signals", "reports", "markets", "simulator", "prep", "map"].forEach((t) => _dirtyTabs.add(t));
    flushTabRender(state.activeTab || "overview");
    renderCommHud();
    window.dispatchEvent(new CustomEvent("ww3:statechange"));
  }

  const tabScrollPos = new Map();

  function switchTab(tabName, updateUrl = true) {
    const scrollToFronts = tabName === "theaters";
    const normalized = scrollToFronts ? "map" : tabName;
    const allowed = new Set(["overview", "map", "markets", "arsenal", "prep", "warroom", "signals", "reports", "simulator"]);
    if (normalized === "reports" && !state.reportsLiveLoaded && !state.reportsLiveAttempted) {
      fetchLiveReports(false);
    }
    const resolved = allowed.has(normalized) ? normalized : "overview";
    const prevTab = state.activeTab;
    const tabChanged = resolved !== prevTab;
    if (tabChanged && prevTab) {
      tabScrollPos.set(prevTab, window.scrollY || 0);
    }
    if (updateUrl && tabChanged) {
      playTacSound("click");
    }
    state.activeTab = resolved;
    document.body.dataset.route = resolved;
    const tabsNav = document.querySelector(".tabs");
    const secondaryTabs = new Set(["markets", "arsenal", "simulator", "warroom"]);
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === resolved || (btn.dataset.intelHub === "1" && (resolved === "signals" || resolved === "reports"));
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      if (active && !btn.classList.contains("is-menu-item") && window.innerWidth <= 960 && tabsNav) {
        const navRect = tabsNav.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        if (btnRect.left < navRect.left + 2 || btnRect.right > navRect.right - 2) {
          btn.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        }
      }
    });
    const moreMenu = el("tabs-more-menu");
    const moreTrigger = el("tabs-more-trigger");
    if (moreTrigger) moreTrigger.classList.toggle("is-active", secondaryTabs.has(resolved));
    if (moreMenu && moreMenu.open) moreMenu.open = false;
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.id !== `tab-${resolved}`);
    });
    const wantTrending = resolved === "overview" || resolved === "warroom";
    const hasTopics = Boolean(state.data?.trending_topics?.length);
    const showTrending = wantTrending && hasTopics;
    const subBar = el("subpage-status-bar");
    if (subBar) {
      subBar.classList.toggle("is-hidden", wantTrending);
    }
    const trendingBar = el("trending-topics-bar");
    if (trendingBar) {
      trendingBar.classList.toggle("is-hidden", !showTrending);
    }
    flushTabRender(resolved);
    if (resolved === "map") WW3Loader.ensureMapModule().catch(() => {});
    else if (resolved === "arsenal") WW3Loader.ensureArsenalModule().then(() => window.WW3Arsenal?.mount?.()).catch(() => {});
    else if (resolved === "prep") WW3Loader.ensureSheltersModule().catch(() => {});
    else if (resolved === "simulator") WW3Loader.ensureWargameModule().catch(() => {});
    else if (resolved === "warroom") {
      WW3Loader.ensureCommunityModule().catch(() => {});
      fetchLiveReports(false);
      renderCommHud();
    }
    if (updateUrl) {
      syncUrlState(tabChanged);
      if (scrollToFronts) {
        const frontsEl = el("fronts-telemetry-section");
        if (frontsEl) {
          frontsEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (!tabChanged) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const headerEl = document.querySelector(".header");
        const stickyAnchorY = headerEl ? Math.max(0, headerEl.offsetTop + headerEl.offsetHeight) : 0;
        if ((window.scrollY || 0) > stickyAnchorY) {
          window.scrollTo(0, stickyAnchorY);
        }
      }
    }
    syncRouteSeoMeta(resolved);
    window.dispatchEvent(new CustomEvent("ww3:tabchange", { detail: { tab: resolved } }));
  }

  function resetSimulation() {
    state.selectedScenarios.clear();
    state.customScenarios.forEach((c) => {
      c.selected = false;
    });
    renderAll();
    syncUrlState();
  }

  function restoreUrlState() {
    const params = new URLSearchParams(window.location.search);
    const rawScenarios = params.get("s");
    if (rawScenarios && state.data) {
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) =>sc.id));
      for (const id of rawScenarios.split(",").map((x) =>x.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
    }
    const rawCustom = params.get("c");
    if (rawCustom) {
      const parsed = [];
      for (const chunk of rawCustom.split(";").slice(0, 5)) {
        const parts = chunk.split("|");
        if (parts.length >= 3) {
          const id = parts[0].trim() || `custom-${parsed.length + 1}`;
          const title = parts[1].trim().slice(0, 60);
          const delta = clamp(Number.parseFloat(parts[2]), -25, 25);
          const selected = parts[3] !== "0";
          const superpower = parts[4] === "1";
          const impactType = ["energy", "finance", "global", "deesc"].includes(parts[5]) ? parts[5] : (delta < 0 ? "deesc" : "global");
          if (title && !Number.isNaN(delta)) parsed.push({ id, title, delta, selected, superpower, impactType });
        }
      }
      state.customScenarios = parsed;
    }
    const requestedTab = resolveTabFromLocation();
    const qTh = params.get("th");
    const qOrg = params.get("org");
    const qSearch = params.get("q");
    if (requestedTab === "signals") {
      if (qTh) state.theaterFilter = qTh;
      if (qSearch) {
        state.searchQuery = qSearch.slice(0, 60);
        const sigInput = el("signal-search");
        if (sigInput) sigInput.value = state.searchQuery;
      }
    } else if (requestedTab === "reports") {
      if (qTh) state.reportsFilterTheater = qTh;
      if (qOrg) state.reportsFilterOrg = qOrg;
      if (qSearch) {
        state.reportsSearch = qSearch.slice(0, 60);
        const repInput = el("reports-search");
        if (repInput) repInput.value = state.reportsSearch;
      }
    }
    document.body.dataset.route = requestedTab;
    switchTab(requestedTab, false);
  }

  function bindEvents() {
    const backToTopBtn = el("btn-back-to-top");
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
      switchTab(resolveTabFromLocation(), false);
    });
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.addEventListener("click", () =>applyTheme(btn.dataset.themeVal));
    });
    el("btn-theme-quick")?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      applyTheme(cur === "light" ? "dark" : "light");
    });
    el("zulu-clock")?.addEventListener("click", () => {
      clockMode = clockMode === "zulu" ? "local" : "zulu";
      try { localStorage.setItem("ww3_clock_mode", clockMode); } catch (_) {}
      updateZuluClock();
    });
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyLang(btn.dataset.lang);
        const langMenu = el("lang-menu");
        if (langMenu) langMenu.open = false;
      });
    });
    el("btn-crisis-mode")?.addEventListener("click", () => {
      openCrisisMode();
    });
    document.addEventListener("click", (e) => {
      const lm = el("lang-menu");
      if (lm && lm.open && !lm.contains(e.target)) lm.open = false;
      const sm = el("header-settings-menu");
      if (sm && sm.open && !sm.contains(e.target)) sm.open = false;
      const tm = el("tabs-more-menu");
      if (tm && tm.open && !tm.contains(e.target)) tm.open = false;
    });
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () =>switchTab(btn.dataset.jump));
    });

    document.querySelectorAll(".crowd-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.dataset.vote);
        state.userVote = val;
        localStorage.setItem(VOTE_KEY, String(val));
        if (state.data) renderCrowdMeter(state.data.overall.score);
        WW3Loader.ensureCommunityModule().then(() => {
          window.dispatchEvent(new CustomEvent("ww3:panicvote", { detail: { vote: val } }));
        }).catch(() => {});
      });
    });

    el("btn-reset-sim")?.addEventListener("click", resetSimulation);
    el("btn-hero-reset")?.addEventListener("click", resetSimulation);
    el("btn-main-sim-reset")?.addEventListener("click", resetSimulation);
    el("subbar-reset-sim")?.addEventListener("click", resetSimulation);

    el("btn-share-x")?.addEventListener("click", openShareOnX);
    el("btn-sim-share-x")?.addEventListener("click", openShareOnX);
    el("btn-hero-share-x")?.addEventListener("click", openShareOnX);

    el("btn-copy-sim-link")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-copy-sim-link"), buildShareUrl(true))
    );
    el("btn-hero-copy-link")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-hero-copy-link"), buildShareUrl(true))
    );
    el("btn-hero-copy")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-hero-copy"), buildShareUrl(false))
    );
    el("btn-copy-sim-text")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-copy-sim-text"), buildShareSummaryText())
    );
    el("btn-download-sim-img")?.addEventListener("click", downloadShareCardPng);
    el("btn-hero-png")?.addEventListener("click", downloadShareCardPng);

    el("channel-filters").querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("channel-filters").querySelectorAll(".filter-btn").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.channelFilter = btn.dataset.ch || "ALL";
        if (state.channelFilter === "CH-02") state.signalHideMarkets = false;
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("theater-filters").querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("theater-filters").querySelectorAll(".filter-btn").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.theaterFilter = btn.dataset.th || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-sort-btns")?.querySelectorAll("[data-sig-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalSort = btn.dataset.sigSort || "latest";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-platform-filters")?.querySelectorAll("[data-sig-pf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalPlatformFilter = btn.dataset.sigPf || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-verify-filters")?.querySelectorAll("[data-sig-vf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalVerifyFilter = btn.dataset.sigVf || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-hide-markets")?.addEventListener("change", (e) => {
      state.signalHideMarkets = Boolean(e.target.checked);
      if (state.signalHideMarkets && state.channelFilter === "CH-02") {
        state.channelFilter = "ALL";
        el("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
      }
      state.signalVisibleLimit = 25;
      renderSignals();
    });

    el("btn-signals-reset")?.addEventListener("click", () => {
      state.channelFilter = "ALL";
      state.theaterFilter = "ALL";
      state.signalVerifyFilter = "ALL";
      state.searchQuery = "";
      state.activeTopic = null;
      state.signalVisibleLimit = 25;
      if (el("signal-search")) el("signal-search").value = "";
      el("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
      el("theater-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.th === "ALL"));
      renderTrendingTopics();
      renderSignals();
    });

    el("btn-signals-load-more")?.addEventListener("click", () => {
      state.signalVisibleLimit += 25;
      renderSignals();
    });

    let searchDebounceTimer = null;
    el("signal-search").addEventListener("input", (e) => {
      const val = e.target.value || "";
      window.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = window.setTimeout(() => {
        state.searchQuery = val;
        state.signalVisibleLimit = 25;
        if (state.activeTopic) {
          state.activeTopic = null;
          renderTrendingTopics();
        }
        renderSignals();
      }, 180);
    });

    el("btn-topic-clear")?.addEventListener("click", () => {
      state.activeTopic = null;
      state.searchQuery = "";
      if (el("signal-search")) el("signal-search").value = "";
      renderTrendingTopics();
      renderSignals();
    });

    el("btn-topic-map")?.addEventListener("click", () => {
      const zoneId = state.activeTopic ? THEATER_CODE_TO_ZONE[state.activeTopic.theater] || "global" : "global";
      WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusZone?.(zoneId)).catch(() => {});
    });

    el("btn-overview-open-shelter")?.addEventListener("click", () => {
      switchTab("prep", true);
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("shelter")).catch(() => {});
    });

    el("btn-topic-prep")?.addEventListener("click", () => {
      const alerts = detectActiveThreatAlerts(state.data, state.supplies);
      state.prepFilterStage = alerts.length >0 ? "threat" : "active";
      renderSurvivalPrep();
      switchTab("prep");
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("kit")).catch(() => {});
    });

    el("btn-overview-threat-prep")?.addEventListener("click", () => {
      state.prepFilterStage = "threat";
      renderSurvivalPrep();
      switchTab("prep");
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("kit")).catch(() => {});
    });

    el("btn-alert-toggle")?.addEventListener("click", toggleBreakingAlerts);
    el("btn-sfx-toggle")?.addEventListener("click", toggleTacticalSfx);
    el("btn-toggle-j2-iw")?.addEventListener("click", () => {
      const grid = el("j2-iw-grid");
      if (!grid) return;
      grid.classList.toggle("is-hidden");
      playTacSound("click");
      renderJ2Watchlist();
    });

    el("market-cat-filters")?.querySelectorAll("[data-mkt-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("market-cat-filters").querySelectorAll("[data-mkt-cat]").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.marketCatFilter = btn.dataset.mktCat || "ALL";
        renderWarMarketsBoard();
      });
    });

    el("market-sort-btns")?.querySelectorAll("[data-mkt-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("market-sort-btns").querySelectorAll("[data-mkt-sort]").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.marketSort = btn.dataset.mktSort || "shock";
        renderWarMarketsBoard();
      });
    });

    el("market-view-btns")?.querySelectorAll("[data-mkt-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mktView === "table" ? "table" : "cards";
        state.marketViewMode = mode;
        localStorage.setItem("ww3-mkt-view", mode);
        renderWarMarketsBoard();
      });
    });

    el("war-markets-grid")?.addEventListener("click", (e) => {
      const card = e.target.closest("[data-card-sym]");
      if (card?.dataset.cardSym) {
        const sym = card.dataset.cardSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });
    el("war-markets-grid")?.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest("[data-card-sym]");
      if (card?.dataset.cardSym) {
        e.preventDefault();
        const sym = card.dataset.cardSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });
    el("market-tape")?.addEventListener("click", (e) => {
      const item = e.target.closest("[data-ticker-sym]");
      if (item?.dataset.tickerSym) {
        const sym = item.dataset.tickerSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });

    el("btn-auth-open")?.addEventListener("click", () => {
      if (window.WW3Auth) return;
      WW3Loader.ensureCommunityModule().then(() => window.WW3Auth?.openAuthModal?.()).catch(() => {});
    });
    el("btn-open-feedback")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      WW3Loader.ensureCommunityModule().then(() => window.WW3Community?.openFeedbackModal?.()).catch(() => {});
    });
    el("btn-hero-discuss")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      WW3Loader.ensureCommunityModule().then(() =>
        window.WW3Community?.openQuickDiscuss?.({ attachSim: true, defaultMode: "scenario" })
      ).catch(() => {});
    });

    el("custom-scenario-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = el("custom-scenario-title");
      const deltaInput = el("custom-scenario-delta");
      const impactInput = el("custom-scenario-impact");
      const spInput = el("custom-scenario-superpower");
      const title = titleInput.value.trim().slice(0, 60);
      const delta = clamp(Number.parseFloat(deltaInput.value), -25, 25);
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
      renderAll();
      syncUrlState();
    });

    const dialog = el("methodology-dialog");
    el("btn-methodology").addEventListener("click", () =>dialog.showModal());
    el("btn-manifesto")?.addEventListener("click", () => openManifestoModal());
    el("btn-open-rubric-method")?.addEventListener("click", () =>dialog.showModal());
    el("btn-toggle-pillars")?.addEventListener("click", () => {
      state.pillarDetailsExpanded = !state.pillarDetailsExpanded;
      renderPillarBreakdown();
    });
    el("btn-toggle-prob-term")?.addEventListener("click", () => {
      state.probTermExpanded = !state.probTermExpanded;
      renderHero();
    });
    el("btn-close-modal").addEventListener("click", () =>dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });

    el("btn-refresh-now")?.addEventListener("click", () => {
      playTacSound("ping");
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true), pollLiveSensors(true)]);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - state.lastSyncAt >45000) {
        pollLiveMarketsAndData(false);
      }
    });
  }

  function _ensureTacticalChromeInit() {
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
  function playTacSound(type = "click") { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.playTacSound(type); }
  function updateSfxToggleUi() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.updateSfxToggleUi(); }
  function toggleTacticalSfx() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.toggleTacticalSfx(); }
  function updateAlertToggleUi() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.updateAlertToggleUi(); }
  function syncOverviewLayoutChrome() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.syncOverviewLayoutChrome(); }
  function initOverviewLayoutControls() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.initOverviewLayoutControls(); }
  function openKbdShortcutsModal() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.openKbdShortcutsModal(); }
  function initTacticalShortcuts() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.initTacticalShortcuts(); }
  function initUnifiedModalBehavior() { _ensureTacticalChromeInit(); return window.WW3TacticalChrome?.initUnifiedModalBehavior(); }

  function _ensureLiveTelemetryInit() {
    window.WW3LiveTelemetry?.init({
      state, dirtyTabs: _dirtyTabs, el, escapeHtml, formatSigned, formatMarketPrice, buildMiniSparklineSvg,
      getStageForScore, detectActiveThreatAlerts, playTacSound, updateAlertToggleUi,
      recalculateLiveScore, applyLang, switchTab, flushTabRender, renderAll,
      renderHero, renderMarkers, renderPillarBreakdown, renderMarketTape, renderSignals,
      renderTrendingTopics, renderTheatersAndChannels, renderWarMarketsBoard,
      renderSurvivalPrep, renderEmbassyMonitor,
    });
  }
  function fireBreakingAlert(opts) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.fireBreakingAlert(opts); }
  function toggleBreakingAlerts() { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.toggleBreakingAlerts(); }
  function updateDocumentTitle(...args) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.updateDocumentTitle(...args); }
  function updateLiveStatusUi() { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.updateLiveStatusUi(); }
  function patchSingleQuoteInDom(...args) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.patchSingleQuoteInDom(...args); }
  function isWeekendMarketClosed(d) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.isWeekendMarketClosed(d) || false; }
  function apply24x7Tick(sym, p, pct) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.apply24x7Tick(sym, p, pct); }
  function connect24x7BinanceStream() { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.connect24x7BinanceStream(); }
  function connectFlashEventStream() { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.connectFlashEventStream(); }
  function buildSignalPrepBtnHtml(sig, isKo) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.buildSignalPrepBtnHtml(sig, isKo) || ''; }
  function fetchWithTimeout(url, opts, ms) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.fetchWithTimeout(url, opts, ms); }
  function pollLiveMarketsAndData(force = false) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.pollLiveMarketsAndData(force); }
  function pollLiveIntel(force = false) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.pollLiveIntel(force); }
  function pollLiveSensors(force = false) { _ensureLiveTelemetryInit(); return window.WW3LiveTelemetry?.pollLiveSensors(force); }


  window.WW3_I18N = {
    getLang: () => state.lang,
    setLang: (l) => applyLang(l),
    supported: SUPPORTED_LANGS,
    registerPack: registerLocalePack,
  };

  async function init() {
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
        WW3Loader.ensureCommunityModule().catch(() => {});
      } else if (localStorage.getItem("sb-bzavagqandxrwltaatme-auth-token")) {
        const loadAuthIdle = () => WW3Loader.ensureCommunityModule({ silent: true }).catch(() => {});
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
          if (Date.now() - lastVisiblePollAt >45000) {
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
      el("reality-headline").textContent = `Failed to load telemetry (${err.message})`;
    }
  }

  function getBriefingFeedData() {
    const rawSignals = Array.isArray(state.data?.signals) ? state.data.signals : [];
    const sevRank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    const verRank = { CONFIRMED: 3, CORROBORATED: 2, VERIFIED: 2, SINGLE: 1 };
    const signals = rawSignals
      .filter((s) => s && s.title && s.channel !== "CH-02")
      .sort((a, b) => {
        const sDiff = (sevRank[String(b.impact || "").toUpperCase()] || 0) - (sevRank[String(a.impact || "").toUpperCase()] || 0);
        if (sDiff !== 0) return sDiff;
        const vDiff = (verRank[String(b.verification || "").toUpperCase()] || 0) - (verRank[String(a.verification || "").toUpperCase()] || 0);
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
    const rawReports = hasSnapshotReports ? state.data.think_tank_reports : (window.WW3DomainPresets?.FALLBACK_THINK_TANK_REPORTS || []);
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

  function getComposerAttachables() {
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
    const rawReports = hasSnapshotReports ? state.data.think_tank_reports : (window.WW3DomainPresets?.FALLBACK_THINK_TANK_REPORTS || []);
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

  function renderCommHud() {
    const hud = el("comm-hud-bar");
    if (!hud || !state.data) return;
    const isKo = state.lang === "ko";
    const snap = window.WW3App?.getSimulationSnapshot?.();
    const activeScore = Number(snap?.activeScore ?? state.data?.score ?? state.data?.current_score ?? 0);
    const delta24h = Number(state.data?.delta_24h ?? 0);
    const defcon = typeof getDefconLevel === "function" ? getDefconLevel(activeScore) : 4;
    const probText = (el("pulse-prob-val")?.textContent || "").trim();
    const deltaStr = `${delta24h >= 0 ? "+" : ""}${delta24h.toFixed(1)}p`;
    const deltaCls = delta24h > 0.2 ? "is-up" : delta24h < -0.2 ? "is-down" : "is-flat";
    const activeFilter = el("warroom-th-filter")?.value || "ALL";

    const theaters = [...(state.data?.theaters || [])]
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
      .slice(0, 5);

    const shortThNames = {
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

    hud.querySelectorAll("[data-hud-theater]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.hudTheater || "ALL";
        const cur = el("warroom-th-filter")?.value || "ALL";
        const next = cur === code ? "ALL" : code;
        window.dispatchEvent(new CustomEvent("ww3:commfiltertheater", { detail: { theater: next } }));
        renderCommHud();
      });
    });
    hud.querySelector("[data-hud-jump]")?.addEventListener("click", () => switchTab("overview"));
  }

  function openPrepGear({ itemId = null, packId = null } = {}) {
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
    getLang: () =>state.lang,
    getTheme: () =>document.documentElement.getAttribute("data-theme") || "dark",
    getData: () =>state.data,
    getFlashTelemetry: () =>state.flashTelemetry,
    formatMarketPrice,
    switchTab: (tab) =>switchTab(tab, true),
    openPrepGear,
    openMarketDossier: (sym) => WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {}),
    focusWeaponOnMap: (wid, title = "") => {
      switchTab("map", true);
      return WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusWeaponRange?.(wid, title)).catch(() => {});
    },
    ensureCommunity: () => WW3Loader.ensureCommunityModule(),
    showToast: showAppToast,
    openSignalsTheater: (theaterCode) => {
      state.theaterFilter = theaterCode ? normalizeReportTheater(theaterCode) : "ALL";
      state.channelFilter = "ALL";
      state.signalVisibleLimit = 40;
      switchTab("signals", true);
      renderSignals();
    },
    openReportsTheater: (theaterCode) => {
      const mapped = theaterCode === "EA-STRAIT" ? "EA-TAIWAN" : (theaterCode === "CYBER-GRID" ? "CYBER-SEA" : (theaterCode || "all"));
      state.reportsFilterTheater = mapped;
      state.reportsFilterOrg = "all";
      state.reportsFilterTopic = "all";
      state.reportsFilterRecent7d = false;
      state.reportsSavedOnly = false;
      switchTab("reports", true);
      renderReports();
    },
    askAiAnalyst: (promptText) => {
      const q = String(promptText || "").trim();
      if (!q) return;
      switchTab("overview", true);
      const input = el("ai-ask-input");
      if (input) input.value = q;
      const sec = document.querySelector(".ai-analyst-section");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
      submitAiQuestion(q);
    },
    triggerBreakingAlert: fireBreakingAlert,
    getThreatAlerts: () =>detectActiveThreatAlerts(state.data, state.supplies),
    getSimulationSnapshot: () => {
      if (!state.data) return { hasSim: false, baseScore: 40, activeScore: 40, scenarioIds: [], scenarioLabels: [] };
      const proj = computeSimulationProjection();
      const baseScore = proj.baseScore;
      const hasSim = proj.hasSim;
      const activeScore = hasSim ? proj.projScore : baseScore;
      const scenarioIds = Array.from(state.selectedScenarios);
      const scenarioLabels = (state.data.what_if_scenarios || [])
        .filter((sc) =>state.selectedScenarios.has(sc.id))
        .map((sc) =>sc.short_label || sc.title);
      return { hasSim, baseScore, activeScore, scenarioIds, scenarioLabels };
    },
    loadScenarioIds: (idsCsv) => {
      if (!state.data) return;
      state.selectedScenarios.clear();
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) =>sc.id));
      for (const id of String(idsCsv).split(",").map((s) =>s.trim()).filter(Boolean)) {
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

  function getDefconLevel(score) {
    const s = Number(score) || 0;
    if (s >= 85) return 1;
    if (s >= 65) return 2;
    if (s >= 45) return 3;
    if (s >= 25) return 4;
    return 5;
  }

  let clockMode = (() => {
    try { return localStorage.getItem("ww3_clock_mode") === "local" ? "local" : "zulu"; }
    catch (_) { return "zulu"; }
  })();

  function updateZuluClock() {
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

  function _ensureAiAnalystInit() {
    window.WW3AiAnalyst?.init({
      state,
      el,
      escapeHtml,
      syncOverviewLayoutChrome,
      initOverviewLayoutControls,
    });
  }
  function renderAiStaticChrome() { _ensureAiAnalystInit(); return window.WW3AiAnalyst?.renderAiStaticChrome(); }
  function loadAiBriefing(force = false) { _ensureAiAnalystInit(); return window.WW3AiAnalyst?.loadAiBriefing(force); }
  function submitAiQuestion(questionText) { _ensureAiAnalystInit(); return window.WW3AiAnalyst?.submitAiQuestion(questionText); }
  function renderEmbassyMonitor() { _ensureAiAnalystInit(); return window.WW3AiAnalyst?.renderEmbassyMonitor(); }
  function initAiAnalyst() { _ensureAiAnalystInit(); return window.WW3AiAnalyst?.initAiAnalyst(); }

  function _ensureCivilianBriefInit() {
    window.WW3CivilianBrief?.init({ state, el, escapeHtml, switchTab });
  }
  function renderCivilianClarityBrief() { _ensureCivilianBriefInit(); return window.WW3CivilianBrief?.renderCivilianClarityBrief(); }
  function renderReadinessQuickCheck() { _ensureCivilianBriefInit(); return window.WW3CivilianBrief?.renderReadinessQuickCheck(); }
  function renderReturnToTodayBanner() { _ensureCivilianBriefInit(); return window.WW3CivilianBrief?.renderReturnToTodayBanner(); }
  function openManifestoModal() { _ensureCivilianBriefInit(); return window.WW3CivilianBrief?.openManifestoModal(); }


  function _ensureReadinessPlannerInit() {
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
  function getPrepHazardById(id) { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.getPrepHazardById(id) || null; }
  function loadZeroCostDoneSet() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.loadZeroCostDoneSet() || new Set(); }
  function renderPrepZeroCostSection() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderPrepZeroCostSection(); }
  function renderPrepHazardBar() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderPrepHazardBar(); }
  function loadPlannerState() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.loadPlannerState(); }
  function savePlannerState(pl) { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.savePlannerState(pl); }
  function syncHouseholdProfile(patch) { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.syncHouseholdProfile(patch); }
  function renderUnifiedHouseholdBar() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderUnifiedHouseholdBar(); }
  function loadSavedSheltersForCard() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.loadSavedSheltersForCard() || []; }
  function loadEmergencyCardData() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.loadEmergencyCardData(); }
  function printOfflineEmergencyCard(card, planner, isKo) { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.printOfflineEmergencyCard(card, planner, isKo); }
  function renderPrepPlannerSection() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderPrepPlannerSection(); }
  function renderOfflineProtocolsSection() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderOfflineProtocolsSection(); }
  function renderOfflineReadyBanner() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderOfflineReadyBanner(); }
  function renderPwaInstallBanner() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.renderPwaInstallBanner(); }
  function initOfflineReadinessStatus() { _ensureReadinessPlannerInit(); return window.WW3ReadinessPlanner?.initOfflineReadinessStatus(); }

  /* Phase 2-1 & 3-1 Bridge -> tactical-ops.js (window.WW3TacticalOps) */
  function openCrisisMode(hazardId) {
    window.WW3TacticalOps?.openCrisisMode?.(hazardId);
  }
  function closeCrisisMode() {
    window.WW3TacticalOps?.closeCrisisMode?.();
  }
  function renderWatchlistCheckinSection() {
    window.WW3TacticalOps?.renderWatchlistCheckinSection?.();
  }
  if (window.WW3TacticalOps?.init) {
    window.WW3TacticalOps.init({
      escapeHtml,
      formatDualClockShort,
      getLang: () => state.lang,
      getStateData: () => state.data,
      getOfflineProtocols: () => window.WW3ReadinessCatalog.OFFLINE_FIRST10_PROTOCOLS,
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
