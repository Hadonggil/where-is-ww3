(() => {
  const DOSSIERS_URL = "./data/market_dossiers.json";
  const DYNAMIC_CRISES_URL = "./data/dynamic_crises.json";

  const THEATER_TO_ZONE = {
    "ME-HORMUZ": "middle_east",
    "EU-EAST": "eastern_europe",
    "EA-STRAIT": "east_asia",
    "KR-DMZ": "korean_peninsula",
    "CYBER-GRID": "cyber_infra",
    GLOBAL: "global",
  };

  const THEATER_LABELS = {
    en: {
      "ME-HORMUZ": "Middle East · Hormuz",
      "EU-EAST": "Europe · NATO",
      "EA-STRAIT": "Indo-Pacific · Taiwan",
      "KR-DMZ": "Korean Peninsula",
      "CYBER-GRID": "Cyber · Grid",
      GLOBAL: "Global Macro",
    },
    ko: {
      "ME-HORMUZ": "중동 · 호르무즈",
      "EU-EAST": "동유럽 · 나토",
      "EA-STRAIT": "인도태평양 · 대만",
      "KR-DMZ": "한반도 · DMZ",
      "CYBER-GRID": "사이버 · 인프라",
      GLOBAL: "글로벌 전체",
    },
  };

  const TV_SYMBOL_MAP = {
    "BZ=F": "TVC:UKOIL",
    "CL=F": "TVC:USOIL",
    "NG=F": "NYMEX:NG1!",
    "ZW=F": "CBOT:ZW1!",
    "ZC=F": "CBOT:ZC1!",
    DBA: "AMEX:DBA",
    "GC=F": "TVC:GOLD",
    "PAXG-USD": "BINANCE:PAXGUSDT",
    "DX-Y.NYB": "TVC:DXY",
    "EURUSD=X": "FX:EURUSD",
    "JPY=X": "FX:USDJPY",
    "CNY=X": "FX_IDC:USDCNY",
    "GBPUSD=X": "FX:GBPUSD",
    "CHF=X": "FX:USDCHF",
    "KRW=X": "FX_IDC:USDKRW",
    "TWD=X": "FX_IDC:USDTWD",
    ITA: "BATS:ITA",
    "BTC-USD": "BINANCE:BTCUSDT",
    "^VIX": "TVC:VIX",
    "^SOX": "TVC:SOX",
    TSM: "NYSE:TSM",
    "005930.KS": "KRX:005930",
    "000660.KS": "KRX:000660",
    ASML: "NASDAQ:ASML",
    "8035.T": "TSE:8035",
    NVDA: "NASDAQ:NVDA",
    LMT: "NYSE:LMT",
    RTX: "NYSE:RTX",
    NOC: "NYSE:NOC",
    GD: "NYSE:GD",
    PLTR: "NASDAQ:PLTR",
    AVAV: "NASDAQ:AVAV",
    "012450.KS": "KRX:012450",
    "079550.KS": "KRX:079550",
    "047810.KS": "KRX:047810",
    "064350.KS": "KRX:064350",
    "RHM.DE": "XETR:RHM",
    "BA.L": "LSE:BA.",
    "HO.PA": "EURONEXT:HO",
    "LDO.MI": "MIL:LDO",
    "SAAB-B.ST": "OMXSTO:SAAB_B",
    ESLT: "NASDAQ:ESLT",
    "7011.T": "TSE:7011",
  };

  const FOUR_DECIMAL_FX = new Set(["EURUSD=X", "GBPUSD=X", "CHF=X", "CNY=X"]);

  const HISTORY_SNAPSHOT_URL = "./data/market_history_cache.json";

  const state = {
    dossiers: null,
    dossiersPromise: null,
    dynamicCrises: [],
    dynamicCrisesPromise: null,
    staticHistorySnapshot: null,
    staticHistoryPromise: null,
    historyCache: new Map(), // key: `${symbol}|${range}` -> { data, cachedAt }
    activeSymbol: null,
    activeRange: "5y",
    activeEventId: null,
    activeEventTheater: "ALL",
    chartType: "candle", // "line" | "candle" | "bar"
    showVolBars: true,
    pinMode: "dots", // "dots" | "selected" | "off"
    eventsExpanded: true,
    loadingHistory: false,
    historyError: null,
    isFallbackSparkline: false,
    chartMeta: null,
    tvMainChart: null,
    tvMainSeries: null,
    tvVolSeries: null,
    tvLastBar: null,
    tvPrevClose: null,
    tvIsIntraday: false,
    tvCompareChart: null,
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getLang() {
    return window.WW3App?.getLang?.() === "ko" ? "ko" : "en";
  }

  function getQuote(symbol) {
    const tape = window.WW3App?.getData?.()?.market_tape || [];
    return tape.find((q) => q.symbol === symbol) || null;
  }

  function getAllSymbols() {
    const tape = window.WW3App?.getData?.()?.market_tape || [];
    if (tape.length > 0) return tape.map((q) => q.symbol);
    return Object.keys(state.dossiers?.assets || {});
  }

  function formatPriceForSymbol(price, symbol, quote) {
    const num = Number(price);
    if (!Number.isFinite(num)) return "--";
    if (quote && window.WW3App?.formatMarketPrice) {
      return window.WW3App.formatMarketPrice({ ...quote, price: num });
    }
    if (symbol === "ZW=F" || symbol === "ZC=F") return `${num.toFixed(2)}¢`;
    if (symbol === "KRW=X" || symbol.endsWith(".KS")) {
      return `₩${Math.round(num).toLocaleString("en-US")}`;
    }
    if (symbol.endsWith(".T")) return `¥${Math.round(num).toLocaleString("en-US")}`;
    if (symbol.endsWith(".DE") || symbol.endsWith(".PA") || symbol.endsWith(".MI")) {
      return `€${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (symbol.endsWith(".L")) return `${Math.round(num).toLocaleString("en-US")}p`;
    if (symbol.endsWith(".ST")) return `${num.toFixed(1)} kr`;
    if (symbol === "JPY=X") return `¥${num.toFixed(2)}`;
    if (symbol === "CNY=X") return `¥${num.toFixed(4)}`;
    if (symbol === "TWD=X") return `NT$${num.toFixed(2)}`;
    if (symbol === "EURUSD=X" || symbol === "GBPUSD=X") return `$${num.toFixed(4)}`;
    if (symbol === "CHF=X") return `CHF ${num.toFixed(4)}`;
    if (symbol === "^SOX") {
      return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    if (symbol === "^VIX" || symbol === "DX-Y.NYB") return num.toFixed(2);
    if (symbol === "BTC-USD") return `$${Math.round(num).toLocaleString("en-US")}`;
    return `$${num.toFixed(2)}`;
  }

  function formatSignedPct(val) {
    if (!Number.isFinite(val)) return "--";
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(2)}%`;
  }

  function getChartThemeColors() {
    const isDark = (window.WW3App?.getTheme?.() || "dark") === "dark";
    const cs = getComputedStyle(document.documentElement);
    const read = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
    return {
      isDark,
      bgColor: read("--surface", isDark ? "#111614" : "#f7f5ee"),
      textColor: read("--text-muted", isDark ? "#a3ada7" : "#424b45"),
      gridColor: read("--chart-grid", isDark ? "#1e2623" : "#d7d2c2"),
      borderColor: read("--line", isDark ? "#27302c" : "#c7c1af"),
    };
  }

  function formatHistorySourceLabel(rawSource, isKo) {
    const key = String(rawSource || "").toLowerCase();
    if (!key) return "";
    if (key.includes("binance")) return isKo ? "Binance 24/7 실시간" : "Binance 24/7 Live";
    if (key.includes("yahoo")) return isKo ? "Yahoo 시세 실시간" : "Yahoo Live";
    if (key.includes("stooq")) return isKo ? "Stooq 일봉" : "Stooq Daily";
    if (key.includes("static") || key.includes("cache") || key.includes("snapshot")) {
      return isKo ? "스냅샷 캐시" : "Snapshot Cache";
    }
    if (key.includes("fallback")) return isKo ? "14일 폴백" : "14D Fallback";
    return rawSource;
  }

  async function ensureDossiersLoaded() {
    if (state.dossiers) return state.dossiers;
    if (!state.dossiersPromise) {
      state.dossiersPromise = fetch(DOSSIERS_URL)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((json) => {
          state.dossiers = json;
          return json;
        })
        .catch(() => null);
    }
    return state.dossiersPromise;
  }

  async function ensureDynamicCrisesLoaded() {
    if (state.dynamicCrisesPromise) return state.dynamicCrisesPromise;
    state.dynamicCrisesPromise = fetch(DYNAMIC_CRISES_URL, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        state.dynamicCrises = Array.isArray(json?.events) ? json.events : [];
        return state.dynamicCrises;
      })
      .catch(() => []);
    return state.dynamicCrisesPromise;
  }

  function buildFallbackPointsFromQuote(quote) {
    const spark = Array.isArray(quote?.sparkline) ? quote.sparkline : [];
    if (spark.length < 2) return [];
    const nowSec = Math.floor(Date.now() / 1000);
    const daySec = 86400;
    return spark
      .map((val, idx) => {
        const num = Number(val);
        if (!Number.isFinite(num)) return null;
        const ts = nowSec - (spark.length - 1 - idx) * daySec;
        const d = new Date(ts * 1000);
        const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
          d.getUTCDate()
        ).padStart(2, "0")}`;
        return { ts, date, close: num };
      })
      .filter(Boolean);
  }

  async function ensureStaticHistoryLoaded() {
    if (state.staticHistorySnapshot) return state.staticHistorySnapshot;
    if (!state.staticHistoryPromise) {
      state.staticHistoryPromise = fetch(HISTORY_SNAPSHOT_URL)
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          state.staticHistorySnapshot = json || {};
          return state.staticHistorySnapshot;
        })
        .catch(() => ({}));
    }
    return state.staticHistoryPromise;
  }

  function isIntradayRange(range) {
    return range === "1d" || range === "7d";
  }

  function isPointsIntraday(interval, points) {
    if (interval === "15m" || interval === "1h" || interval === "5m" || interval === "30m") {
      return true;
    }
    if (interval === "1d" || interval === "1wk" || interval === "1mo") {
      return false;
    }
    if (Array.isArray(points) && points.length >= 2) {
      const diffs = [];
      const limit = Math.min(points.length - 1, 10);
      for (let i = 1; i <= limit; i += 1) {
        const d = Number(points[i].ts) - Number(points[i - 1].ts);
        if (Number.isFinite(d) && d > 0) diffs.push(d);
      }
      if (diffs.length) {
        diffs.sort((a, b) => a - b);
        return diffs[Math.floor(diffs.length / 2)] < 12 * 3600;
      }
    }
    return isIntradayRange(state.activeRange);
  }

  function getHistoryCacheTtlMs(range) {
    return isIntradayRange(range) ? 15000 : 60000;
  }

  function getCachedHistoryEntry(symbol, range, allowStale = false) {
    const entry = state.historyCache.get(`${symbol}|${range}`);
    if (!entry) return null;
    if (allowStale) return entry.data;
    if (Date.now() - entry.cachedAt < getHistoryCacheTtlMs(range)) {
      return entry.data;
    }
    return null;
  }

  async function fetchMarketHistory(symbol, range) {
    const key = `${symbol}|${range}`;
    const fresh = getCachedHistoryEntry(symbol, range, false);
    if (fresh) {
      return fresh;
    }
    const url = `./api/market-history?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(range)}`;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const res = await fetch(url, ctrl ? { cache: "no-store", signal: ctrl.signal } : { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      if (!json?.ok || !Array.isArray(json.points) || json.points.length < 2) {
        throw new Error(json?.error || "No chart points");
      }
      if (timer != null) window.clearTimeout(timer);
      state.historyCache.set(key, { data: json, cachedAt: Date.now() });
      return json;
    } catch (apiErr) {
      if (timer != null) window.clearTimeout(timer);
      const snap = await ensureStaticHistoryLoaded();
      const cachedEntry = snap?.[key];
      if (cachedEntry?.ok && Array.isArray(cachedEntry.points) && cachedEntry.points.length >= 2) {
        const cloned = { ...cachedEntry, source: `${cachedEntry.source || "Cached OHLCV"} (Snapshot)` };
        state.historyCache.set(key, { data: cloned, cachedAt: Date.now() });
        return cloned;
      }
      throw apiErr;
    }
  }

  function getRangeTailBufferDays(range, interval) {
    if (interval === "1wk" || range === "5y") return 6;
    if (interval === "15m" || interval === "1h" || (isIntradayRange(range) && !interval)) return 1;
    return 3;
  }

  function addDaysToDateStr(dateStr, days) {
    const baseMs = Date.parse(`${String(dateStr || "").slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(baseMs)) return String(dateStr || "").slice(0, 10);
    const d = new Date(baseMs + days * 86400 * 1000);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate()
    ).padStart(2, "0")}`;
  }

  function isEventWithinPointsRange(evOrDate, points, interval = null) {
    if (!Array.isArray(points) || points.length < 2) return false;
    const rawDate = typeof evOrDate === "string" ? evOrDate : evOrDate?.date;
    const dateStr = String(rawDate || "").slice(0, 10);
    if (!dateStr) return false;
    const firstDate = String(points[0].date || "").slice(0, 10);
    const lastDate = String(points[points.length - 1].date || "").slice(0, 10);
    if (!firstDate || !lastDate) return false;
    const maxDate = addDaysToDateStr(lastDate, getRangeTailBufferDays(state.activeRange, interval));
    return dateStr >= firstDate && dateStr <= maxDate;
  }

  function findClosestPointIndex(points, targetDateOrEvent, isIntraday = false) {
    if (!points.length) return -1;
    const isObj = targetDateOrEvent && typeof targetDateOrEvent === "object";
    const dateStr = String(isObj ? targetDateOrEvent.date : targetDateOrEvent || "").slice(0, 10);
    let targetMs = NaN;
    if (isObj && isIntraday) {
      // Only trust sub-day timestamps when their UTC date matches the event's actual occurrence date
      const candidates = [targetDateOrEvent.published_at, targetDateOrEvent.detected_at];
      for (const tsIso of candidates) {
        if (!tsIso || String(tsIso).slice(0, 10) !== dateStr) continue;
        const parsed = Date.parse(tsIso);
        if (Number.isFinite(parsed)) {
          targetMs = parsed;
          break;
        }
      }
      if (!Number.isFinite(targetMs) && dateStr) {
        targetMs = Date.parse(`${dateStr}T12:00:00Z`);
      }
    }
    if (!Number.isFinite(targetMs) && dateStr) {
      targetMs = Date.parse(`${dateStr}T00:00:00Z`);
    }
    if (!Number.isFinite(targetMs)) return -1;
    let bestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < points.length; i += 1) {
      const pMs = points[i].ts * 1000;
      const diff = Math.abs(pMs - targetMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function computeEventImpact(points, eventDateOrObj, interval = null) {
    if (!points || points.length < 3) return null;
    if (!isEventWithinPointsRange(eventDateOrObj, points, interval)) return null;

    const idx0 = findClosestPointIndex(points, eventDateOrObj, isPointsIntraday(interval, points));
    if (idx0 < 0) return null;
    const basePoint = points[idx0];
    const baseMs = basePoint.ts * 1000;

    // Find point closest to +14 days and +30 days
    const findAfterDays = (days) => {
      const targetMs = baseMs + days * 86400 * 1000;
      if (targetMs > points[points.length - 1].ts * 1000 + 5 * 86400 * 1000) return null;
      let best = null;
      let bestDiff = Infinity;
      for (let i = idx0 + 1; i < points.length; i += 1) {
        const diff = Math.abs(points[i].ts * 1000 - targetMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = points[i];
        }
      }
      if (!best || best.ts <= basePoint.ts) return null;
      const pct = ((best.close - basePoint.close) / basePoint.close) * 100;
      return { point: best, pct };
    };

    return {
      idx0,
      base: basePoint,
      d14: findAfterDays(14),
      d30: findAfterDays(30),
    };
  }

  const EVENT_FILTER_TABS = [
    { id: "ALL", en: "All", ko: "전체" },
    { id: "LIVE", en: "🔴 Live", ko: "🔴 실시간" },
    { id: "ME-HORMUZ", en: "Middle East", ko: "중동" },
    { id: "EU-EAST", en: "Europe", ko: "동유럽" },
    { id: "EA-STRAIT", en: "Indo-Pacific", ko: "인도태평양" },
    { id: "KR-DMZ", en: "Korea", ko: "한반도" },
    { id: "GLOBAL", en: "Global Macro", ko: "글로벌 거시" },
  ];

  function normalizeDynamicCrisisEvent(ev) {
    const rawStatus = String(ev?.status || (ev?.is_live === false ? "resolved" : "active")).toLowerCase();
    const status = rawStatus === "cooling" || rawStatus === "resolved" ? rawStatus : "active";
    return {
      ...ev,
      status,
      isDynamic: true,
      isLive: status === "active",
      isCooling: status === "cooling",
      isResolved: status === "resolved",
    };
  }

  function getMergedGlobalEvents() {
    const curated = (state.dossiers?.global_events || []).map((ev) => ({
      ...ev,
      status: "historical",
      isDynamic: false,
      isLive: false,
      isCooling: false,
      isResolved: false,
    }));
    const archived = (state.dynamicCrises || []).map(normalizeDynamicCrisisEvent);
    const runtimeLive = (window.WW3App?.getData?.()?.live_crises || []).map(normalizeDynamicCrisisEvent);

    const merged = [...curated];
    const seenIds = new Set(merged.map((e) => e.id));
    const seenUrls = new Set(merged.map((e) => e.source_url).filter((u) => u && u !== "#"));

    for (const cand of [...archived, ...runtimeLive]) {
      if (!cand?.date) continue;
      if (seenIds.has(cand.id)) continue;
      if (cand.source_url && cand.source_url !== "#" && seenUrls.has(cand.source_url)) continue;
      const candMs = Date.parse(`${cand.date}T00:00:00Z`);
      const isNearDup = merged.some((ex) => {
        if (!ex.isDynamic || ex.theater !== cand.theater) return false;
        const exMs = Date.parse(`${ex.date}T00:00:00Z`);
        return Number.isFinite(candMs) && Number.isFinite(exMs) && Math.abs(candMs - exMs) <= 7 * 86400 * 1000;
      });
      if (isNearDup) continue;
      seenIds.add(cand.id);
      if (cand.source_url && cand.source_url !== "#") seenUrls.add(cand.source_url);
      merged.push(cand);
    }
    merged.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return merged;
  }

  function getRelevantEventsForAsset(symbol, theaterFilter = "ALL") {
    const allEvents = getMergedGlobalEvents();
    const asset = state.dossiers?.assets?.[symbol];
    const annotatedIds = new Set(Object.keys(asset?.events || {}));
    return allEvents
      .filter((ev) => {
        if (theaterFilter === "ALL") return true;
        if (theaterFilter === "LIVE") return Boolean(ev.isLive);
        return ev.theater === theaterFilter;
      })
      .map((ev) => ({
        ...ev,
        isDirectMatch: annotatedIds.has(ev.id),
      }));
  }

  function getVisibleEventsForPoints(symbol, points, theaterFilter = "ALL", interval = null) {
    if (!points || points.length < 2) return [];
    return getRelevantEventsForAsset(symbol, theaterFilter).filter((ev) =>
      isEventWithinPointsRange(ev, points, interval)
    );
  }

  function renderChartSvg(points, visibleEvents, symbol, quote) {
    const container = el("dossier-chart-canvas");
    if (!container) return;

    const isKo = getLang() === "ko";
    if (!points || points.length < 2) {
      container.innerHTML = `<div class="dossier-chart-empty">${
        isKo ? "표시할 차트 데이터가 없습니다." : "No chart data available."
      }</div>`;
      return;
    }

    const styles = getComputedStyle(document.documentElement);
    const gridColor = styles.getPropertyValue("--chart-grid").trim() || "#1e2631";
    const textDim = styles.getPropertyValue("--text-dim").trim() || "#64748b";
    const textMain = styles.getPropertyValue("--text").trim() || "#f1f5f9";
    const accent = styles.getPropertyValue("--accent").trim() || "#ef4444";
    const amber = styles.getPropertyValue("--amber").trim() || "#f59e0b";
    const green = styles.getPropertyValue("--green").trim() || "#22c55e";

    const firstVal = points[0].close;
    const lastVal = points[points.length - 1].close;
    const lineColor = lastVal >= firstVal ? accent : green;

    const W = 760;
    const H = 260;
    const padL = 62;
    const padR = 18;
    const padT = 26;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const closes = points.map((p) => p.close);
    let minVal = Math.min(...closes);
    let maxVal = Math.max(...closes);
    const rawSpan = maxVal - minVal;
    const padVal = rawSpan > 0 ? rawSpan * 0.1 : Math.max(1, Math.abs(minVal) * 0.05);
    minVal -= padVal;
    maxVal += padVal;
    const span = Math.max(0.0001, maxVal - minVal);

    const minTs = points[0].ts;
    const maxTs = points[points.length - 1].ts;
    const tsSpan = Math.max(1, maxTs - minTs);

    const xForTs = (ts) => padL + ((ts - minTs) / tsSpan) * plotW;
    const yForVal = (val) => padT + plotH - ((val - minVal) / span) * plotH;

    const coords = points.map((p) => ({
      ...p,
      x: xForTs(p.ts),
      y: yForVal(p.close),
    }));

    const linePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    const areaPts = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${linePts} ${coords[
      coords.length - 1
    ].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;

    // Horizontal Y gridlines (4 levels)
    let yGridHtml = "";
    for (let i = 0; i <= 3; i += 1) {
      const ratio = i / 3;
      const val = minVal + (1 - ratio) * span;
      const y = padT + ratio * plotH;
      const label = formatPriceForSymbol(val, symbol, quote);
      yGridHtml += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridColor}" stroke-dasharray="3 3" stroke-width="1" />
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="${textDim}" font-family="IBM Plex Mono, monospace" font-size="10.5">${escapeHtml(
          label
        )}</text>
      `;
    }

    // X-axis date ticks (5 ticks)
    let xTicksHtml = "";
    const tickCount = 5;
    for (let i = 0; i < tickCount; i += 1) {
      const idx = Math.round((i / (tickCount - 1)) * (coords.length - 1));
      const c = coords[idx];
      const lbl = state.activeRange === "5y" ? c.date.slice(0, 7) : c.date.slice(2, 10);
      const anchor = i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle";
      xTicksHtml += `
        <text x="${c.x.toFixed(1)}" y="${H - 10}" text-anchor="${anchor}" fill="${textDim}" font-family="IBM Plex Mono, monospace" font-size="10">${escapeHtml(
          lbl
        )}</text>
      `;
    }

    // Crisis event vertical pins (text only on selected event to prevent clutter)
    let eventsSvgHtml = "";
    if (state.pinMode !== "off") {
      for (const ev of visibleEvents) {
        const isSelected = ev.id === state.activeEventId;
        if (state.pinMode === "selected" && !isSelected) continue;
        const idx = findClosestPointIndex(points, ev, false);
        if (idx < 0) continue;
        const c = coords[idx];
        const pinColor = ev.isLive
          ? "#f43f5e"
          : ev.isResolved
            ? green
            : ev.isCooling
              ? amber
              : ev.severity === "critical"
                ? accent
                : amber;
        const shortLbl = isKo ? ev.short_ko : ev.short_en;
        const textAnchor = c.x > W - 90 ? "end" : c.x < padL + 50 ? "start" : "middle";
        eventsSvgHtml += `
          <g class="dossier-event-pin ${isSelected ? "is-selected" : ""}" data-ev-pin="${escapeHtml(ev.id)}">
            <line x1="${c.x.toFixed(1)}" y1="${padT}" x2="${c.x.toFixed(1)}" y2="${padT + plotH}" stroke="${pinColor}" stroke-width="${
              isSelected ? "2" : "1"
            }" stroke-dasharray="${isSelected ? "none" : "3 3"}" opacity="${isSelected ? "0.95" : "0.45"}" />
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSelected ? "6" : "4"}" fill="${pinColor}" stroke="${textMain}" stroke-width="${
              isSelected ? "2" : "1"
            }" />
            ${
              isSelected
                ? `<text x="${c.x.toFixed(1)}" y="${padT + 12}" text-anchor="${textAnchor}" fill="${textMain}" font-family="IBM Plex Sans KR, sans-serif" font-size="10.5" font-weight="700">${escapeHtml(shortLbl)}</text>`
                : ""
            }
          </g>
        `;
      }
    }

    const gradId = `dossier-grad-${symbol.replace(/[^a-zA-Z0-9]/g, "")}`;
    const lastCoord = coords[coords.length - 1];

    container.innerHTML = `
      <div class="dossier-svg-wrap">
        <svg id="dossier-chart-svg" class="dossier-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Historical price chart with geopolitical crisis markers">
          <defs>
            <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.24" />
              <stop offset="100%" stop-color="${lineColor}" stop-opacity="0.01" />
            </linearGradient>
          </defs>
          ${yGridHtml}
          ${xTicksHtml}
          <polygon points="${areaPts}" fill="url(#${gradId})" />
          <polyline fill="none" stroke="${lineColor}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${linePts}" />
          <circle cx="${lastCoord.x.toFixed(1)}" cy="${lastCoord.y.toFixed(1)}" r="3.8" fill="${textMain}" stroke="${lineColor}" stroke-width="2" />
          ${eventsSvgHtml}
          <g id="dossier-hover-layer" class="is-hidden" pointer-events="none">
            <line id="dossier-hover-line" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="${textDim}" stroke-width="1" stroke-dasharray="2 2" />
            <circle id="dossier-hover-dot" cx="0" cy="0" r="4.5" fill="${textMain}" stroke="${lineColor}" stroke-width="2" />
          </g>
          <rect id="dossier-hover-hitbox" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" />
        </svg>
        <div id="dossier-hover-tooltip" class="dossier-hover-tooltip is-hidden"></div>
      </div>
    `;

    state.chartMeta = { coords, W, H, padL, padR, plotW, symbol, quote };

    container.querySelectorAll("[data-ev-pin]").forEach((pin) => {
      pin.addEventListener("click", (e) => {
        e.stopPropagation();
        state.activeEventId = pin.dataset.evPin;
        renderModalBody();
      });
    });

    const svgEl = el("dossier-chart-svg");
    const hitbox = el("dossier-hover-hitbox");
    const hoverLayer = el("dossier-hover-layer");
    const hoverLine = el("dossier-hover-line");
    const hoverDot = el("dossier-hover-dot");
    const tooltip = el("dossier-hover-tooltip");

    if (svgEl && hitbox && hoverLayer && tooltip) {
      const handleMove = (clientX) => {
        const rect = svgEl.getBoundingClientRect();
        if (!rect.width) return;
        const svgX = ((clientX - rect.left) / rect.width) * W;
        let closest = coords[0];
        let minDist = Infinity;
        for (const c of coords) {
          const d = Math.abs(c.x - svgX);
          if (d < minDist) {
            minDist = d;
            closest = c;
          }
        }
        hoverLayer.classList.remove("is-hidden");
        hoverLine.setAttribute("x1", closest.x.toFixed(1));
        hoverLine.setAttribute("x2", closest.x.toFixed(1));
        hoverDot.setAttribute("cx", closest.x.toFixed(1));
        hoverDot.setAttribute("cy", closest.y.toFixed(1));

        const periodPct = ((closest.close - firstVal) / firstVal) * 100;
        tooltip.classList.remove("is-hidden");
        tooltip.innerHTML = `
          <span class="tt-date">${escapeHtml(closest.date)}</span>
          <strong class="tt-price">${escapeHtml(formatPriceForSymbol(closest.close, symbol, quote))}</strong>
          <span class="tt-delta ${periodPct >= 0 ? "is-up" : "is-down"}">${escapeHtml(
            formatSignedPct(periodPct)
          )}</span>
        `;
        const leftPct = Math.min(82, Math.max(8, (closest.x / W) * 100));
        tooltip.style.left = `${leftPct}%`;
      };

      hitbox.addEventListener("mousemove", (e) => handleMove(e.clientX));
      hitbox.addEventListener("touchmove", (e) => {
        if (e.touches?.[0]) handleMove(e.touches[0].clientX);
      });
      hitbox.addEventListener("mouseleave", () => {
        hoverLayer.classList.add("is-hidden");
        tooltip.classList.add("is-hidden");
      });
    }
  }

  function destroyTvCharts() {
    if (state.tvMainChart) {
      try { state.tvMainChart.remove(); } catch {}
      state.tvMainChart = null;
    }
    state.tvMainSeries = null;
    state.tvVolSeries = null;
    state.tvLastBar = null;
    state.tvPrevClose = null;
    state.tvIsIntraday = false;
    if (state.tvCompareChart) {
      try { state.tvCompareChart.remove(); } catch {}
      state.tvCompareChart = null;
    }
  }

  function computeWindowVolStats(slice, interval) {
    if (!Array.isArray(slice) || slice.length < 2) {
      return { annVol: 0, avgRange: 0, peakSurge: 0, endReturn: 0 };
    }
    const periodsPerYear = interval === "1wk" ? 52 : 252;
    const baseClose = Number(slice[0].close) || 1;
    const rets = [];
    let peakSurge = -999;
    let rangeSum = 0;
    for (let i = 0; i < slice.length; i += 1) {
      const pt = slice[i];
      const c = Number(pt.close) || baseClose;
      const relPct = ((c - baseClose) / baseClose) * 100;
      if (relPct > peakSurge) peakSurge = relPct;
      const h = Number(pt.high || c);
      const l = Number(pt.low || c);
      const o = Number(pt.open || c);
      rangeSum += o > 0 ? ((h - l) / o) * 100 : 0;
      if (i > 0) {
        const prevC = Number(slice[i - 1].close) || c;
        if (prevC > 0) rets.push((c - prevC) / prevC);
      }
    }
    const mean = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
    const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1);
    const annVol = Math.sqrt(Math.max(0, variance)) * Math.sqrt(periodsPerYear) * 100;
    const endClose = Number(slice[slice.length - 1].close) || baseClose;
    return {
      annVol: Number(annVol.toFixed(1)),
      avgRange: Number((rangeSum / Math.max(1, slice.length)).toFixed(2)),
      peakSurge: Number((peakSurge === -999 ? 0 : peakSurge).toFixed(2)),
      endReturn: Number((((endClose - baseClose) / baseClose) * 100).toFixed(2)),
    };
  }

  function computeCrisisVsNowComparison(points, eventDateStr, interval) {
    if (!Array.isArray(points) || points.length < 10) return null;
    if (!isEventWithinPointsRange(eventDateStr, points, interval)) return null;
    const idx0 = findClosestPointIndex(points, eventDateStr);
    if (idx0 < 0) return null;

    const preBars = interval === "1wk" ? 3 : 8;
    const postBars = interval === "1wk" ? 10 : 25;
    const startIdx = Math.max(0, idx0 - preBars);
    const endIdx = Math.min(points.length - 1, idx0 + postBars);
    const crisisSlice = points.slice(startIdx, endIdx + 1);
    if (crisisSlice.length < 5) return null;

    const anchorOffset = idx0 - startIdx;
    const winLen = crisisSlice.length;
    const nowSlice = points.slice(Math.max(0, points.length - winLen));
    if (nowSlice.length < 5) return null;

    const crisisAnchorClose = Number(crisisSlice[anchorOffset]?.close || crisisSlice[0].close) || 1;
    const nowAnchorIdx = Math.min(anchorOffset, nowSlice.length - 1);
    const nowAnchorClose = Number(nowSlice[nowAnchorIdx]?.close || nowSlice[0].close) || 1;

    const alignedLen = Math.min(crisisSlice.length, nowSlice.length);
    const baseTs = 1704067200;
    const crisisSeries = [];
    const nowSeries = [];
    const labels = [];

    for (let i = 0; i < alignedLen; i += 1) {
      const relBar = i - anchorOffset;
      const cPt = crisisSlice[i];
      const nPt = nowSlice[nowSlice.length - alignedLen + i];
      const cPct = ((Number(cPt.close) - crisisAnchorClose) / crisisAnchorClose) * 100;
      const nPct = ((Number(nPt.close) - nowAnchorClose) / nowAnchorClose) * 100;
      const syntheticTime = baseTs + i * 86400;
      crisisSeries.push({ time: syntheticTime, value: Number(cPct.toFixed(2)) });
      nowSeries.push({ time: syntheticTime, value: Number(nPct.toFixed(2)) });
      labels.push({ relBar, crisisDate: cPt.date, nowDate: nPt.date });
    }

    const crisisPost = crisisSlice.slice(anchorOffset);
    const nowPost = nowSlice.slice(Math.max(0, nowSlice.length - crisisPost.length));
    return {
      crisisSeries,
      nowSeries,
      labels,
      anchorOffset,
      unitLabel: interval === "1wk" ? "W" : "D",
      crisisStats: computeWindowVolStats(crisisPost, interval),
      nowStats: computeWindowVolStats(nowPost, interval),
    };
  }

  function renderTradingViewChart(points, visibleEvents, symbol, quote, interval = null) {
    const container = el("dossier-chart-canvas");
    if (!container) return false;
    if (!window.LightweightCharts || typeof window.LightweightCharts.createChart !== "function") {
      return false;
    }
    if (!Array.isArray(points) || points.length < 2) return false;

    destroyTvCharts();
    container.innerHTML = "";

    const { bgColor, textColor, gridColor, borderColor } = getChartThemeColors();
    const isKo = getLang() === "ko";

    const isIntraday = isPointsIntraday(interval, points);
    state.tvIsIntraday = isIntraday;

    const chart = window.LightweightCharts.createChart(container, {
      width: Math.max(300, container.clientWidth || 760),
      height: 310,
      layout: {
        background: { type: "solid", color: bgColor },
        textColor,
        fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: { mode: window.LightweightCharts.CrosshairMode.Normal },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      rightPriceScale: {
        borderColor,
        scaleMargins: state.showVolBars ? { top: 0.08, bottom: 0.28 } : { top: 0.08, bottom: 0.08 },
      },
      timeScale: { borderColor, timeVisible: isIntraday, secondsVisible: false, rightOffset: isIntraday ? 8 : 6 },
    });
    state.tvMainChart = chart;

    const byKey = new Map();
    for (const p of points) {
      if (!p || !Number.isFinite(Number(p.close))) continue;
      const key = isIntraday ? Number(p.ts) : p.date;
      if (isIntraday ? !Number.isFinite(key) : !key) continue;
      byKey.set(key, { ...p });
    }
    const sorted = Array.from(byKey.values()).sort((a, b) =>
      isIntraday ? Number(a.ts) - Number(b.ts) : a.date < b.date ? -1 : a.date > b.date ? 1 : 0
    );
    if (sorted.length < 2) return false;

    // Immediately sync the latest bar with the live spot quote so chart matches header price
    const liveSpot = Number(quote?.price);
    if (Number.isFinite(liveSpot) && liveSpot > 0) {
      const lastPt = sorted[sorted.length - 1];
      lastPt.close = liveSpot;
      lastPt.high = Number.isFinite(Number(lastPt.high)) ? Math.max(Number(lastPt.high), liveSpot) : liveSpot;
      lastPt.low = Number.isFinite(Number(lastPt.low)) ? Math.min(Number(lastPt.low), liveSpot) : liveSpot;
      if (!Number.isFinite(Number(lastPt.open))) lastPt.open = liveSpot;
      const prevClose = Number(sorted[sorted.length - 2]?.close);
      if (Number.isFinite(prevClose) && prevClose > 0) {
        lastPt.pct_change = ((liveSpot - prevClose) / prevClose) * 100;
      }
    }

    const barTimeFor = (p) => (isIntraday ? Number(p.ts) : p.date);
    const priceFormatOpt = FOUR_DECIMAL_FX.has(symbol)
      ? { priceFormat: { type: "price", precision: 4, minMove: 0.0001 } }
      : {};

    let mainSeries;
    if (state.chartType === "candle") {
      mainSeries = chart.addCandlestickSeries({
        upColor: "#ef4444",
        downColor: "#22c55e",
        borderVisible: false,
        wickUpColor: "#ef4444",
        wickDownColor: "#22c55e",
        ...priceFormatOpt,
      });
      mainSeries.setData(
        sorted.map((p) => ({
          time: barTimeFor(p),
          open: Number(p.open ?? p.close),
          high: Number(p.high ?? p.close),
          low: Number(p.low ?? p.close),
          close: Number(p.close),
        }))
      );
    } else if (state.chartType === "bar") {
      mainSeries = chart.addBarSeries({
        upColor: "#ef4444",
        downColor: "#22c55e",
        thinBars: false,
        ...priceFormatOpt,
      });
      mainSeries.setData(
        sorted.map((p) => ({
          time: barTimeFor(p),
          open: Number(p.open ?? p.close),
          high: Number(p.high ?? p.close),
          low: Number(p.low ?? p.close),
          close: Number(p.close),
        }))
      );
    } else {
      mainSeries = chart.addAreaSeries({
        lineColor: "#f59e0b",
        topColor: "rgba(245, 158, 11, 0.28)",
        bottomColor: "rgba(245, 158, 11, 0.02)",
        lineWidth: 2,
        ...priceFormatOpt,
      });
      mainSeries.setData(sorted.map((p) => ({ time: barTimeFor(p), value: Number(p.close) })));
    }

    state.tvMainSeries = mainSeries;
    const lastSorted = sorted[sorted.length - 1];
    state.tvLastBar = {
      time: barTimeFor(lastSorted),
      open: Number(lastSorted.open ?? lastSorted.close),
      high: Number(lastSorted.high ?? lastSorted.close),
      low: Number(lastSorted.low ?? lastSorted.close),
      close: Number(lastSorted.close),
    };
    state.tvPrevClose = Number(sorted[sorted.length - 2]?.close) || null;

    // Cluster events onto their mapped bar time (1 bar = max 1 marker) & show text ONLY for selected event
    const barBuckets = new Map();
    for (const ev of visibleEvents || []) {
      const idx = findClosestPointIndex(sorted, ev, isIntraday);
      if (idx < 0) continue;
      const barKey = barTimeFor(sorted[idx]);
      if (!barBuckets.has(barKey)) barBuckets.set(barKey, []);
      barBuckets.get(barKey).push(ev);
    }

    const markers = [];
    if (state.pinMode !== "off") {
      for (const [barKey, evList] of barBuckets.entries()) {
        const selectedEv = evList.find((e) => e.id === state.activeEventId) || null;
        if (state.pinMode === "selected" && !selectedEv) continue;
        const hasLive = evList.some((e) => e.isLive);
        const hasCooling = evList.some((e) => e.isCooling);
        const allResolved = evList.every((e) => e.isResolved);
        const hasCritical = evList.some((e) => e.severity === "critical");
        const color = hasLive
          ? "#f43f5e"
          : allResolved
            ? "#10b981"
            : hasCooling
              ? "#f59e0b"
              : hasCritical
                ? "#ef4444"
                : "#f59e0b";

        if (selectedEv) {
          const rawLbl = (isKo ? selectedEv.short_ko : selectedEv.short_en) || "";
          const trimmed = rawLbl.length > 14 ? `${rawLbl.slice(0, 13)}…` : rawLbl;
          const countSuffix = evList.length > 1 ? ` +${evList.length - 1}` : "";
          const prefix = selectedEv.isLive
            ? "LIVE "
            : selectedEv.isCooling
              ? isKo ? "[진정] " : "[COOL] "
              : selectedEv.isResolved
                ? isKo ? "[해소] " : "[RESOLVED] "
                : "";
          const selColor = selectedEv.isLive
            ? "#f43f5e"
            : selectedEv.isResolved
              ? "#10b981"
              : selectedEv.isCooling
                ? "#f59e0b"
                : color;
          markers.push({
            time: barKey,
            position: "aboveBar",
            color: selColor,
            shape: "arrowDown",
            size: 1.1,
            text: `${prefix}${trimmed}${countSuffix}`,
          });
        } else {
          // Clean textless dot on unselected event bars so candlesticks stay unobstructed
          markers.push({
            time: barKey,
            position: hasLive ? "aboveBar" : "belowBar",
            color,
            shape: "circle",
            size: hasLive ? 1 : 0.75,
            text: "",
          });
        }
      }
    }
    markers.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    if (typeof mainSeries.setMarkers === "function") {
      mainSeries.setMarkers(markers);
    }

    // Floating crosshair tooltip for clustered crisis events on hovered bar
    const tooltipEl = document.createElement("div");
    tooltipEl.className = "tv-marker-tooltip is-hidden";
    container.appendChild(tooltipEl);

    if (typeof chart.subscribeCrosshairMove === "function" && barBuckets.size > 0 && state.pinMode !== "off") {
      chart.subscribeCrosshairMove((param) => {
        if (!param || !param.time || !param.point || param.point.x < 0 || param.point.y < 0) {
          tooltipEl.classList.add("is-hidden");
          return;
        }
        const tKey = typeof param.time === "string" || typeof param.time === "number" ? param.time : null;
        const hits = tKey != null ? barBuckets.get(tKey) : null;
        if (!hits || !hits.length) {
          tooltipEl.classList.add("is-hidden");
          return;
        }
        const rowsHtml = hits
          .slice(0, 5)
          .map((ev) => {
            const lbl = isKo ? ev.short_ko : ev.short_en;
            const badge = ev.isLive
              ? `<span class="tv-tt-live">LIVE</span>`
              : ev.isCooling
                ? `<span class="tv-tt-cooling">${isKo ? "진정" : "COOL"}</span>`
                : ev.isResolved
                  ? `<span class="tv-tt-resolved">${isKo ? "해소" : "DONE"}</span>`
                  : `<span class="tv-tt-dot is-${escapeHtml(ev.severity)}"></span>`;
            return `<div class="tv-tt-row">${badge}<span class="tv-tt-date">${escapeHtml(ev.date.slice(2))}</span><strong>${escapeHtml(lbl)}</strong></div>`;
          })
          .join("");
        const moreHtml = hits.length > 5 ? `<div class="tv-tt-more">+${hits.length - 5} more</div>` : "";
        tooltipEl.innerHTML = rowsHtml + moreHtml;
        tooltipEl.classList.remove("is-hidden");
        const maxLeft = Math.max(8, (container.clientWidth || 720) - 245);
        const leftPx = Math.min(maxLeft, Math.max(8, param.point.x + 14));
        tooltipEl.style.left = `${leftPx}px`;
      });
    }

    if (state.showVolBars) {
      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: "custom", formatter: (v) => `${v >= 0 ? "+" : ""}${Number(v).toFixed(1)}%` },
        priceScaleId: "vol",
      });
      state.tvVolSeries = volSeries;
      chart.priceScale("vol").applyOptions({
        scaleMargins: { top: 0.76, bottom: 0.0 },
      });
      volSeries.setData(
        sorted.map((p, idx) => {
          const pct =
            Number.isFinite(Number(p.pct_change))
              ? Number(p.pct_change)
              : idx > 0 && sorted[idx - 1].close > 0
              ? ((p.close - sorted[idx - 1].close) / sorted[idx - 1].close) * 100
              : 0;
          return {
            time: barTimeFor(p),
            value: Number(pct.toFixed(2)),
            color: pct >= 0 ? "rgba(239, 68, 68, 0.55)" : "rgba(34, 197, 94, 0.55)",
          };
        })
      );
    }

    chart.timeScale().fitContent();
    return true;
  }

  function renderCrisisCompareChart(comparison, selectedEvent) {
    const container = el("dossier-crisis-compare-canvas");
    if (!container || !comparison || !window.LightweightCharts) return;
    container.innerHTML = "";
    const { bgColor, textColor, gridColor, borderColor } = getChartThemeColors();
    const isKo = getLang() === "ko";

    const chart = window.LightweightCharts.createChart(container, {
      width: Math.max(280, container.clientWidth || 720),
      height: 195,
      layout: {
        background: { type: "solid", color: bgColor },
        textColor,
        fontFamily: "'IBM Plex Mono', ui-monospace, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      rightPriceScale: { borderColor },
      timeScale: {
        borderColor,
        tickMarkFormatter: (t) => {
          const idx = Math.round((Number(t) - 1704067200) / 86400);
          const rel = idx - comparison.anchorOffset;
          return rel === 0 ? "D-0" : `${rel > 0 ? "+" : ""}${rel}${comparison.unitLabel}`;
        },
      },
    });
    state.tvCompareChart = chart;

    const crisisLine = chart.addLineSeries({
      color: "#ef4444",
      lineWidth: 2.2,
      title: selectedEvent ? `${selectedEvent.date.slice(0, 7)}` : isKo ? "위기 당시" : "Crisis",
      priceFormat: { type: "custom", formatter: (v) => `${v >= 0 ? "+" : ""}${Number(v).toFixed(1)}%` },
    });
    crisisLine.setData(comparison.crisisSeries);
    if (comparison.crisisSeries[comparison.anchorOffset]) {
      crisisLine.setMarkers([
        {
          time: comparison.crisisSeries[comparison.anchorOffset].time,
          position: "aboveBar",
          color: "#ef4444",
          shape: "circle",
          text: isKo ? "발발(D-0)" : "D-0",
        },
      ]);
    }

    const nowLine = chart.addLineSeries({
      color: "#38bdf8",
      lineWidth: 2.2,
      title: isKo ? "현재 추이" : "Current",
      priceFormat: { type: "custom", formatter: (v) => `${v >= 0 ? "+" : ""}${Number(v).toFixed(1)}%` },
    });
    nowLine.setData(comparison.nowSeries);
    chart.timeScale().fitContent();
  }

  function renderModalBody() {
    const dialog = el("market-dossier-dialog");
    const content = el("market-dossier-content");
    if (!dialog || !content || !state.activeSymbol) return;

    const isKo = getLang() === "ko";
    const symbol = state.activeSymbol;
    const quote = getQuote(symbol);
    const asset = state.dossiers?.assets?.[symbol];
    const allSyms = getAllSymbols();
    const curIdx = allSyms.indexOf(symbol);
    const prevSym = allSyms[(curIdx - 1 + allSyms.length) % allSyms.length];
    const nextSym = allSyms[(curIdx + 1) % allSyms.length];

    const assetName = quote
      ? isKo && quote.label_ko
        ? quote.label_ko
        : quote.label
      : symbol;
    const priceStr = quote ? formatPriceForSymbol(quote.price, symbol, quote) : "--";
    const pctVal = Number(quote?.pct_change ?? 0);
    const pctStr = quote ? formatSignedPct(pctVal) : "--";
    const isUp = pctVal >= 0;

    const cachedHistory = getCachedHistoryEntry(symbol, state.activeRange, true);
    const points = cachedHistory?.points || (state.isFallbackSparkline ? buildFallbackPointsFromQuote(quote) : []);

    const allAssetEvents = getRelevantEventsForAsset(symbol, "ALL");
    const relevantEvents = getRelevantEventsForAsset(symbol, state.activeEventTheater);
    const visibleEvents = getVisibleEventsForPoints(symbol, points, state.activeEventTheater, cachedHistory?.interval);
    const chartMarkerEvents =
      state.activeEventTheater === "ALL"
        ? visibleEvents.filter((ev) => ev.isLive || ev.isDirectMatch || ev.severity === "critical" || ev.id === state.activeEventId)
        : visibleEvents;

    // Ensure an activeEventId is picked if available
    if (
      !state.activeEventId ||
      !relevantEvents.some((ev) => ev.id === state.activeEventId)
    ) {
      const preferredLive = visibleEvents.filter((ev) => ev.isLive);
      const preferredDirect = visibleEvents.filter((ev) => ev.isDirectMatch);
      state.activeEventId =
        preferredLive[preferredLive.length - 1]?.id ||
        preferredDirect[preferredDirect.length - 1]?.id ||
        visibleEvents[visibleEvents.length - 1]?.id ||
        relevantEvents[relevantEvents.length - 1]?.id ||
        null;
    }

    const eventFilterBarHtml = EVENT_FILTER_TABS.map((tab) => {
      const cnt =
        tab.id === "ALL"
          ? allAssetEvents.length
          : tab.id === "LIVE"
            ? allAssetEvents.filter((ev) => ev.isLive).length
            : allAssetEvents.filter((ev) => ev.theater === tab.id).length;
      if (tab.id !== "ALL" && cnt === 0) return "";
      const active = state.activeEventTheater === tab.id;
      return `<button type="button" class="dossier-ev-filter-btn ${tab.id === "LIVE" ? "is-live-tab" : ""} ${active ? "is-active" : ""}" data-ev-theater="${escapeHtml(tab.id)}">${escapeHtml(isKo ? tab.ko : tab.en)} <span>${cnt}</span></button>`;
    }).join("");

    const selectedEvent = relevantEvents.find((ev) => ev.id === state.activeEventId) || null;
    const selectedImpact = selectedEvent && points.length ? computeEventImpact(points, selectedEvent, cachedHistory?.interval) : null;
    const rawAssetNote = selectedEvent
      ? isKo
        ? asset?.events?.[selectedEvent.id]?.ko
        : asset?.events?.[selectedEvent.id]?.en
      : "";
    const selectedNote =
      rawAssetNote ||
      (selectedEvent && selectedImpact
        ? isKo
          ? `${selectedEvent.date} ${selectedEvent.title_ko} 발발 시점(${formatPriceForSymbol(selectedImpact.base.close, symbol, quote)}) 이후 ${assetName}의 실측 시세 반응(${selectedImpact.d14 ? `+14일 ${formatSignedPct(selectedImpact.d14.pct)}` : "단기 추이"}${selectedImpact.d30 ? `, +30일 ${formatSignedPct(selectedImpact.d30.pct)}` : ""})과 현재 구간의 변동성을 직접 대조한 결과입니다.`
          : `Empirical reaction of ${assetName} following ${selectedEvent.title_en} (${selectedEvent.date}, baseline ${formatPriceForSymbol(selectedImpact.base.close, symbol, quote)})${selectedImpact.d14 ? `: +14D ${formatSignedPct(selectedImpact.d14.pct)}` : ""}${selectedImpact.d30 ? `, +30D ${formatSignedPct(selectedImpact.d30.pct)}` : ""} overlaid against current volatility.`
        : "");

    const theaterCode = asset?.theater || "GLOBAL";
    const theaterName = (THEATER_LABELS[isKo ? "ko" : "en"] || THEATER_LABELS.en)[theaterCode] || theaterCode;
    const zoneId = THEATER_TO_ZONE[theaterCode] || "global";

    const tags = isKo ? asset?.sensitivity_tags_ko || [] : asset?.sensitivity_tags_en || [];
    const exchangeMeta = isKo ? asset?.exchange_ko || "" : asset?.exchange_en || "";
    const overviewText = isKo ? asset?.overview_ko || "" : asset?.overview_en || "";
    const correlationText = isKo ? asset?.correlation_ko || "" : asset?.correlation_en || "";
    const pitfallText = isKo ? asset?.pitfall_ko || "" : asset?.pitfall_en || "";
    const strategies = asset?.strategies || [];

    // Period performance pill & Top 4-KPI Summary Strip
    let periodChangeHtml = "";
    const kpiRangeLbl = state.isFallbackSparkline ? "14D" : state.activeRange.toUpperCase();
    let kpiRangeVal = "--";
    let kpiRangeCls = "";
    if (points.length >= 2 && Number(points[0].close) > 0) {
      const pPct = ((points[points.length - 1].close - points[0].close) / points[0].close) * 100;
      kpiRangeVal = formatSignedPct(pPct);
      kpiRangeCls = pPct >= 0 ? "is-up" : "is-down";
      periodChangeHtml = `<span class="dossier-period-stat">${escapeHtml(kpiRangeLbl)}: <strong class="${kpiRangeCls}">${escapeHtml(kpiRangeVal)}</strong></span>`;
    }
    const annVolNum = cachedHistory?.volatility?.annualized_vol;
    const kpiVolVal = annVolNum != null ? `${annVolNum}%` : "--";
    const allTheaters = window.WW3App?.getData?.()?.theaters || [];
    const linkedTheater = allTheaters.find((t) => t.id === zoneId) || null;
    const kpiFrontScore = linkedTheater ? Number(linkedTheater.score || 0).toFixed(1) : null;
    const kpiFrontCls = linkedTheater
      ? Number(linkedTheater.score || 0) >= 70
        ? "is-up"
        : Number(linkedTheater.score || 0) >= 50
          ? "is-warn"
          : ""
      : "";
    const kpiFrontSub = linkedTheater
      ? `${isKo ? linkedTheater.name_ko || linkedTheater.name : linkedTheater.name}`
      : theaterName;

    const displayEvents = [...relevantEvents].reverse(); // newest (2026 & LIVE) first
    const eventPillsHtml = displayEvents
      .map((ev) => {
        const isVis = visibleEvents.some((v) => v.id === ev.id);
        const isSel = ev.id === state.activeEventId;
        const lbl = isKo ? ev.short_ko : ev.short_en;
        const dateDisp = ev.isDynamic ? ev.date.slice(5) : ev.date.slice(0, 7);
        const statusClass = ev.isLive ? "is-live" : ev.isCooling ? "is-cooling" : ev.isResolved ? "is-resolved" : "";
        const statusTag = ev.isLive
          ? `<span class="ev-live-tag">LIVE</span>`
          : ev.isCooling
            ? `<span class="ev-cooling-tag">${isKo ? "진정" : "COOLING"}</span>`
            : ev.isResolved
              ? `<span class="ev-resolved-tag">${isKo ? "해소" : "RESOLVED"}</span>`
              : "";
        return `
          <button
            type="button"
            class="dossier-ev-pill ${isSel ? "is-active" : ""} ${!isVis ? "is-outside" : ""} ${ev.isDirectMatch ? "is-direct" : ""} ${statusClass}"
            data-ev-select="${escapeHtml(ev.id)}"
            title="${escapeHtml(ev.date)} · ${escapeHtml(isKo ? ev.title_ko : ev.title_en)}"
          >
            <span class="ev-dot is-${escapeHtml(ev.severity)} ${statusClass}"></span>
            ${statusTag}
            <span>${ev.isDirectMatch ? "★ " : ""}${escapeHtml(dateDisp)} · ${escapeHtml(lbl)}</span>
          </button>
        `;
      })
      .join("");

    let impactNumbersHtml = "";
    if (selectedImpact) {
      const baseStr = formatPriceForSymbol(selectedImpact.base.close, symbol, quote);
      const d14Html = selectedImpact.d14
        ? `<div class="impact-stat"><span>${isKo ? "+14일 반응" : "+14D Reaction"}</span><strong class="${
            selectedImpact.d14.pct >= 0 ? "is-up" : "is-down"
          }">${escapeHtml(formatSignedPct(selectedImpact.d14.pct))}</strong><em>${escapeHtml(
            formatPriceForSymbol(selectedImpact.d14.point.close, symbol, quote)
          )}</em></div>`
        : "";
      const d30Html = selectedImpact.d30
        ? `<div class="impact-stat"><span>${isKo ? "+30일 반응" : "+30D Reaction"}</span><strong class="${
            selectedImpact.d30.pct >= 0 ? "is-up" : "is-down"
          }">${escapeHtml(formatSignedPct(selectedImpact.d30.pct))}</strong><em>${escapeHtml(
            formatPriceForSymbol(selectedImpact.d30.point.close, symbol, quote)
          )}</em></div>`
        : "";
      impactNumbersHtml = `
        <div class="dossier-impact-metrics">
          <div class="impact-stat">
            <span>${isKo ? "발생 시점 기준가" : "Event Baseline"}</span>
            <strong>${escapeHtml(baseStr)}</strong>
            <em>${escapeHtml(selectedImpact.base.date)}</em>
          </div>
          ${d14Html}
          ${d30Html}
        </div>
      `;
    } else if (selectedEvent && state.activeRange !== "5y" && !state.loadingHistory) {
      impactNumbersHtml = `
        <div class="dossier-outside-note">
          <span>${
            isKo
              ? `이 사건(${selectedEvent.date})은 현재 선택한 ${state.activeRange.toUpperCase()} 차트 범위 밖입니다.`
              : `This crisis (${selectedEvent.date}) occurred outside the current ${state.activeRange.toUpperCase()} window.`
          }</span>
          <button type="button" class="btn-chip is-accent" data-range-switch="5y">${
            isKo ? "5Y 차트에서 보기 →" : "Switch to 5Y Chart →"
          }</button>
        </div>
      `;
    }

    const strategiesHtml = strategies
      .map(
        (st, idx) => `
          <article class="dossier-strategy-card">
            <div class="dossier-strategy-head">
              <span class="dossier-step-num">0${idx + 1}</span>
              <strong>${escapeHtml(isKo ? st.stage_ko : st.stage_en)}</strong>
            </div>
            <p>${escapeHtml(isKo ? st.action_ko : st.action_en)}</p>
          </article>
        `
      )
      .join("");

    content.innerHTML = `
      <div class="dossier-modal-head">
        <div class="dossier-head-left">
          <div class="dossier-head-badges">
            <span class="mono-tag">${escapeHtml(symbol)}</span>
            <span class="channel-pill">${escapeHtml(theaterName)}</span>
            ${exchangeMeta ? `<span class="dossier-exchange-meta">${escapeHtml(exchangeMeta)}</span>` : ""}
          </div>
          <h2 class="dossier-asset-title">${escapeHtml(assetName)}</h2>
        </div>
        <div class="dossier-head-right">
          <div class="dossier-live-price-box">
            <strong class="dossier-live-price">${escapeHtml(priceStr)}</strong>
            <span class="delta-badge ${isUp ? "is-up" : "is-down"}">${escapeHtml(pctStr)}</span>
          </div>
          <div class="dossier-nav-btns">
            <button type="button" class="btn-ghost" data-dossier-nav="${escapeHtml(prevSym)}" title="${
      isKo ? "이전 자산" : "Previous asset"
    }">←</button>
            <button type="button" class="btn-ghost" data-dossier-nav="${escapeHtml(nextSym)}" title="${
      isKo ? "다음 자산" : "Next asset"
    }">→</button>
            <button type="button" class="btn-ghost" id="btn-close-dossier">${isKo ? "닫기" : "Close"}</button>
          </div>
        </div>
      </div>

      <div class="dossier-kpi-bar">
        <div class="dossier-kpi-cell">
          <span class="dossier-kpi-label">${isKo ? "24H 변동" : "24H CHANGE"}</span>
          <strong class="dossier-kpi-val ${isUp ? "is-up" : "is-down"}">${escapeHtml(pctStr)}</strong>
        </div>
        <div class="dossier-kpi-cell">
          <span class="dossier-kpi-label">${escapeHtml(kpiRangeLbl)} ${isKo ? "누적" : "RANGE"}</span>
          <strong class="dossier-kpi-val ${kpiRangeCls}">${escapeHtml(kpiRangeVal)}</strong>
        </div>
        <div class="dossier-kpi-cell">
          <span class="dossier-kpi-label">${isKo ? "연환산 변동성" : "ANN. VOLATILITY"}</span>
          <strong class="dossier-kpi-val">${escapeHtml(kpiVolVal)}</strong>
        </div>
        <button type="button" class="dossier-kpi-cell is-link" data-dossier-map="${escapeHtml(zoneId)}" title="${isKo ? "연관 전선 세계지도로 이동" : "Jump to linked front on World Map"}">
          <span class="dossier-kpi-label">${escapeHtml(kpiFrontSub)} ↗</span>
          <strong class="dossier-kpi-val ${kpiFrontCls}">${kpiFrontScore !== null ? `${kpiFrontScore} / 100` : escapeHtml(theaterCode)}</strong>
        </button>
      </div>
      <div class="dossier-quick-bridge">
        <button type="button" class="btn-chip" data-dossier-map="${escapeHtml(zoneId)}">${isKo ? "연관 전선 지도 보기 →" : "Open Front on Map →"}</button>
        <button type="button" class="btn-chip" data-dossier-sim="1">${isKo ? "What-If 충격 테스트 →" : "What-If Stress Test →"}</button>
        <button type="button" class="btn-chip" data-dossier-discuss="1">${isKo ? "💬 이 종목 토론" : "💬 Discuss Asset"}</button>
        <button type="button" class="btn-chip is-accent" data-dossier-ask-ai="1">${isKo ? "AI 분석가에게 묻기" : "Ask AI Analyst"}</button>
      </div>

      <div class="dossier-chart-section">
        <div class="dossier-chart-toolbar">
          <div class="dossier-chart-controls">
            <div class="seg-switch" role="group" aria-label="Chart range">
              <button type="button" class="seg-btn ${state.activeRange === "1d" ? "is-active" : ""}" data-range-switch="1d" title="${isKo ? "최근 24시간 (15분봉)" : "Last 24h (15m bars)"}">1D</button>
              <button type="button" class="seg-btn ${state.activeRange === "7d" ? "is-active" : ""}" data-range-switch="7d" title="${isKo ? "최근 7일 (1시간봉)" : "Last 7d (1h bars)"}">7D</button>
              <button type="button" class="seg-btn ${state.activeRange === "3m" ? "is-active" : ""}" data-range-switch="3m">3M</button>
              <button type="button" class="seg-btn ${state.activeRange === "1y" ? "is-active" : ""}" data-range-switch="1y">1Y</button>
              <button type="button" class="seg-btn ${state.activeRange === "5y" ? "is-active" : ""}" data-range-switch="5y">5Y</button>
            </div>
            <div class="seg-switch" role="group" aria-label="Chart type">
              <button type="button" class="seg-btn ${state.chartType === "line" ? "is-active" : ""}" data-chart-type="line">${isKo ? "라인" : "Line"}</button>
              <button type="button" class="seg-btn ${state.chartType === "candle" ? "is-active" : ""}" data-chart-type="candle">${isKo ? "캔들" : "Candle"}</button>
              <button type="button" class="seg-btn ${state.chartType === "bar" ? "is-active" : ""}" data-chart-type="bar">${isKo ? "막대" : "OHLC"}</button>
            </div>
            <button type="button" class="btn-chip ${state.showVolBars ? "is-accent" : ""}" id="btn-toggle-vol-bars">${
              isKo ? "변동성 막대" : "Vol Bars"
            }</button>
            <button type="button" class="btn-chip ${state.pinMode !== "off" ? "is-accent" : ""}" id="btn-cycle-pin-mode" title="${
              isKo ? "차트 위기 핀 표시 모드 전환 (도트+선택 → 선택만 → 끄기)" : "Cycle chart crisis pin mode"
            }">${
              state.pinMode === "dots"
                ? isKo ? "핀: 도트+선택" : "Pins: Dots"
                : state.pinMode === "selected"
                  ? isKo ? "핀: 선택만" : "Pins: Active"
                  : isKo ? "핀: 끄기" : "Pins: Off"
            }</button>
            <a class="btn-chip dossier-tv-link" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(
              TV_SYMBOL_MAP[symbol] || symbol
            )}" target="_blank" rel="noopener noreferrer">${isKo ? "TradingView 원차트 ↗" : "TradingView Pro ↗"}</a>
          </div>
          <div class="dossier-chart-meta-right">
            ${periodChangeHtml}
            ${
              cachedHistory?.source
                ? `<span class="dossier-source-badge">${escapeHtml(formatHistorySourceLabel(cachedHistory.source, isKo))}</span>`
                : ""
            }
            ${
              cachedHistory?.volatility?.annualized_vol != null
                ? `<span class="dossier-source-badge">${isKo ? "연환산 변동성" : "Ann. Vol"} ${escapeHtml(
                    String(cachedHistory.volatility.annualized_vol)
                  )}%</span>`
                : ""
            }
          </div>
        </div>

        <div id="dossier-chart-canvas" class="dossier-chart-canvas">
          ${
            state.loadingHistory
              ? `<div class="dossier-chart-loading">${
                  isKo ? "과거 시세(OHLCV) 및 지정학 위기 데이터 불러오는 중..." : "Loading OHLCV history & crisis pins..."
                }</div>`
              : ""
          }
        </div>
        ${
          state.isFallbackSparkline
            ? `<div class="dossier-fallback-note">${
                isKo
                  ? "※ 실시간 장기 차트 API 응답이 지연되어 최근 14일 스냅샷 추세를 표시합니다."
                  : "※ Historical chart API unavailable — showing 14-day live snapshot fallback."
              }</div>`
            : ""
        }

        <div class="dossier-event-strip">
          <div class="dossier-event-strip-head">
            <span class="dossier-strip-label">${isKo ? `주요 지정학 위기 대조 (${allAssetEvents.length}건 · 최신순 · 차트 호버 시 상세 확인)` : `GEOPOLITICAL CRISIS COMPARISON (${allAssetEvents.length} EVENTS · NEWEST FIRST)`}</span>
            <div class="dossier-ev-filter-bar">
              ${eventFilterBarHtml}
              <button type="button" class="dossier-ev-filter-btn dossier-ev-expand-btn" id="btn-toggle-ev-expand">${
                state.eventsExpanded ? (isKo ? "접기 ▲" : "Compact ▲") : (isKo ? "전체 펼치기 ▼" : "Expand ▼")
              }</button>
            </div>
          </div>
          <div class="dossier-ev-pills ${state.eventsExpanded ? "" : "is-collapsed"}">${eventPillsHtml}</div>
        </div>

        ${(() => {
          const cmp =
            selectedEvent && !state.loadingHistory && !isPointsIntraday(cachedHistory?.interval, points) && points.length >= 10
              ? computeCrisisVsNowComparison(points, selectedEvent.date, cachedHistory?.interval || "1wk")
              : null;
          state._lastCrisisComparison = cmp;
          if (!cmp || !selectedEvent) return "";
          const cVol = cmp.crisisStats.annVol;
          const nVol = cmp.nowStats.annVol;
          const ratioPct = cVol > 0 ? Math.round((nVol / cVol) * 100) : 100;
          const verdictText = isKo
            ? `현재 구간 변동성(${nVol}%)은 ${selectedEvent.date.slice(0, 7)} ${selectedEvent.short_ko} 당시(${cVol}%)의 약 ${ratioPct}% 수준입니다.`
            : `Current realized volatility (${nVol}%) is ~${ratioPct}% of the ${selectedEvent.date.slice(0, 7)} ${selectedEvent.short_en} shock (${cVol}%).`;
          const rows = [
            {
              label: isKo ? "구간 최대 상승폭" : "Peak Surge",
              crisis: cmp.crisisStats.peakSurge,
              now: cmp.nowStats.peakSurge,
              unit: "%",
              signed: true,
              max: Math.max(5, Math.abs(cmp.crisisStats.peakSurge), Math.abs(cmp.nowStats.peakSurge)),
            },
            {
              label: isKo ? "연환산 변동성" : "Realized Volatility",
              crisis: cVol,
              now: nVol,
              unit: "%",
              max: Math.max(10, cVol, nVol),
            },
            {
              label: isKo ? "평균 봉 진폭 (H-L)" : "Avg Bar Range",
              crisis: cmp.crisisStats.avgRange,
              now: cmp.nowStats.avgRange,
              unit: "%",
              max: Math.max(2, cmp.crisisStats.avgRange, cmp.nowStats.avgRange),
            },
          ];
          return `
            <div class="dossier-compare-panel">
              <div class="dossier-compare-head">
                <strong>${
                  isKo
                    ? `⚡ ${selectedEvent.date.slice(0, 7)} ${escapeHtml(selectedEvent.short_ko)} vs 현재 (D-0 = 0% 정규화 오버레이)`
                    : `⚡ ${selectedEvent.date.slice(0, 7)} ${escapeHtml(selectedEvent.short_en)} vs. NOW (D-0 = 0% Overlay)`
                }</strong>
                <span class="dossier-compare-legend"><i class="cmp-line-crisis"></i>${selectedEvent.date.slice(0, 7)} <i class="cmp-line-now"></i>${isKo ? "현재" : "Now"}</span>
              </div>
              <div id="dossier-crisis-compare-canvas" class="dossier-compare-canvas"></div>
              <div class="dossier-vol-grid">
                ${rows
                  .map((r) => {
                    const cW = Math.min(100, Math.max(4, (Math.abs(r.crisis) / r.max) * 100));
                    const nW = Math.min(100, Math.max(4, (Math.abs(r.now) / r.max) * 100));
                    return `
                      <div class="dossier-vol-card">
                        <div class="dossier-vol-top">
                          <span>${escapeHtml(r.label)}</span>
                          <span class="mono"><em class="is-crisis">${r.signed && r.crisis >= 0 ? "+" : ""}${r.crisis}${r.unit}</em> vs <em class="is-now">${r.signed && r.now >= 0 ? "+" : ""}${r.now}${r.unit}</em></span>
                        </div>
                        <div class="dossier-vol-bars">
                          <div class="dossier-vol-track"><div class="dossier-vol-fill is-crisis" style="width:${cW.toFixed(1)}%"></div></div>
                          <div class="dossier-vol-track"><div class="dossier-vol-fill is-now" style="width:${nW.toFixed(1)}%"></div></div>
                        </div>
                      </div>
                    `;
                  })
                  .join("")}
              </div>
              <p class="dossier-compare-verdict">${escapeHtml(verdictText)}</p>
            </div>
          `;
        })()}

        ${
          selectedEvent
            ? (() => {
                const statusClass = selectedEvent.isLive
                  ? "is-live"
                  : selectedEvent.isCooling
                    ? "is-cooling"
                    : selectedEvent.isResolved
                      ? "is-resolved"
                      : "";
                const statusPill = selectedEvent.isLive
                  ? `<span class="ev-live-tag">🔴 LIVE AUTO-PIN</span>`
                  : selectedEvent.isCooling
                    ? `<span class="ev-cooling-tag">🟡 ${isKo ? "진정 국면 (COOLING)" : "COOLING"}</span>`
                    : selectedEvent.isResolved
                      ? `<span class="ev-resolved-tag">🟢 ${isKo ? "위기 해소 (RESOLVED)" : "RESOLVED"}</span>`
                      : "";
                const resReason = isKo
                  ? selectedEvent.resolution_reason_ko || selectedEvent.resolution_reason_en || ""
                  : selectedEvent.resolution_reason_en || selectedEvent.resolution_reason_ko || "";
                const resDateStr = selectedEvent.resolved_at
                  ? String(selectedEvent.resolved_at).slice(0, 10)
                  : selectedEvent.cooling_at
                    ? String(selectedEvent.cooling_at).slice(0, 10)
                    : "";
                return `
          <div class="dossier-causality-box ${statusClass}">
            <div class="dossier-causality-top">
              <div>
                ${statusPill}
                <span class="impact-pill ${selectedEvent.severity === "critical" ? "HIGH" : "MED"}">${escapeHtml(
                  selectedEvent.date
                )}</span>
                <strong class="dossier-causality-title">${escapeHtml(
                  isKo ? selectedEvent.title_ko : selectedEvent.title_en
                )}</strong>
              </div>
              <button type="button" class="btn-chip" data-dossier-map="${escapeHtml(
                THEATER_TO_ZONE[selectedEvent.theater] || zoneId
              )}">${isKo ? "🗺️ 관련 전선 지도" : "🗺️ View Front on Map"}</button>
            </div>
            ${
              selectedEvent.isDynamic
                ? `<div class="dossier-live-meta ${statusClass}">
                    <span class="mono-tag">${escapeHtml(selectedEvent.trigger_gate || "LIVE")}</span>
                    <span>${escapeHtml(isKo ? selectedEvent.trigger_reason_ko || selectedEvent.trigger_reason_en || "" : selectedEvent.trigger_reason_en || "")}</span>
                    ${
                      selectedEvent.source_url && /^https?:\/\//i.test(selectedEvent.source_url)
                        ? `<a class="dossier-live-source-link" href="${escapeHtml(selectedEvent.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(selectedEvent.source_name || (isKo ? "원문 출처" : "Source"))} ↗</a>`
                        : selectedEvent.source_name
                          ? `<span class="mono-tag">${escapeHtml(selectedEvent.source_name)}</span>`
                          : ""
                    }
                  </div>`
                : ""
            }
            ${
              (selectedEvent.isCooling || selectedEvent.isResolved) && resReason
                ? `<div class="dossier-live-meta ${statusClass}">
                    <span class="mono-tag">${escapeHtml(selectedEvent.resolution_gate || (selectedEvent.isResolved ? "RESOLVED" : "COOLING"))}</span>
                    <span>${escapeHtml(resReason)}</span>
                    ${resDateStr ? `<span class="mono-tag">${escapeHtml(resDateStr)}</span>` : ""}
                  </div>`
                : ""
            }
            ${impactNumbersHtml}
            <p class="dossier-causality-note">${escapeHtml(selectedNote || "")}</p>
          </div>
        `;
              })()
            : ""
        }
      </div>

      ${(() => {
        const tp = asset?.tactical_profile;
        if (!tp) return "";
        const isSemi = tp.domain === "semiconductor";
        const hqTxt = isKo ? tp.hq_ko || tp.hq_en : tp.hq_en || tp.hq_ko;
        const weapons = isKo ? tp.weapons_ko || tp.weapons_en || [] : tp.weapons_en || tp.weapons_ko || [];
        const exportsList = isKo ? tp.exports_ko || tp.exports_en || [] : tp.exports_en || tp.exports_ko || [];
        const warLink = isKo ? tp.war_link_ko || tp.war_link_en : tp.war_link_en || tp.war_link_ko;
        const kickerTxt = isSemi
          ? (isKo ? "00 · 전략 반도체 · 공급망 병목 · 전쟁 연관성" : "00 · STRATEGIC SEMICONDUCTOR · SUPPLY CHAIN & WAR LINK")
          : (isKo ? "00 · 전술 무기체계 · 수출국 · 전쟁 연관성" : "00 · TACTICAL WAR PROFILE · WEAPONS & EXPORTS");
        const col1Title = isSemi
          ? (isKo ? "🔬 핵심 반도체 · 공정 · 장비" : "🔬 CORE CHIPS, NODES & EQUIPMENT")
          : (isKo ? "🎯 주력 무기 · 방산 체계" : "🎯 FLAGSHIP WEAPONS & SYSTEMS");
        const col2Title = isSemi
          ? (isKo ? "🌐 주요 수요처 · 공급망 병목" : "🌐 KEY BUYERS & SUPPLY-CHAIN CHOKEPOINTS")
          : (isKo ? "🌍 주요 수출국 · 배치 전선" : "🌍 KEY EXPORT BUYERS & THEATERS");
        const linkTitle = isSemi
          ? (isKo ? "⚔️ 전쟁·지정학 연관성:" : "⚔️ War & Geopolitical Link:")
          : (isKo ? "⚔️ 전쟁 연관성:" : "⚔️ War Escalation Link:");
        return `
      <section class="dossier-tactical-box">
        <div class="dossier-tactical-head">
          <span class="dossier-card-kicker">${kickerTxt}</span>
          ${hqTxt ? `<span class="dossier-tactical-hq">${escapeHtml(hqTxt)}</span>` : ""}
        </div>
        <div class="dossier-tactical-grid">
          <div class="dossier-tactical-col">
            <div class="dossier-tactical-sub">${col1Title}</div>
            <div class="dossier-tags-row">
              ${weapons.map((w) => `<span class="dossier-weapon-pill">${escapeHtml(w)}</span>`).join("")}
            </div>
          </div>
          <div class="dossier-tactical-col">
            <div class="dossier-tactical-sub">${col2Title}</div>
            <div class="dossier-tags-row">
              ${exportsList.map((ex) => `<span class="dossier-export-pill">${escapeHtml(ex)}</span>`).join("")}
            </div>
          </div>
        </div>
        ${warLink ? `<p class="dossier-tactical-link"><strong>${linkTitle}</strong> ${escapeHtml(warLink)}</p>` : ""}
      </section>
        `;
      })()}

      <div class="dossier-grid-2col">
        <section class="dossier-card">
          <div class="dossier-card-kicker">${isKo ? "01 · 상품 개요" : "01 · ASSET OVERVIEW"}</div>
          <p class="dossier-card-text">${escapeHtml(overviewText)}</p>
          <div class="dossier-tags-row">
            ${tags.map((t) => `<span class="dossier-sens-tag">${escapeHtml(t)}</span>`).join("")}
          </div>
        </section>

        <section class="dossier-card">
          <div class="dossier-card-head-row">
            <div class="dossier-card-kicker">${
              isKo ? "02 · 지정학 위기 상관관계 & 전이 경로" : "02 · GEOPOLITICAL TRANSMISSION"
            }</div>
            <div class="row-actions-inline">
              <button type="button" class="btn-chip is-accent" data-dossier-ask-ai="1">${
                isKo ? "AI에 이 종목 질문 →" : "Ask AI About Asset →"
              }</button>
              <button type="button" class="link-btn" data-dossier-map="${escapeHtml(zoneId)}">${
                isKo ? "전선 보기 →" : "Open Front →"
              }</button>
            </div>
          </div>
          <p class="dossier-card-text">${escapeHtml(correlationText)}</p>
        </section>
      </div>

      <section class="dossier-section-block">
        <div class="dossier-card-kicker">${
          isKo ? "03 · 위기 단계별 대응 및 리스크 관리 전략 (교육·시나리오 프레임워크)" : "03 · CRISIS-STAGE HEDGING & RISK PLAYBOOK"
        }</div>
        <div class="dossier-strategy-grid">${strategiesHtml}</div>
      </section>

      ${
        pitfallText
          ? `
        <div class="dossier-pitfall-box">
          <strong>⚠️ ${isKo ? "전쟁 시장 핵심 함정 (주의사항)" : "KEY WAR-MARKET PITFALL"}</strong>
          <p>${escapeHtml(pitfallText)}</p>
        </div>
      `
          : ""
      }

      ${(() => {
        const relatedPosts = window.WW3Community?.getPostsForTicker?.(symbol, assetName) || [];
        const commLoaded = Boolean(window.WW3Community);
        const listHtml = relatedPosts.length
          ? relatedPosts
              .map((p) => {
                const stDot = p.stance === "cooked" ? "🔴" : p.stance === "chill" ? "🟢" : "🟡";
                return `
                  <button type="button" class="dossier-comm-row" data-dossier-thread="${escapeHtml(String(p.id))}">
                    <span class="dossier-comm-title">${stDot} ${escapeHtml(p.title)}</span>
                    <span class="dossier-comm-meta">@${escapeHtml(p.author_handle)} · ▲${p.upvotes} · 💬${p.reply_count}</span>
                  </button>
                `;
              })
              .join("")
          : `<div class="dossier-comm-empty">${
              isKo
                ? commLoaded
                  ? `${escapeHtml(assetName)} (${escapeHtml(symbol)})에 대한 첫 번째 워룸 토론을 시작해 보세요.`
                  : "워룸 토론을 시작하려면 오른쪽 버튼을 누르세요."
                : commLoaded
                  ? `No War Room threads on ${escapeHtml(assetName)} (${escapeHtml(symbol)}) yet — start the first tactical debate.`
                  : "Click the button on the right to start a War Room discussion."
            }</div>`;
        return `
      <section class="dossier-comm-box">
        <div class="dossier-comm-head">
          <div>
            <div class="dossier-card-kicker">${isKo ? `04 · 종목 실시간 워룸 토론 (${relatedPosts.length}건)` : `04 · LIVE TICKER WAR ROOM DISCUSSION (${relatedPosts.length})`}</div>
          </div>
          <button type="button" class="btn-chip is-accent" data-dossier-discuss="1">${isKo ? "💬 이 종목 토론 글쓰기 →" : "💬 Start Discussion →"}</button>
        </div>
        <div class="dossier-comm-list">${listHtml}</div>
      </section>
        `;
      })()}

      <p class="dossier-disclaimer">${
        isKo
          ? "면책 고지: 본 분석과 전략 프레임워크는 과거 지정학 위기와 시장 상관관계를 이해하기 위한 교육·정보 제공 목적이며, 특정 금융상품의 매수·매도 또는 투자 자문이 아닙니다."
          : "Disclaimer: This dossier and scenario playbook are for educational and analytical reference only and do not constitute investment, financial, or trading advice."
      }</p>
    `;

    // Render TradingView Lightweight Charts (fallback to SVG if library unavailable)
    if (!state.loadingHistory) {
      const renderedTv = renderTradingViewChart(points, chartMarkerEvents, symbol, quote, cachedHistory?.interval);
      if (!renderedTv) {
        renderChartSvg(points, chartMarkerEvents, symbol, quote);
      }
      if (state._lastCrisisComparison && selectedEvent) {
        renderCrisisCompareChart(state._lastCrisisComparison, selectedEvent);
      }
    }

    // Bind interactive controls inside modal
    el("btn-close-dossier")?.addEventListener("click", () => {
      destroyTvCharts();
      close();
    });

    content.querySelectorAll("[data-dossier-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        open(btn.dataset.dossierNav);
      });
    });

    content.querySelectorAll("[data-range-switch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextRange = btn.dataset.rangeSwitch;
        if (nextRange && nextRange !== state.activeRange) {
          state.activeRange = nextRange;
          loadHistoryAndRender();
        }
      });
    });

    content.querySelectorAll("[data-chart-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextType = btn.dataset.chartType;
        if (nextType && nextType !== state.chartType) {
          state.chartType = nextType;
          renderModalBody();
        }
      });
    });

    el("btn-toggle-vol-bars")?.addEventListener("click", () => {
      state.showVolBars = !state.showVolBars;
      renderModalBody();
    });

    el("btn-cycle-pin-mode")?.addEventListener("click", () => {
      const order = ["dots", "selected", "off"];
      state.pinMode = order[(order.indexOf(state.pinMode) + 1) % order.length];
      renderModalBody();
    });

    el("btn-toggle-ev-expand")?.addEventListener("click", () => {
      state.eventsExpanded = !state.eventsExpanded;
      renderModalBody();
    });

    content.querySelectorAll("[data-ev-theater]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTheater = btn.dataset.evTheater || "ALL";
        if (nextTheater !== state.activeEventTheater) {
          state.activeEventTheater = nextTheater;
          renderModalBody();
        }
      });
    });

    content.querySelectorAll("[data-ev-select]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const evId = btn.dataset.evSelect;
        state.activeEventId = evId;
        const evObj = relevantEvents.find((e) => e.id === evId);
        const isOutside = evObj && points.length > 0 && !isEventWithinPointsRange(evObj, points, cachedHistory?.interval);
        if (isOutside && state.activeRange !== "5y") {
          state.activeRange = "5y";
          loadHistoryAndRender();
        } else {
          renderModalBody();
        }
      });
    });

    content.querySelectorAll("[data-dossier-map]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetZone = btn.dataset.dossierMap || "global";
        close();
        (window.WW3Loader?.ensureMapModule?.() || Promise.resolve()).then(() => {
          window.WW3Map?.focusZone?.(targetZone);
        });
      });
    });

    content.querySelectorAll("[data-dossier-sim]").forEach((btn) => {
      btn.addEventListener("click", () => {
        close();
        window.WW3App?.switchTab?.("simulator");
      });
    });

    content.querySelectorAll("[data-dossier-discuss]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        close();
        try {
          if (!window.WW3Community && window.WW3Loader?.ensureCommunityModule) {
            await window.WW3Loader.ensureCommunityModule();
          }
          window.WW3Community?.openTickerDiscussion?.({
            symbol,
            label: assetName,
            theater: theaterCode,
            priceStr,
            pctStr,
          });
        } catch {
          window.WW3App?.switchTab?.("warroom");
        }
      });
    });

    content.querySelectorAll("[data-dossier-thread]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pid = Number(btn.dataset.dossierThread);
        if (!pid) return;
        close();
        if (!window.WW3Community && window.WW3Loader?.ensureCommunityModule) {
          await window.WW3Loader.ensureCommunityModule();
        }
        window.WW3Community?.openThread?.(pid);
      });
    });

    content.querySelectorAll("[data-dossier-ask-ai]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = isKo
          ? `${assetName} (${symbol})의 최근 변동이 현재 지정학·전쟁 리스크와 어떤 연관이 있나요?`
          : `How is ${assetName} (${symbol}) currently reacting to live geopolitical and war-risk drivers?`;
        close();
        window.WW3App?.switchTab?.("overview");
        window.setTimeout(() => {
          const section = document.getElementById("ai-analyst-section");
          const input = document.getElementById("ai-ask-input");
          const form = document.getElementById("ai-ask-form");
          section?.scrollIntoView?.({ behavior: "smooth", block: "center" });
          if (input) {
            input.value = q;
            input.focus();
          }
          if (form) {
            if (typeof form.requestSubmit === "function") form.requestSubmit();
            else form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
          }
        }, 120);
      });
    });
  }

  function applyLiveTickToOpenDossier(quote, dir) {
    const dialog = el("market-dossier-dialog");
    if (!dialog?.open || !state.activeSymbol || state.loadingHistory) return;
    const symbol = state.activeSymbol;
    const livePrice = Number(quote?.price);
    if (!Number.isFinite(livePrice) || livePrice <= 0) return;

    // 1. Update modal header live price & delta badge in place
    const priceEl = dialog.querySelector(".dossier-live-price");
    if (priceEl) {
      priceEl.textContent = formatPriceForSymbol(livePrice, symbol, quote);
      if (dir === "up" || dir === "down") {
        priceEl.classList.remove("tick-up", "tick-down");
        void priceEl.offsetWidth;
        priceEl.classList.add(dir === "up" ? "tick-up" : "tick-down");
      }
    }
    const badgeEl = dialog.querySelector(".dossier-live-price-box .delta-badge");
    const pctVal = Number(quote?.pct_change);
    if (badgeEl && Number.isFinite(pctVal)) {
      badgeEl.textContent = formatSignedPct(pctVal);
      badgeEl.classList.toggle("is-up", pctVal >= 0);
      badgeEl.classList.toggle("is-down", pctVal < 0);
    }

    // 2. Patch the live candle/bar/area series & volatility bar in place without full re-render
    if (state.tvMainSeries && state.tvLastBar) {
      state.tvLastBar.close = livePrice;
      state.tvLastBar.high = Math.max(state.tvLastBar.high, livePrice);
      state.tvLastBar.low = Math.min(state.tvLastBar.low, livePrice);
      try {
        if (state.chartType === "candle" || state.chartType === "bar") {
          state.tvMainSeries.update({ ...state.tvLastBar });
        } else {
          state.tvMainSeries.update({ time: state.tvLastBar.time, value: livePrice });
        }
      } catch {}

      if (state.tvVolSeries && state.tvPrevClose > 0) {
        const barPct = ((livePrice - state.tvPrevClose) / state.tvPrevClose) * 100;
        try {
          state.tvVolSeries.update({
            time: state.tvLastBar.time,
            value: Number(barPct.toFixed(2)),
            color: barPct >= 0 ? "rgba(239, 68, 68, 0.55)" : "rgba(34, 197, 94, 0.55)",
          });
        } catch {}
      }
    }

    // 3. Keep cached last bar synced so toggling candle/line/bar retains live spot
    const cached = getCachedHistoryEntry(symbol, state.activeRange, true);
    if (cached?.points?.length) {
      const lastPt = cached.points[cached.points.length - 1];
      lastPt.close = livePrice;
      lastPt.high = Number.isFinite(Number(lastPt.high)) ? Math.max(Number(lastPt.high), livePrice) : livePrice;
      lastPt.low = Number.isFinite(Number(lastPt.low)) ? Math.min(Number(lastPt.low), livePrice) : livePrice;
    }
  }

  async function loadHistoryAndRender() {
    const symbol = state.activeSymbol;
    const range = state.activeRange;
    if (!symbol) return;

    state.historyError = null;
    state.isFallbackSparkline = false;

    if (getCachedHistoryEntry(symbol, range, false)) {
      state.loadingHistory = false;
      renderModalBody();
      return;
    }

    state.loadingHistory = true;
    renderModalBody();

    try {
      await fetchMarketHistory(symbol, range);
      if (state.activeSymbol === symbol && state.activeRange === range) {
        state.loadingHistory = false;
        state.isFallbackSparkline = false;
        renderModalBody();
      }
    } catch (err) {
      if (state.activeSymbol === symbol && state.activeRange === range) {
        state.loadingHistory = false;
        state.historyError = err?.message || "Failed";
        state.isFallbackSparkline = true;
        renderModalBody();
      }
    }
  }

  async function open(symbol) {
    if (!symbol) return;
    const dialog = el("market-dossier-dialog");
    if (!dialog) return;

    await Promise.all([ensureDossiersLoaded(), ensureDynamicCrisesLoaded()]);
    state.activeSymbol = symbol;
    state.activeEventId = null;

    if (!dialog.open) {
      dialog.showModal();
    }
    await loadHistoryAndRender();
  }

  function close() {
    destroyTvCharts();
    const dialog = el("market-dossier-dialog");
    if (dialog?.open) {
      dialog.close();
    }
    state.activeSymbol = null;
  }

  function init() {
    const dialog = el("market-dossier-dialog");
    if (dialog) {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) close();
      });
      dialog.addEventListener("cancel", () => {
        destroyTvCharts();
        state.activeSymbol = null;
      });
    }

    // Live tick bridge from app.js (Binance 24/7 WS 1.5s ticks + 45s /api/live-markets polls for all 19 assets)
    window.addEventListener("ww3:tick", (event) => {
      const d = el("market-dossier-dialog");
      if (!d?.open || !state.activeSymbol || state.loadingHistory) return;
      const detail = event?.detail || {};
      if (detail.symbol === state.activeSymbol && detail.quote) {
        applyLiveTickToOpenDossier(detail.quote, detail.dir);
      } else if (Array.isArray(detail.quotes)) {
        const matched = detail.quotes.find((q) => q && q.symbol === state.activeSymbol);
        if (matched) applyLiveTickToOpenDossier(matched, null);
      }
    });

    // Re-render modal smoothly on language or theme switch
    window.addEventListener("ww3:statechange", () => {
      const d = el("market-dossier-dialog");
      if (d?.open && state.activeSymbol && !state.loadingHistory) {
        renderModalBody();
      }
    });
    window.addEventListener("ww3:themechange", () => {
      const d = el("market-dossier-dialog");
      if (d?.open && state.activeSymbol && !state.loadingHistory) {
        renderModalBody();
      }
    });

    // Preload dossier & dynamic crises JSON quietly
    ensureDossiersLoaded();
    ensureDynamicCrisesLoaded();
  }

  window.WW3MarketDossier = {
    open,
    close,
  };

  init();
})();
