export const config = {
  runtime: "edge",
};

const ALLOWED_SYMBOLS = new Set([
  "BZ=F",
  "CL=F",
  "NG=F",
  "ZW=F",
  "ZC=F",
  "DBA",
  "GC=F",
  "PAXG-USD",
  "DX-Y.NYB",
  "KRW=X",
  "EURUSD=X",
  "JPY=X",
  "CNY=X",
  "GBPUSD=X",
  "CHF=X",
  "TWD=X",
  "ITA",
  "LMT",
  "RTX",
  "NOC",
  "GD",
  "PLTR",
  "AVAV",
  "012450.KS",
  "079550.KS",
  "047810.KS",
  "064350.KS",
  "RHM.DE",
  "BA.L",
  "HO.PA",
  "LDO.MI",
  "SAAB-B.ST",
  "ESLT",
  "7011.T",
  "^SOX",
  "TSM",
  "005930.KS",
  "000660.KS",
  "ASML",
  "8035.T",
  "NVDA",
  "BTC-USD",
  "^VIX",
]);

const RANGE_MAP = {
  "1d": { yahooRange: "5d", interval: "15m", binanceInterval: "15m", binanceLimit: 96, stooqInterval: "d", lookbackDays: 5, maxBars: 96, intraday: true },
  "7d": { yahooRange: "1mo", interval: "1h", binanceInterval: "1h", binanceLimit: 168, stooqInterval: "d", lookbackDays: 10, maxBars: 168, intraday: true },
  "3m": { yahooRange: "3mo", interval: "1d", binanceInterval: "1d", binanceLimit: 95, stooqInterval: "d", lookbackDays: 95 },
  "1y": { yahooRange: "1y", interval: "1d", binanceInterval: "1d", binanceLimit: 365, stooqInterval: "d", lookbackDays: 370 },
  "5y": { yahooRange: "5y", interval: "1wk", binanceInterval: "1w", binanceLimit: 265, stooqInterval: "w", lookbackDays: 1840 },
};

const BINANCE_MAP = {
  "BTC-USD": "BTCUSDT",
  "PAXG-USD": "PAXGUSDT",
};

const BINANCE_PROXY_MAP = {
  "GC=F": { pair: "PAXGUSDT", source: "Binance Gold Proxy (PAXG 24/7 OHLCV)" },
};

const STOOQ_MAP = {
  "BZ=F": "cb.f",
  "CL=F": "cl.f",
  "NG=F": "ng.f",
  "ZW=F": "zw.f",
  "ZC=F": "zc.f",
  DBA: "dba.us",
  "GC=F": "gc.f",
  "PAXG-USD": "xauusd",
  "DX-Y.NYB": "dx.f",
  "KRW=X": "usdkrw",
  "EURUSD=X": "eurusd",
  "JPY=X": "usdjpy",
  "CNY=X": "usdcny",
  "GBPUSD=X": "gbpusd",
  "CHF=X": "usdchf",
  "TWD=X": "usdtwd",
  ITA: "ita.us",
  LMT: "lmt.us",
  RTX: "rtx.us",
  NOC: "noc.us",
  GD: "gd.us",
  PLTR: "pltr.us",
  AVAV: "avav.us",
  ESLT: "eslt.us",
  "RHM.DE": "rhm.de",
  "BA.L": "ba.uk",
  "HO.PA": "ho.fr",
  "7011.T": "7011.jp",
  TSM: "tsm.us",
  ASML: "asml.us",
  NVDA: "nvda.us",
  "8035.T": "8035.jp",
  "BTC-USD": "btc.v",
  "^VIX": "^vix",
};

const FRED_MAP = {
  "BZ=F": { id: "DCOILBRENTEU", source: "FRED Brent Crude (DCOILBRENTEU)" },
  "CL=F": { id: "DCOILWTICO", source: "FRED WTI Crude (DCOILWTICO)" },
  "NG=F": { id: "DHHNGSP", source: "FRED Henry Hub Gas (DHHNGSP)" },
  "KRW=X": { id: "DEXKOUS", source: "FRED USD/KRW (DEXKOUS)" },
  "EURUSD=X": { id: "DEXUSEU", source: "FRED EUR/USD (DEXUSEU)" },
  "JPY=X": { id: "DEXJPUS", source: "FRED USD/JPY (DEXJPUS)" },
  "CNY=X": { id: "DEXCHUS", source: "FRED USD/CNY (DEXCHUS)" },
  "GBPUSD=X": { id: "DEXUSUK", source: "FRED GBP/USD (DEXUSUK)" },
  "CHF=X": { id: "DEXSZUS", source: "FRED USD/CHF (DEXSZUS)" },
  "TWD=X": { id: "DEXTAUS", source: "FRED USD/TWD (DEXTAUS)" },
  "^VIX": { id: "VIXCLS", source: "FRED CBOE VIX (VIXCLS)" },
  "DX-Y.NYB": { id: "DTWEXBGS", source: "FRED Broad USD Index (DTWEXBGS)" },
  "ZW=F": { id: "PWHEAMTUSDM", source: "FRED Global Wheat (PWHEAMTUSDM)" },
  "ZC=F": { id: "PMAIZMTUSDM", source: "FRED Global Corn (PMAIZMTUSDM)" },
};

const FX_CURRENCY_MAP = {
  "KRW=X": "KRW",
  "JPY=X": "JPY",
  "CNY=X": "CNY",
  "CHF=X": "CHF",
  "TWD=X": "TWD",
};

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; WhereIsWW3-Collector/3.0; +https://github.com/where-is-ww3)",
  Accept: "*/*",
};

function formatIsoDate(unixSec) {
  const d = new Date(unixSec * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function enrichOhlcvPoints(rawPoints) {
  const enriched = [];
  let prevClose = null;
  for (const pt of rawPoints) {
    const close = Number(pt.close);
    if (!Number.isFinite(close) || close <= 0) continue;
    const open = Number.isFinite(Number(pt.open)) && Number(pt.open) > 0 ? Number(pt.open) : prevClose ?? close;
    const high = Number.isFinite(Number(pt.high)) && Number(pt.high) > 0 ? Math.max(Number(pt.high), open, close) : Math.max(open, close);
    const low = Number.isFinite(Number(pt.low)) && Number(pt.low) > 0 ? Math.min(Number(pt.low), open, close) : Math.min(open, close);
    const volume = Number.isFinite(Number(pt.volume)) && Number(pt.volume) >= 0 ? Math.round(Number(pt.volume)) : 0;
    const pctChange = prevClose && prevClose > 0 ? ((close - prevClose) / prevClose) * 100 : 0;
    const rangePct = open > 0 ? ((high - low) / open) * 100 : 0;
    enriched.push({
      ts: Math.round(Number(pt.ts)),
      date: pt.date || formatIsoDate(Number(pt.ts)),
      open: Number(open.toFixed(4)),
      high: Number(high.toFixed(4)),
      low: Number(low.toFixed(4)),
      close: Number(close.toFixed(4)),
      volume,
      pct_change: Number(pctChange.toFixed(2)),
      range_pct: Number(rangePct.toFixed(2)),
    });
    prevClose = close;
  }
  return enriched;
}

function computeVolatilityMetrics(points, interval) {
  if (!Array.isArray(points) || points.length < 3) {
    return { annualized_vol: null, avg_bar_range_pct: null, return_recent_pct: null, max_swing_pct: null };
  }
  const periodsPerYear =
    interval === "1wk" ? 52 : interval === "1h" ? 24 * 365 : interval === "15m" ? 96 * 365 : 252;
  const win = points.slice(-Math.min(20, points.length));
  const rets = win.slice(1).map((p) => Number(p.pct_change || 0) / 100);
  const mean = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
  const variance = rets.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1);
  const annualizedVol = Math.sqrt(variance) * Math.sqrt(periodsPerYear) * 100;
  const avgRange = win.reduce((a, p) => a + Number(p.range_pct || 0), 0) / Math.max(1, win.length);
  const firstClose = win[0]?.close || 1;
  const lastClose = win[win.length - 1]?.close || firstClose;
  const returnRecent = ((lastClose - firstClose) / firstClose) * 100;
  const maxSwing = Math.max(...win.map((p) => Math.abs(Number(p.pct_change || 0))));
  return {
    annualized_vol: Number(annualizedVol.toFixed(1)),
    avg_bar_range_pct: Number(avgRange.toFixed(2)),
    return_recent_pct: Number(returnRecent.toFixed(2)),
    max_swing_pct: Number(maxSwing.toFixed(2)),
  };
}

async function fetchBinanceHistory(symbol, rangeCfg, pairOverride = null, sourceLabel = "Binance 24/7 OHLCV") {
  const pair = pairOverride || BINANCE_MAP[symbol];
  if (!pair) throw new Error("Not a Binance symbol");
  const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
    pair
  )}&interval=${encodeURIComponent(rangeCfg.binanceInterval)}&limit=${rangeCfg.binanceLimit}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6500) });
  if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length < 3) throw new Error("Empty Binance klines");
  const rawPoints = rows.map((r) => {
    const ts = Math.floor(Number(r[0]) / 1000);
    return {
      ts,
      date: formatIsoDate(ts),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
    };
  });
  const points = enrichOhlcvPoints(rawPoints);
  const lastClose = points.length ? points[points.length - 1].close : null;
  return {
    source: sourceLabel,
    currency: "USD",
    exchangeName: "Binance",
    regularMarketPrice: lastClose,
    points,
  };
}

async function fetchYahooHistoryHost(host, symbol, yahooRange, interval) {
  const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?range=${encodeURIComponent(yahooRange)}&interval=${encodeURIComponent(interval)}`;

  const res = await fetch(url, {
    headers: HEADERS,
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) throw new Error(`Yahoo(${host}) HTTP ${res.status}`);
  const payload = await res.json();
  const result = payload?.chart?.result?.[0];
  if (!result) throw new Error(`Empty Yahoo(${host}) result`);

  const meta = result.meta || {};
  const timestamps = result.timestamp || [];
  const q = result.indicators?.quote?.[0] || {};
  const opens = q.open || [];
  const highs = q.high || [];
  const lows = q.low || [];
  const closes = q.close || [];
  const volumes = q.volume || [];
  const rawPoints = [];

  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts !== "number" || typeof close !== "number" || !Number.isFinite(close)) continue;
    rawPoints.push({
      ts,
      date: formatIsoDate(ts),
      open: opens[i],
      high: highs[i],
      low: lows[i],
      close,
      volume: volumes[i],
    });
  }

  const points = enrichOhlcvPoints(rawPoints);
  if (points.length < 3) throw new Error(`Insufficient Yahoo(${host}) points`);
  return {
    source: `Yahoo Finance OHLCV (${host.split(".")[0]})`,
    currency: meta.currency || null,
    exchangeName: meta.exchangeName || null,
    regularMarketPrice:
      typeof meta.regularMarketPrice === "number" ? Number(meta.regularMarketPrice.toFixed(4)) : points[points.length - 1].close,
    points,
  };
}

async function fetchStooqHistory(symbol, rangeCfg) {
  const stooqSym = STOOQ_MAP[symbol];
  if (!stooqSym) throw new Error("No Stooq mapping");
  const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSym)}&i=${rangeCfg.stooqInterval}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Stooq HTTP ${res.status}`);
  const csvText = await res.text();
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 5 || !lines[0].toLowerCase().startsWith("date,")) {
    throw new Error("Invalid Stooq CSV");
  }
  const cutoffMs = Date.now() - rangeCfg.lookbackDays * 86400 * 1000;
  const rawPoints = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(",");
    if (cols.length < 5) continue;
    const dateStr = cols[0].trim();
    const parsedMs = Date.parse(`${dateStr}T00:00:00Z`);
    if (!Number.isFinite(parsedMs) || parsedMs < cutoffMs) continue;
    rawPoints.push({
      ts: Math.floor(parsedMs / 1000),
      date: dateStr,
      open: Number(cols[1]),
      high: Number(cols[2]),
      low: Number(cols[3]),
      close: Number(cols[4]),
      volume: cols[5] ? Number(cols[5]) : 0,
    });
  }
  const points = enrichOhlcvPoints(rawPoints);
  if (points.length < 3) throw new Error("Insufficient Stooq points");
  return {
    source: "Stooq Daily/Weekly OHLCV",
    currency: FX_CURRENCY_MAP[symbol] || "USD",
    exchangeName: "Stooq",
    regularMarketPrice: points[points.length - 1].close,
    points,
  };
}

async function fetchFredHistory(symbol, rangeCfg) {
  const entry = FRED_MAP[symbol];
  if (!entry) throw new Error("No FRED mapping");
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(entry.id)}`;
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`FRED HTTP ${res.status}`);
  const csvText = await res.text();
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 5) throw new Error("Invalid FRED CSV");
  const cutoffMs = Date.now() - rangeCfg.lookbackDays * 86400 * 1000;
  const daily = [];
  for (let i = 1; i < lines.length; i += 1) {
    const [dateStr, valStr] = lines[i].split(",");
    if (!dateStr || !valStr || valStr.trim() === ".") continue;
    const ms = Date.parse(`${dateStr.trim()}T00:00:00Z`);
    const val = Number(valStr.trim());
    if (!Number.isFinite(ms) || ms < cutoffMs || !Number.isFinite(val) || val <= 0) continue;
    daily.push({ ts: Math.floor(ms / 1000), date: dateStr.trim(), val });
  }
  if (daily.length < 3) throw new Error("Insufficient FRED points");
  const rawPoints = [];
  if (rangeCfg.interval === "1wk" && daily.length > 90) {
    const buckets = new Map();
    for (const row of daily) {
      const weekKey = Math.floor(row.ts / (7 * 86400));
      if (!buckets.has(weekKey)) buckets.set(weekKey, []);
      buckets.get(weekKey).push(row);
    }
    for (const grp of buckets.values()) {
      const vals = grp.map((g) => g.val);
      const last = grp[grp.length - 1];
      rawPoints.push({
        ts: last.ts,
        date: last.date,
        open: grp[0].val,
        high: Math.max(...vals),
        low: Math.min(...vals),
        close: last.val,
        volume: 0,
      });
    }
  } else {
    for (const row of daily) {
      rawPoints.push({ ts: row.ts, date: row.date, open: row.val, high: row.val, low: row.val, close: row.val, volume: 0 });
    }
  }
  const points = enrichOhlcvPoints(rawPoints);
  if (points.length < 3) throw new Error("Insufficient enriched FRED points");
  return {
    source: entry.source,
    currency: FX_CURRENCY_MAP[symbol] || "USD",
    exchangeName: "FRED",
    regularMarketPrice: points[points.length - 1].close,
    points,
  };
}

async function fetchWithFallback(symbol, rangeCfg) {
  const errors = [];
  if (BINANCE_MAP[symbol]) {
    try {
      return await fetchBinanceHistory(symbol, rangeCfg);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      return await fetchYahooHistoryHost(host, symbol, rangeCfg.yahooRange, rangeCfg.interval);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  try {
    return await fetchStooqHistory(symbol, rangeCfg);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }
  if (BINANCE_PROXY_MAP[symbol]) {
    try {
      const p = BINANCE_PROXY_MAP[symbol];
      return await fetchBinanceHistory(symbol, rangeCfg, p.pair, p.source);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  if (FRED_MAP[symbol]) {
    try {
      return await fetchFredHistory(symbol, rangeCfg);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  throw new Error(`All providers failed: ${errors.join(" | ")}`);
}

export default async function handler(req) {
  if (req?.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }
  if (req?.method && req.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }

  try {
    const url = new URL(req.url);
    const symbol = (url.searchParams.get("symbol") || "").trim();
    const rangeKey = (url.searchParams.get("range") || "1y").trim().toLowerCase();
    const forceFresh = url.searchParams.get("fresh") === "1";

    if (!ALLOWED_SYMBOLS.has(symbol)) {
      return new Response(JSON.stringify({ ok: false, error: "Unsupported symbol" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    const cleanRange = rangeKey in RANGE_MAP ? rangeKey : "1y";
    const rangeCfg = RANGE_MAP[cleanRange];
    const data = await fetchWithFallback(symbol, rangeCfg);
    const points =
      rangeCfg.maxBars && data.points.length > rangeCfg.maxBars
        ? data.points.slice(-rangeCfg.maxBars)
        : data.points;
    const volatility = computeVolatilityMetrics(points, rangeCfg.interval);

    return new Response(
      JSON.stringify({
        ok: true,
        symbol,
        range: cleanRange,
        interval: rangeCfg.interval,
        source: data.source,
        has_ohlc: true,
        intraday: Boolean(rangeCfg.intraday),
        currency: data.currency,
        exchangeName: data.exchangeName,
        regularMarketPrice: data.regularMarketPrice,
        volatility,
        points,
        fetched_at: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": forceFresh
            ? "public, s-maxage=15, stale-while-revalidate=30"
            : rangeCfg.intraday
            ? "public, s-maxage=15, stale-while-revalidate=45"
            : "public, s-maxage=120, stale-while-revalidate=600",
        },
      }
    );
  } catch (err) {
    console.error("[api/market-history] Upstream error:", err instanceof Error ? err.message : String(err));
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Failed to load market history",
      }),
      {
        status: 502,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      }
    );
  }
}
