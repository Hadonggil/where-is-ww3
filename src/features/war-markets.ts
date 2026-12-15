/**
 * WHERE IS WW3? — War Markets Board, Stress Summary & Community Ticker Badges
 * Strict TypeScript migration (Step 4 Batch A).
 */
import type { MarketQuote, SupportedLang, WW3LoaderApi } from "../../types/contracts";

interface MarketGeopolMeta {
  thKo: string;
  thEn: string;
  dir: number;
  sig: number;
}

interface EnrichedQuote extends MarketQuote {
  label?: string;
  label_ko?: string;
  category?: string;
  war_signal?: string;
  war_signal_ko?: string;
  _idx: number;
  _meta: MarketGeopolMeta;
  _pct: number;
  _shockRatio: number;
  _stressZ: number;
}

interface WarMarketsState {
  lang: SupportedLang | string;
  data: {
    market_tape?: Array<MarketQuote & { label?: string; label_ko?: string; category?: string; war_signal?: string; war_signal_ko?: string }>;
    channels?: Array<{ id?: string; score?: number; delta_24h?: number; status?: string }>;
    prediction_markets?: Array<{ yes_pct?: number; prob?: number; title?: string; question?: string; url?: string }>;
  };
  marketSort: string;
  marketViewMode: string;
  marketCatFilter: string;
  wsConnected: boolean;
  flashSymbols: Map<string, "up" | "down">;
}

interface WarMarketsDeps {
  state?: WarMarketsState;
  el?: (id: string) => HTMLElement | null;
  tacIcon?: (name: string) => string;
  escapeHtml?: (v: unknown) => string;
  clamp?: (v: number, min: number, max: number) => number;
  formatSigned?: (v: unknown, suffix?: string) => string;
  formatMarketPrice?: (q: MarketQuote) => string;
  buildMiniSparklineSvg?: (values: number[] | undefined, color: string, width?: number, height?: number) => string;
  getMarketSessionTag?: (sym: string) => unknown;
  isWeekendMarketClosed?: () => boolean;
  switchTab?: (tabName: string) => void;
  renderSignals?: () => void;
  renderTrendingTopics?: () => void;
  WW3Loader?: WW3LoaderApi;
}

(() => {
  const ALWAYS_24X7_SYMBOLS = new Set(["BTC-USD", "PAXG-USD"]);

  let state: WarMarketsState | null = null;
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let formatSigned: (v: unknown, suffix?: string) => string = (v, suffix = "") =>
    `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let formatMarketPrice: (q: MarketQuote) => string = (q) => String(q?.price ?? "--");
  let buildMiniSparklineSvg: (values: number[] | undefined, color: string, width?: number, height?: number) => string = () => "";
  let isWeekendMarketClosed: () => boolean = () => false;
  let switchTab: (tabName: string) => void = () => {};

  const MARKET_GEOPOL_META: Record<string, MarketGeopolMeta> =
    (window.WW3DomainPresets?.MARKET_GEOPOL_META as Record<string, MarketGeopolMeta>) || {};

  function getTickerDiscussionCount(symbol: string, name?: string): number {
    try {
      const list = window.WW3Community?.getPostsForTicker?.(symbol, name);
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  }

  function refreshMarketDiscussionBadges(): void {
    if (!state) return;
    const isKo = state.lang === "ko";
    document.querySelectorAll<HTMLElement>(".market-card-comm-badge[data-comm-sym]").forEach((badge) => {
      const sym = badge.getAttribute("data-comm-sym") || "";
      const name = badge.getAttribute("data-comm-name") || "";
      const count = getTickerDiscussionCount(sym, name);
      badge.textContent = `💬 ${count}`;
      badge.title = isKo ? `워룸 토론 ${count}건` : `${count} War Room thread(s)`;
      badge.classList.toggle("is-hidden", count <= 0);
    });
  }

  if (typeof window.addEventListener === "function") {
    window.addEventListener("ww3:community-updated", refreshMarketDiscussionBadges);
  }

  function renderWarMarketsBoard(): void {
    if (!state?.data) return;
    const tape = state.data.market_tape || [];
    const badge = el("market-count-badge");
    if (badge) badge.textContent = String(tape.length);
    const isKo = state.lang === "ko";

    const allMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="ALL"]');
    if (allMktBtn) {
      allMktBtn.textContent = isKo ? `전체 (${tape.length}종)` : `All (${tape.length})`;
    }
    const fxCount = tape.filter((q) => q.category === "currency").length;
    const fxMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="currency"]');
    if (fxMktBtn && fxCount > 0) {
      fxMktBtn.textContent = isKo ? `주요국 환율 (${fxCount})` : `Major FX (${fxCount})`;
    }
    const defCount = tape.filter((q) => q.category === "defense").length;
    const defMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="defense"]');
    if (defMktBtn) defMktBtn.textContent = isKo ? `방산주 (${defCount})` : `Defense (${defCount})`;
    const semiCount = tape.filter((q) => q.category === "semiconductor").length;
    const semiMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="semiconductor"]');
    if (semiMktBtn && semiCount > 0) {
      semiMktBtn.textContent = isKo ? `반도체 (${semiCount})` : `Semis (${semiCount})`;
    }

    const sortLabels: Record<string, string> = {
      shock: isKo ? "변동폭 순" : "Top Movers",
      stress: isKo ? "위기압력 순" : "War Stress",
      default: isKo ? "기본 순" : "Default",
    };
    document.querySelectorAll<HTMLElement>("#market-sort-btns [data-mkt-sort]").forEach((btn) => {
      const key = btn.dataset.mktSort || "";
      if (sortLabels[key]) btn.textContent = sortLabels[key];
      btn.classList.toggle("is-active", key === state?.marketSort);
    });
    const viewLabels: Record<string, string> = {
      cards: isKo ? "카드" : "Cards",
      table: isKo ? "스캐너" : "Scanner",
    };
    document.querySelectorAll<HTMLElement>("#market-view-btns [data-mkt-view]").forEach((btn) => {
      const key = btn.dataset.mktView || "";
      if (viewLabels[key]) btn.textContent = viewLabels[key];
      btn.classList.toggle("is-active", key === state?.marketViewMode);
    });

    const isWeekendClosed = isWeekendMarketClosed();

    const enriched: EnrichedQuote[] = tape.map((q, idx) => {
      const meta: MarketGeopolMeta = MARKET_GEOPOL_META[q.symbol] || { thKo: "글로벌", thEn: "Global", dir: 1, sig: 1.5 };
      const pct = Number(q.pct_change || 0);
      const shockRatio = Math.abs(pct) / Math.max(0.2, meta.sig);
      const stressZ = (pct * meta.dir) / Math.max(0.2, meta.sig);
      return { ...q, _idx: idx, _meta: meta, _pct: pct, _shockRatio: shockRatio, _stressZ: stressZ };
    });

    const sigmaCount = enriched.filter((q) => q._shockRatio >= 2.0).length;

    const stressBar = el("markets-stress-summary");
    if (stressBar) {
      const chMkt = (state.data.channels || []).find((c) => c.id === "market_stress");
      const topAbsMover = [...enriched].sort((a, b) => Math.abs(b._pct) - Math.abs(a._pct))[0];
      const mktScoreStr = chMkt
        ? `${Number(chMkt.score || 0).toFixed(1)}% (${formatSigned(Number(chMkt.delta_24h || 0), "p")})`
        : "--";
      const mktStatus = chMkt?.status || "ACTIVE";
      const topName = topAbsMover ? (isKo && topAbsMover.label_ko ? topAbsMover.label_ko : topAbsMover.label || topAbsMover.symbol) : "--";
      const topPct = topAbsMover ? `${topAbsMover._pct >= 0 ? "+" : ""}${topAbsMover._pct.toFixed(2)}%` : "--";
      const sessionLabel = isWeekendClosed
        ? isKo
          ? "주말 휴장 (종가 고정) · BTC/PAXG 24/7"
          : "Weekend Closed (Frozen) · BTC/PAXG 24/7"
        : state.wsConnected
          ? isKo
            ? "정규·선물장 + 24/7 WS 연결"
            : "Markets Open + 24/7 WS Live"
          : isKo
            ? "정규·선물장 45초 동기화"
            : "Markets Open · 45s Sync";
      stressBar.innerHTML = `
        <span class="stress-pill-item"><strong>${isKo ? "CH-02 시장 스트레스" : "CH-02 MARKET STRESS"}</strong> ${escapeHtml(mktScoreStr)} · <span class="mono-tag">${escapeHtml(mktStatus)}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "24H 최대 변동(|%|)" : "TOP 24H MOVE (|%|)"}</strong> ${escapeHtml(topName)} <span class="delta-badge ${topAbsMover && topAbsMover._pct >= 0 ? "is-up" : "is-down"}">${escapeHtml(topPct)}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "이상변동(≥2σ)" : "ANOMALIES (≥2σ)"}</strong> <span class="mono-tag">${sigmaCount} / ${tape.length}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "장 운영" : "SESSION"}</strong> ${escapeHtml(sessionLabel)}</span>
      `;
    }

    const mktLife = el("markets-life-impact");
    if (mktLife) {
      const findQ = (syms: string[]) => enriched.find((q) => syms.includes(String(q.symbol || "").toUpperCase()));
      const oilQ = findQ(["BZ=F", "CL=F", "USO"]);
      const grainQ = findQ(["ZW=F", "ZC=F", "WEAT", "DBA"]);
      const semiQ = findQ(["^SOX", "SOXX", "TSM", "NVDA"]);
      const vixQ = findQ(["^VIX", "VIXY"]);
      const goldQ = findQ(["GC=F", "GLD", "PAXG-USD"]);

      const oilPct = Number(oilQ?._pct || 0);
      const grainPct = Number(grainQ?._pct || 0);
      const semiPct = Number(semiQ?._pct || 0);
      const vixVal = Number(vixQ?.price || 0);
      const goldPct = Number(goldQ?._pct || 0);

      const fuelStress = oilPct >= 2.5;
      const foodStress = grainPct >= 2.0 || semiPct <= -2.5;
      const calmStress = vixVal >= 25 || goldPct >= 2.0 || sigmaCount >= 4;

      const cards = [
        {
          tone: fuelStress ? "is-watch" : "is-calm",
          tag: isKo ? "주유 · 난방비" : "FUEL & HEATING",
          stat: oilQ ? `${oilQ.symbol} ${oilPct >= 0 ? "+" : ""}${oilPct.toFixed(2)}%` : "LIVE",
          text: fuelStress
            ? isKo
              ? "국제 유가 상승 압력 확대 — 단기 주유·운송비 상승 가능성. 연료는 평소 반 탱크 이상 유지하되 사재기는 불필요합니다."
              : "Oil pressure rising — pump and delivery costs may firm up. Keep your tank calmly above half without panic buying."
            : isKo
              ? "에너지·유가 흐름이 비교적 안정적입니다. 평소 생활 예산과 이동 계획을 그대로 유지하셔도 됩니다."
              : "Energy pricing is relatively steady — routine commuting and household utility budgets apply normally.",
        },
        {
          tone: foodStress ? "is-watch" : "is-calm",
          tag: isKo ? "장바구니 · 물류" : "GROCERIES & SHIPPING",
          stat: grainQ
            ? `${grainQ.symbol} ${grainPct >= 0 ? "+" : ""}${grainPct.toFixed(2)}%`
            : semiQ
              ? `${semiQ.symbol} ${semiPct >= 0 ? "+" : ""}${semiPct.toFixed(2)}%`
              : "LIVE",
          text: foodStress
            ? isKo
              ? "곡물 또는 반도체·공급망 지표 변동성 확대 — 자주 먹는 식자재·생필품만 14일 순환 비축으로 차분히 관리하세요."
              : "Food or supply-chain proxies show added volatility — quietly rotate a normal 14-day pantry buffer of staples you already eat."
            : isKo
              ? "식량·물류 공급망 지표에 특이 충격이 없습니다. 평상시 장보기 리듬을 유지하며 여유 있게 순환 비축하세요."
              : "No acute shock in grain or supply-chain indicators — stick to normal grocery routines and steady pantry rotation.",
        },
        {
          tone: calmStress ? "is-watch" : "is-calm",
          tag: isKo ? "가계 안정 · 변동성" : "HOUSEHOLD CALM SIGNAL",
          stat:
            vixQ && vixVal > 0
              ? `VIX ${vixVal.toFixed(1)}`
              : goldQ
                ? `GOLD ${goldPct >= 0 ? "+" : ""}${goldPct.toFixed(2)}%`
                : "STEADY",
          text: calmStress
            ? isKo
              ? "단기 금융 변동성·안전자산 선호가 높아졌습니다. 뉴스 속보에 감정적으로 반응하지 말고 소액 비상 현금과 일상 루틴을 지키세요."
              : "Short-term market volatility is elevated. Avoid headline-driven decisions—keep small emergency cash ready and stay grounded."
            : isKo
              ? "시장이 지정학 뉴스를 차분히 소화하고 있습니다. 과도한 불안 없이 오늘의 일상에 집중해도 좋은 구간입니다."
              : "Markets are digesting geopolitical headlines calmly — no signal of systemic disruption to everyday household life.",
        },
      ];

      mktLife.innerHTML = `
        <div class="life-impact-box">
          <div class="life-impact-head">
            <div>
              <span class="life-impact-kicker">${isKo ? "PLAIN-ENGLISH TRANSLATION // 이 시세가 내 일상에 미치는 영향" : "PLAIN-ENGLISH TRANSLATION // WHAT THESE MARKETS MEAN FOR YOUR HOUSEHOLD"}</span>
            </div>
            <button type="button" class="btn-ghost" data-mkt-life-prep="1">${isKo ? "72h~60d 가족 계산기 →" : "72h–60d Family Planner →"}</button>
          </div>
          <div class="life-impact-grid">
            ${cards
              .map(
                (c) => `
              <div class="life-impact-card ${c.tone}">
                <div class="life-impact-card-top">
                  <strong>${escapeHtml(c.tag)}</strong>
                  <span class="mono-tag">${escapeHtml(c.stat)}</span>
                </div>
                <p>${escapeHtml(c.text)}</p>
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      `;
      mktLife.querySelector("[data-mkt-life-prep]")?.addEventListener("click", () => {
        switchTab("prep");
        window.setTimeout(() => el("prep-planner-section")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      });
    }

    const predStrip = el("markets-prediction-strip");
    if (predStrip) {
      const preds = Array.isArray(state.data.prediction_markets) ? state.data.prediction_markets.slice(0, 4) : [];
      if (preds.length > 0) {
        predStrip.classList.remove("is-hidden");
        predStrip.innerHTML = `
          <div class="markets-pred-head">
            <span>${isKo ? "POLYMARKET 전쟁·지정학 예측시장 (실시간 확률)" : "POLYMARKET WAR & GEOPOLITICAL ODDS (LIVE)"}</span>
            <span class="mono-tag">${preds.length} ${isKo ? "개 활성 마켓" : "LIVE MARKETS"}</span>
          </div>
          <div class="markets-pred-grid">
            ${preds
              .map((m) => {
                const pctVal = Number(m.yes_pct ?? m.prob ?? 0);
                const isHigh = pctVal >= 40;
                const title = String(m.title || m.question || "");
                return `
                  <a class="markets-pred-card" href="${escapeHtml(m.url || "https://polymarket.com/")}" target="_blank" rel="noopener noreferrer">
                    <span class="markets-pred-q" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
                    <strong class="markets-pred-pct ${isHigh ? "is-high" : ""}">YES ${pctVal.toFixed(1)}% ↗</strong>
                  </a>
                `;
              })
              .join("")}
          </div>
        `;
      } else {
        predStrip.classList.add("is-hidden");
        predStrip.innerHTML = "";
      }
    }

    const grid = el("war-markets-grid");
    if (!grid) return;
    const catLabels: Record<string, string> = {
      energy: isKo ? "에너지" : "ENERGY",
      food: isKo ? "식량·곡물" : "FOOD / GRAIN",
      currency: isKo ? "외환·달러" : "FX / CURRENCY",
      semiconductor: isKo ? "반도체 안보" : "SEMICONDUCTOR",
      crypto: isKo ? "24/7 크립토" : "CRYPTO 24/7",
      safe_haven: isKo ? "안전자산" : "SAFE HAVEN",
      defense: isKo ? "방산" : "DEFENSE",
      volatility: isKo ? "변동성" : "VOLATILITY",
      macro: isKo ? "매크로" : "MACRO",
    };

    const filtered = enriched.filter((q) => {
      const cat = q.category || "macro";
      if (state?.marketCatFilter === "ALL") return true;
      if (state?.marketCatFilter === "defense") {
        return cat === "defense";
      }
      if (state?.marketCatFilter === "safe_haven") {
        return cat === "safe_haven" || cat === "volatility";
      }
      return cat === state?.marketCatFilter;
    });

    if (state.marketSort === "shock") {
      filtered.sort((a, b) => b._shockRatio - a._shockRatio || Math.abs(b._pct) - Math.abs(a._pct));
    } else if (state.marketSort === "stress") {
      filtered.sort((a, b) => b._stressZ - a._stressZ || b._shockRatio - a._shockRatio);
    } else {
      filtered.sort((a, b) => a._idx - b._idx);
    }

    const getTzClock = (tz: string) => {
      try {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          weekday: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(new Date());
        const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
        const isWknd = map.weekday === "Sat" || map.weekday === "Sun";
        const mins = (Number(map.hour) % 24) * 60 + Number(map.minute || 0);
        return { isWknd, mins };
      } catch {
        return { isWknd: isWeekendClosed, mins: 720 };
      }
    };
    const nyClock = getTzClock("America/New_York");
    const krClock = getTzClock("Asia/Seoul");
    const jpClock = getTzClock("Asia/Tokyo");
    const US_EQUITY_SYMS = new Set(["TSM", "NVDA", "ASML", "ITA", "DBA", "^SOX", "^VIX"]);

    const getSessionTag = (sym: string) => {
      if (ALWAYS_24X7_SYMBOLS.has(sym)) {
        return {
          cls: "is-247",
          closed: false,
          label: state?.wsConnected ? "24×7 LIVE" : "24×7",
          title: isKo ? "연중무휴 24시간 실시간 시세" : "24/7 continuous trading",
        };
      }
      if (sym.endsWith(".KS")) {
        const open = !krClock.isWknd && krClock.mins >= 540 && krClock.mins < 930;
        return open
          ? { cls: "is-live", closed: false, label: isKo ? "KRX 장중" : "KRX LIVE", title: isKo ? "한국거래소 정규장 운영 중 (09:00–15:30 KST)" : "KRX regular session (09:00–15:30 KST)" }
          : { cls: "is-closed", closed: true, label: isKo ? "KRX 휴장" : "KRX CLOSED", title: isKo ? "한국거래소 휴장 · 최근 종가 기준" : "KRX closed · Last close" };
      }
      if (sym.endsWith(".T")) {
        const open = !jpClock.isWknd && jpClock.mins >= 540 && jpClock.mins < 930;
        return open
          ? { cls: "is-live", closed: false, label: isKo ? "TSE 장중" : "TSE LIVE", title: isKo ? "도쿄거래소 정규장 운영 중 (09:00–15:30 JST)" : "TSE regular session (09:00–15:30 JST)" }
          : { cls: "is-closed", closed: true, label: isKo ? "TSE 휴장" : "TSE CLOSED", title: isKo ? "도쿄거래소 휴장 · 최근 종가 기준" : "TSE closed · Last close" };
      }
      if (US_EQUITY_SYMS.has(sym)) {
        if (!nyClock.isWknd && nyClock.mins >= 570 && nyClock.mins < 960) {
          return { cls: "is-live", closed: false, label: isKo ? "미 정규장" : "US LIVE", title: isKo ? "미국 정규장 운영 중 (09:30–16:00 ET)" : "US regular hours (09:30–16:00 ET)" };
        }
        if (!nyClock.isWknd && ((nyClock.mins >= 240 && nyClock.mins < 570) || (nyClock.mins >= 960 && nyClock.mins < 1200))) {
          return { cls: "is-extended", closed: false, label: isKo ? "시간외" : "EXTENDED", title: isKo ? "미국 프리·애프터마켓 시간외 거래" : "US pre/after-hours session" };
        }
        return { cls: "is-closed", closed: true, label: isKo ? "휴장" : "CLOSED", title: isKo ? "미국 증시 휴장 · 최근 종가 기준" : "US market closed · Last close" };
      }
      if (isWeekendClosed) {
        return { cls: "is-closed", closed: true, label: isKo ? "주말 휴장" : "CLOSED", title: isKo ? "글로벌 선물·외환 주말 휴장" : "Global futures/FX weekend close" };
      }
      return { cls: "is-live", closed: false, label: isKo ? "24×5 장중" : "24×5 LIVE", title: isKo ? "글로벌 선물·외환 평일 24시간 거래 중" : "Global 24×5 futures/FX session" };
    };

    const isTableView = state.marketViewMode === "table";
    grid.classList.toggle("is-table-view", isTableView);

    const rowModels = filtered.map((q) => {
      const sign = q._pct >= 0 ? "+" : "";
      const isUp = q._pct >= 0;
      const cat = q.category || "macro";
      const name = isKo && q.label_ko ? q.label_ko : q.label || q.symbol;
      const note = isKo && q.war_signal_ko ? q.war_signal_ko : q.war_signal || "";
      const sparkStroke =
        q._stressZ >= 1.8
          ? "var(--accent)"
          : q._stressZ >= 0.75
            ? "var(--amber)"
            : q._stressZ <= -0.75
              ? "var(--green)"
              : "var(--intel)";
      const sess = getSessionTag(q.symbol);
      const liveBadge = `<span class="mkt-session-tag ${sess.cls}" title="${escapeHtml(sess.title)}">${escapeHtml(sess.label)}</span>`;
      const commCount = getTickerDiscussionCount(q.symbol, name);
      const commBadge = `<span class="market-card-comm-badge${commCount > 0 ? "" : " is-hidden"}" data-comm-sym="${escapeHtml(q.symbol)}" data-comm-name="${escapeHtml(name)}" title="${escapeHtml(isKo ? `워룸 토론 ${commCount}건` : `${commCount} War Room thread(s)`)}">💬 ${commCount}</span>`;
      const theaterTag = isKo ? q._meta.thKo : q._meta.thEn;
      const metaLine = `${catLabels[cat] || cat.toUpperCase()} · ${theaterTag}`;
      const flashDir = state?.flashSymbols?.get(q.symbol);
      const flashClass = flashDir === "up" ? "tick-flash-up" : flashDir === "down" ? "tick-flash-down" : "";
      const shockBadge =
        q._shockRatio >= 1.8
          ? `<span class="market-shock-pill" title="${isKo ? "평시 변동성 대비 이상 변동 배수" : "Volatility anomaly multiple"}">${q._shockRatio.toFixed(1)}σ</span>`
          : "";
      let stressClass = "is-stress-neutral";
      let dirBadge = "";
      if (q._stressZ >= 1.8) {
        stressClass = "is-stress-high";
        dirBadge = `<span class="market-dir-pill is-stress-high">${isKo ? "고위기 압력 ↑" : "HIGH STRESS ↑"}</span>`;
      } else if (q._stressZ >= 0.75) {
        stressClass = "is-stress-warn";
        dirBadge = `<span class="market-dir-pill is-stress">${isKo ? "위기압력 ↑" : "STRESS ↑"}</span>`;
      } else if (q._stressZ <= -0.75) {
        stressClass = "is-stress-calm";
        dirBadge = `<span class="market-dir-pill is-calm">${isKo ? "진정압력 ↓" : "EASING ↓"}</span>`;
      }
      const openHint = isKo ? `${name} 차트·위기 인과관계 열기` : `Open ${name} chart & dossier`;
      return { q, sign, isUp, name, note, sparkStroke, sess, liveBadge, commBadge, theaterTag, metaLine, flashClass, shockBadge, stressClass, dirBadge, openHint };
    });

    if (isTableView) {
      const rowsHtml = rowModels
        .map((m) => {
          const sparkSvg = buildMiniSparklineSvg(m.q.sparkline, m.sparkStroke, 72, 18);
          const shockCell = m.shockBadge || `<span class="mkt-scan-sigma-muted">${m.q._shockRatio.toFixed(1)}σ</span>`;
          const stressCell = m.dirBadge || `<span class="mkt-scan-neutral">${isKo ? "중립" : "Neutral"}</span>`;
          return `
            <tr class="mkt-scan-row ${m.stressClass} ${m.q._shockRatio >= 1.8 ? "is-hot" : ""} ${m.sess.closed ? "is-session-closed" : ""} ${m.flashClass}" data-card-sym="${escapeHtml(m.q.symbol)}" role="button" tabindex="0" aria-label="${escapeHtml(m.openHint)}" title="${escapeHtml(m.openHint)}">
              <td class="mkt-scan-asset">
                <div class="mkt-scan-name">${escapeHtml(m.name)}</div>
                <div class="mkt-scan-sub"><span>${escapeHtml(m.q.symbol)}</span><span>·</span><span>${escapeHtml(m.theaterTag)}</span></div>
              </td>
              <td class="mkt-scan-num mkt-scan-price">${escapeHtml(formatMarketPrice(m.q))}</td>
              <td class="mkt-scan-num"><span class="delta-badge ${m.isUp ? "is-up" : "is-down"}">${m.sign}${m.q._pct.toFixed(2)}%</span></td>
              <td class="mkt-scan-num">${shockCell}</td>
              <td class="mkt-scan-stress">${stressCell}</td>
              <td class="mkt-scan-spark">${sparkSvg || "--"}</td>
              <td class="mkt-scan-sess">${m.commBadge}${m.liveBadge}</td>
            </tr>
          `;
        })
        .join("");
      grid.innerHTML = `
        <div class="mkt-scanner-wrap">
          <table class="mkt-scanner-table">
            <thead>
              <tr>
                <th>${isKo ? "종목 / 전선" : "Asset / Front"}</th>
                <th class="is-num">${isKo ? "현재가" : "Price"}</th>
                <th class="is-num">24H</th>
                <th class="is-num">${isKo ? "변동(σ)" : "Shock"}</th>
                <th>${isKo ? "위기압력" : "War Stress"}</th>
                <th>14D</th>
                <th>${isKo ? "장 상태" : "Session"}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
      return;
    }

    grid.innerHTML = rowModels
      .map((m) => {
        const sparkSvg = buildMiniSparklineSvg(m.q.sparkline, m.sparkStroke, 88, 22);
        return `
          <article class="market-card is-clickable ${m.stressClass} ${m.q._shockRatio >= 1.8 ? "is-hot" : ""} ${m.sess.closed ? "is-session-closed" : ""} ${m.flashClass}" data-card-sym="${escapeHtml(m.q.symbol)}" role="button" tabindex="0" aria-label="${escapeHtml(m.openHint)}" title="${escapeHtml(m.openHint)}">
            <div class="market-card-top">
              <span class="market-meta-line">${escapeHtml(m.metaLine)}</span>
              <span class="signal-tags">${m.commBadge}${m.liveBadge}<span class="market-card-open-ico" aria-hidden="true">↗</span></span>
            </div>
            <div class="market-card-id-row">
              <div class="market-card-title">${escapeHtml(m.name)}</div>
              <span class="market-card-sym">${escapeHtml(m.q.symbol)}</span>
            </div>
            <div class="market-card-price-row">
              <strong class="market-card-price">${escapeHtml(formatMarketPrice(m.q))}</strong>
              <span class="signal-tags">${m.shockBadge}<span class="delta-badge ${m.isUp ? "is-up" : "is-down"}">${m.sign}${m.q._pct.toFixed(2)}%</span></span>
            </div>
            ${
              sparkSvg || m.dirBadge
                ? `<div class="market-spark-row">${sparkSvg ? `<div class="market-spark-wrap"><span class="mono-tag">14D</span>${sparkSvg}</div>` : "<span></span>"}${m.dirBadge}</div>`
                : ""
            }
            <p class="market-card-note">${escapeHtml(m.note)}</p>
          </article>
        `;
      })
      .join("");
  }

  function init(deps: WarMarketsDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.formatMarketPrice) formatMarketPrice = deps.formatMarketPrice;
    if (deps.buildMiniSparklineSvg) buildMiniSparklineSvg = deps.buildMiniSparklineSvg;
    if (deps.isWeekendMarketClosed) isWeekendMarketClosed = deps.isWeekendMarketClosed;
    if (deps.switchTab) switchTab = deps.switchTab;
  }

  window.WW3WarMarkets = {
    init,
    getTickerDiscussionCount,
    refreshMarketDiscussionBadges,
    renderWarMarketsBoard,
  };
})();

export {};
