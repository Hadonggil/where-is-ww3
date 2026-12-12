export const config = {
  runtime: "edge",
};

const MARKET_CONFIG = [
  {
    symbol: "BZ=F",
    label: "Brent Crude Oil",
    label_ko: "브렌트유 선물",
    category: "energy",
    unit: "usd",
    war_signal: "Pricing Strait of Hormuz & Red Sea maritime oil transit risk.",
    war_signal_ko: "호르무즈·홍해 해상 원유 봉쇄 및 중동 전선 확전 프리미엄 반영.",
  },
  {
    symbol: "CL=F",
    label: "WTI Crude Oil",
    label_ko: "WTI 서부텍사스유",
    category: "energy",
    unit: "usd",
    war_signal: "Acute physical crude supply tightness & refinery war premium.",
    war_signal_ko: "실물 원유 수급 타이트 및 단기 공급 충격 압력 반영.",
  },
  {
    symbol: "NG=F",
    label: "Natural Gas Futures",
    label_ko: "천연가스 선물",
    category: "energy",
    unit: "usd",
    war_signal: "European pipeline, LNG chokepoint & power-grid winter weaponization.",
    war_signal_ko: "유럽 파이프라인·해저 인프라 및 LNG 에너지 무기화 위험 반영.",
  },
  {
    symbol: "ZW=F",
    label: "Wheat Futures (CBOT)",
    label_ko: "소맥(밀) 선물",
    category: "food",
    unit: "cents",
    war_signal: "Black Sea grain corridor disruption & wartime staple food inflation.",
    war_signal_ko: "흑해 곡물 항로 봉쇄·전쟁 식량 안보 및 글로벌 식량 인플레이션 선행 지표.",
  },
  {
    symbol: "ZC=F",
    label: "Corn Futures (CBOT)",
    label_ko: "옥수수 선물",
    category: "food",
    unit: "cents",
    war_signal: "Grain supply-chain squeeze & global food reserve stress.",
    war_signal_ko: "곡물·사료 공급망 경색 및 글로벌 식량 비축 수요 확대 지표.",
  },
  {
    symbol: "DBA",
    label: "Agri Food Futures ETF",
    label_ko: "글로벌 농산물 지수 ETF",
    category: "food",
    unit: "usd",
    war_signal: "Broad agricultural commodity hoarding & shipping insurance inflation.",
    war_signal_ko: "밀·대두·설탕 등 종합 농산물 선물 및 해상 식량 조달 물가 지표.",
  },
  {
    symbol: "GC=F",
    label: "Gold Futures",
    label_ko: "금(Gold) 선물",
    category: "safe_haven",
    unit: "usd",
    war_signal: "Sovereign reserve flight & kinetic escalation safe-haven demand.",
    war_signal_ko: "각국 중앙은행 및 자본의 대표적 지정학 안전자산 피신 지표.",
  },
  {
    symbol: "PAXG-USD",
    label: "Weekend War Gold (PAXG 24/7)",
    label_ko: "주말 24/7 전쟁 금 (PAXG)",
    category: "safe_haven",
    unit: "usd",
    war_signal: "24/7 physical-gold token pricing weekend & overnight war shocks while NYMEX is closed.",
    war_signal_ko: "뉴욕 선물 휴장(주말·심야) 중 기습 공습 발생 시 실시간 전쟁 금 프리미엄을 반영하는 24시간 지표.",
  },
  {
    symbol: "DX-Y.NYB",
    label: "US Dollar Index (DXY)",
    label_ko: "미국 달러 지수 (DXY)",
    category: "currency",
    unit: "index",
    war_signal: "Global USD funding squeeze & flight from regional EM currencies.",
    war_signal_ko: "위기 시 글로벌 자금이 신흥국 통화에서 기축통화(달러)로 도피하는 강도 측정.",
  },
  {
    symbol: "KRW=X",
    label: "USD/KRW Exchange Rate",
    label_ko: "원/달러 환율",
    category: "currency",
    unit: "krw",
    war_signal: "Korean Peninsula & East Asia geopolitical capital outflow gauge.",
    war_signal_ko: "한반도·동북아 안보 리스크 및 한국 시장 외환 경계 심리를 즉각 반영.",
  },
  {
    symbol: "EURUSD=X",
    label: "EUR/USD Exchange Rate",
    label_ko: "유로/달러 환율",
    category: "currency",
    unit: "eurusd",
    war_signal: "European energy shock, NATO eastern flank tension & EUR capital flight gauge.",
    war_signal_ko: "유럽 에너지 쇼크·나토 동부 전선 긴장 시 유로화 약세 압력을 반영.",
  },
  {
    symbol: "JPY=X",
    label: "USD/JPY Exchange Rate",
    label_ko: "엔/달러 환율",
    category: "currency",
    unit: "jpy",
    war_signal: "Safe-haven yen repatriation & global carry-trade unwind barometer.",
    war_signal_ko: "지정학 충격 시 안전자산 엔화 강세 및 글로벌 엔캐리 청산 신호 측정.",
  },
  {
    symbol: "CNY=X",
    label: "USD/CNY Exchange Rate",
    label_ko: "위안/달러 환율",
    category: "currency",
    unit: "cny",
    war_signal: "US-China sanctions friction, Taiwan Strait tension & capital outflow proxy.",
    war_signal_ko: "미·중 제재 갈등·대만 해협 긴장 및 중국 자본 유출 압력 반영.",
  },
  {
    symbol: "GBPUSD=X",
    label: "GBP/USD Exchange Rate",
    label_ko: "파운드/달러 환율",
    category: "currency",
    unit: "gbpusd",
    war_signal: "UK/North Atlantic defense posture & European macro-energy risk gauge.",
    war_signal_ko: "영국·북대서양 안보 및 유럽 에너지·금융 충격에 따른 파운드 변동성 반영.",
  },
  {
    symbol: "CHF=X",
    label: "USD/CHF Exchange Rate",
    label_ko: "스위스프랑/달러 환율",
    category: "currency",
    unit: "chf",
    war_signal: "Ultimate European neutrality safe-haven capital inflow gauge (lower = CHF surge).",
    war_signal_ko: "유럽 중립국 최후 안전통화 피신 지표 (하락 시 프랑 강세·위기 경보).",
  },
  {
    symbol: "TWD=X",
    label: "USD/TWD Exchange Rate",
    label_ko: "대만달러/달러 환율",
    category: "currency",
    unit: "twd",
    war_signal: "Taiwan Strait military pressure & semiconductor supply-chain risk barometer.",
    war_signal_ko: "대만 해협 군사 긴장 및 글로벌 반도체 공급망 자본 이탈 선행 지표.",
  },
  {
    symbol: "ITA",
    label: "US Aerospace & Defense ETF",
    label_ko: "미국 방산·항공우주 ETF",
    category: "defense",
    unit: "usd",
    war_signal: "Rearmament order backlog & NATO/Indo-Pacific weapons spending.",
    war_signal_ko: "전 세계 재무장·탄약 발주 및 방위산업 수주 기대감 반영.",
  },
  {
    symbol: "BTC-USD",
    label: "Bitcoin (24/7 Liquidity)",
    label_ko: "비트코인 (24/7 유동성)",
    category: "crypto",
    unit: "usd",
    war_signal: "24/7 weekend/after-hours crisis liquidation or cross-border flight.",
    war_signal_ko: "정규 시장 휴장(주말·야간) 중 지정학 충격 시 즉각 반응하는 24시간 유동성·자본도피 지표.",
  },
  {
    symbol: "^VIX",
    label: "CBOE Volatility Index",
    label_ko: "CBOE 공포지수 (VIX)",
    category: "volatility",
    unit: "index",
    war_signal: "Institutional tail-risk hedging & equity crash protection demand.",
    war_signal_ko: "기관 투자자들의 테일 리스크(전면전·금융쇼크) 헤지 비용 측정.",
  },
];

const CATEGORY_WEIGHTS = {
  energy: 1.5,
  safe_haven: 1.0,
  defense: 1.0,
  food: 1.1,
  currency: 1.1,
  crypto: 1.0,
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

const FX_4DEC_SYMBOLS = new Set(["EURUSD=X", "GBPUSD=X", "CHF=X", "CNY=X"]);
const FX_ALL_SYMBOLS = new Set(["DX-Y.NYB", "KRW=X", "EURUSD=X", "JPY=X", "CNY=X", "GBPUSD=X", "CHF=X", "TWD=X"]);
const FX_INVERTED_SYMBOLS = new Set(["EURUSD=X", "GBPUSD=X", "CHF=X", "JPY=X"]);

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function roundBySymbol(symbol, n) {
  const mult = FX_4DEC_SYMBOLS.has(symbol) ? 10000 : 100;
  return Math.round(Number(n) * mult) / mult;
}

async function fetchJsonWithTimeout(url, timeoutMs, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 WhereIsWW3-Edge/1.0",
        Accept: "application/json",
        ...extraHeaders,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooQuote(cfg) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cfg.symbol)}?range=14d&interval=1d`;
  const data = await fetchJsonWithTimeout(url, 6500);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty result for ${cfg.symbol}`);
  const meta = result.meta || {};
  const rawCloses = result.indicators?.quote?.[0]?.close || [];
  const closes = rawCloses.filter((c) => Number.isFinite(c)).map((c) => roundBySymbol(cfg.symbol, c));
  const priceRaw = meta.regularMarketPrice ?? closes[closes.length - 1];
  const prevRaw =
    closes.length >= 2 && closes[closes.length - 2] > 0
      ? closes[closes.length - 2]
      : meta.previousClose ?? meta.chartPreviousClose;
  if (!Number.isFinite(priceRaw) || !Number.isFinite(prevRaw) || prevRaw === 0) {
    throw new Error(`Invalid price/prev for ${cfg.symbol}`);
  }
  const price = roundBySymbol(cfg.symbol, priceRaw);
  const prev_close = roundBySymbol(cfg.symbol, prevRaw);
  const pct_change = round2(((price - prev_close) / prev_close) * 100);
  const sparkline = closes.length >= 2 ? closes.slice(-12) : [prev_close, price];
  sparkline[sparkline.length - 1] = price;
  return { ...cfg, price, prev_close, pct_change, sparkline };
}

function computeMarketRawStress(quotes) {
  const rawStress = 48.0;
  let vixOnlyExcess = 0.0;
  let vixStressed = false;
  const catDeltas = {};
  const stressedCats = new Set();

  for (const q of quotes) {
    const pct = Number(q.pct_change || 0);
    if (q.symbol === "^VIX") {
      vixOnlyExcess = Math.max(0, (q.price - 15.0) * 1.1) + Math.max(0, pct * 0.7);
      if (pct >= 4.0 || q.price >= 21.0) vixStressed = true;
    } else if (q.symbol === "ITA") {
      (catDeltas.defense ??= []).push(Math.max(-2.5, pct * 1.8));
      if (pct >= 1.2) stressedCats.add("defense");
    } else if (q.symbol === "NG=F") {
      (catDeltas.energy ??= []).push(clamp(pct * 0.65, -2.0, 3.5));
      if (pct >= 2.5) stressedCats.add("energy");
    } else if (q.symbol === "ZW=F" || q.symbol === "ZC=F" || q.symbol === "DBA") {
      const scale = q.symbol === "DBA" ? 0.9 : 0.55;
      (catDeltas.food ??= []).push(clamp(pct * scale, -2.0, 3.5));
      if (pct >= 1.8) stressedCats.add("food");
    } else if (FX_ALL_SYMBOLS.has(q.symbol)) {
      const stressPct = FX_INVERTED_SYMBOLS.has(q.symbol) ? -pct : pct;
      (catDeltas.currency ??= []).push(clamp(stressPct * 1.5, -1.8, 3.5));
      if (stressPct >= 0.7) stressedCats.add("currency");
    } else if (q.symbol === "BTC-USD") {
      if (Math.abs(pct) >= 3.5) {
        (catDeltas.crypto ??= []).push(clamp((Math.abs(pct) - 3.0) * 0.75, 0.0, 3.5));
        if (Math.abs(pct) >= 4.5) stressedCats.add("crypto");
      }
    } else {
      const isCrude = q.symbol === "BZ=F" || q.symbol === "CL=F";
      const catKey = isCrude ? "energy" : "safe_haven";
      const scale = isCrude ? 0.65 : 1.0;
      (catDeltas[catKey] ??= []).push(Math.max(-4.0, pct * 2.4 * scale));
      if (pct >= 1.2) stressedCats.add(catKey);
    }
  }

  let commodityExcess = 0.0;
  for (const [cat, vals] of Object.entries(catDeltas)) {
    if (!vals.length) continue;
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    commodityExcess += mean * (CATEGORY_WEIGHTS[cat] ?? 1.0);
  }

  const stressDrivers = stressedCats.size + (vixStressed ? 1 : 0);
  if (stressDrivers === 1 && commodityExcess <= 1.0 && vixOnlyExcess > 0) {
    vixOnlyExcess *= 0.6;
  }
  return {
    market_raw: round2(clamp(rawStress + vixOnlyExcess + commodityExcess, 15.0, 95.0)),
    stress_drivers: stressDrivers,
  };
}

export default async function handler(_req) {
  try {
    const [yahooResults, binanceResult] = await Promise.all([
      Promise.allSettled(MARKET_CONFIG.map((cfg) => fetchYahooQuote(cfg))),
      fetchJsonWithTimeout(
        "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D",
        3500
      ).catch(() => null),
    ]);

    const quoteMap = new Map();
    for (const res of yahooResults) {
      if (res.status === "fulfilled" && res.value) {
        quoteMap.set(res.value.symbol, res.value);
      }
    }

    if (Array.isArray(binanceResult)) {
      const symAlias = { BTCUSDT: "BTC-USD", PAXGUSDT: "PAXG-USD" };
      for (const item of binanceResult) {
        const mapped = symAlias[item.symbol];
        const spot = round2(Number(item.lastPrice));
        const binOpen = round2(Number(item.openPrice || item.prevClosePrice));
        if (!mapped || !Number.isFinite(spot) || spot <= 0) continue;
        const cfg = MARKET_CONFIG.find((c) => c.symbol === mapped);
        const existing = quoteMap.get(mapped);
        if (existing) {
          const pct = round2(((spot - existing.prev_close) / existing.prev_close) * 100);
          const nextSpark = [...existing.sparkline];
          nextSpark[nextSpark.length - 1] = spot;
          quoteMap.set(mapped, { ...existing, price: spot, pct_change: pct, sparkline: nextSpark });
        } else if (cfg && Number.isFinite(binOpen) && binOpen > 0) {
          const pct = round2(((spot - binOpen) / binOpen) * 100);
          quoteMap.set(mapped, {
            ...cfg,
            price: spot,
            prev_close: binOpen,
            pct_change: pct,
            sparkline: [binOpen, spot],
          });
        }
      }
    }

    const quotes = MARKET_CONFIG.map((c) => quoteMap.get(c.symbol)).filter(Boolean);
    if (!quotes.length) {
      return new Response(JSON.stringify({ ok: false, error: "No live quotes available" }), {
        status: 503,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    const { market_raw, stress_drivers } = computeMarketRawStress(quotes);
    return new Response(
      JSON.stringify({
        ok: true,
        updated_at: new Date().toISOString(),
        source: "edge-live",
        market_raw,
        stress_drivers,
        quotes,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, s-maxage=45, stale-while-revalidate=30",
        },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err?.message || err) }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
