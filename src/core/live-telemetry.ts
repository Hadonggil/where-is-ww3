/**
 * WHERE IS WW3? — Live Telemetry Engine (Strict TypeScript)
 * 24/7 WebSocket, SSE Flash Stream, REST Pollers & Alerts.
 */
import type {
  FlashAlertOptions,
  LiveTelemetryDeps,
  LiveTelemetryState,
  MarketQuote,
  SignalItem,
  TensionData,
} from "../../types/contracts.d.ts";

(() => {
  const DATA_URL = "./data/tension.json";
  const ALERT_KEY = "ww3-alerts-enabled";

  let state: LiveTelemetryState | null = null;
  let dirtyTabs = new Set<string>();
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let formatSigned: (v: unknown, suffix?: string) => string = (v, suffix = "") =>
    `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let formatMarketPrice: (q: MarketQuote) => string = (q) => String(q?.price ?? "--");
  let buildMiniSparklineSvg: (values: number[], color?: string, width?: number, height?: number) => string = () => "";
  let getStageForScore: (score: number) => number = () => 1;
  let detectActiveThreatAlerts: (data: TensionData | null, supplies: unknown) => unknown[] = () => [];
  let playTacSound: (kind: string) => void = () => {};
  let updateAlertToggleUi: () => void = () => {};
  let recalculateLiveScore: (source: string) => { score: number } | null | undefined | void = () => {};
  let switchTab: (tabName: string) => void = () => {};
  let flushTabRender: (tabName: string) => void = () => {};
  let renderAll: () => void = () => {};
  let renderHero: () => void = () => {};
  let renderMarkers: () => void = () => {};
  let renderPillarBreakdown: () => void = () => {};
  let renderMarketTape: () => void = () => {};
  let renderSignals: () => void = () => {};
  let renderTrendingTopics: () => void = () => {};
  let renderTheatersAndChannels: () => void = () => {};
  let renderWarMarketsBoard: () => void = () => {};
  let renderSurvivalPrep: () => void = () => {};
  let renderEmbassyMonitor: () => void = () => {};

  function fireBreakingAlert({
    id = "",
    title = "",
    body = "",
    ctaLabel = "",
    targetTab = "prep",
    autoDismissMs = 8500,
    force = false,
  }: FlashAlertOptions = {}): void {
    if (!state) return;
    if (!force && !state.alertsEnabled) return;
    if (!force && id && state.notifiedAlertKeys.has(id)) return;
    if (id) state.notifiedAlertKeys.add(id);
    if (!String(id).startsWith("toggle-off-")) {
      playTacSound("alert");
    }

    const stack = el("flash-toast-stack");
    if (stack) {
      while (stack.children.length >= 3) {
        stack.firstElementChild?.remove();
      }
      const toast = document.createElement("div");
      toast.className = "flash-alert-toast";
      const safeTitle = escapeHtml(title || "WHERE IS WW3?");
      const safeBody = escapeHtml(body || "");
      const hasCta = Boolean(ctaLabel);
      toast.innerHTML = `
        <div class="toast-head">
          <strong class="toast-title">${safeTitle}</strong>
          <button type="button" class="toast-close" aria-label="Close alert">×</button>
        </div>
        ${safeBody ? `<p class="toast-body">${safeBody}</p>` : ""}
        ${
          hasCta
            ? `<div class="toast-actions"><button type="button" class="btn-chip is-accent toast-cta">${escapeHtml(ctaLabel)}</button></div>`
            : ""
        }
      `;
      toast.querySelector(".toast-close")?.addEventListener("click", () => toast.remove());
      toast.querySelector(".toast-cta")?.addEventListener("click", () => {
        if (targetTab === "prep" && state) {
          const alerts = detectActiveThreatAlerts(state.data, state.supplies);
          if (alerts.length > 0) state.prepFilterStage = "threat";
          renderSurvivalPrep();
        }
        switchTab(targetTab);
        toast.remove();
      });
      stack.appendChild(toast);
      if (autoDismissMs > 0) {
        window.setTimeout(() => {
          toast.remove();
        }, autoDismissMs);
      }
    }

    if (state.alertsEnabled && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body, tag: id || "ww3-live-alert" });
      } catch {
        // Ignore browser Notification runtime restrictions
      }
    }
  }

  function toggleBreakingAlerts(): void {
    if (!state) return;
    state.alertsEnabled = !state.alertsEnabled;
    localStorage.setItem(ALERT_KEY, state.alertsEnabled ? "1" : "0");
    updateAlertToggleUi();
    const isKo = state.lang === "ko";

    if (state.alertsEnabled) {
      if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => "denied");
      }
      const activeAlerts = detectActiveThreatAlerts(state.data, state.supplies);
      const countMsg =
        activeAlerts.length > 0
          ? isKo
            ? `현재 실시간 위협 ${activeAlerts.length}건 감지 중 · 신규 HIGH 속보 및 DEFCON 단계 상승 시 즉시 알림이 표시됩니다.`
            : `${activeAlerts.length} active threat(s) detected · Instant alerts armed for new HIGH dispatches & DEFCON shifts.`
          : isKo
            ? "신규 HIGH 속보 및 위기 단계 상승 시 즉시 브라우저·화면 알림으로 알려드립니다."
            : "Instant alerts armed for new HIGH dispatches & DEFCON stage shifts.";
      fireBreakingAlert({
        id: `toggle-on-${Date.now()}`,
        title: isKo ? "실시간 위기·속보 알림 활성화" : "Live Breaking Alerts Enabled",
        body: countMsg,
        ctaLabel:
          activeAlerts.length > 0
            ? isKo
              ? "위협 맞춤 대비 보기"
              : "Open Targeted Prep"
            : "",
        targetTab: "prep",
        autoDismissMs: 7000,
        force: true,
      });
    } else {
      fireBreakingAlert({
        id: `toggle-off-${Date.now()}`,
        title: isKo ? "실시간 속보 알림 해제" : "Live Breaking Alerts Paused",
        body: isKo ? "다시 켜려면 상단 [속보 알림] 버튼을 클릭하세요." : "Click ALERTS in the header anytime to re-enable.",
        ctaLabel: "",
        autoDismissMs: 3500,
        force: true,
      });
    }
  }

  function updateDocumentTitle(activeScore: number, hasSim?: boolean): void {
    if (!Number.isFinite(activeScore)) return;
    if (hasSim) {
      document.title = `[SIM ${activeScore.toFixed(1)}/100] WHERE IS WW3?`;
      return;
    }
    const d24 = Number(state?.data?.overall?.delta_24h || 0);
    const arrow = d24 > 0.05 ? "▲" : d24 < -0.05 ? "▼" : "•";
    document.title = `[IDX ${activeScore.toFixed(1)}/100 ${arrow}] WHERE IS WW3? — Global Readiness OS`;
  }

  function updateLiveStatusUi(): void {
    if (!state) return;
    const dot = el("live-stream-dot");
    const txt = el("live-stream-text");
    const pill = el("live-stream-pill");
    if (!dot || !txt) return;
    const isKo = state.lang === "ko";
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      dot.classList.remove("is-ws");
      dot.classList.add("is-poll");
      if (pill) pill.classList.add("is-offline");
      txt.textContent = isKo ? "오프라인 · 대비 모드" : "OFFLINE · READY";
      return;
    }
    if (pill) pill.classList.remove("is-offline");
    const isLiveStream = state.wsConnected || state.sseConnected;
    dot.classList.toggle("is-ws", isLiveStream);
    dot.classList.toggle("is-poll", !isLiveStream);

    const secAgo = state.lastSyncAt ? Math.max(0, Math.floor((Date.now() - state.lastSyncAt) / 1000)) : 0;
    if (state.sseConnected && state.wsConnected) {
      txt.textContent = isKo ? `SSE+WS 24/7 · ${secAgo}초 전` : `SSE+WS 24/7 · ${secAgo}s ago`;
    } else if (state.sseConnected) {
      txt.textContent = isKo ? `SSE 푸시 · ${secAgo}초 전` : `SSE PUSH · ${secAgo}s ago`;
    } else if (state.wsConnected) {
      txt.textContent = isKo ? `24/7 실시간 · ${secAgo}초 전` : `LIVE 24/7 · ${secAgo}s ago`;
    } else {
      txt.textContent = isKo ? `실시간 동기화 · ${secAgo}초 전` : `LIVE SYNC · ${secAgo}s ago`;
    }
  }

  function triggerSymbolFlash(symbol: string, dir?: "up" | "down" | null): void {
    if (!dir || !state) return;
    const st = state;
    st.flashSymbols.set(symbol, dir);
    window.setTimeout(() => {
      if (st.flashSymbols.get(symbol) === dir) {
        st.flashSymbols.delete(symbol);
      }
      document.querySelectorAll(`[data-ticker-sym="${symbol}"], [data-card-sym="${symbol}"]`).forEach((node) => {
        node.classList.remove("tick-flash-up", "tick-flash-down");
      });
    }, 950);
  }

  function patchSingleQuoteInDom(q: MarketQuote, dir?: "up" | "down" | null): void {
    const sign = q.pct_change >= 0 ? "+" : "";
    const isUp = q.pct_change >= 0;
    const priceStr = formatMarketPrice(q);
    const pctText = `${sign}${Number(q.pct_change).toFixed(2)}%`;

    document.querySelectorAll<HTMLElement>(`[data-ticker-sym="${q.symbol}"]`).forEach((node) => {
      const strongEl = node.querySelector("strong");
      const pctEl = node.querySelector(".ticker-pct");
      if (strongEl) strongEl.textContent = priceStr;
      if (pctEl) {
        pctEl.textContent = pctText;
        pctEl.className = `ticker-pct ${isUp ? "ticker-up" : "ticker-down"}`;
      }
      if (dir) {
        node.classList.remove("tick-flash-up", "tick-flash-down");
        void node.offsetWidth;
        node.classList.add(dir === "up" ? "tick-flash-up" : "tick-flash-down");
      }
    });

    document.querySelectorAll<HTMLElement>(`[data-card-sym="${q.symbol}"]`).forEach((card) => {
      const priceEl = card.querySelector(".market-card-price");
      const badgeEl = card.querySelector(".delta-badge");
      if (priceEl) priceEl.textContent = priceStr;
      if (badgeEl) {
        badgeEl.textContent = pctText;
        badgeEl.className = `delta-badge ${isUp ? "is-up" : "is-down"}`;
      }
      const sparkWrap = card.querySelector(".market-spark-wrap");
      if (sparkWrap && Array.isArray(q.sparkline) && q.sparkline.length >= 2) {
        sparkWrap.innerHTML = `<span class="mono-tag">14D</span>${buildMiniSparklineSvg(q.sparkline, isUp ? "var(--accent)" : "var(--green)", 88, 24)}`;
      }
      if (dir) {
        card.classList.remove("tick-flash-up", "tick-flash-down");
        void card.offsetWidth;
        card.classList.add(dir === "up" ? "tick-flash-up" : "tick-flash-down");
      }
    });

    if (q.symbol === "BZ=F" || q.symbol === "GC=F" || q.symbol === "PAXG-USD") {
      const tape = state?.data?.market_tape || [];
      const brent = tape.find((x) => x.symbol === "BZ=F");
      const gold = tape.find((x) => x.symbol === "GC=F") || tape.find((x) => x.symbol === "PAXG-USD");
      const mktValEl = el("pulse-market-val");
      const mktSubEl = el("pulse-market-sub");
      if (brent && gold && mktValEl && mktSubEl) {
        const isKo = state?.lang === "ko";
        mktValEl.textContent = isKo
          ? `유가 $${brent.price.toFixed(1)} · 금 $${Math.round(gold.price)}`
          : `Oil $${brent.price.toFixed(1)} · Gold $${Math.round(gold.price)}`;
        mktSubEl.textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
      }
    }
  }

  const ALWAYS_24X7_SYMBOLS = new Set(["BTC-USD", "PAXG-USD"]);

  function isWeekendMarketClosed(dateObj: Date = new Date()): boolean {
    const utcDay = dateObj.getUTCDay();
    const utcHour = dateObj.getUTCHours();
    return utcDay === 6 || (utcDay === 5 && utcHour >= 22) || (utcDay === 0 && utcHour < 22);
  }

  function applyLiveQuotesPayload(liveQuotes: MarketQuote[], _liveMarketRaw?: number): void {
    if (!state?.data || !Array.isArray(liveQuotes) || !liveQuotes.length) return;
    const prevBySym = new Map((state.data.market_tape || []).map((q) => [q.symbol, q]));
    const weekendClosed = isWeekendMarketClosed();
    const isSeeded = Boolean(state.initialMarketsSeeded);
    let non247Changed = false;
    let anyMoved = false;

    const mergedQuotes = liveQuotes.map((q) => {
      const prev = prevBySym.get(q.symbol);
      const is247 = ALWAYS_24X7_SYMBOLS.has(q.symbol);
      if (is247 && state!.wsConnected && prev && Number.isFinite(prev.price)) {
        return { ...q, price: prev.price, pct_change: prev.pct_change, sparkline: prev.sparkline };
      }
      if (weekendClosed && isSeeded && !is247 && prev && Number.isFinite(prev.price)) {
        return prev;
      }
      const moved = Boolean(prev && Number.isFinite(prev.price) && Math.abs(Number(q.price) - Number(prev.price)) > 1e-6);
      if (moved && prev) {
        anyMoved = true;
        if (!is247) non247Changed = true;
        if (isSeeded && (is247 || !weekendClosed)) {
          triggerSymbolFlash(q.symbol, q.price > prev.price ? "up" : "down");
        }
      }
      return q;
    });

    state.data.market_tape = mergedQuotes;
    if (isSeeded && !anyMoved) {
      return;
    }

    const prevScore = Number(state.data.overall?.score || 0);
    const prevStage = getStageForScore(prevScore);

    recalculateLiveScore("markets");
    const nextScore = Number(state.data.overall?.score || prevScore);
    const scoreChanged = Math.abs(nextScore - prevScore) >= 0.05;

    renderMarketTape();
    if (!isSeeded || scoreChanged || state.activeTab === "overview") {
      renderHero();
    }
    ["overview", "markets", "prep", "map"].forEach((t) => dirtyTabs.add(t));
    if (state.activeTab === "markets") {
      if (!weekendClosed || !isSeeded || non247Changed) {
        renderWarMarketsBoard();
      } else {
        for (const q of mergedQuotes) {
          if (ALWAYS_24X7_SYMBOLS.has(q.symbol)) {
            patchSingleQuoteInDom(q, state.flashSymbols.get(q.symbol) || null);
          }
        }
      }
      dirtyTabs.delete("markets");
    } else if (state.activeTab === "overview") {
      renderMarkers();
      renderTheatersAndChannels();
      dirtyTabs.delete("overview");
    } else if (state.activeTab === "prep" || state.activeTab === "map") {
      flushTabRender(state.activeTab);
    }
    window.dispatchEvent(new CustomEvent("ww3:tick", { detail: { quotes: mergedQuotes } }));

    const nextStage = getStageForScore(nextScore);
    if (state.initialMarketsSeeded && state.alertsEnabled) {
      const isKo = state.lang === "ko";
      if (nextStage > prevStage) {
        fireBreakingAlert({
          id: `stage-up-${nextStage}`,
          title: isKo
            ? `위기 지수 ${nextScore.toFixed(1)}% 돌파 (STAGE ${nextStage})`
            : `Outbreak Index Crossed ${nextScore.toFixed(1)}% (STAGE ${nextStage})`,
          body: isKo
            ? "생존 프로토콜 단계가 격상되었습니다. 맞춤 생존 물품과 대피 지침을 확인하세요."
            : "Civilian survival readiness stage elevated. Check newly unlocked priority supplies.",
          ctaLabel: isKo ? "생존 키트 확인" : "Check Survival Kit",
          targetTab: "prep",
        });
      } else if (state.sessionBaselineScore !== null && nextScore - state.sessionBaselineScore >= 1.5) {
        fireBreakingAlert({
          id: `surge-${Math.round(nextScore * 2)}`,
          title: isKo
            ? `실시간 지수 급등 (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`
            : `Live Index Surge (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`,
          body: isKo
            ? `현재 개전 지수 ${nextScore.toFixed(1)}% 도달. 주요 시장 및 첩보 변동 원인을 확인하세요.`
            : `Outbreak Index reached ${nextScore.toFixed(1)}%. Inspect Top Drivers & market stress.`,
          ctaLabel: isKo ? "현황 확인" : "View Status",
          targetTab: "overview",
        });
      }
    }
    state.initialMarketsSeeded = true;
  }

  function apply24x7Tick(symbol: string, spotPrice: number, openPrice24h?: number): void {
    if (!state?.data?.market_tape || !Number.isFinite(spotPrice) || spotPrice <= 0) return;
    const item = state.data.market_tape.find((q) => q.symbol === symbol);
    if (!item) return;
    const oldPrice = Number(item.price || 0);
    const roundedSpot = Math.round(spotPrice * 100) / 100;
    if (roundedSpot === oldPrice) return;

    const refClose = Number(item.prev_close || openPrice24h || roundedSpot);
    item.price = roundedSpot;
    if (refClose > 0) {
      item.pct_change = Math.round(((roundedSpot - refClose) / refClose) * 10000) / 100;
    }
    if (Array.isArray(item.sparkline) && item.sparkline.length > 0) {
      item.sparkline[item.sparkline.length - 1] = roundedSpot;
    }
    const nowMs = Date.now();
    state.lastSyncAt = nowMs;
    const dir: "up" | "down" = roundedSpot > oldPrice ? "up" : "down";
    triggerSymbolFlash(symbol, dir);
    patchSingleQuoteInDom(item, dir);
    window.dispatchEvent(new CustomEvent("ww3:tick", { detail: { symbol, quote: item, dir } }));
    if (nowMs - (state.lastWsRecalcAt || 0) >= 60000) {
      state.lastWsRecalcAt = nowMs;
      const prevScore = Number(state.data.overall?.score ?? 0);
      const res = recalculateLiveScore("ws");
      if (res && Math.abs(res.score - prevScore) >= 0.1) {
        renderHero();
        renderMarkers();
      }
    }
    updateLiveStatusUi();
  }

  async function pollBinanceRestFallback(): Promise<void> {
    if (!state || state.wsConnected || document.visibilityState === "hidden") return;
    try {
      const res = await fetch(
        "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D",
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const rows = (await res.json()) as Array<{ symbol: string; lastPrice: string; openPrice: string }>;
      const mapSym: Record<string, string> = { BTCUSDT: "BTC-USD", PAXGUSDT: "PAXG-USD" };
      for (const row of rows || []) {
        const mapped = mapSym[row.symbol];
        if (mapped) apply24x7Tick(mapped, Number(row.lastPrice), Number(row.openPrice));
      }
    } catch {
      // Ignore transient fallback failures
    }
  }

  function startWsFallbackPolling(): void {
    if (!state) return;
    if (state.wsFallbackTimer) window.clearInterval(state.wsFallbackTimer);
    state.wsFallbackTimer = window.setInterval(pollBinanceRestFallback, 20000);
  }

  function stopWsFallbackPolling(): void {
    if (!state) return;
    if (state.wsFallbackTimer) {
      window.clearInterval(state.wsFallbackTimer);
      state.wsFallbackTimer = null;
    }
  }

  function connect24x7BinanceStream(): void {
    if (!state) return;
    if (state.wsReconnectTimer) {
      window.clearTimeout(state.wsReconnectTimer);
      state.wsReconnectTimer = null;
    }
    if (typeof window.WebSocket === "undefined") {
      startWsFallbackPolling();
      return;
    }
    try {
      if (state.wsInstance && state.wsInstance.readyState <= 1) {
        state.wsInstance.close();
      }
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/paxgusdt@miniTicker");
      state.wsInstance = ws;
      ws.onopen = () => {
        if (!state) return;
        state.wsConnected = true;
        stopWsFallbackPolling();
        if (!state.lastSyncAt) state.lastSyncAt = Date.now();
        updateLiveStatusUi();
      };
      ws.onmessage = (evt: MessageEvent<string>) => {
        if (!state) return;
        try {
          const msg = JSON.parse(evt.data) as { data?: { s?: string; c?: string; o?: string } };
          const d = msg?.data;
          if (!d?.s || !d?.c) return;
          const mapped = d.s === "BTCUSDT" ? "BTC-USD" : d.s === "PAXGUSDT" ? "PAXG-USD" : null;
          if (!mapped) return;
          state.liveTickQueue.set(mapped, { price: Number(d.c), open: Number(d.o) });
        } catch {
          // Ignore malformed WS message
        }
      };
      ws.onclose = () => {
        if (!state) return;
        state.wsConnected = false;
        updateLiveStatusUi();
        startWsFallbackPolling();
        if (!state.wsReconnectTimer) {
          state.wsReconnectTimer = window.setTimeout(connect24x7BinanceStream, 12000);
        }
      };
      ws.onerror = () => {
        ws.close();
      };
    } catch {
      state.wsConnected = false;
    }
  }

  function ingestFlashSignals(incoming: SignalItem[], { triggerAlerts = true }: { triggerAlerts?: boolean } = {}): number {
    if (!state?.data || !Array.isArray(incoming) || incoming.length === 0) return 0;
    const existing = Array.isArray(state.data.signals) ? state.data.signals : [];
    const existingKeys = new Set(
      existing.map((s) => s.id || s.url || String(s.title || "").toLowerCase().slice(0, 80))
    );
    const added: SignalItem[] = [];
    for (const raw of incoming) {
      if (!raw || !raw.title) continue;
      const key = raw.id || raw.url || String(raw.title).toLowerCase().slice(0, 80);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      added.push(raw);
      if (raw.id) {
        state.seenSignalIds.add(raw.id);
        if (triggerAlerts) state.newSignalIds.add(raw.id);
      }
    }
    if (added.length === 0) return 0;
    state.data.signals = [...added, ...existing].slice(0, 120);
    state.lastSyncAt = Date.now();
    recalculateLiveScore("flash");
    renderHero();
    renderPillarBreakdown();
    renderSignals();
    updateLiveStatusUi();

    if (triggerAlerts) {
      const isKo = state.lang === "ko";
      for (const sig of added.slice(0, 2)) {
        const sev = String(sig.impact || sig.severity || "").toUpperCase();
        const vSt = String(sig.verification_status || "").toUpperCase();
        if (vSt === "UNVERIFIED_RUMOR") continue;
        if (sev === "HIGH" || sig.transport === "air_raid") {
          fireBreakingAlert({
            id: `flash-${sig.id || sig.title.slice(0, 40)}`,
            title: isKo
              ? `플래시 속보 · ${sig.source || "OSINT"}`
              : `FLASH ALERT · ${sig.source || "OSINT"}`,
            body: sig.title,
            ctaLabel: isKo ? "첩보 피드 보기" : "View Intel Feed",
            targetTab: "intel",
          });
        }
      }
    }
    return added.length;
  }

  function getWorkerBaseUrl(): string {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qWorker = qs.get("worker");
      if (qWorker === "off") {
        localStorage.removeItem("ww3_worker_url");
      } else if (qWorker && /^https?:\/\//i.test(qWorker)) {
        const clean = qWorker.replace(/\/+$/, "");
        localStorage.setItem("ww3_worker_url", clean);
        return clean;
      }
      if (typeof window.WW3_WORKER_URL === "string" && /^https?:\/\//i.test(window.WW3_WORKER_URL)) {
        return window.WW3_WORKER_URL.replace(/\/+$/, "");
      }
      const meta = document.querySelector('meta[name="ww3-worker-url"]')?.getAttribute("content")?.trim() || "";
      if (meta && /^https?:\/\//i.test(meta)) {
        return meta.replace(/\/+$/, "");
      }
      const saved = localStorage.getItem("ww3_worker_url") || "";
      if (saved && /^https?:\/\//i.test(saved)) {
        return saved.replace(/\/+$/, "");
      }
    } catch {
      // Ignore storage/URL parsing errors
    }
    return "";
  }

  function connectFlashEventStream(): void {
    if (!state) return;
    const workerBase = getWorkerBaseUrl();
    if ((!state.liveApiSupported && !workerBase) || typeof window.EventSource === "undefined") return;
    if (state.sseInstance) {
      try {
        state.sseInstance.close();
      } catch {
        // ignore
      }
      state.sseInstance = null;
    }
    try {
      const streamUrl = workerBase ? `${workerBase}/api/stream` : "./api/stream";
      const es = new EventSource(streamUrl);
      state.sseInstance = es;
      es.onopen = () => {
        if (!state) return;
        state.sseConnected = true;
        state.sseRetryDelayMs = 5000;
        state.lastSyncAt = Date.now();
        updateLiveStatusUi();
      };
      es.addEventListener("snapshot", (evt) => {
        if (!state) return;
        try {
          const payload = JSON.parse((evt as MessageEvent<string>).data) as {
            telemetry?: unknown;
            recent_flash?: SignalItem[];
          };
          if (payload?.telemetry) state.flashTelemetry = payload.telemetry;
          state.lastSyncAt = Date.now();
          if (Array.isArray(payload?.recent_flash) && payload.recent_flash.length > 0) {
            ingestFlashSignals(payload.recent_flash, { triggerAlerts: false });
          } else {
            renderPillarBreakdown();
          }
          updateLiveStatusUi();
          window.dispatchEvent(new CustomEvent("ww3:telemetry"));
        } catch {
          // Ignore malformed SSE snapshot
        }
      });
      es.addEventListener("telemetry", (evt) => {
        if (!state) return;
        try {
          const payload = JSON.parse((evt as MessageEvent<string>).data) as unknown;
          if (payload) state.flashTelemetry = payload;
          state.lastSyncAt = Date.now();
          renderPillarBreakdown();
          updateLiveStatusUi();
          window.dispatchEvent(new CustomEvent("ww3:telemetry"));
        } catch {
          // Ignore malformed SSE telemetry
        }
      });
      es.addEventListener("flash", (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent<string>).data) as { signal?: SignalItem };
          if (payload?.signal) {
            ingestFlashSignals([payload.signal], { triggerAlerts: true });
          }
        } catch {
          // Ignore malformed SSE flash
        }
      });
      es.addEventListener("heartbeat", () => {
        if (state) state.lastSyncAt = Date.now();
      });
      es.onerror = () => {
        if (!state) return;
        state.sseConnected = false;
        updateLiveStatusUi();
        try {
          es.close();
        } catch {
          // ignore
        }
        if (state.sseInstance === es) state.sseInstance = null;
        const delay = Math.min(60000, state.sseRetryDelayMs || 5000);
        state.sseRetryDelayMs = Math.min(60000, delay * 2);
        window.setTimeout(connectFlashEventStream, delay);
      };
    } catch {
      state.sseConnected = false;
    }
  }

  function matchSignalPrepTarget(sig: Partial<SignalItem> | null | undefined) {
    if (!sig) return null;
    const hay = `${sig.title || ""} ${sig.title_ko || ""} ${sig.summary || ""} ${sig.summary_ko || ""} ${sig.theater || ""}`.toLowerCase();
    if (/(nuclear|cbrn|chemical|radiation|fallout|uranium|icbm|nuke|핵|방사능|화생방|낙진|우라늄)/i.test(hay)) {
      return { packId: "pack_cbrn", itemId: "respirator_mask", ko: "화생방 장비", en: "CBRN Gear" };
    }
    if (/(cyber|blackout|grid|power\s?outage|telecom|cable|subsea|gps|jamming|사이버|정전|전력망|통신|해저케이블|재밍)/i.test(hay)) {
      return { packId: "pack_edc", itemId: "crank_radio", ko: "비상 통신", en: "Comms Gear" };
    }
    if (/(hormuz|blockade|shipping|tanker|oil|supply\s?chain|sanction|port|호르무즈|봉쇄|유조선|해상|공급망|물류|원유)/i.test(hay)) {
      return { packId: "pack_family", itemId: "shelf_food", ko: "비축 식량", en: "Stockpile" };
    }
    if (/(missile|airstrike|drone|strike|evac|shelter|artillery|bomb|미사일|공습|드론|포격|대피|폭격|방공호)/i.test(hay)) {
      return { packId: "pack_cbrn", itemId: "gobag_pack", ko: "대피 장비", en: "Evac Gear" };
    }
    return { packId: "pack_edc", itemId: "gobag_pack", ko: "대응 장비", en: "Gear" };
  }

  function buildSignalPrepBtnHtml(sig: Partial<SignalItem> | null | undefined, isKo: boolean): string {
    const t = matchSignalPrepTarget(sig);
    if (!t) return "";
    return `<button class="discuss-sig-btn is-prep-link" type="button" data-sig-prep-pack="${escapeHtml(t.packId)}" data-sig-prep-item="${escapeHtml(t.itemId)}">${isKo ? `${t.ko} →` : `${t.en} →`}</button>`;
  }

  async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  }

  async function pollLiveMarketsAndData(force = false): Promise<void> {
    if (!state) return;
    if (!force && document.visibilityState === "hidden") return;
    if (state.isSyncing) return;
    state.isSyncing = true;
    const refreshBtn = el("btn-refresh-now");
    refreshBtn?.classList.add("is-spinning");

    try {
      const nowMs = Date.now();
      const needFullJson = force || nowMs - state.lastFullFetchAt >= 180000;
      if (needFullJson) {
        const res = await fetchWithTimeout(DATA_URL, { cache: "no-store" }, 8000);
        if (res.ok) {
          const nextData = (await res.json()) as TensionData;
          const prevData = state.data;
          const snapshotChanged =
            !prevData ||
            nextData?.updated_at !== prevData?.updated_at ||
            (nextData?.signals?.length || 0) !== (prevData?.signals?.length || 0) ||
            Number(nextData?.overall?.score || 0) !== Number(prevData?.overall?.score || 0);
          state.lastFullFetchAt = nowMs;
          state.lastSyncAt = nowMs;
          if (snapshotChanged) {
            state.data = nextData;
            state.initialDeltaBaseScore = null;
            recalculateLiveScore("snapshot");
            renderAll();
          }
        }
      }

      const skipWeekendPoll = state.initialMarketsSeeded && isWeekendMarketClosed() && !force;
      if (state.liveApiSupported && !skipWeekendPoll) {
        const mktUrl = force ? "./api/live-markets?fresh=1" : "./api/live-markets";
        const mktRes = await fetchWithTimeout(mktUrl, { cache: "no-store" }, 8000);
        if (mktRes.status === 404) {
          state.liveApiSupported = false;
        } else if (mktRes.ok) {
          const mktJson = (await mktRes.json()) as { ok?: boolean; quotes?: MarketQuote[]; market_raw?: number };
          if (mktJson?.ok && Array.isArray(mktJson.quotes)) {
            state.lastSyncAt = Date.now();
            applyLiveQuotesPayload(mktJson.quotes, Number(mktJson.market_raw));
          }
        }
      }
      updateLiveStatusUi();
    } catch {
      // Preserve last good snapshot cleanly on transient network drop
    } finally {
      state.isSyncing = false;
      window.setTimeout(() => refreshBtn?.classList.remove("is-spinning"), 400);
    }
  }

  async function pollLiveIntel(force = false): Promise<void> {
    if (!state) return;
    if (!force && document.visibilityState === "hidden") return;
    if (!state.liveIntelApiSupported || !state.data) return;
    try {
      const intelUrl = force ? "./api/live-intel?fresh=1" : "./api/live-intel";
      const res = await fetchWithTimeout(intelUrl, { cache: "no-store" }, 8000);
      if (res.status === 404) {
        state.liveIntelApiSupported = false;
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok?: boolean;
        fresh_signals?: SignalItem[];
        trending_topics?: TensionData["trending_topics"];
        prediction_markets?: TensionData["prediction_markets"];
        seismic_events?: TensionData["seismic_events"];
        live_crises?: TensionData["live_crises"];
        embassy_status?: Record<string, unknown>;
        updated_at?: string;
      };
      if (!json?.ok) return;

      const fresh = Array.isArray(json.fresh_signals) ? json.fresh_signals : [];
      const merged: SignalItem[] = [];
      if (fresh.length > 0) {
        const prev = state.data.signals || [];
        const seenKeys = new Set(
          prev.map((s) => (s.url && s.url !== "#" ? s.url : s.title || "").toLowerCase())
        );
        const seenPrefixes = new Set(prev.map((s) => String(s.title || "").toLowerCase().slice(0, 60)));
        for (const item of fresh) {
          const k = (item.url && item.url !== "#" ? item.url : item.title || "").toLowerCase();
          const pref = String(item.title || "").toLowerCase().slice(0, 60);
          if (!seenKeys.has(k) && !seenPrefixes.has(pref)) {
            if (!state.seenSignalIds.has(item.id)) {
              state.newSignalIds.add(item.id);
              state.seenSignalIds.add(item.id);
            }
            seenKeys.add(k);
            seenPrefixes.add(pref);
            merged.push(item);
          }
        }
        state.data.signals = [...merged, ...prev].slice(0, 80);
      }
      let intelChanged = merged.length > 0;
      if (Array.isArray(json.trending_topics) && json.trending_topics.length > 0) {
        const prevSig = JSON.stringify((state.data.trending_topics || []).map((t) => `${t.id}:${t.mentions || 0}`));
        const nextSig = JSON.stringify(json.trending_topics.map((t) => `${t.id}:${t.mentions || 0}`));
        if (prevSig !== nextSig) {
          state.data.trending_topics = json.trending_topics;
          intelChanged = true;
        }
      }
      if (Array.isArray(json.prediction_markets) && json.prediction_markets.length > 0) {
        const prevSig = JSON.stringify(
          (state.data.prediction_markets || []).map((m) => `${m.id || m.slug || m.title}:${m.yes_pct ?? m.prob ?? ""}`)
        );
        const nextSig = JSON.stringify(
          json.prediction_markets.map((m) => `${m.id || m.slug || m.title}:${m.yes_pct ?? m.prob ?? ""}`)
        );
        if (prevSig !== nextSig) {
          state.data.prediction_markets = json.prediction_markets;
          intelChanged = true;
        }
      }
      if (Array.isArray(json.seismic_events) && json.seismic_events.length > 0) {
        if ((state.data.seismic_events || []).length !== json.seismic_events.length) {
          intelChanged = true;
        }
        state.data.seismic_events = json.seismic_events;
      }
      if (Array.isArray(json.live_crises) && json.live_crises.length > 0) {
        const prevLive = Array.isArray(state.data.live_crises) ? state.data.live_crises : [];
        const byKey = new Map<string, NonNullable<TensionData["live_crises"]>[number]>();
        for (const ev of [...prevLive, ...json.live_crises]) {
          if (!ev?.date) continue;
          const k = ev.id || `${ev.date}|${ev.theater || "GLOBAL"}`;
          byKey.set(k, ev);
        }
        const nextLive = Array.from(byKey.values()).slice(-24);
        if (nextLive.length !== prevLive.length) intelChanged = true;
        state.data.live_crises = nextLive;
      }
      if (json.embassy_status && typeof json.embassy_status === "object") {
        if (JSON.stringify(state.embassyStatus || {}) !== JSON.stringify(json.embassy_status)) {
          state.embassyStatus = json.embassy_status;
          intelChanged = true;
        }
      }
      if (json.updated_at) state.data.updated_at = json.updated_at;
      state.lastSyncAt = Date.now();
      if (state.initialIntelSeeded && !intelChanged) {
        updateLiveStatusUi();
        return;
      }
      const prevScore = Number(state.data.overall?.score || 0);
      recalculateLiveScore("intel");
      const nextScore = Number(state.data.overall?.score || prevScore);
      const scoreChanged = Math.abs(nextScore - prevScore) >= 0.05;

      ["overview", "signals", "markets", "prep", "map"].forEach((t) => dirtyTabs.add(t));
      renderTrendingTopics();
      if (!state.initialIntelSeeded || scoreChanged || state.activeTab === "overview") {
        renderHero();
      }
      if (state.activeTab === "overview") {
        renderMarkers();
        renderTheatersAndChannels();
        renderEmbassyMonitor();
        dirtyTabs.delete("overview");
      } else {
        flushTabRender(state.activeTab);
      }
      updateLiveStatusUi();
      if (state.initialIntelSeeded && state.alertsEnabled) {
        const topHigh = merged.find((s) => s.impact === "HIGH");
        if (topHigh) {
          const isKo = state.lang === "ko";
          fireBreakingAlert({
            id: `sig-${topHigh.id}`,
            title: isKo ? `신규 긴급 첩보 (${topHigh.source_name || "LIVE"})` : `New HIGH Dispatch (${topHigh.source_name || "LIVE"})`,
            body: topHigh.title || "",
            ctaLabel: isKo ? "실시간 징후 보기" : "Open Intel Feed",
            targetTab: "signals",
          });
        }
      }
      state.initialIntelSeeded = true;
      window.dispatchEvent(new CustomEvent("ww3:statechange"));
    } catch {
      // Ignore transient live-intel network issues
    }
  }

  async function pollLiveSensors(force = false): Promise<void> {
    if (!state) return;
    if (!force && document.visibilityState === "hidden") return;
    if (!state.liveIntelApiSupported || !state.data) return;
    try {
      const url = force ? "./api/live-sensors?fresh=1" : "./api/live-sensors";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; physical_sensors?: Record<string, unknown> };
      if (!json?.ok || !json.physical_sensors) return;
      state.data.physical_sensors = json.physical_sensors;
      recalculateLiveScore("sensors");
      renderHero();
      renderMarkers();
      renderTheatersAndChannels();
    } catch {
      // Ignore transient physical sensor network issues
    }
  }

  function init(deps: LiveTelemetryDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.dirtyTabs) dirtyTabs = deps.dirtyTabs;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.formatMarketPrice) formatMarketPrice = deps.formatMarketPrice;
    if (deps.buildMiniSparklineSvg) buildMiniSparklineSvg = deps.buildMiniSparklineSvg;
    if (deps.getStageForScore) getStageForScore = deps.getStageForScore;
    if (deps.detectActiveThreatAlerts) detectActiveThreatAlerts = deps.detectActiveThreatAlerts;
    if (deps.playTacSound) playTacSound = deps.playTacSound;
    if (deps.updateAlertToggleUi) updateAlertToggleUi = deps.updateAlertToggleUi;
    if (deps.recalculateLiveScore) recalculateLiveScore = deps.recalculateLiveScore;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.flushTabRender) flushTabRender = deps.flushTabRender;
    if (deps.renderAll) renderAll = deps.renderAll;
    if (deps.renderHero) renderHero = deps.renderHero;
    if (deps.renderMarkers) renderMarkers = deps.renderMarkers;
    if (deps.renderPillarBreakdown) renderPillarBreakdown = deps.renderPillarBreakdown;
    if (deps.renderMarketTape) renderMarketTape = deps.renderMarketTape;
    if (deps.renderSignals) renderSignals = deps.renderSignals;
    if (deps.renderTrendingTopics) renderTrendingTopics = deps.renderTrendingTopics;
    if (deps.renderTheatersAndChannels) renderTheatersAndChannels = deps.renderTheatersAndChannels;
    if (deps.renderWarMarketsBoard) renderWarMarketsBoard = deps.renderWarMarketsBoard;
    if (deps.renderSurvivalPrep) renderSurvivalPrep = deps.renderSurvivalPrep;
    if (deps.renderEmbassyMonitor) renderEmbassyMonitor = deps.renderEmbassyMonitor;
  }

  window.WW3LiveTelemetry = {
    init,
    fireBreakingAlert,
    toggleBreakingAlerts,
    updateDocumentTitle,
    updateLiveStatusUi,
    patchSingleQuoteInDom,
    isWeekendMarketClosed,
    applyLiveQuotesPayload,
    apply24x7Tick,
    connect24x7BinanceStream,
    ingestFlashSignals,
    connectFlashEventStream,
    buildSignalPrepBtnHtml,
    fetchWithTimeout,
    pollLiveMarketsAndData,
    pollLiveIntel,
    pollLiveSensors,
  };
})();
