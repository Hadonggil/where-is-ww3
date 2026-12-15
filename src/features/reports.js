/**
 * WHERE IS WW3? — Defense & Strategic Think-Tank Reports Library
 * Extracted from app.js (Phase 1 Step 3).
 */
(() => {
  let state = null;
  let el = (id) => document.getElementById(id);
  let tacIcon = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;
  let escapeHtml = (v) => String(v ?? "");
  let formatRelativeTime = (iso) => String(iso ?? "");
  let formatTimestamp = (iso) => String(iso ?? "");
  let showAppToast = () => {};
  let syncUrlState = () => {};
  let copyWithFeedback = () => {};
  let bindCiteButtons = () => {};
  let inferSignalMarket = () => null;
  let THEATER_LABELS = window.WW3I18nBase?.THEATER_LABELS || { en: {}, ko: {} };

  const FALLBACK_THINK_TANK_REPORTS = window.WW3DomainPresets.FALLBACK_THINK_TANK_REPORTS;

  const REPORT_BOOKMARKS_KEY = "ww3-report-bookmarks";
  const REPORT_READ_KEY = "ww3-report-read";

  function loadReportIdSet(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch {
      return new Set();
    }
  }

  function saveReportIdSet(key, set, maxLen = 200) {
    try {
      const arr = Array.from(set).slice(-maxLen);
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (_) {}
  }

  const reportBookmarks = loadReportIdSet(REPORT_BOOKMARKS_KEY);
  const reportReadIds = loadReportIdSet(REPORT_READ_KEY);

  function toggleReportBookmark(id) {
    if (!id) return false;
    const key = String(id);
    const next = !reportBookmarks.has(key);
    if (next) reportBookmarks.add(key);
    else reportBookmarks.delete(key);
    saveReportIdSet(REPORT_BOOKMARKS_KEY, reportBookmarks, 200);
    showAppToast(
      state.lang === "ko" ? (next ? "리포트 저장됨" : "리포트 저장 해제됨") : (next ? "Report saved" : "Removed from saved"),
      next ? "ok" : "info"
    );
    return next;
  }

  function setReportRead(id, isRead = true) {
    if (!id) return;
    const key = String(id);
    if (isRead) reportReadIds.add(key);
    else reportReadIds.delete(key);
    saveReportIdSet(REPORT_READ_KEY, reportReadIds, 200);
  }

  function normalizeReportTheater(code) {
    if (code === "EA-TAIWAN") return "EA-STRAIT";
    if (code === "CYBER-SEA") return "CYBER-GRID";
    return code || "GLOBAL";
  }

  function reportDateMs(r) {
    const t = Date.parse(r?.published_at || "");
    return Number.isNaN(t) ? -Infinity : t;
  }

  function extractReportHost(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  async function fetchLiveReports(force = false) {
    if (state.reportsLiveLoading) return;
    if (!force && (state.reportsLiveLoaded || state.reportsLiveAttempted)) return;
    state.reportsLiveAttempted = true;
    state.reportsLiveLoading = true;
    state.reportsSyncState = "loading";
    const btn = el("btn-refresh-reports");
    if (btn) btn.disabled = true;
    renderReports();
    try {
      const res = await fetch(force ? "./api/live-reports?fresh=1" : "./api/live-reports", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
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

  const REPORT_THEATER_LABELS = window.WW3DomainPresets.REPORT_THEATER_LABELS;

  const REPORT_THEATER_TO_ZONE = window.WW3DomainPresets.REPORT_THEATER_TO_ZONE;

  const _reportsNormCache = { src: null, len: -1, items: [] };
  let _activeReportById = new Map();
  let _visibleReportIds = [];
  let _renderActiveReportReader = null;

  function cleanReportSummary(raw) {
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

  function normalizeSingleReport(r, isPortal = false) {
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

  function getNormalizedReports(rawList) {
    if (_reportsNormCache.src === rawList && _reportsNormCache.len === rawList.length) {
      return _reportsNormCache.items;
    }
    const items = rawList.map((r) => normalizeSingleReport(r, false));
    _reportsNormCache.src = rawList;
    _reportsNormCache.len = rawList.length;
    _reportsNormCache.items = items;
    return items;
  }

  function selectReportById(id, scrollIntoView = false) {
    if (!id || !_activeReportById.has(id)) return;
    state.selectedReportId = id;
    setReportRead(id, true);
    const grid = el("reports-grid");
    if (grid) {
      grid.querySelectorAll(".report-card.is-selected").forEach((c) => c.classList.remove("is-selected"));
      const card = grid.querySelector(`.report-card[data-report-id="${CSS.escape(id)}"]`);
      if (card) {
        card.classList.add("is-selected", "is-read");
        card.querySelector(".report-unread-dot")?.remove();
        if (scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
    if (_renderActiveReportReader) _renderActiveReportReader(_activeReportById.get(id));
  }

  function resetReportsFilters(withToast = true) {
    state.reportsFilterOrg = "all";
    state.reportsFilterTheater = "all";
    state.reportsFilterTopic = "all";
    state.reportsFilterRecent7d = false;
    state.reportsSavedOnly = false;
    state.reportsSearch = "";
    const searchInput = el("reports-search");
    if (searchInput) searchInput.value = "";
    if (withToast) {
      showAppToast(state.lang === "ko" ? "리포트 필터 초기화됨" : "Report filters reset", "info");
    }
    renderReports();
  }

  function renderReports() {
    const grid = el("reports-grid");
    const orgBar = el("reports-org-filters");
    const thBar = el("reports-theater-filters");
    const topicBar = el("reports-topic-filters");
    const sumStrip = el("reports-summary-strip");
    const sortBar = el("reports-sort-btns");
    const syncBar = el("reports-sync-status");
    const badge = el("reports-count-badge");
    const refreshBtn = el("btn-refresh-reports");
    const searchInput = el("reports-search");
    const resetBtn = el("btn-reports-reset");
    const savedOnlyBtn = el("btn-reports-saved-only");

    if (refreshBtn && !refreshBtn.dataset.bound) {
      refreshBtn.dataset.bound = "1";
      refreshBtn.addEventListener("click", () => fetchLiveReports(true));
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
      let repSearchTimer = null;
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value || "";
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
        const btn = e.target.closest("[data-report-sort]");
        if (!btn) return;
        state.reportsSort = btn.dataset.reportSort || "latest";
        renderReports();
      });
    }
    if (resetBtn && !resetBtn.dataset.bound) {
      resetBtn.dataset.bound = "1";
      resetBtn.addEventListener("click", () => resetReportsFilters(true));
    }
    if (syncBar && !syncBar.dataset.repDelegated) {
      syncBar.dataset.repDelegated = "1";
      syncBar.addEventListener("click", (e) => {
        if (e.target.closest("[data-reports-retry]")) fetchLiveReports(true);
      });
    }
    if (sumStrip && !sumStrip.dataset.repDelegated) {
      sumStrip.dataset.repDelegated = "1";
      sumStrip.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-rep-sum]");
        if (!btn) return;
        const target = btn.dataset.repSum;
        if (target === "all") {
          resetReportsFilters(false);
          return;
        } else if (target === "recent7d") {
          state.reportsFilterRecent7d = !state.reportsFilterRecent7d;
        } else {
          state.reportsFilterTopic = state.reportsFilterTopic === target ? "all" : target;
        }
        renderReports();
      });
    }
    if (orgBar && !orgBar.dataset.repDelegated) {
      orgBar.dataset.repDelegated = "1";
      orgBar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-report-org]");
        if (!b) return;
        state.reportsFilterOrg = b.dataset.reportOrg;
        renderReports();
      });
    }
    if (thBar && !thBar.dataset.repDelegated) {
      thBar.dataset.repDelegated = "1";
      thBar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-report-theater]");
        if (!b) return;
        state.reportsFilterTheater = b.dataset.reportTheater;
        renderReports();
      });
    }
    if (topicBar && !topicBar.dataset.repDelegated) {
      topicBar.dataset.repDelegated = "1";
      topicBar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-report-topic]");
        if (!b) return;
        state.reportsFilterTopic = b.dataset.reportTopic;
        renderReports();
      });
    }
    if (grid && !grid.dataset.repDelegated) {
      grid.dataset.repDelegated = "1";
      grid.addEventListener("click", (e) => {
        if (e.target.closest("[data-reports-empty-reset]")) {
          resetReportsFilters(true);
          return;
        }
        const bmBtn = e.target.closest("[data-rep-bm]");
        if (bmBtn) {
          e.stopPropagation();
          toggleReportBookmark(bmBtn.dataset.repBm);
          renderReports();
          return;
        }
        const openLink = e.target.closest("[data-rep-open-link]");
        if (openLink) {
          const oid = openLink.dataset.repOpenLink || "";
          if (oid) {
            setReportRead(oid, true);
            const oCard = openLink.closest(".report-card");
            if (oCard) {
              oCard.classList.add("is-read");
              oCard.querySelector(".report-unread-dot")?.remove();
            }
            if (oid === String(state.selectedReportId) && _renderActiveReportReader && _activeReportById.has(oid)) {
              _renderActiveReportReader(_activeReportById.get(oid));
            }
          }
          return;
        }
        if (e.target.closest("a, button")) return;
        const card = e.target.closest(".report-card[data-report-id]");
        if (!card) return;
        selectReportById(card.dataset.reportId || "", false);
      });
    }
    if (state.activeTab === "reports") syncUrlState(false);

    const hasSnapshotReports = Array.isArray(state.data?.think_tank_reports) && state.data.think_tank_reports.length > 0;
    const rawList = hasSnapshotReports ? state.data.think_tank_reports : FALLBACK_THINK_TANK_REPORTS;
    const normList = getNormalizedReports(rawList);

    if (badge) badge.textContent = String(normList.length);
    if (!grid) return;

    const isKo = state.lang === "ko";
    if (syncBar) {
      const st = state.reportsSyncState || "idle";
      if (st === "loading") {
        syncBar.className = "reports-sync-status is-loading";
        syncBar.innerHTML = `<span class="reports-sync-dot" aria-hidden="true"></span><span>${isKo ? "7개 국방·안보 싱크탱크 최신 피드 동기화 중..." : "Syncing live feeds from 7 defense think tanks..."}</span>`;
      } else if (st === "live") {
        const tStr = state.reportsLastSyncAt ? formatRelativeTime(new Date(state.reportsLastSyncAt).toISOString()) : "";
        syncBar.className = "reports-sync-status is-live";
        syncBar.innerHTML = `<span class="reports-sync-dot" aria-hidden="true"></span><span>${isKo ? `라이브 피드 동기화 완료 (${normList.length}건${tStr ? ` · ${tStr}` : ""})` : `Live feeds synced (${normList.length} reports${tStr ? ` · ${tStr}` : ""})`}</span>`;
      } else if (st === "fallback" || st === "error") {
        syncBar.className = `reports-sync-status is-${st}`;
        const msg = st === "fallback"
          ? (isKo ? "실시간 리포트 API 일시 미응답 · 로컬 스냅샷 데이터를 표시 중입니다." : "Live reports API unreachable · Showing cached snapshot.")
          : (isKo ? "실시간 피드 연결 실패 · 공식 싱크탱크 포털 링크를 표시합니다." : "Live feed connection failed · Showing official think-tank portals.");
        syncBar.innerHTML = `<span class="reports-sync-dot" aria-hidden="true"></span><span>${msg}</span><button type="button" class="btn-chip" data-reports-retry="1">${isKo ? "다시 시도" : "Retry"}</button>`;
      } else {
        syncBar.className = "reports-sync-status is-hidden";
        syncBar.innerHTML = "";
      }
    }
    if (searchInput) {
      searchInput.placeholder = isKo
        ? "리포트 키워드 검색 (예: nuclear, Taiwan, missile, NATO)..."
        : "Search reports (e.g. nuclear, Taiwan, missile, NATO)...";
    }
    if (state.reportsLiveLoading && !hasSnapshotReports) {
      grid.innerHTML = Array.from({ length: 4 }, () => `
        <div class="report-skeleton-card" aria-hidden="true">
          <div class="skel-line is-sm"></div>
          <div class="skel-line is-lg"></div>
          <div class="skel-line is-md"></div>
        </div>
      `).join("");
      return;
    }

    const orgCounts = new Map();
    const nowMs = Date.now();
    const SEVEN_DAYS_MS = 7 * 86400 * 1000;
    let recent7dCnt = 0;
    let nucMissileCnt = 0;
    let cyberSeaCnt = 0;
    for (const r of normList) {
      orgCounts.set(r.org, (orgCounts.get(r.org) || 0) + 1);
      if (Number.isFinite(r._pubMs) && nowMs - r._pubMs <= SEVEN_DAYS_MS) recent7dCnt += 1;
      if (r.topic === "nuclear" || r.topic === "missile") nucMissileCnt += 1;
      else if (r.topic === "cyber" || r.topic === "maritime") cyberSeaCnt += 1;
    }
    const activeOrgCount = orgCounts.size;
    const normIds = new Set(normList.map((r) => r._rid));
    const savedPool = [
      ...normList,
      ...FALLBACK_THINK_TANK_REPORTS.filter((f) => !normIds.has(String(f.id || ""))).map((f) => normalizeSingleReport(f, true)),
    ];
    const activeBmCount = savedPool.filter((r) => reportBookmarks.has(r._rid)).length;
    const isAllActive =
      state.reportsFilterOrg === "all" &&
      state.reportsFilterTheater === "all" &&
      state.reportsFilterTopic === "all" &&
      !state.reportsFilterRecent7d &&
      !state.reportsSavedOnly &&
      !(state.reportsSearch || "").trim();

    if (sumStrip) {
      sumStrip.innerHTML = `
        <button type="button" class="sig-sum-btn ${isAllActive ? "is-active" : ""}" data-rep-sum="all"><span>${isKo ? "수집 리포트" : "REPORTS"}</span><strong>${normList.length}</strong></button>
        <span class="sig-sum-btn is-confirmed" style="cursor:default" title="${isKo ? "라이브 피드 수신 기관 / 전체 7개 싱크탱크" : "Active live feeds / 7 tracked think tanks"}"><span>${isKo ? "라이브 기관" : "LIVE ORGS"}</span><strong>${activeOrgCount} / 7</strong></span>
        <button type="button" class="sig-sum-btn ${state.reportsFilterRecent7d ? "is-active" : ""}" data-rep-sum="recent7d"><span>${isKo ? "최근 7일" : "LAST 7D"}</span><strong>${recent7dCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-high ${state.reportsFilterTopic === "nuclear,missile" ? "is-active" : ""}" data-rep-sum="nuclear,missile"><span>${isKo ? "핵·미사일" : "NUCLEAR / MISSILE"}</span><strong>${nucMissileCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-corroborated ${state.reportsFilterTopic === "cyber,maritime" ? "is-active" : ""}" data-rep-sum="cyber,maritime"><span>${isKo ? "해상·사이버" : "MARITIME / CYBER"}</span><strong>${cyberSeaCnt}</strong></button>
      `;
    }

    if (savedOnlyBtn) {
      savedOnlyBtn.textContent = isKo ? `★ 저장 (${activeBmCount})` : `★ Saved (${activeBmCount})`;
      savedOnlyBtn.classList.toggle("is-active", Boolean(state.reportsSavedOnly));
      savedOnlyBtn.setAttribute("aria-pressed", String(Boolean(state.reportsSavedOnly)));
    }
    const sortLabels = {
      latest: isKo ? "최신순" : "Latest",
      unread: isKo ? "미열람" : "Unread",
      org: isKo ? "기관별" : "By Org",
    };
    el("reports-sort-btns")?.querySelectorAll("[data-report-sort]").forEach((btn) => {
      const k = btn.dataset.reportSort;
      if (sortLabels[k]) btn.textContent = sortLabels[k];
      btn.classList.toggle("is-active", k === state.reportsSort);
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
      orgBar.innerHTML = orgs
        .map((o) => {
          const cnt = o.code === "all" ? normList.length : orgCounts.get(o.code) || 0;
          const isPortalOnly = o.code !== "all" && cnt === 0;
          const badgeText = isPortalOnly ? (isKo ? "포털" : "Portal") : String(cnt);
          const tip = isPortalOnly
            ? isKo ? "라이브 피드 없음 · 클릭 시 공식 아카이브 포털 연결" : "No live feed · Click for official archive portal"
            : "";
          return `<button type="button" class="filter-btn ${state.reportsFilterOrg === o.code ? "is-active" : ""} ${isPortalOnly ? "is-portal-org" : ""}" data-report-org="${o.code}"${tip ? ` title="${escapeHtml(tip)}"` : ""}>${escapeHtml(o.label)}<span class="report-org-count">${badgeText}</span></button>`;
        })
        .join("");
    }

    if (thBar) {
      thBar.innerHTML = theaters
        .map(
          (t) =>
            `<button type="button" class="filter-btn ${state.reportsFilterTheater === t.code ? "is-active" : ""}" data-report-theater="${t.code}">${escapeHtml(t.label)}</button>`
        )
        .join("");
    }

    if (topicBar) {
      topicBar.innerHTML = topics
        .map(
          (t) =>
            `<button type="button" class="filter-btn ${state.reportsFilterTopic === t.code ? "is-active" : ""}" data-report-topic="${t.code}">${escapeHtml(t.label)}</button>`
        )
        .join("");
    }

    const q = (state.reportsSearch || "").trim().toLowerCase();
    const topicFilterSet =
      state.reportsFilterTopic === "all"
        ? null
        : new Set(String(state.reportsFilterTopic).split(",").map((s) => s.trim()).filter(Boolean));
    const targetTheaterNorm = state.reportsFilterTheater === "all" ? null : normalizeReportTheater(state.reportsFilterTheater);
    const filterSource = state.reportsSavedOnly ? savedPool : normList;
    const filtered = filterSource.filter((r) => {
      if (state.reportsSavedOnly && !reportBookmarks.has(r._rid)) return false;
      if (state.reportsFilterOrg !== "all" && r.org !== state.reportsFilterOrg) return false;
      if (targetTheaterNorm && r._normTh !== targetTheaterNorm) return false;
      if (topicFilterSet && !topicFilterSet.has(r.topic || "strategy")) return false;
      if (state.reportsFilterRecent7d && (!Number.isFinite(r._pubMs) || nowMs - r._pubMs > SEVEN_DAYS_MS)) return false;
      if (q && !r._hay.includes(q)) return false;
      return true;
    });

    if (state.reportsSort === "org") {
      filtered.sort((a, b) => String(a.org || "").localeCompare(String(b.org || "")) || b._pubMs - a._pubMs);
    } else if (state.reportsSort === "unread") {
      filtered.sort((a, b) => Number(reportReadIds.has(a._rid)) - Number(reportReadIds.has(b._rid)) || b._pubMs - a._pubMs);
    } else {
      filtered.sort((a, b) => b._pubMs - a._pubMs);
    }

    const hasActiveFilter =
      state.reportsFilterOrg !== "all" ||
      state.reportsFilterTheater !== "all" ||
      state.reportsFilterTopic !== "all" ||
      Boolean(state.reportsFilterRecent7d) ||
      Boolean(state.reportsSavedOnly) ||
      Boolean(q);
    if (resetBtn) {
      resetBtn.classList.toggle("is-hidden", !hasActiveFilter);
      resetBtn.textContent = isKo ? "필터 초기화" : "Reset Filters";
    }
    const portalFallback =
      filtered.length === 0 && state.reportsFilterOrg !== "all" && !state.reportsSavedOnly
        ? FALLBACK_THINK_TANK_REPORTS.find((f) => f.org === state.reportsFilterOrg)
        : null;
    const showingEl = el("reports-showing-count");
    if (showingEl) {
      if (portalFallback) {
        showingEl.textContent = isKo ? "1건 표시 (공식 포털)" : "1 official portal";
      } else {
        showingEl.textContent = isKo ? `${filtered.length}건 표시` : `${filtered.length} reports`;
      }
    }

    const readerEl = el("report-reader");
    const thLabels = REPORT_THEATER_LABELS[state.lang] || REPORT_THEATER_LABELS.en;
    const renderReader = (r) => {
      if (!readerEl) return;
      if (!r) {
        readerEl.innerHTML = `<div class="inspector-empty">${isKo ? "좌측 목록에서 국방 리포트를 선택하면 상세 브리핑과 교차 분석 도구가 표시됩니다." : "Select a defense report from the list to inspect the full brief and cross-system tools."}</div>`;
        return;
      }
      const rid = String(r.id || "");
      const orgLabel = isKo && r.org_name_ko ? r.org_name_ko : r.org_name || r.org;
      const thCode = r.theater || "GLOBAL";
      const normTh = normalizeReportTheater(thCode);
      const thLabel = thLabels[thCode] || thCode;
      const mapZone = REPORT_THEATER_TO_ZONE[thCode] || "global";
      const topic = r.topic || "strategy";
      const host = extractReportHost(r.url);
      const isBm = reportBookmarks.has(rid);
      const isRead = reportReadIds.has(rid);
      const repMkt = inferSignalMarket({ title: r.title, summary: r.summary, theater: normTh });
      const dateFull = r.published_at ? formatTimestamp(r.published_at) : (isKo ? "상설 아카이브 포털" : "Official Archive Portal");
      const dateRel = r.published_at ? formatRelativeTime(r.published_at) : "";
      const cta = r._isPortal
        ? (isKo ? "공식 아카이브 열기 ↗" : "Open Official Portal ↗")
        : (isKo ? "원문 리포트 열기 ↗" : "Open Primary Report ↗");
      readerEl.innerHTML = `
        <div class="insp-head">
          <div class="insp-kicker-row">
            <span class="insp-kicker">${isKo ? "국방 브리핑 도시에" : "DEFENSE DOSSIER"}</span>
            <span class="report-org-badge">${escapeHtml(orgLabel)}</span>
            <span class="report-theater-pill">${escapeHtml(thLabel)}</span>
          </div>
          <h3 class="insp-title">${escapeHtml(r.title)}</h3>
          <div class="insp-meta-line">#${escapeHtml(topic)}${host ? ` · ${escapeHtml(host)}` : ""} · ${escapeHtml(dateFull)}${dateRel ? ` (${escapeHtml(dateRel)})` : ""}</div>
        </div>
        <p class="insp-summary${r.summary ? "" : " is-no-excerpt"}">${escapeHtml(r.summary || (isKo ? "원문 피드에서 본문 요약을 제공하지 않는 리포트입니다. 아래 'AI 3줄 브리핑'으로 핵심 요지를 즉시 확인하거나 원문을 열어보세요." : "This feed does not include an excerpt. Use 'AI 3-Line Brief' below for an instant summary or open the primary report."))}</p>
        <div class="report-reader-status-row">
          <button type="button" class="btn-chip ${isBm ? "is-accent" : ""}" data-rep-bm="${escapeHtml(rid)}">${isBm ? (isKo ? "★ 저장됨" : "★ Saved") : (isKo ? "☆ 북마크" : "☆ Save")}</button>
          <button type="button" class="btn-chip" data-rep-toggle-read="${escapeHtml(rid)}">${isRead ? (isKo ? "✓ 읽음" : "✓ Read") : (isKo ? "○ 미열람" : "○ Mark Read")}</button>
          <button type="button" class="btn-chip" data-rep-copy="1">${isKo ? "인용 복사" : "Copy Brief"}</button>
        </div>
        <div class="insp-actions">
          <a class="btn-chip is-accent" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer" data-rep-open-link="${escapeHtml(rid)}">${cta}</a>
          <button class="discuss-sig-btn" type="button" data-rep-signals-th="${escapeHtml(normTh)}">${tacIcon("radio")} ${isKo ? "전선 징후" : "Front Intel"}</button>
          <button class="discuss-sig-btn is-market-link" type="button" data-sig-market="${escapeHtml(repMkt.sym)}">${isKo ? `시장 · ${repMkt.ko}` : `Mkt · ${repMkt.en}`}</button>
          <button class="discuss-sig-btn is-ai-link" type="button" data-sig-ai-kind="report" data-sig-ai-title="${escapeHtml(r.title)}" data-sig-ai-theater="${escapeHtml(thLabel)}" data-sig-ai-source="${escapeHtml(orgLabel)}">${isKo ? "AI 3줄 브리핑" : "AI 3-Line Brief"}</button>
          <button class="discuss-sig-btn" type="button" data-sig-map-zone="${escapeHtml(mapZone)}" data-rep-id="${escapeHtml(rid)}">${tacIcon("globe")} ${isKo ? "지도" : "Map"}</button>
          <button
            class="discuss-sig-btn"
            type="button"
            data-cite-title="${escapeHtml(r.title)}"
            data-cite-url="${escapeHtml(r.url || "")}"
            data-cite-source="${escapeHtml(r.org_name || r.org)}"
            data-cite-theater="${escapeHtml(normTh)}"
          >${isKo ? "워룸 토론" : "Discuss"}</button>
        </div>
      `;
      bindCiteButtons(readerEl);
      readerEl.querySelector("[data-rep-bm]")?.addEventListener("click", () => {
        toggleReportBookmark(rid);
        renderReports();
      });
      readerEl.querySelector("[data-rep-toggle-read]")?.addEventListener("click", () => {
        setReportRead(rid, !reportReadIds.has(rid));
        renderReports();
      });
      readerEl.querySelector("[data-rep-open-link]")?.addEventListener("click", () => {
        setReportRead(rid, true);
        renderReports();
      });
      readerEl.querySelector("[data-rep-copy]")?.addEventListener("click", (e) => {
        const txt = `[${orgLabel} · ${thLabel}] ${r.title}\n${r.url || ""}`;
        copyWithFeedback(e.currentTarget, txt, isKo ? "복사됨!" : "Copied!");
      });
    };

    if (!filtered.length && !portalFallback) {
      _activeReportById = new Map();
      _visibleReportIds = [];
      _renderActiveReportReader = renderReader;
      grid.innerHTML = `
        <div class="reports-empty-state">
          <p class="row-desc">${state.reportsSavedOnly ? (isKo ? "저장된 북마크 리포트가 없습니다. 카드의 ☆ 버튼을 눌러 저장해 보세요." : "No bookmarked reports yet. Click ☆ on any report to save it.") : (isKo ? "선택한 조건에 해당하는 리포트가 없습니다." : "No reports match the active filters.")}</p>
          ${hasActiveFilter ? `<button type="button" class="btn-chip is-accent" data-reports-empty-reset="1">${isKo ? "필터 초기화" : "Reset Filters"}</button>` : ""}
        </div>
      `;
      renderReader(null);
      return;
    }

    const renderList = portalFallback
      ? [normalizeSingleReport(portalFallback, true)]
      : filtered;
    const reportById = new Map(renderList.map((r) => [r._rid || String(r.id || ""), r]));
    _activeReportById = reportById;
    _visibleReportIds = renderList.map((r) => r._rid || String(r.id || "")).filter(Boolean);
    _renderActiveReportReader = renderReader;
    if (!state.selectedReportId || !reportById.has(String(state.selectedReportId))) {
      state.selectedReportId = renderList[0]._rid || String(renderList[0].id || "");
    }

    grid.innerHTML = renderList
      .map((r) => {
        const rid = r._rid || String(r.id || "");
        const orgLabel = isKo && r.org_name_ko ? r.org_name_ko : r.org_name || r.org;
        const thCode = r.theater || "GLOBAL";
        const normTh = r._normTh || normalizeReportTheater(thCode);
        const thLabel = thLabels[thCode] || thCode;
        const mapZone = REPORT_THEATER_TO_ZONE[thCode] || "global";
        const topic = r.topic || "strategy";
        const host = r._host ?? extractReportHost(r.url);
        const repMkt = r._mkt || inferSignalMarket({ title: r.title, summary: r.summary, theater: normTh });
        const dateRel = r.published_at ? formatRelativeTime(r.published_at) : isKo ? "공식 포털" : "Official Portal";
        const dateTitle = r.published_at ? formatTimestamp(r.published_at) : "";
        const cta = r._isPortal
          ? isKo ? "공식 아카이브 ↗" : "Official Portal ↗"
          : isKo ? "원문 ↗" : "Report ↗";
        const mapBtnLabel = isKo ? "지도" : "Map";
        const citeBtnLabel = isKo ? "토론" : "Discuss";
        const isSel = rid === String(state.selectedReportId);
        const isRead = reportReadIds.has(rid);
        const isBm = reportBookmarks.has(rid);
        const portalNotice = r._isPortal
          ? `<div class="mono-tag">${isKo ? "실시간 RSS 일시 미수신 · 공식 리포트 포털 직접 연결" : "Live RSS unavailable · Direct link to official archive"}</div>`
          : "";
        return `
          <article class="report-card is-topic-${escapeHtml(topic)} ${r._isPortal ? "is-portal-fallback" : ""} ${isSel ? "is-selected" : ""} ${isRead ? "is-read" : ""}" data-report-id="${escapeHtml(rid)}">
            <div class="report-card-top">
              <div class="report-badges">
                ${!isRead ? `<span class="report-unread-dot" title="${isKo ? "미열람" : "Unread"}" aria-hidden="true"></span>` : ""}
                <span class="report-org-badge">${escapeHtml(orgLabel)}</span>
                <span class="report-theater-pill">${escapeHtml(thLabel)}</span>
              </div>
              <div class="report-top-right">
                <span class="report-date" title="${escapeHtml(dateTitle)}">${escapeHtml(dateRel)}</span>
                <button type="button" class="report-bm-btn ${isBm ? "is-saved" : ""}" data-rep-bm="${escapeHtml(rid)}" aria-label="${isBm ? (isKo ? "북마크 해제" : "Remove bookmark") : (isKo ? "북마크 저장" : "Bookmark report")}" aria-pressed="${isBm}">${isBm ? "★" : "☆"}</button>
              </div>
            </div>
            ${portalNotice}
            <h3 class="report-title">${escapeHtml(r.title)}</h3>
            ${r.summary ? `<p class="report-summary">${escapeHtml(r.summary)}</p>` : ""}
            <div class="report-footer">
              <span class="report-topic-tag">#${escapeHtml(topic)}${host ? ` <span class="report-host-tag">· ${escapeHtml(host)}</span>` : ""}</span>
              <div class="report-footer-actions">
                <button class="discuss-sig-btn" type="button" data-rep-signals-th="${escapeHtml(normTh)}">${isKo ? "징후" : "Intel"}</button>
                <button class="discuss-sig-btn is-market-link" type="button" data-sig-market="${escapeHtml(repMkt.sym)}">${isKo ? `시장 · ${repMkt.ko}` : `Mkt · ${repMkt.en}`}</button>
                <button class="discuss-sig-btn is-ai-link" type="button" data-sig-ai-kind="report" data-sig-ai-title="${escapeHtml(r.title)}" data-sig-ai-theater="${escapeHtml(thLabel)}" data-sig-ai-source="${escapeHtml(orgLabel)}">${isKo ? "AI" : "AI"}</button>
                <button class="discuss-sig-btn" type="button" data-sig-map-zone="${escapeHtml(mapZone)}" data-rep-id="${escapeHtml(rid)}">${tacIcon("globe")} ${mapBtnLabel}</button>
                <button
                  class="discuss-sig-btn"
                  type="button"
                  data-cite-title="${escapeHtml(r.title)}"
                  data-cite-url="${escapeHtml(r.url || "")}"
                  data-cite-source="${escapeHtml(r.org_name || r.org)}"
                  data-cite-theater="${escapeHtml(normTh)}"
                >${citeBtnLabel}</button>
                <a class="btn-lowest-price" href="${escapeHtml(r.url)}" target="_blank" rel="noopener noreferrer" data-rep-open-link="${escapeHtml(rid)}">${cta}</a>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
    bindCiteButtons(grid);
    renderReader(reportById.get(String(state.selectedReportId)) || renderList[0]);
  }


  function init(deps = {}) {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.tacIcon) tacIcon = deps.tacIcon;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.formatRelativeTime) formatRelativeTime = deps.formatRelativeTime;
    if (deps.formatTimestamp) formatTimestamp = deps.formatTimestamp;
    if (deps.showAppToast) showAppToast = deps.showAppToast;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
    if (deps.bindCiteButtons) bindCiteButtons = deps.bindCiteButtons;
    if (deps.inferSignalMarket) inferSignalMarket = deps.inferSignalMarket;
    if (deps.THEATER_LABELS) THEATER_LABELS = deps.THEATER_LABELS;
  }

  window.WW3Reports = {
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
