/**
 * WHERE IS WW3? — Intel Hub Live Signals Feed, Inspector, Trending Topics & Cite Bridges
 * Strict TypeScript migration (Step 4 Batch B).
 */
import type { SignalItem, SourceTierMeta, SupportedLang, WW3LoaderApi } from "../../types/contracts";

interface RelatedSource {
  title?: string;
  source_name?: string;
  url?: string;
}

interface ExtendedSignal extends SignalItem {
  related_sources?: RelatedSource[];
  source_type?: string;
  verification_flags?: string[];
  source_diversity?: number;
}

interface TrendingTopic {
  id: string;
  tag: string;
  tag_ko?: string;
  heat?: string;
  surge_pct?: number;
  query?: string;
}

interface SignalCluster {
  primary: ExtendedSignal;
  folded: ExtendedSignal[];
  tokens: Set<string> | null;
  ts: number;
}

interface SignalUiRef {
  clusterById: Map<string, SignalCluster>;
  renderInspector: ((cl: SignalCluster | null) => void) | null;
  visibleIds: string[];
}

interface SignalsState {
  lang: SupportedLang | string;
  activeTab: string;
  selectedSignalId: string;
  selectedReportId?: string;
  channelFilter: string;
  theaterFilter: string;
  signalVerifyFilter: string;
  signalPlatformFilter: string;
  signalSort: string;
  signalHideMarkets: boolean;
  signalVisibleLimit: number;
  searchQuery: string;
  activeTopic: TrendingTopic | null;
  newSignalIds: Set<string>;
  data: {
    signals?: ExtendedSignal[];
    trending_topics?: TrendingTopic[];
  };
}

interface SignalsDeps {
  state?: SignalsState;
  signalUiRef?: SignalUiRef;
  el?: (id: string) => HTMLElement | null;
  tacIcon?: (name: string) => string;
  escapeHtml?: (v: unknown) => string;
  safeHref?: (u: unknown) => string;
  theaterLabel?: (c: string) => string;
  formatRelativeTime?: (iso: string) => string;
  formatTimestamp?: (iso: string) => string;
  formatDualClockShort?: (iso: string) => string;
  getSourceTierMeta?: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => SourceTierMeta;
  extractDriverTokens?: (title: string) => Set<string>;
  buildSignalPrepBtnHtml?: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => string;
  selectSignalById?: (id: string, scroll?: boolean) => void;
  openPrepGear?: (opts: { packId?: string | null; itemId?: string | null }) => void;
  submitAiQuestion?: (q: string) => void;
  switchTab?: (tabName: string) => void;
  syncUrlState?: (push?: boolean) => void;
  renderReports?: () => void;
  THEATER_CODE_TO_ZONE?: Record<string, string>;
  CHANNEL_BADGES?: Record<string, Record<string, string>>;
  THEATER_LABELS?: Record<string, Record<string, string>>;
  WW3Loader?: WW3LoaderApi;
}

interface MarketInference {
  sym: string;
  ko: string;
  en: string;
}

interface WeaponMatch {
  id: string;
  name: string;
}

(() => {
  let state: SignalsState | null = null;
  let signalUiRef: SignalUiRef = { clusterById: new Map(), renderInspector: null, visibleIds: [] };
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let tacIcon: (name: string) => string = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let safeHref: (u: unknown) => string = (u) => String(u ?? "");
  let theaterLabel: (c: string) => string = (c) => String(c ?? "");
  let formatRelativeTime: (iso: string) => string = (iso) => String(iso ?? "");
  let formatTimestamp: (iso: string) => string = (iso) => String(iso ?? "");
  let formatDualClockShort: (iso: string) => string = (iso) => String(iso ?? "");
  let getSourceTierMeta: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => SourceTierMeta = (sig, isKo) =>
    window.WW3Formatters?.getSourceTierMeta?.(sig, isKo) || { cls: "is-t4", label: "T4", title: "" };
  let extractDriverTokens: (title: string) => Set<string> = () => new Set();
  let buildSignalPrepBtnHtml: (sig: Partial<SignalItem> | null | undefined, isKo: boolean) => string = () => "";
  let selectSignalById: (id: string, scroll?: boolean) => void = () => {};
  let openPrepGear: (opts: { packId?: string | null; itemId?: string | null }) => void = () => {};
  let submitAiQuestion: (q: string) => void = () => {};
  let switchTab: (tabName: string) => void = () => {};
  let syncUrlState: (push?: boolean) => void = () => {};
  let renderReports: () => void = () => {};
  let THEATER_CODE_TO_ZONE: Record<string, string> = {};
  let CHANNEL_BADGES: Record<string, Record<string, string>> = window.WW3I18nBase?.CHANNEL_BADGES || { en: {}, ko: {} };
  let THEATER_LABELS: Record<string, Record<string, string>> = window.WW3I18nBase?.THEATER_LABELS || { en: {}, ko: {} };
  let WW3Loader: WW3LoaderApi | undefined = window.WW3Loader;

  function normalizeReportTheater(code: string): string {
    if (code === "EA-TAIWAN") return "EA-STRAIT";
    if (code === "CYBER-SEA") return "CYBER-GRID";
    return code || "GLOBAL";
  }

  function formatUtcShort(ts: string): string {
    const t = Date.parse(ts || "");
    if (Number.isNaN(t)) return "";
    const d = new Date(t);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}Z`;
  }

  function inferSignalMarket(sig: Partial<SignalItem> | null | undefined): MarketInference {
    const txt = `${sig?.title || ""} ${sig?.summary || ""}`.toLowerCase();
    if (/hormuz|oil|crude|tanker|opec|refiner|brent|red sea|houthi/.test(txt)) return { sym: "BZ=F", ko: "브렌트유", en: "Brent" };
    if (/natural gas|lng|pipeline|gazprom/.test(txt)) return { sym: "NG=F", ko: "천연가스", en: "NatGas" };
    if (/wheat|grain|food corridor|black sea export/.test(txt)) return { sym: "ZW=F", ko: "국제 밀", en: "Wheat" };
    if (/tsmc|taiwan|semiconductor|chip|foundry|asml|strait/.test(txt)) return { sym: "TSM", ko: "TSMC", en: "TSMC" };
    if (/samsung|hynix|hbm|korea|pyongyang|dprk|icbm|dmz|seoul/.test(txt)) return { sym: "KRW=X", ko: "원/달러", en: "USD/KRW" };
    if (/nuclear|warhead|icbm|defcon|gold|safe haven/.test(txt)) return { sym: "GC=F", ko: "국제 금", en: "Gold" };
    if (/bitcoin|btc|crypto/.test(txt)) return { sym: "BTC-USD", ko: "BTC", en: "BTC" };
    if (/defense|missile|patriot|f-35|lockheed|raytheon|artillery|drone/.test(txt)) return { sym: "ITA", ko: "미 방산", en: "Defense" };
    const byTheater: Record<string, MarketInference> = {
      "ME-HORMUZ": { sym: "BZ=F", ko: "브렌트유", en: "Brent" },
      "EU-EAST": { sym: "NG=F", ko: "천연가스", en: "NatGas" },
      "EA-STRAIT": { sym: "TSM", ko: "TSMC", en: "TSMC" },
      "KR-DMZ": { sym: "KRW=X", ko: "원/달러", en: "USD/KRW" },
      "CYBER-GRID": { sym: "^VIX", ko: "VIX", en: "VIX" },
    };
    return (sig?.theater && byTheater[sig.theater]) || { sym: "GC=F", ko: "국제 금", en: "Gold" };
  }

  function showMapReturnToIntelChip(itemId: string, sourceTab = "signals"): void {
    if (!state) return;
    const toolbar = document.querySelector("#tab-map .map-toolbar");
    if (!toolbar) return;
    let btn = el("btn-map-back-intel") as HTMLButtonElement | null;
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "btn-map-back-intel";
      btn.type = "button";
      btn.className = "btn-chip btn-map-back-intel";
      toolbar.appendChild(btn);
      btn.addEventListener("click", () => {
        if (!state || !btn) return;
        const targetId = btn.dataset.returnSigId || "";
        const fromTab = btn.dataset.returnTab === "reports" ? "reports" : "signals";
        btn.classList.add("is-hidden");
        if (fromTab === "reports") {
          if (targetId) state.selectedReportId = targetId;
          switchTab("reports");
          renderReports();
          if (targetId) {
            requestAnimationFrame(() => {
              const card = el("reports-grid")?.querySelector(`.report-card[data-report-id="${CSS.escape(targetId)}"]`);
              card?.scrollIntoView({ behavior: "smooth", block: "center" });
            });
          }
          return;
        }
        if (targetId) state.selectedSignalId = targetId;
        switchTab("signals");
        renderSignals();
        if (targetId) {
          requestAnimationFrame(() => {
            const card = el("signal-list")?.querySelector(`.signal-card[data-sig-id="${CSS.escape(targetId)}"]`);
            card?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        }
      });
    }
    btn.dataset.returnSigId = itemId || "";
    btn.dataset.returnTab = sourceTab === "reports" ? "reports" : "signals";
    btn.textContent = sourceTab === "reports"
      ? (state.lang === "ko" ? "← 국방 리포트로 복귀" : "← Back to Reports")
      : (state.lang === "ko" ? "← 징후 피드로 복귀" : "← Back to Intel");
    btn.classList.remove("is-hidden");
  }

  function cleanSignalSummary(raw: unknown, title = ""): string {
    let s = String(raw || "").trim();
    if (!s) return "";
    if (
      /<a\s+href=/i.test(s) ||
      /&lt;a\s+href=/i.test(s) ||
      /news\.google\.com\/rss\/articles\//i.test(s) ||
      /target=["']_blank["']/i.test(s) ||
      /^Real-time [A-Z]+ dispatch\.?$/i.test(s)
    ) {
      return "";
    }
    s = s
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&nbsp;/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/<[a-z/!][^>]*$/i, " ")
      .replace(/submitted by\s+\/u\/\S+[\s\S]*$/i, "")
      .replace(/\[(?:link|comments)\]/gi, "")
      .replace(/https?:\/\/news\.google\.com\/rss\/\S+/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!s || s.length < 4) return "";
    if (title && s.toLowerCase() === String(title).trim().toLowerCase()) return "";
    return s;
  }

  function getMatchedWeapons(sig: ExtendedSignal): WeaponMatch[] {
    if (sig.channel === "CH-02") return [];
    const mapApi = window.WW3Map as { matchWeaponsInText?: (text: string) => WeaponMatch[] } | undefined;
    return mapApi?.matchWeaponsInText?.(`${sig.title || ""} ${cleanSignalSummary(sig.summary, sig.title)}`) || [];
  }

  function buildSignalCardHtml(sig: ExtendedSignal, foldedSignals: ExtendedSignal[] = [], isSelected = false): string {
    const langKey = String(state?.lang || "en");
    const thMap = THEATER_LABELS[langKey] || THEATER_LABELS.en || {};
    const chMap = CHANNEL_BADGES[langKey] || CHANNEL_BADGES.en || {};
    const theaterName = thMap[sig.theater] || sig.theater;
    const channelName = chMap[sig.channel] || sig.channel;
    const safeTitle = escapeHtml(sig.title);
    const hasUrl = typeof sig.url === "string" && /^https?:\/\//i.test(sig.url);
    const headlineHtml = hasUrl
      ? `<a class="signal-link" href="${escapeHtml(sig.url)}" target="_blank" rel="noopener noreferrer">${safeTitle}</a>`
      : safeTitle;

    const corrob = Number(sig.corroboration || 1);
    const isKo = langKey === "ko";
    const newBadgeHtml = sig.flash || state?.newSignalIds?.has(sig.id)
      ? `<span class="new-sig-pill">${isKo ? "속보 NEW" : "LIVE NEW"}</span>`
      : "";
    const vStatus = String(sig.verification_status || "").toUpperCase();
    const vConf = Number(sig.verification_confidence || 0);
    let verifyBadgeHtml = "";
    if (vStatus === "CONFIRMED") {
      verifyBadgeHtml = `<span class="verify-pill is-confirmed" title="${isKo ? `교차·공식 확인 신뢰도 ${vConf}%` : `Confirmed credibility ${vConf}%`}">${isKo ? `✓ 확인됨${vConf > 0 ? ` ${vConf}%` : ""}` : `✓ CONFIRMED${vConf > 0 ? ` ${vConf}%` : ""}`}</span>`;
    } else if (vStatus === "CORROBORATED") {
      verifyBadgeHtml = `<span class="verify-pill is-corroborated" title="${isKo ? `다중 출처 교차검증 ${vConf}%` : `Cross-corroborated ${vConf}%`}">${isKo ? `✓ 교차검증${vConf > 0 ? ` ${vConf}%` : ""}` : `✓ CORROBORATED${vConf > 0 ? ` ${vConf}%` : ""}`}</span>`;
    } else if (vStatus === "SINGLE_SOURCE") {
      verifyBadgeHtml = `<span class="verify-pill is-single" title="${isKo ? "단독 출처 · 추가 교차검증 대기" : "Single source · awaiting corroboration"}">${isKo ? "○ 단독출처" : "○ SINGLE SOURCE"}</span>`;
    } else if (vStatus === "UNVERIFIED_RUMOR") {
      verifyBadgeHtml = `<span class="verify-pill is-rumor" title="${isKo ? `미확인·단독 루머 감쇠 (${vConf}%)` : `Unverified rumor dampened (${vConf}%)`}">${isKo ? `미확인 감쇠${vConf > 0 ? ` ${vConf}%` : ""}` : `UNVERIFIED${vConf > 0 ? ` ${vConf}%` : ""}`}</span>`;
    }
    const corrobHtml =
      corrob > 1 && !verifyBadgeHtml
        ? `<span class="corrob-pill">${isKo ? `✓ ${corrob}개 출처 교차검증` : `✓ ${corrob} SOURCES`}</span>`
        : "";

    const related = Array.isArray(sig.related_sources) ? sig.related_sources : [];
    let relatedHtml = "";
    if (related.length > 0) {
      const items = related
        .map((r) => {
          const rTitle = escapeHtml(r.title);
          const rSrc = escapeHtml(r.source_name);
          const rLink =
            typeof r.url === "string" && /^https?:\/\//i.test(r.url)
              ? `<a class="signal-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer">${rTitle}</a>`
              : rTitle;
          return `<li><strong>${rSrc}:</strong> ${rLink}</li>`;
        })
        .join("");
      const corrobSumLabel = isKo
        ? `+ 관련 외신 ${related.length}건 더 보기`
        : `+ ${related.length} corroborating reports`;
      relatedHtml = `
        <details class="related-details">
          <summary>${corrobSumLabel}</summary>
          <ul class="related-list">${items}</ul>
        </details>
      `;
    }

    const foldedList = Array.isArray(foldedSignals) ? foldedSignals : [];
    const clusterPillHtml = foldedList.length > 0
      ? `<span class="sig-cluster-pill" title="${isKo ? `유사 보도 ${foldedList.length}건 자동 접힘` : `${foldedList.length} similar report(s) folded`}">${isKo ? `유사 +${foldedList.length}` : `+${foldedList.length} SIMILAR`}</span>`
      : "";
    let clusterFoldHtml = "";
    if (foldedList.length > 0) {
      const fItems = foldedList
        .map((f) => {
          const fTitle = escapeHtml(f.title);
          const fHasUrl = typeof f.url === "string" && /^https?:\/\//i.test(f.url);
          const fLink = fHasUrl
            ? `<a class="signal-link" href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer">${fTitle}</a>`
            : `<span>${fTitle}</span>`;
          return `
            <li class="sig-cluster-item">
              <span class="impact-pill ${escapeHtml(f.impact || "MED")}">${escapeHtml(f.impact || "MED")}</span>
              <span class="sig-cluster-src">${escapeHtml(f.source_name || "")}</span>
              <span class="sig-cluster-headline">${fLink}</span>
              <span class="sig-cluster-time" title="${escapeHtml(formatTimestamp(f.timestamp))}">${escapeHtml(formatRelativeTime(f.timestamp))}</span>
            </li>
          `;
        })
        .join("");
      const sumText = isKo
        ? `유사 보도 ${foldedList.length}건 접힘 · 펼쳐보기`
        : `${foldedList.length} similar report${foldedList.length > 1 ? "s" : ""} folded · Expand`;
      clusterFoldHtml = `
        <details class="sig-cluster-fold">
          <summary class="sig-cluster-summary">
            <span class="sig-cluster-count">+${foldedList.length}</span>
            <span>${sumText}</span>
          </summary>
          <ul class="sig-cluster-list">${fItems}</ul>
        </details>
      `;
    }

    const deltaNum = Number.parseFloat(String(sig.delta_effect ?? "0"));
    const deltaClass = Number.isFinite(deltaNum) && deltaNum > 0.01 ? "is-up" : Number.isFinite(deltaNum) && deltaNum < -0.01 ? "is-down" : "is-flat";
    const deltaArrow = deltaClass === "is-up" ? "▲ " : deltaClass === "is-down" ? "▼ " : "";
    const deltaStr = `${deltaArrow}${escapeHtml(String(sig.delta_effect ?? "0.0"))}p`;

    const cardTone = sig.impact === "HIGH" ? "is-high-card" : sig.impact === "MED" ? "is-med-card" : vStatus === "CONFIRMED" ? "is-confirmed-card" : "";
    const mapZone = THEATER_CODE_TO_ZONE[sig.theater] || "global";
    const mapLabel = isKo ? "지도" : "Map";
    const discussLabel = isKo ? "워룸 인용 토론" : "Discuss in War Room";

    const adm = window.WW3ScoreEngine?.getAdmiraltyCode?.(sig);
    const admHtml = adm
      ? `<span class="admiralty-pill is-${escapeHtml(adm.tier)}" title="${escapeHtml(isKo ? adm.label_ko : adm.label_en)}">${escapeHtml(adm.code)}</span>`
      : "";

    const matchedWeapons = getMatchedWeapons(sig);
    const weaponActionHtml = matchedWeapons.length
      ? `<button
          class="discuss-sig-btn is-weapon-link"
          type="button"
          data-sig-weapons="${escapeHtml(matchedWeapons.map((w) => w.id).join(","))}"
          data-sig-wtitle="${escapeHtml(sig.title || "")}"
          data-sig-wsource="${escapeHtml(sig.source_name || "")}"
          data-sig-wurl="${escapeHtml(sig.url || "")}"
        >${isKo ? "사정거리" : "Range"} · ${escapeHtml(matchedWeapons[0].name.split("(")[0].trim())}${matchedWeapons.length > 1 ? ` +${matchedWeapons.length - 1}` : ""}</button>`
      : "";

    const mkt = inferSignalMarket(sig);
    const mktLabel = isKo ? `시장 · ${mkt.ko}` : `Mkt · ${mkt.en}`;
    const aiLabel = isKo ? "AI 분석" : "Ask AI";
    const dualClock = formatDualClockShort(sig.timestamp) || formatUtcShort(sig.timestamp);
    const srcTier = getSourceTierMeta(sig, isKo);
    const srcTierHtml = `<span class="src-tier-pill ${srcTier.cls}" title="${escapeHtml(srcTier.title)}">${escapeHtml(srcTier.label)}</span>`;
    const selectedClass = isSelected ? " is-selected" : "";
    const cleanedSummary = cleanSignalSummary(sig.summary, sig.title);
    return `
      <article class="signal-card ${cardTone}${selectedClass}${sig.channel === "CH-05" ? " is-official-card" : ""}${foldedList.length > 0 ? " has-folded-cluster" : ""}" data-sig-id="${escapeHtml(sig.id || "")}">
        <div class="signal-head">
          <span class="signal-tags">
            ${newBadgeHtml}
            ${srcTierHtml}
            ${admHtml}
            <span class="impact-pill ${escapeHtml(sig.impact)}">${escapeHtml(sig.impact)}</span>
            <span class="sig-source-line">${escapeHtml(theaterName)} · ${escapeHtml(sig.source_name)}</span>
          </span>
          <span class="signal-meta-right">
            <span class="sig-time-rel sig-dual-time" title="${escapeHtml(formatTimestamp(sig.timestamp))}">${escapeHtml(formatRelativeTime(sig.timestamp))}${dualClock ? ` · ${dualClock}` : ""}</span>
            <span class="sig-delta-pill ${deltaClass}">${deltaStr}</span>
          </span>
        </div>
        <div class="signal-headline">${headlineHtml}</div>
        ${cleanedSummary ? `<div class="signal-summary">${escapeHtml(cleanedSummary)}</div>` : ""}
        ${clusterFoldHtml}
        <div class="signal-foot-row">
          <div class="signal-foot-meta">
            ${verifyBadgeHtml}
            ${clusterPillHtml}
            ${corrobHtml}
            <span class="channel-pill${sig.channel === "CH-05" ? " is-official" : ""}">${escapeHtml(channelName)}</span>
            ${relatedHtml}
          </div>
          <div class="signal-foot-actions">
            ${weaponActionHtml}
            <button class="discuss-sig-btn is-market-link" type="button" data-sig-market="${escapeHtml(mkt.sym)}">${escapeHtml(mktLabel)}</button>
            <button class="discuss-sig-btn is-ai-link" type="button" data-sig-ai-title="${escapeHtml(sig.title)}" data-sig-ai-theater="${escapeHtml(theaterName)}" data-sig-ai-source="${escapeHtml(sig.source_name)}">${aiLabel}</button>
            <button class="discuss-sig-btn" type="button" data-sig-map-zone="${escapeHtml(mapZone)}" data-sig-id="${escapeHtml(sig.id || "")}">${tacIcon("globe")} ${mapLabel}</button>
            <button
              class="discuss-sig-btn"
              type="button"
              data-cite-title="${escapeHtml(sig.title)}"
              data-cite-url="${escapeHtml(sig.url || "")}"
              data-cite-source="${escapeHtml(sig.source_name)}"
              data-cite-theater="${escapeHtml(sig.theater)}"
            >${discussLabel}</button>
          </div>
        </div>
      </article>
    `;
  }

  function bindCiteButtons(container: ParentNode | null): void {
    if (!container) return;
    container.querySelectorAll<HTMLElement>("[data-cite-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const detail = {
          title: btn.dataset.citeTitle || "",
          url: btn.dataset.citeUrl || "",
          source: btn.dataset.citeSource || "",
          theater: btn.dataset.citeTheater || "GLOBAL",
        };
        WW3Loader?.ensureCommunityModule()
          .then(() => {
            window.dispatchEvent(new CustomEvent("ww3:citesignal", { detail }));
          })
          .catch(() => {});
      });
    });
    container.querySelectorAll<HTMLElement>("[data-sig-map-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.sigMapZone || "global";
        const sigId = btn.dataset.sigId || "";
        const repId = btn.dataset.repId || "";
        WW3Loader?.ensureMapModule()
          .then(() => {
            const mapApi = window.WW3Map as { focusZone?: (z: string) => void } | undefined;
            mapApi?.focusZone?.(zone);
            if (repId) showMapReturnToIntelChip(repId, "reports");
            else if (sigId) showMapReturnToIntelChip(sigId, "signals");
          })
          .catch(() => {});
      });
    });
    container.querySelectorAll<HTMLElement>("[data-rep-signals-th]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const th = normalizeReportTheater(btn.dataset.repSignalsTh || "ALL");
        state.theaterFilter = th;
        state.channelFilter = "ALL";
        state.signalVerifyFilter = "ALL";
        state.signalPlatformFilter = "ALL";
        state.searchQuery = "";
        state.activeTopic = null;
        state.signalVisibleLimit = 25;
        const searchEl = el("signal-search") as HTMLInputElement | null;
        if (searchEl) searchEl.value = "";
        el("theater-filters")
          ?.querySelectorAll<HTMLElement>("[data-th]")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.th === th));
        switchTab("signals");
        renderSignals();
      });
    });
    container.querySelectorAll<HTMLElement>("[data-sig-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sym = btn.dataset.sigMarket || "";
        if (!sym) return;
        WW3Loader?.ensureMarketDossierModule()
          .then(() => {
            const dossier = window.WW3MarketDossier as { open?: (s: string) => void } | undefined;
            dossier?.open?.(sym);
          })
          .catch(() => {});
      });
    });
    container.querySelectorAll<HTMLElement>("[data-sig-ai-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const title = btn.dataset.sigAiTitle || "";
        const theater = btn.dataset.sigAiTheater || "";
        const source = btn.dataset.sigAiSource || "";
        const isReport = btn.dataset.sigAiKind === "report";
        if (!title) return;
        const q = isReport
          ? state.lang === "ko"
            ? `[국방 리포트 · ${source} · ${theater}] "${title}" 핵심 요지와 한국 안보·전쟁 시장 영향을 3줄로 브리핑해줘.`
            : `Brief the key takeaways, strategic escalation risk, and war-market implications of defense report [${source} · ${theater}] "${title}" in 3 concise points.`
          : state.lang === "ko"
            ? `[${theater} · ${source}] "${title}" 징후의 확전 리스크와 전쟁 시장·민간 대비 영향을 3줄로 분석해줘.`
            : `Analyze escalation risk, war-market impact, and civilian preparedness implications of [${theater} · ${source}] "${title}" in 3 concise points.`;
        switchTab("overview");
        const input = el("ai-ask-input") as HTMLInputElement | null;
        if (input) input.value = q;
        const sec = document.querySelector(".ai-analyst-section");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
        submitAiQuestion(q);
      });
    });
    container.querySelectorAll<HTMLElement>("[data-sig-weapons]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ids = String(btn.dataset.sigWeapons || "").split(",").filter(Boolean);
        if (!ids.length) return;
        const meta = {
          title: btn.dataset.sigWtitle || "",
          source: btn.dataset.sigWsource || "",
          url: btn.dataset.sigWurl || "",
        };
        WW3Loader?.ensureMapModule()
          .then(() => {
            const mapApi = window.WW3Map as { openWeaponFromIntel?: (i: string[], m: typeof meta) => void } | undefined;
            mapApi?.openWeaponFromIntel?.(ids, meta);
          })
          .catch(() => {});
      });
    });
  }

  function renderTrendingTopics(): void {
    const bar = el("trending-topics-bar");
    const list = el("trending-topics-list");
    if (!bar || !list || !state?.data) return;
    const topics = state.data.trending_topics || [];
    const showOnCurrentTab = state.activeTab === "overview" || state.activeTab === "warroom";
    if (!topics.length || !showOnCurrentTab) {
      bar.classList.add("is-hidden");
      return;
    }
    bar.classList.remove("is-hidden");
    const isKo = state.lang === "ko";
    list.innerHTML = topics
      .map((t) => {
        const tag = isKo && t.tag_ko ? t.tag_ko : t.tag;
        const isSel = state?.activeTopic?.id === t.id;
        return `
          <button
            type="button"
            class="topic-chip ${t.heat === "hot" ? "is-hot" : ""} ${isSel ? "is-selected" : ""}"
            data-topic-id="${escapeHtml(t.id)}"
          >
            <span>${escapeHtml(tag)}</span>
            <span class="topic-surge">+${Number(t.surge_pct || 0)}%</span>
          </button>
        `;
      })
      .join("");

    list.querySelectorAll<HTMLElement>("[data-topic-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state) return;
        const chosen = topics.find((item) => item.id === btn.dataset.topicId);
        if (!chosen) return;
        if (state.activeTopic?.id === chosen.id) {
          state.activeTopic = null;
          state.searchQuery = "";
          state.signalVisibleLimit = 25;
          const searchEl = el("signal-search") as HTMLInputElement | null;
          if (searchEl) searchEl.value = "";
          renderTrendingTopics();
          renderSignals();
          return;
        }
        state.activeTopic = chosen;
        state.channelFilter = "ALL";
        state.theaterFilter = "ALL";
        state.signalVerifyFilter = "ALL";
        state.signalVisibleLimit = 25;
        state.searchQuery = chosen.query || "";
        const searchEl = el("signal-search") as HTMLInputElement | null;
        if (searchEl) searchEl.value = state.searchQuery;
        el("channel-filters")
          ?.querySelectorAll<HTMLElement>(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll<HTMLElement>(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.th === "ALL"));
        switchTab("signals");
        renderTrendingTopics();
        renderSignals();
      });
    });
  }

  function renderSignals(): void {
    if (!state?.data) return;
    const allSignals = state.data.signals || [];
    const isKo = state.lang === "ko";
    if (state.activeTab === "signals") syncUrlState(false);

    const topEl = el("overview-top-signals");
    if (topEl) {
      const rankSig = (s: ExtendedSignal): number => {
        let r = 0;
        if (s.flash || state?.newSignalIds?.has(s.id)) r += 40;
        if (s.verification_status === "CONFIRMED") r += 30;
        else if (s.verification_status === "CORROBORATED") r += 20;
        else if (s.verification_status === "UNVERIFIED_RUMOR") r -= 25;
        if (s.impact === "HIGH") r += 12;
        if (s.channel === "CH-02") r -= 15;
        return r;
      };
      const topVerified = [...allSignals].sort((a, b) => rankSig(b) - rankSig(a)).slice(0, 5);
      topEl.innerHTML = topVerified.map((s) => buildSignalCardHtml(s)).join("");
      bindCiteButtons(topEl);
      topEl.querySelectorAll<HTMLElement>(".signal-card[data-sig-id]").forEach((card) => {
        card.classList.add("is-overview-deeplink");
        card.addEventListener("click", (e) => {
          if (!state) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest("a, button, summary, details")) return;
          const id = card.dataset.sigId || "";
          if (!id) return;
          state.selectedSignalId = id;
          state.channelFilter = "ALL";
          state.theaterFilter = "ALL";
          state.signalPlatformFilter = "ALL";
          state.signalVerifyFilter = "ALL";
          state.searchQuery = "";
          state.activeTopic = null;
          const searchEl = el("signal-search") as HTMLInputElement | null;
          if (searchEl) searchEl.value = "";
          switchTab("signals");
          renderSignals();
          requestAnimationFrame(() => {
            const targetCard = el("signal-list")?.querySelector(`.signal-card[data-sig-id="${CSS.escape(id)}"]`);
            targetCard?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        });
      });
    }

    const sortLabels: Record<string, string> = {
      latest: isKo ? "최신순" : "Latest",
      impact: isKo ? "영향도순" : "Impact",
      verified: isKo ? "✓ 신뢰도순" : "✓ Verified",
    };
    el("signal-sort-btns")
      ?.querySelectorAll<HTMLElement>("[data-sig-sort]")
      .forEach((btn) => {
        const k = btn.dataset.sigSort || "";
        if (sortLabels[k]) btn.textContent = sortLabels[k];
        btn.classList.toggle("is-active", k === state?.signalSort);
      });

    const vfLabels: Record<string, string> = {
      ALL: isKo ? "전체" : "All",
      VERIFIED: isKo ? "✓ 검증됨" : "✓ Verified",
      CONFIRMED: isKo ? "확인됨" : "Confirmed",
      CORROBORATED: isKo ? "교차검증" : "Corroborated",
      SINGLE: isKo ? "단독" : "Single",
      HIGH: isKo ? "HIGH" : "HIGH",
      FLASH: isKo ? "속보" : "Flash",
    };
    el("signal-verify-filters")
      ?.querySelectorAll<HTMLElement>("[data-sig-vf]")
      .forEach((btn) => {
        const k = btn.dataset.sigVf || "";
        if (vfLabels[k]) btn.textContent = vfLabels[k];
        btn.classList.toggle("is-active", k === state?.signalVerifyFilter);
      });

    const pfCounts: Record<string, number> = {};
    allSignals.forEach((s) => {
      const t = String(s.source_type || "rss").toLowerCase();
      pfCounts[t] = (pfCounts[t] || 0) + 1;
    });
    const pfLabels: Record<string, string> = {
      ALL: isKo ? `전체 플랫폼 (${allSignals.length})` : `All (${allSignals.length})`,
      rss: isKo ? `뉴스/RSS (${pfCounts.rss || 0})` : `News/RSS (${pfCounts.rss || 0})`,
      defense: isKo ? `국방전문 (${pfCounts.defense || 0})` : `Defense (${pfCounts.defense || 0})`,
      telegram: `Telegram (${pfCounts.telegram || 0})`,
      gdelt: `GDELT (${pfCounts.gdelt || 0})`,
      youtube: `YouTube (${pfCounts.youtube || 0})`,
      bluesky: `Bluesky (${pfCounts.bluesky || 0})`,
      reddit: `Reddit (${pfCounts.reddit || 0})`,
      x: `X (${pfCounts.x || 0})`,
      threads: `Threads (${pfCounts.threads || 0})`,
    };
    el("signal-platform-filters")
      ?.querySelectorAll<HTMLElement>("[data-sig-pf]")
      .forEach((btn) => {
        const k = btn.dataset.sigPf || "";
        const cnt = k === "ALL" ? allSignals.length : pfCounts[k] || 0;
        if (pfLabels[k]) btn.textContent = pfLabels[k];
        btn.classList.toggle("is-active", k === state?.signalPlatformFilter);
        btn.classList.toggle("is-hidden", k !== "ALL" && cnt === 0 && k !== state?.signalPlatformFilter);
      });

    const hideMktChk = el("signal-hide-markets") as HTMLInputElement | null;
    const hideMktTxt = el("signal-hide-markets-text");
    if (hideMktChk) hideMktChk.checked = state.signalHideMarkets && state.channelFilter !== "CH-02";
    if (hideMktTxt) hideMktTxt.textContent = isKo ? "시장 틱 숨김" : "Hide Market Ticks";

    const flashBanner = el("signals-flash-banner");
    if (flashBanner) {
      const nonMktSignals = allSignals.filter((s) => s.channel !== "CH-02");
      const flashCandidate = [...nonMktSignals]
        .filter((s) => s.impact === "HIGH" && (s.verification_status === "CONFIRMED" || s.verification_status === "CORROBORATED"))
        .sort((a, b) => {
          const fa = a.flash || state?.newSignalIds?.has(a.id) ? 1 : 0;
          const fb = b.flash || state?.newSignalIds?.has(b.id) ? 1 : 0;
          if (fa !== fb) return fb - fa;
          return (Date.parse(b.timestamp || "") || 0) - (Date.parse(a.timestamp || "") || 0);
        })[0];
      if (flashCandidate) {
        flashBanner.classList.remove("is-hidden");
        const fTh = theaterLabel(flashCandidate.theater);
        const fRel = formatRelativeTime(flashCandidate.timestamp);
        const fHref = safeHref(flashCandidate.url);
        flashBanner.innerHTML = `
          <span class="flash-banner-tag">FLASH</span>
          <span class="flash-banner-meta">${escapeHtml(fTh)} · ${escapeHtml(fRel)}</span>
          <span class="flash-banner-title">${escapeHtml(flashCandidate.title)}</span>
          <div class="flash-banner-actions">
            ${fHref ? `<a class="btn-chip" href="${fHref}" target="_blank" rel="noopener noreferrer">${isKo ? "원문" : "Source"} ↗</a>` : ""}
            <button type="button" class="btn-chip is-accent" data-flash-focus-th="${escapeHtml(flashCandidate.theater)}">${isKo ? "전선 필터" : "Filter Front"}</button>
          </div>
        `;
        flashBanner.querySelector<HTMLElement>("[data-flash-focus-th]")?.addEventListener("click", (e) => {
          if (!state) return;
          const btn = e.currentTarget as HTMLElement | null;
          const th = btn?.dataset.flashFocusTh || "ALL";
          state.theaterFilter = th;
          state.signalVerifyFilter = "HIGH";
          state.signalVisibleLimit = 25;
          el("theater-filters")
            ?.querySelectorAll<HTMLElement>("[data-th]")
            .forEach((b) => b.classList.toggle("is-active", b.dataset.th === th));
          renderSignals();
        });
      } else {
        flashBanner.classList.add("is-hidden");
      }
    }

    const sumStrip = el("signals-summary-strip");
    if (sumStrip) {
      const confirmedCnt = allSignals.filter((s) => s.verification_status === "CONFIRMED").length;
      const corrobCnt = allSignals.filter((s) => s.verification_status === "CORROBORATED").length;
      const singleCnt = allSignals.filter((s) => s.verification_status === "SINGLE_SOURCE").length;
      const highCnt = allSignals.filter((s) => s.impact === "HIGH").length;
      const mktCnt = allSignals.filter((s) => s.channel === "CH-02").length;
      const mktShown = !state.signalHideMarkets || state.channelFilter === "CH-02";
      sumStrip.innerHTML = `
        <button type="button" class="sig-sum-btn ${state.signalVerifyFilter === "ALL" ? "is-active" : ""}" data-sum-vf="ALL"><span>${isKo ? "전체 첩보" : "TOTAL"}</span><strong>${allSignals.length}</strong></button>
        <button type="button" class="sig-sum-btn is-confirmed ${state.signalVerifyFilter === "CONFIRMED" ? "is-active" : ""}" data-sum-vf="CONFIRMED"><span>${isKo ? "✓ 확인됨" : "✓ CONFIRMED"}</span><strong>${confirmedCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-corroborated ${state.signalVerifyFilter === "CORROBORATED" ? "is-active" : ""}" data-sum-vf="CORROBORATED"><span>${isKo ? "✓ 교차검증" : "✓ CORROBORATED"}</span><strong>${corrobCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-single ${state.signalVerifyFilter === "SINGLE" ? "is-active" : ""}" data-sum-vf="SINGLE"><span>${isKo ? "○ 단독출처" : "○ SINGLE"}</span><strong>${singleCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-high ${state.signalVerifyFilter === "HIGH" ? "is-active" : ""}" data-sum-vf="HIGH"><span>${isKo ? "HIGH 긴급" : "HIGH"}</span><strong>${highCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-mkt ${mktShown ? "is-active" : ""}" data-sum-mkt="toggle" title="${isKo ? "시장 시세 틱 표시 전환" : "Toggle market ticks"}"><span>${isKo ? "시장 틱" : "MARKET TICKS"}</span><strong>${mktCnt}</strong></button>
      `;
      sumStrip.querySelectorAll<HTMLElement>("[data-sum-vf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!state) return;
          const next = btn.dataset.sumVf || "ALL";
          state.signalVerifyFilter = state.signalVerifyFilter === next && next !== "ALL" ? "ALL" : next;
          state.signalVisibleLimit = 25;
          renderSignals();
        });
      });
      sumStrip.querySelector("[data-sum-mkt]")?.addEventListener("click", () => {
        if (!state) return;
        state.signalHideMarkets = !state.signalHideMarkets;
        if (!state.signalHideMarkets && state.channelFilter !== "ALL") state.channelFilter = "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    }

    const sigLife = el("signals-life-impact");
    if (sigLife) {
      const verifiedCnt = allSignals.filter((s) => s.verification_status === "CONFIRMED" || s.verification_status === "CORROBORATED").length;
      const textBlob = allSignals.slice(0, 35).map((s) => `${s.title || ""} ${s.summary || ""}`).join(" ").toLowerCase();
      const hasGrid = /grid|blackout|power outage|substation|cyber|telecom|cable cut/.test(textBlob);
      const hasSupply = /hormuz|red sea|tanker|shipping|blockade|port|grain|refinery|pipeline/.test(textBlob);
      let plainLine = isKo
        ? "대부분의 속보는 국지적·외교적 긴장 보도로, 당장 평범한 일상의 전력·식료품 공급을 위협하는 신호는 제한적입니다. 단독 출처 루머에 흔들리지 말고 확인된(✓) 신호만 참고하세요."
        : "Most items are localized geopolitical updates with limited immediate impact on everyday power or groceries. Ignore unverified single-source rumors and rely on verified (✓) reports.";
      let focusTone = "is-calm";
      if (hasGrid && hasSupply) {
        focusTone = "is-watch";
        plainLine = isKo
          ? "전력·통신 교란과 해상 물류·에너지 신호가 함께 포착되고 있습니다. 공포 대신 정전 대비(보조배터리·오프라인 지도)와 일상 식수·생필품 순환 비축만 차분히 점검하세요."
          : "Both grid/telecom and shipping/energy signals are active in today's wire. Stay calm—simply verify your backup power, offline maps, and routine pantry buffer.";
      } else if (hasGrid) {
        focusTone = "is-watch";
        plainLine = isKo
          ? "사이버·전력망 관련 첩보가 감지되었습니다. 스마트폰 보조배터리 충전과 오프라인 비상 카드(가족 집결지)만 확인해 두면 정전에도 당황하지 않습니다."
          : "Grid or cyber infrastructure chatter is present in the feed. Keeping power banks topped up and your 1-page offline emergency card handy is the calmest response.";
      } else if (hasSupply) {
        focusTone = "is-watch";
        plainLine = isKo
          ? "해상 운송·에너지 공급망 관련 속보가 유입 중입니다. 주유·생필품 가격 변동에 대비해 사재기 대신 평소 쓰는 품목만 1~2주치 여유 있게 유지하세요."
          : "Energy and maritime supply-chain headlines are active. Rather than panic buying, calmly maintain a normal 1–2 week buffer of fuel and everyday staples.";
      }
      sigLife.innerHTML = `
        <div class="life-impact-inline ${focusTone}">
          <div class="life-impact-inline-copy">
            <span class="life-impact-kicker">${isKo ? "PLAIN-ENGLISH TRANSLATION // 내 일상에 미치는 영향" : "PLAIN-ENGLISH TRANSLATION // WHAT THIS MEANS FOR DAILY LIFE"}</span>
            <p class="life-impact-text">${escapeHtml(plainLine)}</p>
            <span class="life-impact-meta">${isKo ? `신호 검증 비율: 전체 ${allSignals.length}건 중 교차확인·확정 ${verifiedCnt}건` : `Signal-to-Noise Check: ${verifiedCnt} verified / corroborated out of ${allSignals.length} live items`}</span>
          </div>
          <button type="button" class="btn-chip" data-life-jump="prep">${isKo ? "내 대비 점검 →" : "Check Readiness →"}</button>
        </div>
      `;
      sigLife.querySelector("[data-life-jump='prep']")?.addEventListener("click", () => switchTab("prep"));
    }

    const hudEl = el("signals-intel-hud");
    if (hudEl) {
      const intelOnly = allSignals.filter((s) => s.channel !== "CH-02");
      const stamps = intelOnly.map((s) => Date.parse(s.timestamp || "")).filter((t) => !Number.isNaN(t));
      const maxTs = stamps.length ? Math.max(...stamps) : Date.now();
      const minTs = stamps.length ? Math.min(...stamps) : maxTs - 72 * 3600 * 1000;
      const spanMs = Math.max(6 * 3600 * 1000, maxTs - minTs);
      const BUCKETS = 12;
      const counts = new Array<number>(BUCKETS).fill(0);
      stamps.forEach((t) => {
        const idx = Math.min(BUCKETS - 1, Math.max(0, Math.floor(((t - minTs) / spanMs) * BUCKETS)));
        counts[idx] += 1;
      });
      const peak = Math.max(1, ...counts);
      const spanHrs = Math.round(spanMs / (3600 * 1000));
      const barsHtml = counts
        .map((c, idx) => {
          const pct = Math.max(12, Math.round((c / peak) * 100));
          const isHot = c >= Math.max(3, Math.ceil(peak * 0.75));
          return `<span class="vel-bar${isHot ? " is-hot" : ""}" style="height:${pct}%" title="${isKo ? `구간 ${idx + 1}: ${c}건` : `Slot ${idx + 1}: ${c} dispatches`}"></span>`;
        })
        .join("");

      const thOrder = ["GLOBAL", "EU-EAST", "ME-HORMUZ", "EA-STRAIT", "KR-DMZ", "CYBER-GRID"];
      const thColors: Record<string, string> = {
        GLOBAL: "var(--intel)",
        "EU-EAST": "var(--accent)",
        "ME-HORMUZ": "var(--amber)",
        "EA-STRAIT": "#60a5fa",
        "KR-DMZ": "var(--green)",
        "CYBER-GRID": "#c084fc",
      };
      const thCounts: Record<string, number> = {};
      intelOnly.forEach((s) => {
        thCounts[s.theater] = (thCounts[s.theater] || 0) + 1;
      });
      const totalIntel = Math.max(1, intelOnly.length);
      const segHtml = thOrder
        .filter((th) => thCounts[th] > 0)
        .map((th) => {
          const pct = ((thCounts[th] / totalIntel) * 100).toFixed(1);
          return `<span class="th-seg" style="width:${pct}%;background:${thColors[th] || "var(--intel)"}" title="${escapeHtml(theaterLabel(th))}: ${thCounts[th]}"></span>`;
        })
        .join("");
      const thChipsHtml = thOrder
        .filter((th) => thCounts[th] > 0)
        .map((th) => {
          const active = state?.theaterFilter === th;
          return `<button type="button" class="hud-th-chip${active ? " is-active" : ""}" data-hud-th="${th}"><span class="hud-th-dot" style="background:${thColors[th]}"></span><span>${escapeHtml(theaterLabel(th))}</span><strong>${thCounts[th]}</strong></button>`;
        })
        .join("");

      hudEl.innerHTML = `
        <div class="hud-block hud-velocity">
          <div class="hud-block-head">
            <span class="hud-kicker">${isKo ? "첩보 유입 속도" : "SIGNAL VELOCITY"}</span>
            <span class="hud-meta">${intelOnly.length} ${isKo ? "건" : "intel"} · ${spanHrs}h · ${isKo ? "최대" : "peak"} ${peak}</span>
          </div>
          <div class="vel-bars" aria-hidden="true">${barsHtml}</div>
        </div>
        <div class="hud-block hud-theaters">
          <div class="hud-block-head">
            <span class="hud-kicker">${isKo ? "전선별 집중도" : "FRONT CONCENTRATION"}</span>
            <span class="hud-meta">${isKo ? "클릭하여 즉시 필터" : "Click to filter"}</span>
          </div>
          <div class="th-seg-bar">${segHtml}</div>
          <div class="hud-th-chips">${thChipsHtml}</div>
        </div>
      `;
      hudEl.querySelectorAll<HTMLElement>("[data-hud-th]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (!state) return;
          const th = btn.dataset.hudTh || "ALL";
          state.theaterFilter = state.theaterFilter === th ? "ALL" : th;
          state.signalVisibleLimit = 25;
          el("theater-filters")
            ?.querySelectorAll<HTMLElement>("[data-th]")
            .forEach((b) => b.classList.toggle("is-active", b.dataset.th === state?.theaterFilter));
          renderSignals();
        });
      });
    }

    const q = state.searchQuery.trim().toLowerCase();
    const effectiveHideMkt = state.signalHideMarkets && state.channelFilter !== "CH-02";
    const filtered = allSignals.filter((sig) => {
      if (effectiveHideMkt && sig.channel === "CH-02") return false;
      if (state!.channelFilter !== "ALL" && sig.channel !== state!.channelFilter) return false;
      if (state!.theaterFilter !== "ALL" && sig.theater !== state!.theaterFilter) return false;
      if (state!.signalPlatformFilter !== "ALL") {
        const st = String(sig.source_type || "rss").toLowerCase();
        if (st !== state!.signalPlatformFilter) return false;
      }
      const vs = String(sig.verification_status || "").toUpperCase();
      if (state!.signalVerifyFilter === "VERIFIED") {
        if (vs !== "CONFIRMED" && vs !== "CORROBORATED") return false;
      } else if (state!.signalVerifyFilter === "CONFIRMED") {
        if (vs !== "CONFIRMED") return false;
      } else if (state!.signalVerifyFilter === "CORROBORATED") {
        if (vs !== "CORROBORATED") return false;
      } else if (state!.signalVerifyFilter === "SINGLE") {
        if (vs !== "SINGLE_SOURCE") return false;
      } else if (state!.signalVerifyFilter === "HIGH") {
        if (sig.impact !== "HIGH") return false;
      } else if (state!.signalVerifyFilter === "FLASH") {
        if (!sig.flash && !state!.newSignalIds.has(sig.id)) return false;
      }
      if (q) {
        const hay = `${sig.title} ${cleanSignalSummary(sig.summary, sig.title)} ${sig.source_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const impactRank: Record<string, number> = { HIGH: 3, MED: 2, LOW: 1 };
    const verifyRank: Record<string, number> = { CONFIRMED: 4, CORROBORATED: 3, SINGLE_SOURCE: 2, "": 1, UNVERIFIED_RUMOR: 0 };
    const tsVal = (s: ExtendedSignal): number => {
      const t = Date.parse(s.timestamp || "");
      return Number.isNaN(t) ? 0 : t;
    };
    const absDelta = (s: ExtendedSignal): number => Math.abs(Number.parseFloat(String(s.delta_effect || "0")) || 0);

    filtered.sort((a, b) => {
      if (state!.signalSort === "impact") {
        const ir = (impactRank[b.impact] || 0) - (impactRank[a.impact] || 0);
        if (ir !== 0) return ir;
        const dr = absDelta(b) - absDelta(a);
        if (dr !== 0) return dr;
        return tsVal(b) - tsVal(a);
      }
      if (state!.signalSort === "verified") {
        const vr =
          (verifyRank[String(b.verification_status || "").toUpperCase()] ?? 1) -
          (verifyRank[String(a.verification_status || "").toUpperCase()] ?? 1);
        if (vr !== 0) return vr;
        const cr = Number(b.verification_confidence || 0) - Number(a.verification_confidence || 0);
        if (cr !== 0) return cr;
        return tsVal(b) - tsVal(a);
      }
      const aMkt = a.channel === "CH-02" ? 1 : 0;
      const bMkt = b.channel === "CH-02" ? 1 : 0;
      if (aMkt !== bMkt) return aMkt - bMkt;
      const aFlash = a.flash || state!.newSignalIds.has(a.id) ? 1 : 0;
      const bFlash = b.flash || state!.newSignalIds.has(b.id) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      return tsVal(b) - tsVal(a);
    });

    const hasActiveFilter =
      state.channelFilter !== "ALL" ||
      state.theaterFilter !== "ALL" ||
      state.signalPlatformFilter !== "ALL" ||
      state.signalVerifyFilter !== "ALL" ||
      Boolean(q) ||
      Boolean(state.activeTopic);
    const resetBtn = el("btn-signals-reset");
    if (resetBtn) {
      resetBtn.classList.toggle("is-hidden", !hasActiveFilter);
      resetBtn.textContent = isKo ? "필터 초기화" : "Reset Filters";
    }

    const topicBanner = el("active-topic-banner");
    const topicLabel = el("active-topic-label");
    if (topicBanner && topicLabel) {
      if (state.activeTopic) {
        topicBanner.classList.remove("is-hidden");
        const tag = isKo && state.activeTopic.tag_ko ? state.activeTopic.tag_ko : state.activeTopic.tag;
        topicLabel.textContent = isKo
          ? `${tag} 관련 실시간 급상승 징후 (${filtered.length}건)`
          : `${tag} Surge Filter (${filtered.length} matching dispatches)`;
      } else {
        topicBanner.classList.add("is-hidden");
      }
    }

    const CLUSTER_WINDOW_MS = 48 * 3600 * 1000;
    const clustered: SignalCluster[] = [];
    for (const sig of filtered) {
      if (sig.channel === "CH-02") {
        clustered.push({ primary: sig, folded: [], tokens: null, ts: tsVal(sig) });
        continue;
      }
      const sigTokens = extractDriverTokens(sig.title);
      const sigTs = tsVal(sig);
      let matchedCluster: SignalCluster | null = null;
      if (sigTokens.size >= 2) {
        for (const cl of clustered) {
          if (!cl.tokens || cl.primary.channel === "CH-02") continue;
          const sameTheater =
            cl.primary.theater === sig.theater || cl.primary.theater === "GLOBAL" || sig.theater === "GLOBAL";
          if (!sameTheater) continue;
          if (cl.ts > 0 && sigTs > 0 && Math.abs(cl.ts - sigTs) > CLUSTER_WINDOW_MS) continue;
          let overlap = 0;
          for (const t of sigTokens) {
            if (cl.tokens.has(t)) overlap += 1;
          }
          const denom = Math.min(sigTokens.size, cl.tokens.size);
          if (overlap >= 2 && denom > 0 && overlap / denom >= 0.45) {
            matchedCluster = cl;
            break;
          }
        }
      }
      if (matchedCluster) {
        matchedCluster.folded.push(sig);
      } else {
        clustered.push({ primary: sig, folded: [], tokens: sigTokens, ts: sigTs });
      }
    }

    const foldedTotal = filtered.length - clustered.length;
    const visibleClusters = clustered.slice(0, state.signalVisibleLimit);
    const showingCountEl = el("feed-showing-count");
    if (showingCountEl) {
      showingCountEl.textContent =
        foldedTotal > 0
          ? isKo
            ? `${clustered.length}개 사건 중 ${visibleClusters.length}개 표시 (유사 보도 ${foldedTotal}건 접힘 · 총 ${filtered.length}건)`
            : `Showing ${visibleClusters.length} of ${clustered.length} events (${foldedTotal} similar folded · ${filtered.length} total)`
          : isKo
            ? `${filtered.length}건 중 ${visibleClusters.length}건 표시`
            : `Showing ${visibleClusters.length} of ${filtered.length}`;
    }

    const listEl = el("signal-list");
    const inspectorEl = el("signal-inspector");
    const loadMoreWrap = el("signals-load-more-wrap");
    const loadMoreBtn = el("btn-signals-load-more");

    const renderInspector = (cl: SignalCluster | null): void => {
      if (!inspectorEl || !state) return;
      if (!cl || !cl.primary) {
        inspectorEl.innerHTML = `<div class="inspector-empty">${isKo ? "왼쪽 피드에서 징후를 선택하면 검증 근거와 교차 출처 도시에가 표시됩니다." : "Select a dispatch from the feed to inspect verification evidence and cross-sources."}</div>`;
        return;
      }
      const sig = cl.primary;
      const folded = Array.isArray(cl.folded) ? cl.folded : [];
      const thMap = THEATER_LABELS[String(state.lang)] || THEATER_LABELS.en || {};
      const chMap = CHANNEL_BADGES[String(state.lang)] || CHANNEL_BADGES.en || {};
      const adm = window.WW3ScoreEngine?.getAdmiraltyCode?.(sig);
      const vConf = Math.max(0, Math.min(100, Number(sig.verification_confidence || 0)));
      const vStatus = String(sig.verification_status || "").toUpperCase();
      const flagMap: Record<string, string> = isKo
        ? {
            official_defense_source: "공식 국방·안보 출처",
            multi_source_corroborated: "다중 출처 교차확인",
            tier1_wire: "1급 통신사",
            telegram_osint: "텔레그램 OSINT",
            routine_drill_or_archive: "정례 훈련·아카이브 감쇠",
            confirmed_language: "공식 확인 표현",
            social_attention: "소셜 확산 감지",
          }
        : {
            official_defense_source: "Official Defense Source",
            multi_source_corroborated: "Multi-Source Corroborated",
            tier1_wire: "Tier-1 Wire",
            telegram_osint: "Telegram OSINT",
            routine_drill_or_archive: "Routine Drill / Archive",
            confirmed_language: "Confirmed Language",
            social_attention: "Social Attention",
          };
      const flags = Array.isArray(sig.verification_flags) ? sig.verification_flags : [];
      const flagsHtml = flags.length
        ? flags.map((f) => `<span class="insp-flag-chip">${escapeHtml(flagMap[f] || f)}</span>`).join("")
        : `<span class="insp-flag-chip is-muted">${isKo ? "추가 검증 플래그 없음" : "No extra flags"}</span>`;
      const related = Array.isArray(sig.related_sources) ? sig.related_sources : [];
      const relatedListHtml = related.length
        ? `<ul class="insp-link-list">${related
            .map((r) => {
              const rh = safeHref(r.url);
              return `<li><span class="insp-src-tag">${escapeHtml(r.source_name || "")}</span>${rh ? `<a href="${rh}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title || "")} ↗</a>` : `<span>${escapeHtml(r.title || "")}</span>`}</li>`;
            })
            .join("")}</ul>`
        : `<p class="insp-muted">${isKo ? "등록된 교차 출처가 없습니다." : "No corroborating outlets attached."}</p>`;
      const foldedListHtml = folded.length
        ? `<div class="insp-block"><div class="insp-block-title">${isKo ? `병합된 유사 보도 (${folded.length})` : `FOLDED CLUSTER (${folded.length})`}</div><ul class="insp-link-list">${folded
            .map((f) => {
              const fh = safeHref(f.url);
              return `<li><span class="insp-src-tag">${escapeHtml(f.source_name || "")}</span>${fh ? `<a href="${fh}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.title || "")} ↗</a>` : `<span>${escapeHtml(f.title || "")}</span>`}</li>`;
            })
            .join("")}</ul></div>`
        : "";
      const sigHref = safeHref(sig.url);
      const mapZone = THEATER_CODE_TO_ZONE[sig.theater] || "global";
      const matchedWeapons = getMatchedWeapons(sig);
      const weaponBtn = matchedWeapons.length
        ? `<button class="discuss-sig-btn is-weapon-link" type="button" data-sig-weapons="${escapeHtml(matchedWeapons.map((w) => w.id).join(","))}" data-sig-wtitle="${escapeHtml(sig.title || "")}" data-sig-wsource="${escapeHtml(sig.source_name || "")}" data-sig-wurl="${escapeHtml(sig.url || "")}">${isKo ? "사정거리" : "Range"} · ${escapeHtml(matchedWeapons[0].name.split("(")[0].trim())}</button>`
        : "";
      const inspMkt = inferSignalMarket(sig);
      const inspThName = thMap[sig.theater] || sig.theater;
      const inspSummary = cleanSignalSummary(sig.summary, sig.title);

      inspectorEl.innerHTML = `
        <div class="insp-head">
          <div class="insp-kicker-row">
            <span class="insp-kicker">INTEL DOSSIER</span>
            ${adm ? `<span class="admiralty-pill is-${escapeHtml(adm.tier)}">${escapeHtml(adm.code)}</span>` : ""}
            <span class="impact-pill ${escapeHtml(sig.impact)}">${escapeHtml(sig.impact)}</span>
            <span class="insp-ts">${escapeHtml(formatTimestamp(sig.timestamp))}</span>
          </div>
          <h3 class="insp-title">${escapeHtml(sig.title || "")}</h3>
          <div class="insp-meta-line">${escapeHtml(inspThName)} · ${escapeHtml(chMap[sig.channel] || sig.channel)} · ${escapeHtml(sig.source_name || "")}</div>
        </div>
        ${
          inspSummary
            ? `<p class="insp-summary">${escapeHtml(inspSummary)}</p>`
            : `<p class="insp-summary is-no-excerpt">${state.lang === "ko" ? "원문 피드에서 별도 본문 발췌를 제공하지 않는 속보입니다. 아래 '원문 보기' 또는 'AI 분석' 버튼으로 핵심 내용을 확인하세요." : "No body excerpt provided by this wire feed. Use 'Open Source' or 'Ask AI' below to inspect full details."}</p>`
        }
        <div class="insp-block">
          <div class="insp-block-title">${isKo ? "신뢰도 &amp; 검증 근거" : "CREDIBILITY &amp; VERIFICATION"}</div>
          ${adm ? `<div class="insp-adm-desc"><strong>${escapeHtml(adm.code)}</strong> — ${escapeHtml(isKo ? adm.label_ko : adm.label_en)}</div>` : ""}
          <div class="insp-conf-row">
            <span>${escapeHtml(vStatus || "UNRATED")}</span>
            <strong>${vConf > 0 ? `${vConf}%` : "--"} · ${isKo ? `출처 다양성 ${sig.source_diversity || 1}` : `Diversity ${sig.source_diversity || 1}`}</strong>
          </div>
          <div class="insp-conf-track"><span class="insp-conf-fill" style="width:${vConf || 20}%"></span></div>
          <div class="insp-flags">${flagsHtml}</div>
        </div>
        <div class="insp-block">
          <div class="insp-block-title">${isKo ? `교차 출처 (${related.length})` : `CORROBORATING SOURCES (${related.length})`}</div>
          ${relatedListHtml}
        </div>
        ${foldedListHtml}
        <div class="insp-actions">
          ${sigHref ? `<a class="btn-chip is-accent" href="${sigHref}" target="_blank" rel="noopener noreferrer">${isKo ? "원문 보기" : "Open Source"} ↗</a>` : ""}
          <button class="discuss-sig-btn is-market-link" type="button" data-sig-market="${escapeHtml(inspMkt.sym)}">${isKo ? `시장 · ${inspMkt.ko}` : `Mkt · ${inspMkt.en}`}</button>
          <button class="discuss-sig-btn is-ai-link" type="button" data-sig-ai-title="${escapeHtml(sig.title)}" data-sig-ai-theater="${escapeHtml(inspThName)}" data-sig-ai-source="${escapeHtml(sig.source_name)}">${isKo ? "AI 분석" : "Ask AI"}</button>
          ${weaponBtn}
          ${buildSignalPrepBtnHtml(sig, isKo)}
          <button class="discuss-sig-btn" type="button" data-sig-map-zone="${escapeHtml(mapZone)}" data-sig-id="${escapeHtml(sig.id || "")}">${tacIcon("globe")} ${isKo ? "지도" : "Map"}</button>
          <button class="discuss-sig-btn" type="button" data-cite-title="${escapeHtml(sig.title)}" data-cite-url="${escapeHtml(sig.url || "")}" data-cite-source="${escapeHtml(sig.source_name)}" data-cite-theater="${escapeHtml(sig.theater)}">${isKo ? "워룸 인용" : "Discuss"}</button>
        </div>
      `;
      bindCiteButtons(inspectorEl);
      inspectorEl.querySelectorAll<HTMLElement>("[data-sig-prep-pack]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openPrepGear({
            packId: btn.dataset.sigPrepPack || null,
            itemId: btn.dataset.sigPrepItem || null,
          });
        });
      });
    };

    if (!listEl) return;

    if (filtered.length === 0) {
      signalUiRef.visibleIds = [];
      signalUiRef.clusterById = new Map();
      signalUiRef.renderInspector = renderInspector;
      listEl.innerHTML = `<div class="signal-card"><span class="row-desc">${isKo ? "선택한 필터 조건에 해당하는 징후가 없습니다." : "No signals match the selected filter."}</span></div>`;
      if (loadMoreWrap) loadMoreWrap.classList.add("is-hidden");
      renderInspector(null);
      return;
    }

    const clusterById = new Map<string, SignalCluster>(visibleClusters.map((cl) => [String(cl.primary.id || ""), cl]));
    signalUiRef.visibleIds = visibleClusters.map((cl) => String(cl.primary.id || "")).filter(Boolean);
    signalUiRef.clusterById = clusterById;
    signalUiRef.renderInspector = renderInspector;
    if (!state.selectedSignalId || !clusterById.has(String(state.selectedSignalId))) {
      state.selectedSignalId = String(visibleClusters[0].primary.id || "");
    }

    listEl.innerHTML = visibleClusters
      .map((cl) => buildSignalCardHtml(cl.primary, cl.folded, String(cl.primary.id || "") === String(state?.selectedSignalId)))
      .join("");
    bindCiteButtons(listEl);
    renderInspector(clusterById.get(String(state.selectedSignalId)) || visibleClusters[0]);

    if (listEl.dataset.delegated !== "1") {
      listEl.dataset.delegated = "1";
      listEl.addEventListener("click", (e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest("a, button, summary, details")) return;
        const card = target?.closest<HTMLElement>(".signal-card[data-sig-id]");
        if (!card) return;
        selectSignalById(card.dataset.sigId || "", false);
      });
    }

    if (loadMoreWrap && loadMoreBtn) {
      const remaining = clustered.length - visibleClusters.length;
      if (remaining > 0) {
        loadMoreWrap.classList.remove("is-hidden");
        loadMoreBtn.textContent = isKo
          ? `더 보기 (+${Math.min(25, remaining)}개 사건 · 남은 ${remaining}개)`
          : `Load More (+${Math.min(25, remaining)} events · ${remaining} remaining)`;
      } else {
        loadMoreWrap.classList.add("is-hidden");
      }
    }
  }

  function init(deps: SignalsDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.signalUiRef) signalUiRef = deps.signalUiRef;
    if (deps.el) el = deps.el;
    if (deps.tacIcon) tacIcon = deps.tacIcon;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.safeHref) safeHref = deps.safeHref;
    if (deps.theaterLabel) theaterLabel = deps.theaterLabel;
    if (deps.formatRelativeTime) formatRelativeTime = deps.formatRelativeTime;
    if (deps.formatTimestamp) formatTimestamp = deps.formatTimestamp;
    if (deps.formatDualClockShort) formatDualClockShort = deps.formatDualClockShort;
    if (deps.getSourceTierMeta) getSourceTierMeta = deps.getSourceTierMeta;
    if (deps.extractDriverTokens) extractDriverTokens = deps.extractDriverTokens;
    if (deps.buildSignalPrepBtnHtml) buildSignalPrepBtnHtml = deps.buildSignalPrepBtnHtml;
    if (deps.selectSignalById) selectSignalById = deps.selectSignalById;
    if (deps.openPrepGear) openPrepGear = deps.openPrepGear;
    if (deps.submitAiQuestion) submitAiQuestion = deps.submitAiQuestion;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
    if (deps.renderReports) renderReports = deps.renderReports;
    if (deps.THEATER_CODE_TO_ZONE) THEATER_CODE_TO_ZONE = deps.THEATER_CODE_TO_ZONE;
    if (deps.CHANNEL_BADGES) CHANNEL_BADGES = deps.CHANNEL_BADGES;
    if (deps.THEATER_LABELS) THEATER_LABELS = deps.THEATER_LABELS;
    if (deps.WW3Loader) WW3Loader = deps.WW3Loader;
  }

  window.WW3Signals = {
    init,
    formatUtcShort,
    inferSignalMarket,
    showMapReturnToIntelChip,
    cleanSignalSummary,
    buildSignalCardHtml,
    bindCiteButtons,
    renderTrendingTopics,
    renderSignals,
    normalizeReportTheater,
  };
})();

export {};
