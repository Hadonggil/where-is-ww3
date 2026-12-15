import type { MarketQuote, TensionData } from "../../types/contracts";

interface MarketTapeQuote extends MarketQuote {
  unit?: string;
  label?: string;
  label_ko?: string;
}

interface MarketTapeState {
  lang: string;
  data: (TensionData & { market_tape?: MarketTapeQuote[] }) | null;
  flashSymbols: Map<string, "up" | "down">;
}

interface MarketTapeDeps {
  state?: MarketTapeState;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (value: unknown) => string;
  patchSingleQuoteInDom?: (q: MarketQuote, dir?: "up" | "down" | null) => void;
}

(() => {
  let deps: MarketTapeDeps = {};

  function init(config: MarketTapeDeps = {}): void {
    deps = config || {};
  }

  function formatMarketPrice(q: Partial<MarketTapeQuote> | null | undefined): string {
    const quote = q || {};
    const p = Number(quote.price || 0);
    if (quote.unit === "cents") return `${p.toFixed(2)}¢`;
    if (
      quote.unit === "krw" ||
      quote.unit === "krw_stock" ||
      quote.symbol === "KRW=X" ||
      String(quote.symbol || "").endsWith(".KS")
    ) {
      return `₩${Math.round(p).toLocaleString("en-US")}`;
    }
    if (quote.unit === "jpy_int" || String(quote.symbol || "").endsWith(".T")) {
      return `¥${Math.round(p).toLocaleString("en-US")}`;
    }
    if (quote.unit === "eur") {
      return `€${p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (quote.unit === "gbp_p") {
      return `£${(p / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    if (quote.unit === "sek") {
      return `${p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kr`;
    }
    if (quote.unit === "jpy" || quote.symbol === "JPY=X") return `¥${p.toFixed(2)}`;
    if (quote.unit === "cny" || quote.symbol === "CNY=X") return `¥${p.toFixed(4)}`;
    if (quote.unit === "twd" || quote.symbol === "TWD=X") return `NT$${p.toFixed(2)}`;
    if (quote.unit === "eurusd" || quote.symbol === "EURUSD=X") return `$${p.toFixed(4)}`;
    if (quote.unit === "gbpusd" || quote.symbol === "GBPUSD=X") return `$${p.toFixed(4)}`;
    if (quote.unit === "chf" || quote.symbol === "CHF=X") return `CHF ${p.toFixed(4)}`;
    if (quote.unit === "index" || quote.symbol === "^VIX" || quote.symbol === "DX-Y.NYB" || quote.symbol === "^SOX") {
      return p >= 1000
        ? p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : p.toFixed(2);
    }
    if (quote.symbol === "BTC-USD") return `$${Math.round(p).toLocaleString("en-US")}`;
    return `$${p.toFixed(2)}`;
  }

  function renderMarketTape(): void {
    const state = deps.state;
    const el = deps.el || ((id: string) => document.getElementById(id));
    const escapeHtml = deps.escapeHtml || ((v: unknown) => String(v ?? ""));
    const patchSingleQuoteInDom = deps.patchSingleQuoteInDom;
    const wrap = el("market-tape");
    if (!state || !wrap) return;

    const tape = state.data?.market_tape || [];
    if (!tape.length) {
      wrap.innerHTML = `<span class="ticker-loading">Market telemetry offline</span>`;
      return;
    }

    const existingNodes = wrap.querySelectorAll("[data-ticker-sym]");
    if (
      existingNodes.length === tape.length &&
      wrap.dataset.lang === state.lang &&
      tape.every((q) => wrap.querySelector(`[data-ticker-sym="${q.symbol}"]`))
    ) {
      for (const q of tape) {
        patchSingleQuoteInDom?.(q, state.flashSymbols.get(q.symbol) || null);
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
        const rawLabel = String(state.lang === "ko" && q.label_ko ? q.label_ko : q.label || q.symbol || "");
        const shortName = rawLabel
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

  window.WW3MarketTape = {
    init,
    formatMarketPrice,
    renderMarketTape,
  };
})();

export {};
