/**
 * WHERE IS WW3? — 5-Stage Civilian Survival Kit, Gear Dossier & Threat-to-Prep Bridge
 * Strict TypeScript migration (Step 4 Batch B).
 */
import type { MarketQuote, SignalItem, SupportedLang, TheaterItem } from "../../types/contracts";

interface PrepMarketConfig {
  label: string;
  symbol: string;
  fxFromUsd: number;
  roundTo: number;
}

interface PrepAffiliateConfig {
  amazon_tag?: string;
  coupang_lptag?: string;
  coupang_tag?: string;
  coupang_subid?: string;
}

interface PrepItemPick {
  model_ko?: string;
  model_en?: string;
  query_ko?: string;
  query_en?: string;
  direct_url_kr?: string;
  direct_url_us?: string;
}

interface SupplyItem {
  id: string;
  stage: number;
  category: string;
  name: string;
  name_ko?: string;
  spec?: string;
  spec_ko?: string;
  why?: string;
  why_ko?: string;
  shelf_life?: string;
  shelf_life_ko?: string;
  per_person?: boolean;
  no_purchase?: boolean;
  cash_hint?: string;
  cash_hint_ko?: string;
  ref_usd?: number;
  ref_krw?: number;
  live_krw?: number;
  live_mall_ko?: string;
  live_url_ko?: string;
  query_ko?: string;
  query_en?: string;
  picks?: Record<string, PrepItemPick>;
}

interface PrepStageMeta {
  stage: number;
  code: string;
  min: number;
  max: number;
  severity: string;
  title: string;
  title_ko: string;
  stance: string;
  stance_ko: string;
  directive: string;
  directive_ko: string;
}

interface Stage5Action {
  id: string;
  title: string;
  title_ko?: string;
  desc: string;
  desc_ko?: string;
  cta_en: string;
  cta_ko?: string;
  url_en: string;
  url_ko?: string;
}

interface HoardingSignal {
  status: string;
  hit_count: number;
  note_en?: string;
  note_ko?: string;
}

interface SuppliesPayload {
  stages?: PrepStageMeta[];
  items?: SupplyItem[];
  stage5_actions?: Stage5Action[];
  affiliate?: PrepAffiliateConfig;
  hoarding_signal?: HoardingSignal;
}

interface PrepLoadoutPack {
  id: string;
  code: string;
  accent: string;
  title_en: string;
  title_ko: string;
  desc_en: string;
  desc_ko: string;
  item_ids: string[];
}

interface ThreatAlert {
  id: string;
  severity: "high" | "elevated";
  icon: string;
  title: string;
  title_ko: string;
  reason: string;
  reason_ko: string;
  item_ids: string[];
  action_ids: string[];
  theater: string;
}

interface ThreatPriorityInfo {
  alert: ThreatAlert;
  reason: string;
  reason_ko: string;
}

interface PrepDataInput {
  trending_topics?: Array<{ id?: string; heat?: string; mentions?: number; tag?: string; tag_ko?: string; surge_pct?: number }>;
  market_tape?: Array<MarketQuote & { label?: string; label_ko?: string }>;
  seismic_events?: Array<{ category?: string; is_explosion?: boolean; is_shallow?: boolean; mag?: number; watch_site?: string }>;
  theaters?: Array<TheaterItem & { id?: string }>;
  signals?: SignalItem[];
  overall?: { layers?: Record<string, number> };
  what_if_scenarios?: Array<{ id: string }>;
}

interface SurvivalPrepState {
  lang: SupportedLang | string;
  prepMarket: string | null;
  prepHouseholdSize: number;
  prepMode: "live" | "custom" | string;
  prepCustomScore: number | null;
  prepFilterStage: string;
  prepCategoryFilter: string;
  prepLoadoutPack: string | null;
  prepHazardFilter?: string;
  prepMissingOnly: boolean;
  ownedSupplies: Set<string>;
  selectedScenarios: Set<string>;
  supplies: SuppliesPayload | null;
  supplyMedia?: { items?: Record<string, { local_img?: string; source_url?: string; credit?: string; license?: string }> } | null;
  data: PrepDataInput | null;
}

interface SimProjection {
  baseScore: number;
  projScore: number;
  hasSim: boolean;
  effectiveDelta?: number;
}

interface SurvivalPrepDeps {
  state?: SurvivalPrepState;
  el?: (id: string) => HTMLElement | null;
  tacIcon?: (name: string) => string;
  escapeHtml?: (v: unknown) => string;
  clamp?: (v: number, min: number, max: number) => number;
  formatSigned?: (v: unknown, suffix?: string) => string;
  computeSimulationProjection?: () => SimProjection;
  buildShareUrl?: (hasSim?: boolean) => string;
  copyWithFeedback?: (btn: HTMLElement, text: string, doneLabel?: string) => void;
  showAppToast?: (msg: string, tone?: string) => void;
  syncUrlState?: (push?: boolean) => void;
  syncHouseholdProfile?: (patch: { people?: number }) => void;
  getPrepHazardById?: (id: string) => { item_ids: string[] } | null;
  renderAll?: () => void;
  renderPrepZeroCostSection?: () => void;
  renderPrepHazardBar?: () => void;
  renderPrepPlannerSection?: () => void;
  renderOfflineProtocolsSection?: () => void;
}

interface MarketLinkEntry {
  label: string;
  url: string;
  isAmazon?: boolean;
  merchant?: string;
}

interface MarketLinksBundle {
  primary: MarketLinkEntry;
  secondary: MarketLinkEntry[];
}

interface PrepDisclosureResult {
  hasAffiliate: boolean;
  text: string;
}

(() => {
  const PREP_OWNED_KEY = "ww3-prep-owned";
  const PREP_MARKET_KEY = "ww3-prep-market";
  const PREP_MARKET_ORDER = ["us", "eu", "uk", "jp", "kr", "global"];
  const PREP_MARKETS = (window.WW3ReadinessCatalog?.PREP_MARKETS || {}) as Record<string, PrepMarketConfig>;
  const PREP_LOADOUT_PACKS = (window.WW3ReadinessCatalog?.PREP_LOADOUT_PACKS || []) as PrepLoadoutPack[];
  const PREP_CAT_ACCENT = (window.WW3ReadinessCatalog?.PREP_CAT_ACCENT || {}) as Record<string, string>;

  let state: SurvivalPrepState | null = null;
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let tacIcon: (name: string) => string = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let clamp: (v: number, min: number, max: number) => number = (v, min, max) => Math.min(max, Math.max(min, v));
  let formatSigned: (v: unknown, suffix?: string) => string = (v, suffix = "") =>
    `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let computeSimulationProjection: () => SimProjection = () => ({ baseScore: 0, projScore: 0, hasSim: false });
  let buildShareUrl: (hasSim?: boolean) => string = () => "";
  let copyWithFeedback: (btn: HTMLElement, text: string, doneLabel?: string) => void = () => {};
  let showAppToast: (msg: string, tone?: string) => void = () => {};
  let syncUrlState: (push?: boolean) => void = () => {};
  let syncHouseholdProfile: (patch: { people?: number }) => void = () => {};
  let getPrepHazardById: (id: string) => { item_ids: string[] } | null = () => null;
  let renderAll: () => void = () => {};
  let renderPrepZeroCostSection: () => void = () => {};
  let renderPrepHazardBar: () => void = () => {};
  let renderPrepPlannerSection: () => void = () => {};
  let renderOfflineProtocolsSection: () => void = () => {};

  function getEffectiveMarket(): string {
    if (state?.prepMarket && PREP_MARKETS[state.prepMarket]) {
      return state.prepMarket;
    }
    return state?.lang === "ko" ? "kr" : "us";
  }

  function renderMarketSwitchHtml(activeMarket: string): string {
    return PREP_MARKET_ORDER.map((code) => {
      const m = PREP_MARKETS[code];
      if (!m) return "";
      return `<button class="seg-btn ${activeMarket === code ? "is-active" : ""}" data-prep-market="${code}" type="button">${m.label}</button>`;
    }).join("");
  }

  function getStageForScore(score: number): number {
    if (score >= 85) return 5;
    if (score >= 65) return 4;
    if (score >= 45) return 3;
    if (score >= 25) return 2;
    return 1;
  }

  function getStageMidpointScore(stage: number): number {
    const map: Record<number, number> = { 1: 12, 2: 35, 3: 55, 4: 75, 5: 92 };
    return map[stage] ?? 12;
  }

  function getStageMinScore(stage: number): number {
    const map: Record<number, number> = { 1: 0, 2: 25, 3: 45, 4: 65, 5: 85 };
    return map[stage] ?? 0;
  }

  function getSupplyItemQty(item: SupplyItem | null | undefined): number {
    const hh = clamp(Number(state?.prepHouseholdSize) || 1, 1, 8);
    return item?.per_person ? hh : 1;
  }

  function getSupplyItemUnitAmount(item: SupplyItem | null | undefined, market: string): number {
    if (!item || item.no_purchase) return 0;
    if (market === "kr") {
      return Number(item.live_krw || item.ref_krw || 0);
    }
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us || { fxFromUsd: 1, roundTo: 1, symbol: "$", label: "US" };
    const raw = Number(item.ref_usd || 0) * cfg.fxFromUsd;
    return cfg.roundTo > 1 ? Math.round(raw / cfg.roundTo) * cfg.roundTo : Math.round(raw);
  }

  function getSupplyItemAmount(item: SupplyItem | null | undefined, market: string): number {
    return getSupplyItemUnitAmount(item, market) * getSupplyItemQty(item);
  }

  function formatSupplyPrice(item: SupplyItem | null | undefined, market: string): string {
    const isKo = state?.lang === "ko";
    if (item?.no_purchase) {
      return isKo && item.cash_hint_ko ? item.cash_hint_ko : item.cash_hint || (isKo ? "현금 비축" : "Cash Reserve");
    }
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us || { symbol: "$", fxFromUsd: 1, roundTo: 1, label: "US" };
    const qty = getSupplyItemQty(item);
    const amt = getSupplyItemAmount(item, market);
    const suffix = qty > 1 ? (isKo ? ` (×${qty}인)` : ` (×${qty})`) : "";
    return `~${cfg.symbol}${amt.toLocaleString("en-US")}${suffix}`;
  }

  function formatBudgetTotal(amount: number, market: string): string {
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us || { symbol: "$", fxFromUsd: 1, roundTo: 1, label: "US" };
    return `${cfg.symbol}${Math.round(amount).toLocaleString("en-US")}`;
  }

  const PREP_CLICKS_KEY = "ww3_prep_clicks_v1";

  function trackPrepAffiliateClick(itemId: string | undefined, tier: string | undefined, merchant: string | undefined): void {
    if (!itemId) return;
    try {
      const raw = localStorage.getItem(PREP_CLICKS_KEY);
      const store = raw
        ? (JSON.parse(raw) as { total: number; byItem: Record<string, number>; byTier: Record<string, number>; recent: unknown[] })
        : { total: 0, byItem: {}, byTier: {}, recent: [] };
      store.total = (store.total || 0) + 1;
      store.byItem[itemId] = (store.byItem[itemId] || 0) + 1;
      const tKey = tier || "primary";
      store.byTier[tKey] = (store.byTier[tKey] || 0) + 1;
      store.recent = [
        { ts: new Date().toISOString(), itemId, tier: tKey, merchant: merchant || "", market: getEffectiveMarket() },
        ...(store.recent || []),
      ].slice(0, 50);
      localStorage.setItem(PREP_CLICKS_KEY, JSON.stringify(store));
      if (typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("ww3:prep_click", { detail: { itemId, tier: tKey, merchant } }));
      }
      if (typeof window.gtag === "function") {
        window.gtag("event", "prep_affiliate_click", { item_id: itemId, tier: tKey, merchant });
      }
      if (typeof window.plausible === "function") {
        window.plausible("PrepAffiliateClick", { props: { itemId, tier: tKey, merchant } });
      }
    } catch {
      /* ignore storage errors */
    }
  }

  if (!window.__ww3PrepClickBound) {
    window.__ww3PrepClickBound = true;
    if (typeof document.addEventListener === "function") {
      document.addEventListener("click", (e) => {
        const target = e.target as HTMLElement | null;
        const link = target?.closest?.<HTMLAnchorElement>("a[data-prep-track-item]");
        if (!link) return;
        trackPrepAffiliateClick(link.dataset.prepTrackItem, link.dataset.prepTrackTier, link.dataset.prepTrackMerchant);
      });
    }
    window.WW3PrepAnalytics = {
      getSummary: () => {
        try {
          return JSON.parse(localStorage.getItem(PREP_CLICKS_KEY) || '{"total":0,"byItem":{},"byTier":{},"recent":[]}');
        } catch {
          return { total: 0, byItem: {}, byTier: {}, recent: [] };
        }
      },
      clear: () => localStorage.removeItem(PREP_CLICKS_KEY),
    };
  }

  function buildCoupangUrl(queryText: string | undefined, affiliate: PrepAffiliateConfig | undefined): string {
    const q = encodeURIComponent(queryText || "");
    const lptag = affiliate?.coupang_lptag || affiliate?.coupang_tag || "";
    const subid = affiliate?.coupang_subid || "ww3_prep";
    const affParams = lptag ? `&lptag=${encodeURIComponent(lptag)}&subid=${encodeURIComponent(subid)}` : "";
    return `https://www.coupang.com/np/search?q=${q}&sorter=scoreDesc${affParams}`;
  }

  function buildTierMarketUrl(item: SupplyItem, tierKey: string, market: string, affiliate: PrepAffiliateConfig | undefined): string {
    const pick = item.picks?.[tierKey];
    const isKr = market === "kr";
    if (isKr && pick?.direct_url_kr) return pick.direct_url_kr;
    if (!isKr && pick?.direct_url_us) return pick.direct_url_us;
    const qKo = pick?.query_ko || item.query_ko || item.name_ko || item.name;
    const qEn = pick?.query_en || item.query_en || item.name;
    if (isKr) return buildCoupangUrl(qKo, affiliate);
    const tag = affiliate?.amazon_tag ? `&tag=${encodeURIComponent(affiliate.amazon_tag)}` : "";
    const tldMap: Record<string, string> = { us: "com", eu: "de", uk: "co.uk", jp: "co.jp", global: "com" };
    const tld = tldMap[market] || "com";
    return `https://www.amazon.${tld}/s?k=${encodeURIComponent(qEn)}${tag}`;
  }

  function buildSupplyMarketLinks(item: SupplyItem, market: string, affiliate: PrepAffiliateConfig | undefined): MarketLinksBundle {
    const stdPick = item.picks?.standard;
    const qEn = encodeURIComponent(stdPick?.query_en || item.query_en || item.name);
    const qKo = encodeURIComponent(stdPick?.query_ko || item.query_ko || item.name_ko || item.name);
    const tag = affiliate?.amazon_tag ? `&tag=${encodeURIComponent(affiliate.amazon_tag)}` : "";
    const buildUrl = (host: string, path: string) => `https://${host}${path}`;
    const amz = (tld: string) => buildUrl(`www.amazon.${tld}`, `/s?k=${qEn}${tag}`);
    const ebay = (tld: string) => buildUrl(`www.ebay.${tld}`, `/sch/i.html?_nkw=${qEn}&LH_BIN=1&_sop=15`);
    const ali = (sub = "www") =>
      buildUrl(`${sub}.aliexpress.com`, `/wholesale?SearchText=${sub === "ko" ? qKo : qEn}&SortType=price_asc`);
    const gshop = (gl: string) => buildUrl("www.google.com", `/search?tbm=shop&tbs=p_ord:p${gl ? `&gl=${gl}` : ""}&q=${qEn}`);
    const krPrimaryUrl =
      stdPick?.direct_url_kr || buildCoupangUrl(stdPick?.query_ko || item.query_ko || item.name_ko || item.name, affiliate);
    const usPrimaryUrl = stdPick?.direct_url_us || amz("com");
    const isKo = state?.lang === "ko";

    const presets: Record<string, MarketLinksBundle> = {
      kr: {
        primary: {
          label: isKo ? "쿠팡 검증 모델 ↗" : "Coupang Pick ↗",
          url: krPrimaryUrl,
          isAmazon: false,
          merchant: "coupang",
        },
        secondary: [
          {
            label: isKo ? "네이버 최저가" : "Naver",
            url: item.live_url_ko || buildUrl("search.shopping.naver.com", `/search/all?query=${qKo}&sort=price_asc`),
            merchant: "naver",
          },
          {
            label: isKo ? "다나와" : "Danawa",
            url: buildUrl("search.danawa.com", `/dsearch.php?query=${qKo}&sort=priceASC`),
            merchant: "danawa",
          },
          { label: isKo ? "알리" : "AliExpress", url: ali("ko"), merchant: "aliexpress" },
          { label: "Amazon US", url: usPrimaryUrl, merchant: "amazon_us" },
        ],
      },
      eu: {
        primary: { label: "Amazon DE ↗", url: amz("de"), isAmazon: true },
        secondary: [
          { label: "Amazon FR", url: amz("fr") },
          { label: "eBay EU", url: ebay("de") },
          { label: "AliExpress", url: ali() },
          { label: "Google", url: gshop("de") },
        ],
      },
      uk: {
        primary: { label: "Amazon UK ↗", url: amz("co.uk"), isAmazon: true },
        secondary: [
          { label: "eBay UK", url: ebay("co.uk") },
          { label: "Argos", url: buildUrl("www.argos.co.uk", `/search/${qEn}/?sort=price:asc`) },
          { label: "AliExpress", url: ali() },
          { label: "Google", url: gshop("gb") },
        ],
      },
      jp: {
        primary: { label: "Amazon JP ↗", url: amz("co.jp"), isAmazon: true },
        secondary: [
          { label: "Rakuten", url: buildUrl("search.rakuten.co.jp", `/search/mall/${qEn}/?s=2`) },
          { label: "Yahoo! JP", url: buildUrl("shopping.yahoo.co.jp", `/search?p=${qEn}&X=2`) },
          { label: "AliExpress", url: ali() },
        ],
      },
      global: {
        primary: { label: "Amazon Global ↗", url: amz("com"), isAmazon: true },
        secondary: [
          { label: "AliExpress", url: ali() },
          { label: "eBay", url: ebay("com") },
          { label: "Google Shop", url: gshop("") },
        ],
      },
      us: {
        primary: { label: "Amazon US ↗", url: amz("com"), isAmazon: true },
        secondary: [
          { label: "Walmart", url: buildUrl("www.walmart.com", `/search?q=${qEn}&sort=price_low`) },
          { label: "eBay", url: ebay("com") },
          { label: "AliExpress", url: ali() },
          { label: "Google", url: gshop("") },
        ],
      },
    };

    return presets[market] || presets.us;
  }

  function toggleOwnedSupply(itemId: string | undefined): void {
    if (!itemId || !state) return;
    const adding = !state.ownedSupplies.has(itemId);
    if (adding) {
      state.ownedSupplies.add(itemId);
    } else {
      state.ownedSupplies.delete(itemId);
    }
    localStorage.setItem(PREP_OWNED_KEY, JSON.stringify(Array.from(state.ownedSupplies)));
    const cnt = state.ownedSupplies.size;
    showAppToast(
      state.lang === "ko"
        ? adding
          ? `보유 체크됨 (총 ${cnt}종)`
          : `보유 해제됨 (총 ${cnt}종)`
        : adding
          ? `Marked owned (${cnt} total)`
          : `Unchecked (${cnt} total)`,
      adding ? "ok" : "info"
    );
    renderSurvivalPrep();
  }

  function simulateStageOnGauge(targetStage: number): void {
    if (!state?.data) return;
    const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
    state.selectedScenarios.clear();
    const picksByStage: Record<number, string[]> = {
      3: ["gulf_refinery_drone"],
      4: ["hormuz_tanker_standoff", "nato_airspace_incident"],
      5: ["hormuz_tanker_standoff", "taiwan_full_blockade", "direct_clash"],
    };
    for (const id of picksByStage[targetStage] || []) {
      if (validIds.has(id)) state.selectedScenarios.add(id);
    }
    state.prepFilterStage = "active";
    renderAll();
    syncUrlState();
  }

  function renderPrepGearVisualSvg(category: string, accent: string, isLarge = false): string {
    const cls = isLarge ? "arsenal-bp-svg is-large" : "prep-gear-svg";
    const stroke = escapeHtml(accent || "#38bdf8");
    const glyphs: Record<string, string> = {
      water_food: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M120 34 C120 34 94 68 94 86 A26 26 0 0 0 146 86 C146 68 120 34 120 34 Z" fill="${stroke}" fill-opacity="0.12"/><path d="M108 88 A12 12 0 0 0 120 100" stroke-opacity="0.85"/><rect x="166" y="48" width="46" height="58" rx="4" stroke-opacity="0.65"/><line x1="174" y1="64" x2="204" y2="64" stroke-opacity="0.5"/><line x1="174" y1="76" x2="198" y2="76" stroke-opacity="0.5"/><line x1="174" y1="88" x2="204" y2="88" stroke-opacity="0.5"/></g>`,
      power_comm: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="130,30 106,74 126,74 118,112 154,64 132,64" fill="${stroke}" fill-opacity="0.16"/><path d="M172 48 A28 28 0 0 1 172 96" stroke-opacity="0.65"/><path d="M184 38 A42 42 0 0 1 184 106" stroke-opacity="0.4"/><circle cx="162" cy="72" r="4" fill="${stroke}"/></g>`,
      medical_protect: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="94" y="40" width="64" height="64" rx="6" fill="${stroke}" fill-opacity="0.1"/><path d="M126 54 V90 M108 72 H144" stroke-width="3"/><path d="M186 44 L208 54 V74 C208 88 198 98 186 104 C174 98 164 88 164 74 V54 Z" stroke-opacity="0.72"/></g>`,
      evac_docs: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="104" y="44" width="54" height="64" rx="8" fill="${stroke}" fill-opacity="0.12"/><path d="M118 44 V34 A13 13 0 0 1 144 34 V44"/><line x1="104" y1="66" x2="158" y2="66" stroke-opacity="0.65"/><rect x="122" y="76" width="18" height="14" rx="2"/><path d="M176 52 H208 M176 68 H202 M176 84 H196" stroke-opacity="0.65"/></g>`,
    };
    return `<svg class="${cls}" viewBox="0 0 300 140" aria-hidden="true">${glyphs[category] || glyphs.evac_docs}</svg>`;
  }

  function openPrepGearDossier(itemId: string | undefined): void {
    const dlg = el("prep-gear-dialog") as HTMLDialogElement | null;
    const supplies = state?.supplies;
    const item = (supplies?.items || []).find((it) => it.id === itemId);
    if (!dlg || !item || !state || !supplies) return;

    const isKo = state.lang === "ko";
    const market = getEffectiveMarket();
    const isOwned = state.ownedSupplies.has(item.id);
    const itemName = isKo && item.name_ko ? item.name_ko : item.name;
    const itemSpec = isKo && item.spec_ko ? item.spec_ko : item.spec;
    const itemWhy = isKo && item.why_ko ? item.why_ko : item.why;
    const shelfText = isKo && item.shelf_life_ko ? item.shelf_life_ko : item.shelf_life || (isKo ? "반영구 보관" : "Long-term");
    const priceLabel = formatSupplyPrice(item, market);
    const qty = getSupplyItemQty(item);
    const qtyText = item.per_person ? (isKo ? `개인별 ×${qty}인` : `Per-person ×${qty}`) : isKo ? "가구 공용 1세트" : "Household ×1";
    const accent = PREP_CAT_ACCENT[item.category] || "#38bdf8";
    const catLabels: Record<string, string> = isKo
      ? { water_food: "식수·식량", power_comm: "전력·통신", medical_protect: "응급·방호", evac_docs: "대피·서류" }
      : { water_food: "WATER / FOOD", power_comm: "POWER / COMM", medical_protect: "MEDICAL / CBRN", evac_docs: "EVAC / DOCS" };
    const catLabel = catLabels[item.category] || "GEAR";
    const links = buildSupplyMarketLinks(item, market, supplies.affiliate);
    const gearCode = String(item.id || "GEAR").toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const stagePct = Math.min(100, Math.round((item.stage / 4) * 100));

    const merchantLabel = market === "kr" ? (isKo ? "쿠팡 바로가기 ↗" : "Shop Coupang ↗") : "Shop Amazon ↗";
    const merchantKey = market === "kr" ? "coupang" : `amazon_${market}`;
    const tierDefs = item.no_purchase
      ? []
      : [
          {
            key: "essential",
            code: "TIER 01 // ESSENTIAL",
            name: isKo ? item.picks?.essential?.model_ko || "입문 · 가성비" : item.picks?.essential?.model_en || "Budget Essential",
            note: isKo ? "최소 예산으로 핵심 규격만 빠르게 확보" : "Lowest-cost compliant baseline pick",
            url: buildTierMarketUrl(item, "essential", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
          {
            key: "standard",
            code: "TIER 02 // STANDARD ★",
            name: isKo ? item.picks?.standard?.model_ko || "검증 베스트셀러" : item.picks?.standard?.model_en || "Verified Standard",
            note: isKo ? "리뷰·내구성 검증된 주력 추천 모델" : "Most reliable everyday & emergency balance",
            url: buildTierMarketUrl(item, "standard", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
          {
            key: "pro",
            code: "TIER 03 // TACTICAL PRO",
            name: isKo ? item.picks?.pro?.model_ko || "고내구 택티컬 프로" : item.picks?.pro?.model_en || "Pro Tactical Grade",
            note: isKo ? "장기 정전·극한 환경 대응 고스펙 장비" : "Heavy-duty field-proven long-life gear",
            url: buildTierMarketUrl(item, "pro", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
        ];

    const mediaItem = state.supplyMedia?.items?.[item.id] || null;
    const hasPhoto = Boolean(mediaItem?.local_img);
    const photoCreditHtml =
      hasPhoto && mediaItem?.source_url
        ? `<a class="arsenal-photo-credit-link" href="${escapeHtml(mediaItem.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mediaItem.credit || "Wikimedia")} · ${escapeHtml(mediaItem.license || "CC")} ↗</a>`
        : `<span>${escapeHtml(priceLabel)}</span>`;

    dlg.innerHTML = `
      <div class="arsenal-dossier-shell" style="--cat-color:${escapeHtml(accent)}">
        <div class="arsenal-modal-visual arsenal-modal-hero${hasPhoto ? " has-photo" : ""}" style="--cat-color:${escapeHtml(accent)}">
          ${hasPhoto && mediaItem?.local_img ? `<img class="arsenal-real-photo is-loaded" src="${escapeHtml(mediaItem.local_img)}" alt="${escapeHtml(itemName)}" decoding="async" onerror="this.remove()" /><div class="arsenal-photo-scrim" aria-hidden="true"></div>` : ""}
          ${renderPrepGearVisualSvg(item.category, accent, true)}
          <div class="arsenal-hero-scrim" aria-hidden="true"></div>
          <div class="arsenal-hero-top">
            <div class="arsenal-hero-tags">
              <span class="arsenal-sys-tag">GEAR // ${escapeHtml(gearCode)}</span>
              <span class="arsenal-cat-tag">${escapeHtml(catLabel)}</span>
              <span class="arsenal-role-tag is-def">STAGE ${item.stage}</span>
              ${isOwned ? `<span class="arsenal-dual-pill">OWNED ✓</span>` : ""}
            </div>
            <button type="button" class="arsenal-hero-close" data-close-prep-modal aria-label="${isKo ? "닫기" : "Close"}" title="ESC">✕</button>
          </div>
          <div class="arsenal-hero-bottom">
            <div class="arsenal-hero-identity">
              <div class="arsenal-hero-nation">TACTICAL QUARTERMASTER · ${escapeHtml(qtyText)}</div>
              <h2 class="arsenal-hero-title">${escapeHtml(itemName)}</h2>
            </div>
            <div class="arsenal-modal-visual-meta">
              ${photoCreditHtml}
            </div>
          </div>
        </div>

        <div class="modal-body arsenal-modal-body">
          <p class="arsenal-modal-summary">${escapeHtml(itemWhy)}</p>

          <div class="arsenal-telemetry-strip">
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${isKo ? "예상 단가" : "EST. PRICE"}</span>
              <strong class="arsenal-telemetry-val">${escapeHtml(priceLabel)}</strong>
              <span class="arsenal-micro-bar"><i style="width:62%"></i></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${isKo ? "권장 수량" : "RECOMMENDED QTY"}</span>
              <strong class="arsenal-telemetry-val">${escapeHtml(qtyText)}</strong>
              <span class="arsenal-micro-bar"><i style="width:${Math.min(100, qty * 25)}%"></i></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${isKo ? "보관 수명" : "SHELF LIFE"}</span>
              <strong class="arsenal-telemetry-val is-status">${escapeHtml(shelfText)}</strong>
              <span class="arsenal-status-bar"></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${isKo ? "권장 단계" : "PROTOCOL STAGE"}</span>
              <strong class="arsenal-telemetry-val">STAGE ${item.stage}</strong>
              <span class="arsenal-micro-bar"><i style="width:${stagePct}%"></i></span>
            </div>
          </div>

          <div class="arsenal-spec-sheet">
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${isKo ? "CORE SPEC · 핵심 권장 규격" : "CORE SPEC"}</span>
              <p>${escapeHtml(itemSpec)}</p>
            </div>
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${isKo ? "FIELD NOTE · 보관·운용 체크" : "FIELD NOTE"}</span>
              <p>${escapeHtml(item.no_purchase ? (isKo ? "자택 방수 파우치에 소액권·동전으로 분산 보관" : "Store small bills in waterproof home pouch") : isKo ? `보관 수명(${shelfText}) 기준 6개월마다 점검·순환 권장` : `Inspect & rotate every 6 months (${shelfText})`)}</p>
            </div>
          </div>

          ${
            tierDefs.length
              ? `<div class="arsenal-section-box">
                  <div class="arsenal-box-kicker"><span class="arsenal-kicker-dot is-amber"></span>${isKo ? "BUYING TIERS · 등급별 최저가 탐색" : "BUYING TIERS · DIRECT MARKET ACCESS"}</div>
                  <div class="prep-tier-grid">
                    ${tierDefs
                      .map(
                        (t) => `
                      <a class="prep-tier-card${t.key === "standard" ? " is-featured" : ""}" href="${escapeHtml(t.url)}" data-prep-track-item="${escapeHtml(item.id)}" data-prep-track-tier="${escapeHtml(t.key)}" data-prep-track-merchant="${escapeHtml(t.merchant)}" target="_blank" rel="noopener noreferrer">
                        <span class="prep-tier-code">${escapeHtml(t.code)}</span>
                        <strong class="prep-tier-name">${escapeHtml(t.name)}</strong>
                        <p class="prep-tier-note">${escapeHtml(t.note)}</p>
                        <span class="prep-tier-cta">${escapeHtml(t.cta)}</span>
                      </a>
                    `
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
        </div>

        <div class="arsenal-modal-footer">
          <button type="button" class="btn-chip arsenal-foot-btn${isOwned ? " is-accent" : ""}" data-prep-modal-own="${escapeHtml(item.id)}">${isOwned ? (isKo ? "✓ 보유 완료 (해제)" : "✓ Owned (Unmark)") : isKo ? "+ 보유 체크하기" : "+ Mark as Owned"}</button>
          <div class="row-actions-inline">
            ${
              item.no_purchase
                ? ""
                : `<a class="btn-chip is-accent arsenal-foot-btn" href="${escapeHtml(links.primary.url)}" data-prep-track-item="${escapeHtml(item.id)}" data-prep-track-tier="modal_primary" data-prep-track-merchant="${escapeHtml(links.primary.merchant || market)}" target="_blank" rel="noopener noreferrer">${escapeHtml(links.primary.label)}</a>`
            }
          </div>
        </div>
      </div>
    `;

    dlg.querySelector("[data-close-prep-modal]")?.addEventListener("click", () => dlg.close());
    dlg.querySelector("[data-prep-modal-own]")?.addEventListener("click", () => {
      toggleOwnedSupply(item.id);
      openPrepGearDossier(item.id);
    });
    if (!dlg.dataset.prepBound) {
      dlg.dataset.prepBound = "1";
      dlg.addEventListener("click", (e) => {
        if (e.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
          dlg.close();
        }
      });
    }
    if (!dlg.open) dlg.showModal();
  }

  function buildSupplyCardHtml(
    item: SupplyItem,
    activeStage: number,
    market: string,
    affiliate: PrepAffiliateConfig | undefined,
    isCompact = false,
    threatPriorityInfo: ThreatPriorityInfo | null = null
  ): string {
    const isKo = state?.lang === "ko";
    const isOwned = Boolean(state?.ownedSupplies?.has(item.id));
    const isThreatPriority = Boolean(threatPriorityInfo);
    const isOutOfStage = item.stage > activeStage;
    const isUpcoming = !isThreatPriority && isOutOfStage;
    const itemName = isKo && item.name_ko ? item.name_ko : item.name;
    const itemSpec = isKo && item.spec_ko ? item.spec_ko : item.spec;
    const itemWhy = isKo && item.why_ko ? item.why_ko : item.why;
    const priceLabel = formatSupplyPrice(item, market);
    const links = buildSupplyMarketLinks(item, market, affiliate);
    const accent = PREP_CAT_ACCENT[item.category] || "#38bdf8";
    const stageMin = getStageMinScore(item.stage);
    let stageBadge = `STAGE ${item.stage}`;
    let stageBadgeClass = "";
    if (isThreatPriority && isOutOfStage) {
      stageBadge = isKo ? `S${item.stage} · 위협 우선` : `S${item.stage} · PRIORITY`;
      stageBadgeClass = "prep-stage-tag-new";
    } else if (isUpcoming) {
      stageBadge = isKo ? `S${item.stage} (${stageMin}%+)` : `S${item.stage} (${stageMin}%+)`;
      stageBadgeClass = "prep-stage-tag-up";
    } else if (item.stage === 1) {
      stageBadge = isKo ? "S1 · 평시 필수" : "S1 · CORE";
      stageBadgeClass = "prep-stage-tag-base";
    } else if (item.stage === activeStage) {
      stageBadge = isKo ? `S${item.stage} · 단계 추가` : `S${item.stage} · ADDED`;
      stageBadgeClass = "prep-stage-tag-new";
    } else {
      stageBadge = isKo ? `S${item.stage} · 누적` : `S${item.stage} · INCL`;
    }
    const liveTag =
      !item.no_purchase && market === "kr" && item.live_krw
        ? `<span class="prep-live-badge">${escapeHtml(item.live_mall_ko || "LIVE")}</span>`
        : "";
    const threatTitle = threatPriorityInfo
      ? isKo
        ? threatPriorityInfo.alert.title_ko || threatPriorityInfo.alert.title
        : threatPriorityInfo.alert.title
      : "";
    const threatBadgeHtml =
      isThreatPriority && !isCompact
        ? `<div class="prep-threat-badge">${escapeHtml(isKo ? `실시간 위협 우선 · ${threatTitle}` : `LIVE THREAT · ${threatTitle}`)}</div>`
        : "";

    const catLabels: Record<string, string> = isKo
      ? { water_food: "식수·식량", power_comm: "전력·통신", medical_protect: "응급·방호", evac_docs: "대피·서류" }
      : { water_food: "Water/Food", power_comm: "Power/Comm", medical_protect: "Medical", evac_docs: "Evac/Docs" };
    const catLabel = catLabels[item.category] || "";
    const qty = getSupplyItemQty(item);
    const qtyText = item.per_person ? (isKo ? `×${qty}인` : `×${qty}P`) : isKo ? "공용 1세트" : "×1 Set";
    const shelfText = isKo && item.shelf_life_ko ? item.shelf_life_ko : item.shelf_life || "";
    const tagsHtml = isCompact
      ? ""
      : `<div class="prep-item-tags">
          ${catLabel ? `<span class="prep-meta-chip">${escapeHtml(catLabel)}</span>` : ""}
          <span class="prep-meta-chip is-qty">${escapeHtml(qtyText)}</span>
          ${shelfText ? `<span class="prep-meta-chip is-shelf">${escapeHtml(shelfText)}</span>` : ""}
        </div>`;

    const footerHtml = item.no_purchase
      ? `<div class="prep-cash-note">${isKo ? "비용 0원 준비 — 집에 있는 소액권 현금·서류를 방수 파우치에 정리" : "Zero-cost step — organize small bills &amp; key docs in a waterproof pouch"}</div>`
      : `<div class="market-links-row">
          <button type="button" class="prep-dossier-btn is-primary-guide" data-prep-dossier="${escapeHtml(item.id)}">${isCompact ? (isKo ? "규격 · 가이드 →" : "Spec Guide →") : isKo ? "규격 · 준비 가이드 →" : "Specs &amp; Guide →"}</button>
          <a class="prep-ref-link" href="${escapeHtml(links.primary.url)}" data-prep-track-item="${escapeHtml(item.id)}" data-prep-track-tier="primary" data-prep-track-merchant="${escapeHtml(links.primary.merchant || market)}" target="_blank" rel="noopener noreferrer">${isKo ? "참고 검색 ↗" : "Ref. Search ↗"}</a>
        </div>`;

    const mediaItem = state?.supplyMedia?.items?.[item.id] || null;
    const hasPhoto = Boolean(mediaItem?.local_img);
    const visualHeaderHtml = isCompact
      ? ""
      : `<div class="prep-gear-visual${hasPhoto ? " has-photo" : ""}" style="--gear-accent:${escapeHtml(accent)}" data-prep-dossier="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="${escapeHtml(itemName)}">
          ${hasPhoto && mediaItem?.local_img ? `<img class="prep-real-photo" src="${escapeHtml(mediaItem.local_img)}" alt="${escapeHtml(itemName)}" loading="lazy" decoding="async" onerror="this.remove()" /><div class="prep-photo-scrim" aria-hidden="true"></div>` : ""}
          ${renderPrepGearVisualSvg(item.category, accent, false)}
          <div class="prep-gear-visual-top">
            <span class="mono-tag ${stageBadgeClass}">${escapeHtml(stageBadge)}</span>
            <span class="prep-gear-price-pill">${escapeHtml(priceLabel)}${liveTag}</span>
          </div>
          <div class="prep-gear-visual-bottom">
            <span class="prep-gear-code">${escapeHtml(String(item.id || "").toUpperCase())}</span>
            <span class="prep-gear-inspect">SPEC ↗</span>
          </div>
        </div>`;

    return `
      <article class="prep-item-card ${isCompact ? "" : "is-tactical-card"} ${isOwned ? "is-owned" : ""} ${isUpcoming ? "is-upcoming" : ""} ${isThreatPriority ? "is-threat-priority" : ""}">
        ${visualHeaderHtml}
        <div class="prep-card-body">
          <div class="prep-item-top">
            <label class="prep-check-label">
              <input type="checkbox" class="prep-check-input" data-prep-own="${escapeHtml(item.id)}" ${isOwned ? "checked" : ""} />
              <span class="prep-item-name">${escapeHtml(itemName)}</span>
            </label>
            ${isCompact ? `<span class="prep-price-tag">${escapeHtml(priceLabel)}${liveTag}</span>` : ""}
          </div>
          <div class="prep-item-meta">
            ${isCompact ? `<span class="mono-tag ${stageBadgeClass}">${escapeHtml(stageBadge)}</span>` : ""}
            <span>${escapeHtml(itemSpec)}</span>
          </div>
          ${tagsHtml}
          ${threatBadgeHtml}
          ${isCompact ? "" : `<p class="prep-item-why">${escapeHtml(itemWhy)}</p>`}
          ${footerHtml}
        </div>
      </article>
    `;
  }

  function detectActiveThreatAlerts(data: PrepDataInput | null | undefined, supplies: SuppliesPayload | null | undefined): ThreatAlert[] {
    if (!data) return [];
    const topics = data.trending_topics || [];
    const tape = data.market_tape || [];
    const seismic = data.seismic_events || [];
    const theaters = data.theaters || [];
    const signals = data.signals || [];
    const layers = data.overall?.layers || {};

    const topicMap = new Map(topics.map((t) => [t.id, t]));
    const quoteMap = new Map(tape.map((q) => [q.symbol, q]));
    const theaterMap = new Map(theaters.map((th) => [th.id, th]));
    const superpowerPts = Number(layers.superpower || 0);
    const alerts: ThreatAlert[] = [];

    const nucTopic = topicMap.get("nuclear_deterrence");
    const evacTopic = topicMap.get("diplomatic_evac");
    const nucSeismic = seismic.filter(
      (ev) => ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && Number(ev.mag || 0) >= 3.8))
    );
    const nucActive = Boolean(nucTopic && (nucTopic.heat === "hot" || Number(nucTopic.mentions || 0) >= 3));
    const evacActive = Boolean(evacTopic && (evacTopic.heat === "hot" || Number(evacTopic.mentions || 0) >= 2));
    if (superpowerPts > 0 || nucSeismic.length > 0 || nucActive || evacActive) {
      const reasonsEn: string[] = [];
      const reasonsKo: string[] = [];
      if (superpowerPts > 0) {
        reasonsEn.push(`Superpower trigger +${superpowerPts.toFixed(1)}p`);
        reasonsKo.push(`강대국 확전 트리거 +${superpowerPts.toFixed(1)}p`);
      }
      if (nucSeismic.length > 0) {
        const topEv = nucSeismic[0];
        reasonsEn.push(`USGS M${Number(topEv.mag || 0).toFixed(1)} near ${topEv.watch_site || "watch site"}`);
        reasonsKo.push(`USGS M${Number(topEv.mag || 0).toFixed(1)} 지진 (${topEv.watch_site || "감시 구역"})`);
      }
      if (nucActive && nucTopic) {
        reasonsEn.push(`${nucTopic.tag || "#NuclearAlert"} (+${Number(nucTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${nucTopic.tag_ko || "#핵·전략무기"} (+${Number(nucTopic.surge_pct || 0)}%)`);
      }
      if (evacActive && evacTopic) {
        reasonsEn.push(`${evacTopic.tag || "#EmbassyAlert"} (+${Number(evacTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${evacTopic.tag_ko || "#외교·철수경보"} (+${Number(evacTopic.surge_pct || 0)}%)`);
      }
      for (const sym of ["PAXG-USD", "GC=F"]) {
        const q = quoteMap.get(sym);
        if (q && Number(q.pct_change || 0) >= 2.0) {
          reasonsEn.push(`${sym} +${Number(q.pct_change).toFixed(2)}%`);
          reasonsKo.push(`${q.label_ko || sym} +${Number(q.pct_change).toFixed(2)}%`);
          break;
        }
      }
      const isHigh = superpowerPts > 0 || nucSeismic.length > 0 || Boolean(nucTopic && nucTopic.heat === "hot");
      alerts.push({
        id: "nuclear",
        severity: isHigh ? "high" : "elevated",
        icon: "",
        title: "Nuclear Posture & Evacuation Posture Alert",
        title_ko: "핵·전략 위협 및 대사관 철수 경보",
        reason: reasonsEn.join(" · "),
        reason_ko: reasonsKo.join(" · "),
        item_ids: ["respirator_mask", "crank_radio", "gobag_pack", "doc_pouch"],
        action_ids: ["shelter_finder", "emergency_radio"],
        theater: "GLOBAL",
      });
    }

    const energyQuotes = ["BZ=F", "CL=F", "NG=F"]
      .map((s) => quoteMap.get(s))
      .filter((q): q is MarketQuote & { label?: string; label_ko?: string } => Boolean(q));
    const hotEnergy = energyQuotes.filter((q) => Number(q.pct_change || 0) >= 3.0);
    const hormuzTopic = topicMap.get("hormuz");
    const hormuzActive = Boolean(hormuzTopic && (hormuzTopic.heat === "hot" || Number(hormuzTopic.mentions || 0) >= 3));
    if (hotEnergy.length > 0 || hormuzActive) {
      const maxEnergy = hotEnergy.reduce((mx, q) => Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn: string[] = [];
      const reasonsKo: string[] = [];
      for (const q of [...hotEnergy].sort((a, b) => Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
        reasonsEn.push(`${q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
        reasonsKo.push(`${q.label_ko || q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
      }
      if (hormuzActive && hormuzTopic) {
        reasonsEn.push(`${hormuzTopic.tag || "#Hormuz"} (+${Number(hormuzTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${hormuzTopic.tag_ko || "#호르무즈·원유"} (+${Number(hormuzTopic.surge_pct || 0)}%)`);
      }
      alerts.push({
        id: "energy",
        severity: maxEnergy >= 5.0 || (maxEnergy >= 3.0 && hormuzActive) ? "high" : "elevated",
        icon: "",
        title: "Energy & Maritime Chokepoint Shock",
        title_ko: "에너지·해협 봉쇄 쇼크 (연료·전력 대비)",
        reason: reasonsEn.join(" · "),
        reason_ko: reasonsKo.join(" · "),
        item_ids: ["power_bank", "camp_stove", "solar_panel", "led_lantern"],
        action_ids: ["offline_maps"],
        theater: "ME-HORMUZ",
      });
    }

    const foodQuotes = ["ZW=F", "ZC=F", "DBA"]
      .map((s) => quoteMap.get(s))
      .filter((q): q is MarketQuote & { label?: string; label_ko?: string } => Boolean(q));
    const hotFood = foodQuotes.filter((q) => Number(q.pct_change || 0) >= 2.5);
    const grainTopic = topicMap.get("grain_food");
    const grainActive = Boolean(grainTopic && Number(grainTopic.mentions || 0) >= 2);
    const hoardingActive = Boolean(supplies?.hoarding_signal && supplies.hoarding_signal.status !== "CALM");
    if (hotFood.length > 0 || grainActive || hoardingActive) {
      const maxFood = hotFood.reduce((mx, q) => Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn: string[] = [];
      const reasonsKo: string[] = [];
      for (const q of [...hotFood].sort((a, b) => Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
        reasonsEn.push(`${q.label || q.symbol} (${q.symbol}) +${Number(q.pct_change).toFixed(2)}%`);
        reasonsKo.push(`${q.label_ko || q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
      }
      if (grainActive && grainTopic) {
        reasonsEn.push(`${grainTopic.tag || "#FoodCorridor"} (+${Number(grainTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${grainTopic.tag_ko || "#식량·곡물위기"} (+${Number(grainTopic.surge_pct || 0)}%)`);
      }
      if (hoardingActive && supplies?.hoarding_signal) {
        reasonsEn.push(`Hoarding Radar: ${supplies.hoarding_signal.status}`);
        reasonsKo.push(`사재기 레이더: ${supplies.hoarding_signal.status}`);
      }
      alerts.push({
        id: "food",
        severity: maxFood >= 4.5 || hoardingActive ? "high" : "elevated",
        icon: "",
        title: "Grain & Food Supply Disruption Watch",
        title_ko: "곡물·식량 공급망 급등 경보",
        reason: reasonsEn.join(" · "),
        reason_ko: reasonsKo.join(" · "),
        item_ids: ["shelf_food", "water_tabs", "water_filter", "camp_stove"],
        action_ids: [],
        theater: "EU-EAST",
      });
    }

    const krwQ = quoteMap.get("KRW=X");
    const krwPct = krwQ ? Number(krwQ.pct_change || 0) : 0;
    const krTopic = topicMap.get("korea_dmz");
    const krTopicActive = Boolean(krTopic && (krTopic.heat === "hot" || Number(krTopic.mentions || 0) >= 2));
    const krTh = theaterMap.get("KR-DMZ");
    const krDelta = krTh ? Number(krTh.delta_24h || 0) : 0;
    const krScore = krTh ? Number(krTh.score || 0) : 0;
    if (krwPct >= 0.8 || krTopicActive || krDelta >= 1.5 || krScore >= 55.0) {
      const reasonsEn: string[] = [];
      const reasonsKo: string[] = [];
      if (krwPct >= 0.8) {
        reasonsEn.push(`USD/KRW +${krwPct.toFixed(2)}%`);
        reasonsKo.push(`원/달러 환율 +${krwPct.toFixed(2)}%`);
      }
      if (krTopicActive && krTopic) {
        reasonsEn.push(`${krTopic.tag || "#KoreaDMZ"} (+${Number(krTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${krTopic.tag_ko || "#한반도·탄도미사일"} (+${Number(krTopic.surge_pct || 0)}%)`);
      }
      if (krDelta >= 1.5 || krScore >= 55.0) {
        reasonsEn.push(`KR-DMZ ${krScore.toFixed(1)}% (${formatSigned(krDelta, "p")})`);
        reasonsKo.push(`한반도 전선 ${krScore.toFixed(1)}% (${formatSigned(krDelta, "p")})`);
      }
      alerts.push({
        id: "korea",
        severity: krwPct >= 1.4 || krScore >= 60.0 ? "high" : "elevated",
        icon: "",
        title: "Korean Peninsula & FX Stress Alert",
        title_ko: "한반도 긴장 · 원/달러 급변동 경보",
        reason: reasonsEn.join(" · "),
        reason_ko: reasonsKo.join(" · "),
        item_ids: ["doc_pouch", "power_bank", "gobag_pack", "ifa_kit"],
        action_ids: ["shelter_finder", "family_protocol"],
        theater: "KR-DMZ",
      });
    }

    const cyberTopic = topicMap.get("cyber_subsea");
    const cyberTopicActive = Boolean(cyberTopic && Number(cyberTopic.mentions || 0) >= 2);
    const cyberHighSigs = signals.filter((s) => s.theater === "CYBER-GRID" && s.impact === "HIGH");
    if (cyberTopicActive || cyberHighSigs.length > 0) {
      const reasonsEn: string[] = [];
      const reasonsKo: string[] = [];
      if (cyberTopicActive && cyberTopic) {
        reasonsEn.push(`${cyberTopic.tag || "#SubseaCyber"} (+${Number(cyberTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${cyberTopic.tag_ko || "#해저케이블·사이버"} (+${Number(cyberTopic.surge_pct || 0)}%)`);
      }
      if (cyberHighSigs.length > 0) {
        reasonsEn.push(`${cyberHighSigs.length} HIGH grid alert(s)`);
        reasonsKo.push(`고위험 인프라 경보 ${cyberHighSigs.length}건`);
      }
      alerts.push({
        id: "cyber",
        severity: cyberTopic && cyberTopic.heat === "hot" ? "high" : "elevated",
        icon: "",
        title: "Cyber & Subsea Infrastructure Disruption",
        title_ko: "사이버·해저케이블·전력망 마비 대비",
        reason: reasonsEn.join(" · "),
        reason_ko: reasonsKo.join(" · "),
        item_ids: ["power_bank", "crank_radio", "solar_panel", "led_lantern"],
        action_ids: ["offline_maps", "emergency_radio"],
        theater: "CYBER-GRID",
      });
    }

    alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
    return alerts;
  }

  function getThreatPriorityMap(alerts: ThreatAlert[]): Map<string, ThreatPriorityInfo> {
    const map = new Map<string, ThreatPriorityInfo>();
    for (const alert of alerts || []) {
      for (const itemId of alert.item_ids || []) {
        if (!map.has(itemId)) {
          map.set(itemId, { alert, reason: alert.reason, reason_ko: alert.reason_ko });
        }
      }
    }
    return map;
  }

  function renderOverviewThreatBridge(activeAlerts: ThreatAlert[], priorityMap: Map<string, ThreatPriorityInfo>): void {
    const bridge = el("overview-threat-bridge");
    const summaryEl = el("overview-threat-summary");
    const chipsEl = el("overview-threat-chips");
    const ctaBtn = el("btn-overview-threat-prep");
    if (!bridge || !summaryEl || !chipsEl || !ctaBtn) return;

    if (!activeAlerts || activeAlerts.length === 0 || !state?.supplies) {
      bridge.classList.add("is-hidden");
      return;
    }

    const isKo = state.lang === "ko";
    const top = activeAlerts[0];
    const extraCount = activeAlerts.length - 1;
    const title = isKo ? top.title_ko : top.title;
    const reason = isKo ? top.reason_ko : top.reason;
    summaryEl.textContent =
      extraCount > 0
        ? isKo
          ? `${top.icon} ${title} (${reason}) 외 ${extraCount}건`
          : `${top.icon} ${title} (${reason}) +${extraCount} more`
        : `${top.icon} ${title} (${reason})`;

    const itemById = new Map((state.supplies.items || []).map((it) => [it.id, it]));
    const previewItems = Array.from(priorityMap.keys())
      .map((id) => itemById.get(id))
      .filter((it): it is SupplyItem => Boolean(it))
      .slice(0, 3);
    chipsEl.innerHTML = previewItems
      .map((it) => {
        const label = isKo && it.name_ko ? it.name_ko : it.name;
        return `<span class="threat-item-mini-tag">${escapeHtml(label)}</span>`;
      })
      .join("");

    ctaBtn.innerHTML = isKo
      ? `${tacIcon("shield")}<span>맞춤 대비 (${priorityMap.size}종) →</span>`
      : `${tacIcon("shield")}<span>Targeted Prep (${priorityMap.size}) →</span>`;
    bridge.classList.remove("is-hidden");
  }

  function buildStage5PanelHtml(actions: Stage5Action[] | undefined, isEmergency: boolean): string {
    const isKo = state?.lang === "ko";
    const headingText = isKo
      ? isEmergency
        ? "5단계 개전 임계 경보 — 온라인 쇼핑 중단 · 민방위 대피 최우선"
        : "5단계(85%+) 비상 프로토콜 미리보기 — 개전 임계 시 쇼핑 대신 실행할 행동"
      : isEmergency
        ? "STAGE 5 WAR THRESHOLD — HALT SHOPPING · SHELTER PROTOCOL ACTIVE"
        : "Stage 5 (85%+) Emergency Protocol Preview — Non-Commercial Civil Defense";
    const headingIcon = tacIcon(isEmergency ? "alert" : "shield");
    const cardsHtml = (actions || [])
      .map((act) => {
        const title = isKo && act.title_ko ? act.title_ko : act.title;
        const desc = isKo && act.desc_ko ? act.desc_ko : act.desc;
        const cta = isKo && act.cta_ko ? act.cta_ko : act.cta_en;
        const url = isKo && act.url_ko ? act.url_ko : act.url_en;
        return `
          <div class="prep-s5-card">
            <div class="prep-s5-title">${escapeHtml(title)}</div>
            <p class="prep-s5-desc">${escapeHtml(desc)}</p>
            <a class="btn-lowest-price is-shelter" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cta)}</a>
          </div>
        `;
      })
      .join("");
    return `
      <div class="prep-stage5-box ${isEmergency ? "is-emergency" : ""}">
        <div class="prep-stage5-head">${headingIcon} <span>${escapeHtml(headingText)}</span></div>
        <div class="prep-s5-grid">${cardsHtml}</div>
      </div>
    `;
  }

  function bindPrepInteractiveHandlers(rootEl: ParentNode | null): void {
    if (!rootEl) return;
    rootEl.querySelectorAll<HTMLElement>("[data-prep-own]").forEach((box) => {
      box.addEventListener("change", () => toggleOwnedSupply(box.dataset.prepOwn));
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        state.prepMarket = btn.dataset.prepMarket || null;
        if (state.prepMarket) localStorage.setItem(PREP_MARKET_KEY, state.prepMarket);
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-household]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = clamp(Number(btn.dataset.prepHousehold) || 1, 1, 8);
        syncHouseholdProfile({ people: val });
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-pack]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const pid = btn.dataset.prepPack || null;
        state.prepLoadoutPack = state.prepLoadoutPack === pid ? null : pid;
        if (state.prepLoadoutPack) {
          state.prepCategoryFilter = "ALL";
        }
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-dossier]").forEach((trigger) => {
      const open = () => openPrepGearDossier(trigger.dataset.prepDossier);
      trigger.addEventListener("click", open);
      if (trigger.tagName !== "BUTTON") {
        trigger.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        });
      }
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        state.prepLoadoutPack = null;
        state.prepCategoryFilter = btn.dataset.prepCat || "ALL";
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-missing-only]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        state.prepMissingOnly = !state.prepMissingOnly;
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        state.prepLoadoutPack = null;
        const val = btn.dataset.prepFilter;
        state.prepFilterStage =
          val === "active" || val === "stage_only" || val === "all" || val === "threat" ? val : "active";
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const mode = btn.dataset.prepMode;
        if (mode === "live") {
          state.prepMode = "live";
          state.prepCustomScore = null;
        } else {
          const proj = computeSimulationProjection();
          const liveScore = proj.hasSim ? proj.projScore : proj.baseScore;
          state.prepMode = "custom";
          if (!Number.isFinite(state.prepCustomScore)) {
            state.prepCustomScore = Math.round(liveScore);
          }
        }
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-select-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const chosenStage = Number(btn.dataset.prepSelectStage);
        if (!Number.isFinite(chosenStage)) return;
        state.prepMode = "custom";
        state.prepCustomScore = getStageMidpointScore(chosenStage);
        if (state.prepFilterStage === "threat" || (chosenStage === 5 && state.prepFilterStage === "stage_only")) {
          state.prepFilterStage = "active";
        }
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll<HTMLElement>("[data-prep-sim-stage]").forEach((btn) => {
      btn.addEventListener("click", () => simulateStageOnGauge(Number(btn.dataset.prepSimStage)));
    });
  }

  function renderSurvivalPrep(): void {
    if (!state?.data || !state?.supplies) return;
    const supplies = state.supplies;
    const isKo = state.lang === "ko";
    const market = getEffectiveMarket();

    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const hasSim = proj.hasSim;
    const liveScore = hasSim ? proj.projScore : baseScore;
    const liveStage = getStageForScore(liveScore);
    const liveStageMeta = (supplies.stages || []).find((st) => st.stage === liveStage) || (supplies.stages || [])[0];

    const isCustom = state.prepMode === "custom" && Number.isFinite(state.prepCustomScore);
    const effectiveScore = isCustom ? clamp(Number(state.prepCustomScore), 0, 100) : liveScore;
    const effectiveStage = getStageForScore(effectiveScore);
    const stageMeta = (supplies.stages || []).find((st) => st.stage === effectiveStage) || (supplies.stages || [])[0];
    if (!stageMeta || !liveStageMeta) return;

    const activeAlerts = detectActiveThreatAlerts(state.data, supplies);
    const priorityMap = getThreatPriorityMap(activeAlerts);
    if (state.prepFilterStage === "threat" && priorityMap.size === 0) {
      state.prepFilterStage = "active";
    }
    if (effectiveStage === 5 && state.prepFilterStage === "stage_only") {
      state.prepFilterStage = "active";
    }
    renderOverviewThreatBridge(activeAlerts, priorityMap);

    const stageBadge = el("prep-stage-badge");
    if (stageBadge && liveStageMeta) {
      stageBadge.textContent = activeAlerts.length > 0 ? `${liveStageMeta.code}·${activeAlerts.length}` : liveStageMeta.code;
      stageBadge.className = `tab-count ${liveStage >= 4 ? "is-danger" : liveStage === 3 || activeAlerts.length > 0 ? "is-amber" : ""}`;
    }

    const items = supplies.items || [];
    const requiredItems = items.filter((it) => it.stage <= Math.min(4, effectiveStage));
    const stageOnlyItems = items.filter((it) => it.stage === effectiveStage);
    const ownedRequired = requiredItems.filter((it) => state!.ownedSupplies.has(it.id));
    const missingRequired = requiredItems.filter((it) => !state!.ownedSupplies.has(it.id));
    const readinessPct = requiredItems.length > 0 ? Math.round((ownedRequired.length / requiredItems.length) * 100) : 100;
    const gapBudget = missingRequired.reduce((sum, it) => sum + getSupplyItemAmount(it, market), 0);

    const stageTitle = isKo ? stageMeta.title_ko : stageMeta.title;
    const stageStance = isKo ? stageMeta.stance_ko : stageMeta.stance;
    const stageDirective = isKo ? stageMeta.directive_ko : stageMeta.directive;
    const liveStance = isKo ? liveStageMeta.stance_ko : liveStageMeta.stance;

    const hubPrepMeta = el("hub-prep-meta");
    if (hubPrepMeta) {
      const liveRequired = items.filter((it) => it.stage <= Math.min(4, liveStage));
      const liveOwned = liveRequired.filter((it) => state!.ownedSupplies.has(it.id));
      const liveReadiness = liveRequired.length > 0 ? Math.round((liveOwned.length / liveRequired.length) * 100) : 100;
      const threatSuffixKo = activeAlerts.length > 0 ? ` · 위협경보 ${activeAlerts.length}건` : "";
      const threatSuffixEn = activeAlerts.length > 0 ? ` · ${activeAlerts.length} live alert(s)` : "";
      hubPrepMeta.textContent = isKo
        ? `현재 ${liveStageMeta.code} (${liveStance}) · 준비율 ${liveReadiness}%${threatSuffixKo}`
        : `${liveStageMeta.code} active (${liveStance}) · ${liveReadiness}% ready${threatSuffixEn}`;
    }

    const overviewCard = el("overview-prep-card");
    if (overviewCard) {
      const topMissingOrStage = items.filter((it) => it.stage === Math.min(4, liveStage)).slice(0, 3);
      const previewContent =
        liveStage === 5
          ? buildStage5PanelHtml(supplies.stage5_actions, true)
          : `<div class="prep-items-grid is-compact">${topMissingOrStage
              .map((it) => buildSupplyCardHtml(it, liveStage, market, supplies.affiliate, true))
              .join("")}</div>`;

      overviewCard.innerHTML = `
        <div class="prep-ov-head">
          <div class="prep-ov-title-wrap">
            <div class="prep-ov-badges">
              <span class="prep-stance-pill is-${escapeHtml(liveStageMeta.severity)}">${escapeHtml(liveStance)}</span>
              ${
                hasSim
                  ? `<span class="mono-tag">${isKo ? `가상 시뮬 ${liveScore.toFixed(1)}% 기준` : `SIMULATED AT ${liveScore.toFixed(1)}%`}</span>`
                  : `<span class="mono-tag">${isKo ? `현재 지수 ${liveScore.toFixed(1)}% 연동` : `LIVE INDEX ${liveScore.toFixed(1)}%`}</span>`
              }
            </div>
            <h3 class="prep-ov-title">${escapeHtml(isKo ? liveStageMeta.title_ko : liveStageMeta.title)}</h3>
            <p class="prep-ov-desc">${escapeHtml(isKo ? liveStageMeta.directive_ko : liveStageMeta.directive)}</p>
          </div>
          <div class="prep-ov-metrics">
            <div class="prep-readiness-row">
              <span>${isKo ? "내 생존 준비도" : "YOUR READINESS"}</span>
              <strong>${readinessPct}% (${ownedRequired.length}/${requiredItems.length})</strong>
            </div>
            <div class="prep-progress-track"><div class="prep-progress-fill" style="width:${readinessPct}%"></div></div>
            <div class="prep-gap-line">${
              missingRequired.length === 0
                ? isKo
                  ? "✓ 현재 단계 필수 품목 모두 보유"
                  : "✓ All current-stage essentials ready"
                : isKo
                  ? `부족 품목 ${missingRequired.length}종 · 최저가 예상 ${formatBudgetTotal(gapBudget, market)}`
                  : `${missingRequired.length} missing item(s) · Est. lowest ${formatBudgetTotal(gapBudget, market)}`
            }</div>
            <div class="prep-mini-actions prep-market-bar">
              ${renderMarketSwitchHtml(market)}
            </div>
          </div>
        </div>
        ${previewContent}
      `;
      bindPrepInteractiveHandlers(overviewCard);
    }

    const hoardingPill = el("prep-hoarding-pill");
    if (hoardingPill && supplies.hoarding_signal) {
      const hs = supplies.hoarding_signal;
      hoardingPill.textContent = isKo
        ? `시장 사재기 레이더: ${hs.status} (${hs.hit_count}건)`
        : `HOARDING RADAR: ${hs.status} (${hs.hit_count})`;
    }

    const modeBar = el("prep-mode-bar");
    if (modeBar) {
      const existingSlider = modeBar.querySelector("#prep-score-slider");
      const isDraggingSlider = existingSlider && document.activeElement === existingSlider;
      modeBar.classList.toggle("is-custom", isCustom);
      modeBar.classList.add("is-compact-bar");
      if (isDraggingSlider) {
        const valEl = modeBar.querySelector("#prep-slider-val");
        if (valEl) valEl.textContent = `${Math.round(effectiveScore)}% · S${effectiveStage}`;
        modeBar.querySelectorAll<HTMLElement>("[data-prep-mode]").forEach((btn) => {
          btn.classList.toggle("is-active", btn.dataset.prepMode === (isCustom ? "custom" : "live"));
        });
      } else {
        const sliderVal = Math.round(effectiveScore);
        modeBar.innerHTML = `
          <div class="prep-mode-left">
            <div class="prep-mode-controls">
              <div class="seg-switch" role="group" aria-label="Survival kit index mode">
                <button class="seg-btn ${!isCustom ? "is-active" : ""}" data-prep-mode="live" type="button"><i class="tac-dot is-red" aria-hidden="true"></i>${isKo ? `실시간 연동 (${liveScore.toFixed(1)}%)` : `Live Index (${liveScore.toFixed(1)}%)`}</button>
                <button class="seg-btn ${isCustom ? "is-active" : ""}" data-prep-mode="custom" type="button">${tacIcon("sliders")}${isKo ? "직접 설정" : "Custom Preview"}</button>
              </div>
              ${
                isCustom
                  ? `<button class="btn-chip is-accent" data-prep-mode="live" type="button">${isKo ? `실시간(${liveScore.toFixed(1)}%) 복귀` : `Back to Live`}</button>`
                  : ""
              }
            </div>
          </div>
          <div class="prep-slider-wrap">
            <span class="prep-slider-label">${isKo ? "단계 미리보기" : "PREVIEW"}</span>
            <input id="prep-score-slider" class="prep-score-slider" type="range" min="0" max="100" step="1" value="${sliderVal}" aria-label="${isKo ? "개전지수 미리보기 슬라이더" : "Outbreak index preview slider"}" />
            <span id="prep-slider-val" class="prep-slider-val">${sliderVal}% · S${effectiveStage}</span>
          </div>
        `;
        bindPrepInteractiveHandlers(modeBar);
        const sliderEl = modeBar.querySelector<HTMLInputElement>("#prep-score-slider");
        if (sliderEl) {
          sliderEl.addEventListener("input", () => {
            if (!state) return;
            state.prepMode = "custom";
            state.prepCustomScore = Number(sliderEl.value);
            renderSurvivalPrep();
          });
        }
      }
    }

    const stageStrip = el("prep-stage-strip");
    if (stageStrip) {
      stageStrip.innerHTML = (supplies.stages || [])
        .map((st) => {
          const isLiveCurrent = st.stage === liveStage;
          const isSelected = st.stage === effectiveStage;
          const label = isKo ? st.title_ko : st.title;
          let stateText = "";
          if (isCustom && isSelected) {
            stateText = isLiveCurrent
              ? isKo
                ? "미리보기 (실시간 동일)"
                : "PREVIEW (LIVE)"
              : isKo
                ? "미리보기 중"
                : "PREVIEWING";
          } else if (isLiveCurrent) {
            stateText = isKo ? "● 실시간 현재" : "● LIVE NOW";
          } else if (st.stage < effectiveStage) {
            stateText = isKo ? "✓ 누적 포함" : "✓ INCLUDED";
          } else {
            stateText = isKo ? "클릭해 미리보기" : "CLICK TO PREVIEW";
          }
          return `
            <button type="button" class="prep-stage-pill ${isLiveCurrent ? "is-current" : ""} ${isSelected ? "is-selected" : ""}" data-prep-select-stage="${st.stage}">
              <span class="prep-stage-range">${st.min}–${st.max}%</span>
              <strong>${escapeHtml(label)}</strong>
              <span class="prep-stage-state">${escapeHtml(stateText)}</span>
            </button>
          `;
        })
        .join("");
      bindPrepInteractiveHandlers(stageStrip);
    }

    const threatAlertsBox = el("prep-threat-alerts");
    if (threatAlertsBox) {
      if (activeAlerts.length === 0) {
        threatAlertsBox.classList.add("is-hidden");
        threatAlertsBox.innerHTML = "";
      } else {
        const actionById = new Map((supplies.stage5_actions || []).map((a) => [a.id, a]));
        const itemById = new Map(items.map((it) => [it.id, it]));
        threatAlertsBox.classList.remove("is-hidden");
        const cardsHtml = activeAlerts
          .map((al) => {
            const title = isKo ? al.title_ko : al.title;
            const reason = isKo ? al.reason_ko : al.reason;
            const sevLabel = al.severity === "high" ? (isKo ? "긴급" : "HIGH") : isKo ? "주의" : "ELEVATED";
            const itemNames = (al.item_ids || [])
              .map((id) => itemById.get(id))
              .filter((it): it is SupplyItem => Boolean(it))
              .map((it) => (isKo && it.name_ko ? it.name_ko : it.name))
              .slice(0, 4);
            const actionLinks = (al.action_ids || [])
              .map((id) => actionById.get(id))
              .filter((act): act is Stage5Action => Boolean(act))
              .map((act) => {
                const url = isKo && act.url_ko ? act.url_ko : act.url_en;
                const cta = isKo && act.cta_ko ? act.cta_ko : act.cta_en;
                return `<a class="btn-lowest-price is-shelter" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cta)}</a>`;
              })
              .join("");

            return `
              <article class="prep-threat-card is-${escapeHtml(al.severity)}">
                <div class="prep-threat-card-top">
                  <span class="prep-threat-title">${escapeHtml(al.icon)} ${escapeHtml(title)}</span>
                  <span class="prep-threat-sev">${escapeHtml(sevLabel)}</span>
                </div>
                <p class="prep-threat-reason">${escapeHtml(reason)}</p>
                <div class="threat-bridge-chips">${itemNames
                  .map((nm) => `<span class="threat-item-mini-tag">${escapeHtml(nm)}</span>`)
                  .join("")}</div>
                ${actionLinks ? `<div class="prep-threat-actions">${actionLinks}</div>` : ""}
              </article>
            `;
          })
          .join("");
        threatAlertsBox.innerHTML = `
          <div class="prep-threat-head">
            <span class="prep-threat-head-title">${isKo ? `실시간 급등 위협 기반 우선 점검 (${activeAlerts.length}건 감지 — 관련 품목 우선 강조)` : `Live Threat-Driven Priority Check (${activeAlerts.length} Active — Priority Gear Highlighted)`}</span>
            <button type="button" class="btn-chip" data-prep-filter="threat">${isKo ? `맞춤 ${priorityMap.size}종만 보기` : `Show ${priorityMap.size} Priority Items`}</button>
          </div>
          <div class="prep-threat-grid">${cardsHtml}</div>
        `;
        bindPrepInteractiveHandlers(threatAlertsBox);
      }
    }

    const hhSize = clamp(Number(state.prepHouseholdSize) || 1, 1, 8);
    const hhLabel = isKo ? `${hhSize}인` : `${hhSize}P`;

    const summaryBar = el("prep-summary-bar");
    if (summaryBar) {
      const hoardingNote = supplies.hoarding_signal
        ? isKo
          ? supplies.hoarding_signal.note_ko
          : supplies.hoarding_signal.note_en
        : "";
      const modeTagText = isCustom
        ? isKo
          ? `PREVIEW ${Math.round(effectiveScore)}% · ${stageTitle} (실시간 ${liveScore.toFixed(1)}%)`
          : `PREVIEW ${Math.round(effectiveScore)}% · ${stageTitle} (LIVE ${liveScore.toFixed(1)}%)`
        : isKo
          ? `${stageTitle} · 실시간 ${effectiveScore.toFixed(1)}% 연동`
          : `${stageTitle} · LIVE ${effectiveScore.toFixed(1)}%`;

      const catDefs = [
        { id: "ALL", label: isKo ? "전체 분야" : "All Categories" },
        { id: "water_food", label: isKo ? "식수·식량" : "Water & Food" },
        { id: "power_comm", label: isKo ? "전력·통신" : "Power & Comm" },
        { id: "medical_protect", label: isKo ? "응급·방호" : "Medical & Gear" },
        { id: "evac_docs", label: isKo ? "대피·서류·현금" : "Evac & Docs" },
      ];

      summaryBar.innerHTML = `
        <div class="prep-sum-left">
          <div class="prep-ov-badges">
            <span class="prep-stance-pill is-${escapeHtml(stageMeta.severity)}">${escapeHtml(stageStance)}</span>
            <span class="mono-tag">${escapeHtml(modeTagText)}</span>
          </div>
          <p class="prep-ov-desc">${escapeHtml(stageDirective)}</p>
          <p class="prep-hoarding-note">${escapeHtml(hoardingNote)}</p>
          <div class="prep-household-row">
            <span class="prep-household-label">${isKo ? "가구 인원 기준:" : "Household size:"}</span>
            <div class="prep-household-switch" role="group" aria-label="Household size">
              ${[1, 2, 3, 4]
                .map(
                  (n) =>
                    `<button type="button" class="prep-hh-btn ${hhSize === n ? "is-active" : ""}" data-prep-household="${n}">${isKo ? (n === 4 ? "4인+" : `${n}인`) : n === 4 ? "4+" : `${n}P`}</button>`
                )
                .join("")}
            </div>
          </div>
          <div class="prep-filter-row">
            ${
              priorityMap.size > 0
                ? `<button type="button" class="filter-btn is-threat-filter ${state.prepFilterStage === "threat" ? "is-active" : ""}" data-prep-filter="threat">${tacIcon("bolt")}${isKo ? `위협 맞춤 (${priorityMap.size}종)` : `Live Threat (${priorityMap.size})`}</button>`
                : ""
            }
            <button type="button" class="filter-btn ${state.prepFilterStage === "active" ? "is-active" : ""}" data-prep-filter="active">${isKo ? `${effectiveStage}단계 누적 필수 (${requiredItems.length}종)` : `Cumulative S1–S${Math.min(4, effectiveStage)} (${requiredItems.length})`}</button>
            ${
              effectiveStage <= 4
                ? `<button type="button" class="filter-btn ${state.prepFilterStage === "stage_only" ? "is-active" : ""}" data-prep-filter="stage_only">${isKo ? `${effectiveStage}단계 신규 추가 (${stageOnlyItems.length}종)` : `Added in S${effectiveStage} (${stageOnlyItems.length})`}</button>`
                : ""
            }
            <button type="button" class="filter-btn ${state.prepFilterStage === "all" ? "is-active" : ""}" data-prep-filter="all">${isKo ? `전체 ${items.length}종 보기` : `All ${items.length} Supplies`}</button>
          </div>
          <div class="prep-cat-bar">
            ${catDefs
              .map(
                (c) =>
                  `<button type="button" class="prep-cat-btn ${state!.prepCategoryFilter === c.id ? "is-active" : ""}" data-prep-cat="${c.id}">${escapeHtml(c.label)}</button>`
              )
              .join("")}
            <button type="button" class="prep-missing-btn ${state.prepMissingOnly ? "is-active" : ""}" data-prep-missing-only="1">${state.prepMissingOnly ? "✓ " : ""}${isKo ? `미보유만 보기 (${missingRequired.length})` : `Missing Only (${missingRequired.length})`}</button>
          </div>
        </div>
        <div class="prep-sum-right">
          <div class="prep-readiness-row">
            <span>${isKo ? `${effectiveStage}단계 준비율 (${hhLabel})` : `S${effectiveStage} READINESS (${hhLabel})`}</span>
            <strong class="prep-readiness-pct">${readinessPct}%</strong>
          </div>
          <div class="prep-progress-track"><div class="prep-progress-fill" style="width:${readinessPct}%"></div></div>
          <div class="prep-gap-line">${
            missingRequired.length === 0
              ? isKo
                ? `✓ ${effectiveStage}단계 필수 생존물품 ${requiredItems.length}종 모두 확보`
                : `✓ 100% stocked for Stage ${effectiveStage} (${requiredItems.length} items)`
              : isKo
                ? `미보유 ${missingRequired.length}종 (${hhLabel} 기준) 예상: ${formatBudgetTotal(gapBudget, market)}`
                : `${missingRequired.length} unowned (${hhLabel}) · Est. lowest: ${formatBudgetTotal(gapBudget, market)}`
          }</div>
          <div class="prep-controls-row">
            <div class="seg-switch prep-market-bar" role="group" aria-label="Market selector">
              ${renderMarketSwitchHtml(market)}
            </div>
          </div>
          <div class="prep-action-btns">
            <button id="btn-copy-prep-shopping" class="btn-chip" type="button">${isKo ? "부족 쇼핑 리스트 복사" : "Copy Shopping List"}</button>
            <button id="btn-copy-prep" class="btn-ghost" type="button">${isKo ? "준비율 복사" : "Copy Readiness"}</button>
            <button id="btn-print-prep" class="btn-ghost" type="button">${isKo ? "체크리스트 인쇄" : "Print Checklist"}</button>
            ${state.ownedSupplies.size > 0 ? `<button id="btn-reset-prep-owned" class="btn-ghost" type="button">${isKo ? `보유 초기화 (${state.ownedSupplies.size})` : `Reset Owned (${state.ownedSupplies.size})`}</button>` : ""}
            <button id="btn-prep-discuss" class="btn-chip is-accent" type="button">${isKo ? "키트 점검 공유 →" : "Discuss Kit →"}</button>
          </div>
        </div>
      `;
      bindPrepInteractiveHandlers(summaryBar);
      const copyPrepBtn = el("btn-copy-prep");
      if (copyPrepBtn) {
        copyPrepBtn.addEventListener("click", () => {
          const summaryTxt = isKo
            ? `WHERE IS WW3? (${effectiveScore.toFixed(1)}% · ${stageTitle} · ${hhLabel}) 내 생존 준비율 ${readinessPct}% (부족분 예상 최저가 ${formatBudgetTotal(gapBudget, market)})\n${buildShareUrl(hasSim)}`
            : `WHERE IS WW3? (${effectiveScore.toFixed(1)}% · ${stageTitle} · ${hhLabel}) My Readiness: ${readinessPct}% (Est. missing gear: ${formatBudgetTotal(gapBudget, market)})\n${buildShareUrl(hasSim)}`;
          copyWithFeedback(copyPrepBtn, summaryTxt);
        });
      }
      const copyShopBtn = el("btn-copy-prep-shopping");
      if (copyShopBtn) {
        copyShopBtn.addEventListener("click", () => {
          if (missingRequired.length === 0) {
            copyWithFeedback(
              copyShopBtn,
              isKo ? `✓ ${stageTitle} 필수 물품 모두 보유 완료!` : `✓ All ${stageTitle} essentials stocked!`,
              isKo ? "모두 보유!" : "All Ready!"
            );
            return;
          }
          const lines = missingRequired.map((it) => {
            const nm = isKo && it.name_ko ? it.name_ko : it.name;
            const qty = getSupplyItemQty(it);
            const qtyTag = it.per_person ? (isKo ? ` ×${qty}인` : ` ×${qty}`) : "";
            return `[ ] ${nm}${qtyTag} (${formatSupplyPrice(it, market)})`;
          });
          const header = isKo
            ? `WHERE IS WW3? 생존 키트 쇼핑 리스트 (${stageTitle} · ${hhLabel} · 예상 ${formatBudgetTotal(gapBudget, market)})`
            : `WHERE IS WW3? Survival Kit Shopping List (${stageTitle} · ${hhLabel} · Est. ${formatBudgetTotal(gapBudget, market)})`;
          copyWithFeedback(copyShopBtn, `${header}\n${lines.join("\n")}`, isKo ? "리스트 복사됨!" : "Copied!");
        });
      }
      el("btn-print-prep")?.addEventListener("click", () => {
        window.print();
      });
      const resetOwnedBtn = el("btn-reset-prep-owned");
      if (resetOwnedBtn) {
        resetOwnedBtn.addEventListener("click", () => {
          if (!state) return;
          if (resetOwnedBtn.dataset.armed !== "1") {
            resetOwnedBtn.dataset.armed = "1";
            resetOwnedBtn.classList.add("is-accent");
            resetOwnedBtn.textContent = isKo ? "한 번 더 클릭 시 초기화" : "Click again to reset";
            window.setTimeout(() => {
              if (resetOwnedBtn.isConnected && resetOwnedBtn.dataset.armed === "1") {
                resetOwnedBtn.dataset.armed = "0";
                resetOwnedBtn.classList.remove("is-accent");
                resetOwnedBtn.textContent = isKo
                  ? `보유 초기화 (${state!.ownedSupplies.size})`
                  : `Reset Owned (${state!.ownedSupplies.size})`;
              }
            }, 3200);
            return;
          }
          state.ownedSupplies.clear();
          localStorage.setItem(PREP_OWNED_KEY, "[]");
          showAppToast(isKo ? "생존 키트 보유 체크가 초기화되었습니다" : "Survival kit checklist reset", "info");
          renderSurvivalPrep();
        });
      }
      const discussPrepBtn = el("btn-prep-discuss");
      if (discussPrepBtn) {
        discussPrepBtn.addEventListener("click", () => {
          const missingPreview = missingRequired
            .slice(0, 3)
            .map((it) => (isKo && it.name_ko ? it.name_ko : it.name))
            .join(", ");
          const titleText = isKo
            ? `[생존 키트 점검 · ${hhLabel}] ${stageTitle} 준비율 ${readinessPct}%${missingPreview ? ` — 미보유: ${missingPreview}` : " (필수 확보 완료)"}`
            : `[Survival Kit · ${hhLabel}] ${stageTitle} ${readinessPct}% Ready${missingPreview ? ` — Missing: ${missingPreview}` : " (Complete)"}`;
          window.WW3Loader?.ensureCommunityModule()
            .then(() => {
              window.dispatchEvent(
                new CustomEvent("ww3:citesignal", {
                  detail: {
                    title: titleText,
                    url: "",
                    source: isKo ? "생존 키트" : "Survival Kit",
                    theater: "GLOBAL",
                  },
                })
              );
            })
            .catch(() => {});
        });
      }
    }

    const stage5Top = el("prep-stage5-top");
    const stage5Bottom = el("prep-stage5-bottom");
    if (stage5Top && stage5Bottom) {
      if (effectiveStage === 5) {
        stage5Top.innerHTML = buildStage5PanelHtml(supplies.stage5_actions, !isCustom && liveStage === 5);
        stage5Bottom.innerHTML = "";
      } else {
        stage5Top.innerHTML = "";
        stage5Bottom.innerHTML = buildStage5PanelHtml(supplies.stage5_actions, false);
      }
    }

    const packsEl = el("prep-loadout-packs");
    if (packsEl) {
      const itemById = new Map(items.map((it) => [it.id, it]));
      packsEl.innerHTML = PREP_LOADOUT_PACKS.map((pk) => {
        const pkItems = pk.item_ids.map((id) => itemById.get(id)).filter((it): it is SupplyItem => Boolean(it));
        const ownedCnt = pkItems.filter((it) => state!.ownedSupplies.has(it.id)).length;
        const missingPk = pkItems.filter((it) => !state!.ownedSupplies.has(it.id));
        const pct = pkItems.length ? Math.round((ownedCnt / pkItems.length) * 100) : 0;
        const remBudget = missingPk.reduce((sum, it) => sum + getSupplyItemAmount(it, market), 0);
        const isActive = state!.prepLoadoutPack === pk.id;
        return `
          <button type="button" class="prep-pack-card${isActive ? " is-active" : ""}" data-prep-pack="${escapeHtml(pk.id)}" style="--pack-accent:${escapeHtml(pk.accent)}">
            <div class="prep-pack-head">
              <span class="prep-pack-code">${escapeHtml(pk.code)}</span>
              <span class="prep-pack-pct">${ownedCnt}/${pkItems.length} · ${pct}%</span>
            </div>
            <strong class="prep-pack-title">${escapeHtml(isKo ? pk.title_ko : pk.title_en)}</strong>
            <p class="prep-pack-desc">${escapeHtml(isKo ? pk.desc_ko : pk.desc_en)}</p>
            <div class="prep-pack-bar"><i style="width:${pct}%"></i></div>
            <div class="prep-pack-foot">
              <span>${missingPk.length === 0 ? (isKo ? "✓ 로드아웃 완료" : "✓ Loadout Ready") : isKo ? `미보유 ${missingPk.length}종 · ${formatBudgetTotal(remBudget, market)}` : `${missingPk.length} missing · ${formatBudgetTotal(remBudget, market)}`}</span>
              <span class="prep-pack-cta">${isActive ? (isKo ? "필터 해제" : "Active ✓") : isKo ? "구성품 보기 →" : "Inspect →"}</span>
            </div>
          </button>
        `;
      }).join("");
      bindPrepInteractiveHandlers(packsEl);
    }

    const grid = el("prep-items-grid");
    if (grid) {
      renderPrepZeroCostSection();
      renderPrepPlannerSection();
      renderOfflineProtocolsSection();
      renderPrepHazardBar();
      let visibleItems = items;
      const activeHazard =
        state.prepHazardFilter && state.prepHazardFilter !== "ALL" ? getPrepHazardById(state.prepHazardFilter) : null;
      const activePack = state.prepLoadoutPack ? PREP_LOADOUT_PACKS.find((p) => p.id === state!.prepLoadoutPack) : null;
      if (activeHazard) {
        const hazSet = new Set(activeHazard.item_ids);
        visibleItems = items.filter((it) => hazSet.has(it.id));
      } else if (activePack) {
        const packSet = new Set(activePack.item_ids);
        visibleItems = items.filter((it) => packSet.has(it.id));
      } else if (state.prepFilterStage === "threat" && priorityMap.size > 0) {
        visibleItems = items
          .filter((it) => priorityMap.has(it.id))
          .sort((a, b) => Number(state!.ownedSupplies.has(a.id)) - Number(state!.ownedSupplies.has(b.id)) || a.stage - b.stage);
      } else if (state.prepFilterStage === "active") {
        visibleItems = requiredItems;
      } else if (state.prepFilterStage === "stage_only") {
        visibleItems = effectiveStage === 5 ? items : stageOnlyItems;
      }
      if (state.prepCategoryFilter && state.prepCategoryFilter !== "ALL") {
        visibleItems = visibleItems.filter((it) => it.category === state!.prepCategoryFilter);
      }
      if (state.prepMissingOnly) {
        visibleItems = visibleItems.filter((it) => !state!.ownedSupplies.has(it.id));
      }
      if (visibleItems.length === 0) {
        grid.innerHTML = `<div class="row-desc" style="padding:18px 8px;grid-column:1/-1;">${
          state.prepMissingOnly
            ? isKo
              ? "✓ 선택한 조건의 필수 생존 물품을 모두 보유하고 있습니다."
              : "✓ You already own all items matching this filter."
            : isKo
              ? "선택한 카테고리에 해당하는 품목이 없습니다."
              : "No items match the selected category filter."
        }</div>`;
      } else {
        grid.innerHTML = visibleItems
          .map((it) => buildSupplyCardHtml(it, effectiveStage, market, supplies.affiliate, false, priorityMap.get(it.id) || null))
          .join("");
        bindPrepInteractiveHandlers(grid);
      }
    }

    const disc = el("prep-disclosure");
    if (disc) {
      const discInfo = buildPrepDisclosureText(supplies.affiliate, isKo);
      disc.textContent = discInfo.text;
      disc.classList.toggle("is-affiliate-active", discInfo.hasAffiliate);
    }
  }

  function buildPrepDisclosureText(affiliate: PrepAffiliateConfig | null | undefined, isKo: boolean): PrepDisclosureResult {
    const hasAmazon = Boolean(affiliate?.amazon_tag && String(affiliate.amazon_tag).trim());
    const hasCoupang = Boolean(
      (affiliate?.coupang_lptag && String(affiliate.coupang_lptag).trim()) ||
        (affiliate?.coupang_tag && String(affiliate.coupang_tag).trim())
    );
    const hasAffiliate = hasAmazon || hasCoupang;

    if (!hasAffiliate) {
      return {
        hasAffiliate: false,
        text: isKo
          ? "비용이 들지 않는 기본 대비가 언제나 1순위입니다. 모든 장비 안내는 광고·협찬이 아닌 재난·민방위 표준 기준이며, 외부 링크는 규격 참고용입니다."
          : "Zero-cost foundational readiness always comes first. All checklists follow neutral civil-defense standards (FEMA / MSB / BBK) with no sponsored placements; outbound search links are optional spec references.",
      };
    }

    const partnersKo = [hasCoupang ? "쿠팡 파트너스" : "", hasAmazon ? "Amazon Associates" : ""].filter(Boolean).join(" · ");
    const partnersEn = [hasAmazon ? "Amazon Associates" : "", hasCoupang ? "Coupang Partners" : ""].filter(Boolean).join(" & ");
    return {
      hasAffiliate: true,
      text: isKo
        ? `제휴 고지 (${partnersKo}): 비용이 들지 않는 기본 대비가 언제나 1순위입니다. 장비 선정은 재난·민방위 표준 기준을 독립적으로 따르며, 일부 외부 구매 링크를 통해 구매 시 일정액의 수수료를 제공받을 수 있습니다.`
        : `Affiliate Disclosure (${partnersEn}): Zero-cost readiness always comes first and all checklist specs follow neutral civil-defense standards (FEMA / MSB / BBK). Some outbound links earn a small commission at no extra cost to you.`,
    };
  }

  function init(deps: SurvivalPrepDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.tacIcon) tacIcon = deps.tacIcon;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.clamp) clamp = deps.clamp;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.computeSimulationProjection) computeSimulationProjection = deps.computeSimulationProjection;
    if (deps.buildShareUrl) buildShareUrl = deps.buildShareUrl;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
    if (deps.showAppToast) showAppToast = deps.showAppToast;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
    if (deps.syncHouseholdProfile) syncHouseholdProfile = deps.syncHouseholdProfile;
    if (deps.getPrepHazardById) getPrepHazardById = deps.getPrepHazardById;
    if (deps.renderAll) renderAll = deps.renderAll;
    if (deps.renderPrepZeroCostSection) renderPrepZeroCostSection = deps.renderPrepZeroCostSection;
    if (deps.renderPrepHazardBar) renderPrepHazardBar = deps.renderPrepHazardBar;
    if (deps.renderPrepPlannerSection) renderPrepPlannerSection = deps.renderPrepPlannerSection;
    if (deps.renderOfflineProtocolsSection) renderOfflineProtocolsSection = deps.renderOfflineProtocolsSection;
  }

  window.WW3SurvivalPrep = {
    init,
    getEffectiveMarket,
    getStageForScore,
    buildPrepDisclosureText,
    openPrepGearDossier,
    detectActiveThreatAlerts,
    renderSurvivalPrep,
  };
})();

export {};
