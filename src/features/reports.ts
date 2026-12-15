/**
 * WHERE IS WW3? — Defense & Strategic Think-Tank Reports Library
 * Phase 3 Step 3: Strict TypeScript bridge mounting Preact ReportsIsland components.
 */
import {
  mountReportReader,
  mountReportsFilterBar,
  mountReportsGrid,
  mountReportsSummaryStrip,
  mountReportsSyncStatus,
  type NormalizedReport,
  type RawReport,
  type ReportMarketLink,
} from "../islands/ReportsIsland";

interface ReportsState {
  lang?: string;
  activeTab?: string;
  data?: {
    think_tank_reports?: RawReport[];
  };
  reportsLiveLoading?: boolean;
  reportsLiveLoaded?: boolean;
  reportsLiveAttempted?: boolean;
  reportsSyncState?: string;
  reportsLastSyncAt?: number;
  reportsFilterOrg?: string;
  reportsFilterTheater?: string;
  reportsFilterTopic?: string;
  reportsFilterRecent7d?: boolean;
  reportsSavedOnly?: boolean;
  reportsSearch?: string;
  reportsSort?: string;
  selectedReportId?: string;
}

interface ReportsDeps {
  state?: ReportsState;
  el?: (id: string) => HTMLElement | null;
  tacIcon?: (name: string) => string;
  escapeHtml?: (v: unknown) => string;
  formatRelativeTime?: (iso: string) => string;
  formatTimestamp?: (iso: string) => string;
  showAppToast?: (msg: string, tone?: string) => void;
  syncUrlState?: (push?: boolean) => void;
  copyWithFeedback?: (btn: HTMLElement | null, text: string, feedback: string) => void;
  bindCiteButtons?: (root: HTMLElement) => void;
  inferSignalMarket?: (sig: {
    title?: string;
    summary?: string;
    theater?: string;
  }) => ReportMarketLink | null;
  THEATER_LABELS?: Record<string, Record<string, string>>;
}

interface DomainPresetsGlobal {
  FALLBACK_THINK_TANK_REPORTS: RawReport[];
  REPORT_THEATER_LABELS: Record<string, Record<string, string>>;
  REPORT_THEATER_TO_ZONE: Record<string, string>;
}

(() => {
  let state: ReportsState = {
    lang: "en",
    reportsFilterOrg: "all",
    reportsFilterTheater: "all",
    reportsFilterTopic: "all",
    reportsFilterRecent7d: false,
    reportsSavedOnly: false,
    reportsSearch: "",
    reportsSort: "latest",
  };
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let formatRelativeTime: (iso: string) => string = (iso) => String(iso ?? "");
  let formatTimestamp: (iso: string) => string = (iso) => String(iso ?? "");
  let showAppToast: (msg: string, tone?: string) => void = () => {};
  let syncUrlState: (push?: boolean) => void = () => {};
  let copyWithFeedback: (btn: HTMLElement | null, text: string, feedback: string) => void = () => {};
  let bindCiteButtons: (root: HTMLElement) => void = () => {};
  let inferSignalMarket: (sig: {
    title?: string;
    summary?: string;
    theater?: string;
  }) => ReportMarketLink | null = () => null;

  const presets = (window as unknown as { WW3DomainPresets: DomainPresetsGlobal })
    .WW3DomainPresets;
  const FALLBACK_THINK_TANK_REPORTS = presets.FALLBACK_THINK_TANK_REPORTS;
  const REPORT_THEATER_LABELS = presets.REPORT_THEATER_LABELS;
  const REPORT_THEATER_TO_ZONE = presets.REPORT_THEATER_TO_ZONE;

  const REPORT_BOOKMARKS_KEY = "ww3-report-bookmarks";
  const REPORT_READ_KEY = "ww3-report-read";

  function loadReportIdSet(key: string): Set<string> {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]") as unknown;
      return new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch {
      return new Set();
    }
  }

  function saveReportIdSet(key: string, set: Set<string>, maxLen = 200): void {
    try {
      const arr = Array.from(set).slice(-maxLen);
      localStorage.setItem(key, JSON.stringify(arr));
    } catch {
      // ignore storage errors
    }
  }

  const reportBookmarks = loadReportIdSet(REPORT_BOOKMARKS_KEY);
  const reportReadIds = loadReportIdSet(REPORT_READ_KEY);

  function toggleReportBookmark(id: string | undefined): boolean {
    if (!id) return false;
    const key = String(id);
    const next = !reportBookmarks.has(key);
    if (next) reportBookmarks.add(key);
    else reportBookmarks.delete(key);
    saveReportIdSet(REPORT_BOOKMARKS_KEY, reportBookmarks, 200);
    showAppToast(
      state.lang === "ko"
        ? next
          ? "리포트 저장됨"
          : "리포트 저장 해제됨"
        : next
          ? "Report saved"
          : "Removed from saved",
      next ? "ok" : "info"
    );
    return next;
  }

  function setReportRead(id: string | undefined, isRead = true): void {
    if (!id) return;
    const key = String(id);
    if (isRead) reportReadIds.add(key);
    else reportReadIds.delete(key);
    saveReportIdSet(REPORT_READ_KEY, reportReadIds, 200);
  }

  function normalizeReportTheater(code?: string): string {
    if (code === "EA-TAIWAN") return "EA-STRAIT";
    if (code === "CYBER-SEA") return "CYBER-GRID";
    return code || "GLOBAL";
  }

  function reportDateMs(r?: RawReport): number {
    const t = Date.parse(r?.published_at || "");
    return Number.isNaN(t) ? -Infinity : t;
  }

  function extractReportHost(url?: string): string {
    if (!url) return "";
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  async function fetchLiveReports(force = false): Promise<void> {
    if (state.reportsLiveLoading) return;
    if (!force && (state.reportsLiveLoaded || state.reportsLiveAttempted)) return;
    state.reportsLiveAttempted = true;
    state.reportsLiveLoading = true;
    state.reportsSyncState = "loading";
    const btn = el("btn-refresh-reports") as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    renderReports();
    try {
      const res = await fetch(force ? "./api/live-reports?fresh=1" : "./api/live-reports", {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; reports?: RawReport[] };
        if (json?.ok && Array.isArray(json.reports) && json.reports.length > 0) {
          if (state.data) state.data.think_tank_reports = json.reports;
          state.reportsLiveLoaded = true;
          window.dispatchEvent(new CustomEvent("ww3:statechange"));
          state.reportsSyncState = "live";
          state.reportsLastSyncAt = Date.now();
        } else {
          state.reportsSyncState = state.data?.think_tank_reports?.length ? "fallback" : "error";
        }
      } else {
        state.reportsSyncState = state.data?.think_tank_reports?.length ? "fallback" : "error";
      }
    } catch {
      state.reportsSyncState = state.data?.think_tank_reports?.length ? "fallback" : "error";
    } finally {
      state.reportsLiveLoading = false;
      if (btn) btn.disabled = false;
      renderReports();
    }
  }

  const _reportsNormCache: { src: RawReport[] | null; len: number; items: NormalizedReport[] } = {
    src: null,
    len: -1,
    items: [],
  };
  let _activeReportById = new Map<string, NormalizedReport>();
  let _visibleReportIds: string[] = [];

  function cleanReportSummary(raw?: string): string {
    const s = String(raw || "");
    if (!s) return "";
    if (/news\.google\.com\/rss\/articles/i.test(s) || /^\s*(?:<|&lt;)a\s+href=/i.test(s)) {
      return "";
    }
    const cleaned = s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
      .replace(/<[^>]+>/g, " ")
      .replace(/<[a-z][^>]*$/i, "")
      .replace(/\s*The post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i, "")
      .replace(/\s*\[\u2026\]|\s*\[\.\.\.\]/g, "…")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || /^https?:\/\/\S+$/i.test(cleaned)) return "";
    return cleaned;
  }

  function normalizeSingleReport(r: RawReport, isPortal = false): NormalizedReport {
    const normTh = normalizeReportTheater(r.theater);
    const pubMs = reportDateMs(r);
    const summary = cleanReportSummary(r.summary);
    return {
      ...r,
      summary,
      _isPortal: Boolean(isPortal || r._isPortal),
      _rid: String(r.id || ""),
      _normTh: normTh,
      _pubMs: pubMs,
      _host: extractReportHost(r.url),
      _mkt: inferSignalMarket({ title: r.title, summary, theater: normTh }),
      _hay: `${r.title || ""} ${summary} ${r.org_name || ""} ${r.topic || ""}`.toLowerCase(),
    };
  }

  function getNormalizedReports(rawList: RawReport[]): NormalizedReport[] {
    if (_reportsNormCache.src === rawList && _reportsNormCache.len === rawList.length) {
      return _reportsNormCache.items;
    }
    const items = rawList.map((r) => normalizeSingleReport(r, false));
    _reportsNormCache.src = rawList;
    _reportsNormCache.len = rawList.length;
    _reportsNormCache.items = items;
    return items;
  }

  function renderActiveReader(report: NormalizedReport | null): void {
    const readerEl = el("report-reader");
    if (!readerEl) return;
    const isKo = state.lang === "ko";
    const thLabels = REPORT_THEATER_LABELS[state.lang || "en"] || REPORT_THEATER_LABELS.en;
    const rid = report ? report._rid || String(report.id || "") : "";

    mountReportReader(readerEl, {
      isKo,
      report,
      isBookmarked: Boolean(rid && reportBookmarks.has(rid)),
      isRead: Boolean(rid && reportReadIds.has(rid)),
      thLabels,
      theaterToZone: REPORT_THEATER_TO_ZONE,
      formatRelativeTime,
      formatTimestamp,
      inferSignalMarket,
      onToggleBookmark: (id) => {
        toggleReportBookmark(id);
        renderReports();
      },
      onToggleRead: (id) => {
        setReportRead(id, !reportReadIds.has(id));
        renderReports();
      },
      onOpenLink: (id) => {
        setReportRead(id, true);
        renderReports();
      },
      onCopyBrief: (btn, txt) => {
        copyWithFeedback(btn, txt, isKo ? "복사됨!" : "Copied!");
      },
    });
    bindCiteButtons(readerEl);
  }

  function selectReportById(id: string, scrollIntoView = false): void {
    if (!id || !_activeReportById.has(id)) return;
    state.selectedReportId = id;
    setReportRead(id, true);
    renderReports();
    if (scrollIntoView) {
      const grid = el("reports-grid");
      const escId = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(id) : id;
      grid
        ?.querySelector<HTMLElement>(`.report-card[data-report-id="${escId}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function resetReportsFilters(withToast = true): void {
    state.reportsFilterOrg = "all";
    state.reportsFilterTheater = "all";
    state.reportsFilterTopic = "all";
    state.reportsFilterRecent7d = false;
    state.reportsSavedOnly = false;
    state.reportsSearch = "";
    const searchInput = el("reports-search") as HTMLInputElement | null;
    if (searchInput) searchInput.value = "";
    if (withToast) {
      showAppToast(state.lang === "ko" ? "리포트 필터 초기화됨" : "Report filters reset", "info");
    }
    renderReports();
  }

  function renderReports(): void {
    const grid = el("reports-grid");
    const orgBar = el("reports-org-filters");
    const thBar = el("reports-theater-filters");
    const topicBar = el("reports-topic-filters");
    const sumStrip = el("reports-summary-strip");
    const sortBar = el("reports-sort-btns");
    const syncBar = el("reports-sync-status");
    const badge = el("reports-count-badge");
    const refreshBtn = el("btn-refresh-reports");
    const searchInput = el("reports-search") as HTMLInputElement | null;
    const resetBtn = el("btn-reports-reset");
    const savedOnlyBtn = el("btn-reports-saved-only");

    if (refreshBtn && !refreshBtn.dataset.bound) {
      refreshBtn.dataset.bound = "1";
      refreshBtn.addEventListener("click", () => {
        void fetchLiveReports(true);
      });
    }
    if (savedOnlyBtn && !savedOnlyBtn.dataset.bound) {
      savedOnlyBtn.dataset.bound = "1";
      savedOnlyBtn.addEventListener("click", () => {
        state.reportsSavedOnly = !state.reportsSavedOnly;
        renderReports();
      });
    }
    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = "1";
      let repSearchTimer: number | undefined;
      searchInput.addEventListener("input", (e) => {
        const val = (e.target as HTMLInputElement | null)?.value || "";
        window.clearTimeout(repSearchTimer);
        repSearchTimer = window.setTimeout(() => {
          state.reportsSearch = val;
          renderReports();
        }, 180);
      });
    }
    if (sortBar && !sortBar.dataset.repDelegated) {
      sortBar.dataset.repDelegated = "1";
      sortBar.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-report-sort]");
        if (!btn) return;
        state.reportsSort = btn.dataset.reportSort || "latest";
        renderReports();
      });
    }
    if (resetBtn && !resetBtn.dataset.bound) {
      resetBtn.dataset.bound = "1";
      resetBtn.addEventListener("click", () => resetReportsFilters(true));
    }

    if (state.activeTab === "reports") syncUrlState(false);

    const hasSnapshotReports =
      Array.isArray(state.data?.think_tank_reports) &&
      (state.data?.think_tank_reports?.length || 0) > 0;
    const rawList = hasSnapshotReports
      ? state.data!.think_tank_reports!
      : FALLBACK_THINK_TANK_REPORTS;
    const normList = getNormalizedReports(rawList);

    if (badge) badge.textContent = String(normList.length);
    if (!grid) return;

    const isKo = state.lang === "ko";
    if (syncBar) {
      const st = state.reportsSyncState || "idle";
      if (st === "loading") syncBar.className = "reports-sync-status is-loading";
      else if (st === "live") syncBar.className = "reports-sync-status is-live";
      else if (st === "fallback" || st === "error") syncBar.className = `reports-sync-status is-${st}`;
      else syncBar.className = "reports-sync-status is-hidden";

      const lastSyncRel = state.reportsLastSyncAt
        ? formatRelativeTime(new Date(state.reportsLastSyncAt).toISOString())
        : "";
      mountReportsSyncStatus(syncBar, {
        isKo,
        syncState: st,
        totalCount: normList.length,
        lastSyncRel,
        onRetry: () => {
          void fetchLiveReports(true);
        },
      });
    }

    if (searchInput) {
      searchInput.placeholder = isKo
        ? "리포트 키워드 검색 (예: nuclear, Taiwan, missile, NATO)..."
        : "Search reports (e.g. nuclear, Taiwan, missile, NATO)...";
    }

    const thLabels = REPORT_THEATER_LABELS[state.lang || "en"] || REPORT_THEATER_LABELS.en;
    if (state.reportsLiveLoading && !hasSnapshotReports) {
      mountReportsGrid(grid, {
        isKo,
        isLoadingSkeleton: true,
        reports: [],
        selectedReportId: "",
        readIds: reportReadIds,
        bookmarkedIds: reportBookmarks,
        savedOnly: Boolean(state.reportsSavedOnly),
        hasActiveFilter: false,
        thLabels,
        theaterToZone: REPORT_THEATER_TO_ZONE,
        formatRelativeTime,
        formatTimestamp,
        inferSignalMarket,
        onSelectReport: () => {},
        onToggleBookmark: () => {},
        onOpenLink: () => {},
        onResetFilters: () => resetReportsFilters(true),
      });
      return;
    }

    const orgCounts = new Map<string, number>();
    const nowMs = Date.now();
    const SEVEN_DAYS_MS = 7 * 86400 * 1000;
    let recent7dCnt = 0;
    let nucMissileCnt = 0;
    let cyberSeaCnt = 0;
    for (const r of normList) {
      const orgKey = r.org || "";
      orgCounts.set(orgKey, (orgCounts.get(orgKey) || 0) + 1);
      if (Number.isFinite(r._pubMs) && nowMs - r._pubMs <= SEVEN_DAYS_MS) recent7dCnt += 1;
      if (r.topic === "nuclear" || r.topic === "missile") nucMissileCnt += 1;
      else if (r.topic === "cyber" || r.topic === "maritime") cyberSeaCnt += 1;
    }
    const activeOrgCount = orgCounts.size;
    const normIds = new Set(normList.map((r) => r._rid));
    const savedPool: NormalizedReport[] = [
      ...normList,
      ...FALLBACK_THINK_TANK_REPORTS.filter((f) => !normIds.has(String(f.id || ""))).map((f) =>
        normalizeSingleReport(f, true)
      ),
    ];
    const activeBmCount = savedPool.filter((r) => reportBookmarks.has(r._rid)).length;
    const orgFilter = state.reportsFilterOrg || "all";
    const theaterFilter = state.reportsFilterTheater || "all";
    const topicFilter = state.reportsFilterTopic || "all";
    const isAllActive =
      orgFilter === "all" &&
      theaterFilter === "all" &&
      topicFilter === "all" &&
      !state.reportsFilterRecent7d &&
      !state.reportsSavedOnly &&
      !(state.reportsSearch || "").trim();

    if (sumStrip) {
      mountReportsSummaryStrip(sumStrip, {
        isKo,
        totalCount: normList.length,
        activeOrgCount,
        recent7dCount: recent7dCnt,
        nucMissileCount: nucMissileCnt,
        cyberSeaCount: cyberSeaCnt,
        isAllActive,
        isRecent7dActive: Boolean(state.reportsFilterRecent7d),
        activeTopicFilter: topicFilter,
        onResetAll: () => resetReportsFilters(false),
        onToggleRecent7d: () => {
          state.reportsFilterRecent7d = !state.reportsFilterRecent7d;
          renderReports();
        },
        onToggleTopicGroup: (group) => {
          state.reportsFilterTopic = state.reportsFilterTopic === group ? "all" : group;
          renderReports();
        },
      });
    }

    if (savedOnlyBtn) {
      savedOnlyBtn.textContent = isKo ? `★ 저장 (${activeBmCount})` : `★ Saved (${activeBmCount})`;
      savedOnlyBtn.classList.toggle("is-active", Boolean(state.reportsSavedOnly));
      savedOnlyBtn.setAttribute("aria-pressed", String(Boolean(state.reportsSavedOnly)));
    }
    const sortLabels: Record<string, string> = {
      latest: isKo ? "최신순" : "Latest",
      unread: isKo ? "미열람" : "Unread",
      org: isKo ? "기관별" : "By Org",
    };
    sortBar?.querySelectorAll<HTMLElement>("[data-report-sort]").forEach((btn) => {
      const k = btn.dataset.reportSort || "";
      if (sortLabels[k]) btn.textContent = sortLabels[k];
      btn.classList.toggle("is-active", k === (state.reportsSort || "latest"));
    });

    const orgs = [
      { code: "all", label: isKo ? "전체 기관" : "All Orgs" },
      { code: "CSIS", label: "CSIS" },
      { code: "ISW", label: "ISW" },
      { code: "RUSI", label: "RUSI" },
      { code: "RAND", label: "RAND" },
      { code: "38NORTH", label: "38 North" },
      { code: "ASPI", label: "ASPI" },
      { code: "FAS", label: "FAS" },
    ];
    const theaters = [
      { code: "all", label: isKo ? "전체 전선" : "All Fronts" },
      { code: "EU-EAST", label: isKo ? "동유럽·나토" : "EU / NATO" },
      { code: "ME-HORMUZ", label: isKo ? "중동·호르무즈" : "ME / Hormuz" },
      { code: "EA-TAIWAN", label: isKo ? "대만·인태" : "Taiwan / Indo-Pac" },
      { code: "KR-DMZ", label: isKo ? "한반도" : "Korea / DMZ" },
      { code: "CYBER-SEA", label: isKo ? "사이버·해저" : "Cyber / Subsea" },
      { code: "GLOBAL", label: isKo ? "글로벌·핵" : "Global / Nuclear" },
    ];
    const topics = [
      { code: "all", label: isKo ? "전체 주제" : "All Topics" },
      { code: "nuclear", label: isKo ? "핵·억지" : "Nuclear" },
      { code: "missile", label: isKo ? "미사일·드론" : "Missile / Drone" },
      { code: "maritime", label: isKo ? "⚓ 해상·해협" : "⚓ Maritime" },
      { code: "cyber", label: isKo ? "사이버·우주" : "Cyber / Space" },
      { code: "strategy", label: isKo ? "전략·정세" : "Strategy" },
    ];

    if (orgBar) {
      mountReportsFilterBar(orgBar, {
        options: orgs.map((o) => {
          const cnt = o.code === "all" ? normList.length : orgCounts.get(o.code) || 0;
          const isPortalOnly = o.code !== "all" && cnt === 0;
          return {
            code: o.code,
            label: o.label,
            badgeText: isPortalOnly ? (isKo ? "포털" : "Portal") : String(cnt),
            isPortalOnly,
            title: isPortalOnly
              ? isKo
                ? "라이브 피드 없음 · 클릭 시 공식 아카이브 포털 연결"
                : "No live feed · Click for official archive portal"
              : undefined,
          };
        }),
        activeCode: orgFilter,
        dataAttrName: "data-report-org",
        onSelect: (code) => {
          state.reportsFilterOrg = code;
          renderReports();
        },
      });
    }

    if (thBar) {
      mountReportsFilterBar(thBar, {
        options: theaters,
        activeCode: theaterFilter,
        dataAttrName: "data-report-theater",
        onSelect: (code) => {
          state.reportsFilterTheater = code;
          renderReports();
        },
      });
    }

    if (topicBar) {
      mountReportsFilterBar(topicBar, {
        options: topics,
        activeCode: topicFilter,
        dataAttrName: "data-report-topic",
        onSelect: (code) => {
          state.reportsFilterTopic = code;
          renderReports();
        },
      });
    }

    const q = (state.reportsSearch || "").trim().toLowerCase();
    const topicFilterSet =
      topicFilter === "all"
        ? null
        : new Set(
            String(topicFilter)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          );
    const targetTheaterNorm = theaterFilter === "all" ? null : normalizeReportTheater(theaterFilter);
    const filterSource = state.reportsSavedOnly ? savedPool : normList;
    const filtered = filterSource.filter((r) => {
      if (state.reportsSavedOnly && !reportBookmarks.has(r._rid)) return false;
      if (orgFilter !== "all" && r.org !== orgFilter) return false;
      if (targetTheaterNorm && r._normTh !== targetTheaterNorm) return false;
      if (topicFilterSet && !topicFilterSet.has(r.topic || "strategy")) return false;
      if (state.reportsFilterRecent7d && (!Number.isFinite(r._pubMs) || nowMs - r._pubMs > SEVEN_DAYS_MS)) {
        return false;
      }
      if (q && !r._hay.includes(q)) return false;
      return true;
    });

    if (state.reportsSort === "org") {
      filtered.sort(
        (a, b) => String(a.org || "").localeCompare(String(b.org || "")) || b._pubMs - a._pubMs
      );
    } else if (state.reportsSort === "unread") {
      filtered.sort(
        (a, b) => Number(reportReadIds.has(a._rid)) - Number(reportReadIds.has(b._rid)) || b._pubMs - a._pubMs
      );
    } else {
      filtered.sort((a, b) => b._pubMs - a._pubMs);
    }

    const hasActiveFilter =
      orgFilter !== "all" ||
      theaterFilter !== "all" ||
      topicFilter !== "all" ||
      Boolean(state.reportsFilterRecent7d) ||
      Boolean(state.reportsSavedOnly) ||
      Boolean(q);
    if (resetBtn) {
      resetBtn.classList.toggle("is-hidden", !hasActiveFilter);
      resetBtn.textContent = isKo ? "필터 초기화" : "Reset Filters";
    }

    const portalFallback =
      filtered.length === 0 && orgFilter !== "all" && !state.reportsSavedOnly
        ? FALLBACK_THINK_TANK_REPORTS.find((f) => f.org === orgFilter) || null
        : null;

    const showingEl = el("reports-showing-count");
    if (showingEl) {
      if (portalFallback) {
        showingEl.textContent = isKo ? "1건 표시 (공식 포털)" : "1 official portal";
      } else {
        showingEl.textContent = isKo ? `${filtered.length}건 표시` : `${filtered.length} reports`;
      }
    }

    if (!filtered.length && !portalFallback) {
      _activeReportById = new Map();
      _visibleReportIds = [];
      mountReportsGrid(grid, {
        isKo,
        isLoadingSkeleton: false,
        reports: [],
        selectedReportId: "",
        readIds: reportReadIds,
        bookmarkedIds: reportBookmarks,
        savedOnly: Boolean(state.reportsSavedOnly),
        hasActiveFilter,
        thLabels,
        theaterToZone: REPORT_THEATER_TO_ZONE,
        formatRelativeTime,
        formatTimestamp,
        inferSignalMarket,
        onSelectReport: (id) => selectReportById(id, false),
        onToggleBookmark: (id) => {
          toggleReportBookmark(id);
          renderReports();
        },
        onOpenLink: (id) => {
          setReportRead(id, true);
          renderReports();
        },
        onResetFilters: () => resetReportsFilters(true),
      });
      renderActiveReader(null);
      return;
    }

    const renderList = portalFallback ? [normalizeSingleReport(portalFallback, true)] : filtered;
    const reportById = new Map<string, NormalizedReport>(
      renderList.map((r) => [r._rid || String(r.id || ""), r])
    );
    _activeReportById = reportById;
    _visibleReportIds = renderList.map((r) => r._rid || String(r.id || "")).filter(Boolean);
    if (!state.selectedReportId || !reportById.has(String(state.selectedReportId))) {
      state.selectedReportId = renderList[0]._rid || String(renderList[0].id || "");
    }

    const selectedId = String(state.selectedReportId || "");
    mountReportsGrid(grid, {
      isKo,
      isLoadingSkeleton: false,
      reports: renderList,
      selectedReportId: selectedId,
      readIds: reportReadIds,
      bookmarkedIds: reportBookmarks,
      savedOnly: Boolean(state.reportsSavedOnly),
      hasActiveFilter,
      thLabels,
      theaterToZone: REPORT_THEATER_TO_ZONE,
      formatRelativeTime,
      formatTimestamp,
      inferSignalMarket,
      onSelectReport: (id) => selectReportById(id, false),
      onToggleBookmark: (id) => {
        toggleReportBookmark(id);
        renderReports();
      },
      onOpenLink: (id) => {
        setReportRead(id, true);
        renderReports();
      },
      onResetFilters: () => resetReportsFilters(true),
    });
    bindCiteButtons(grid);
    renderActiveReader(reportById.get(selectedId) || renderList[0] || null);
  }

  function init(deps: ReportsDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.formatRelativeTime) formatRelativeTime = deps.formatRelativeTime;
    if (deps.formatTimestamp) formatTimestamp = deps.formatTimestamp;
    if (deps.showAppToast) showAppToast = deps.showAppToast;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
    if (deps.bindCiteButtons) bindCiteButtons = deps.bindCiteButtons;
    if (deps.inferSignalMarket) inferSignalMarket = deps.inferSignalMarket;
  }

  (window as unknown as Record<string, unknown>).WW3Reports = {
    init,
    fetchLiveReports,
    renderReports,
    selectReportById,
    resetReportsFilters,
    getNormalizedReports,
    getVisibleReportIds: () => _visibleReportIds,
    toggleReportBookmark,
    setReportRead,
  };
})();
