(() => {
  "use strict";

  const state = {
    loaded: false,
    loading: false,
    weaponsData: null,
    marketsData: null,
    doctrineData: null,
    conflictsData: null,
    subTab: "weapons", // "weapons" | "doctrine" | "battlefield"
    activeDomain: "drone",
    activeConflict: "ALL",
    bfTagFilter: "ALL",
    catFilter: "ALL",
    countryFilter: "ALL",
    roleFilter: "ALL", // "ALL" | "offense" | "defense" | "dual"
    sortBy: "range_desc",
    search: "",
    mounted: false,
  };

  // Curated weapon-keyword / ID → defense prime tickers mapping (supplemented by auto-matching market_dossiers.json)
  const WEAPON_STOCK_HINTS = [
    { re: /patriot|pac-3|pac3|thaad|atacms|himars|prsm|jassm|lrasm|f-35|aegis|sm-3|sm-6|tomahawk|harpoon|nsm|iron\s*dome/i, syms: ["LMT", "RTX"] },
    { re: /patriot|tomahawk|sm-3|sm-6|amraam|nasams|javelin|stinger|harpoon/i, syms: ["RTX"] },
    { re: /thaad|atacms|himars|prsm|jassm|lrasm|pac-3|f-35|aegis/i, syms: ["LMT"] },
    { re: /b-21|sentinel|gbi|northrop|global\s*hawk|triton/i, syms: ["NOC"] },
    { re: /virgini|columbia|abrams|stryker|general\s*dynamics/i, syms: ["GD"] },
    { re: /apache|f-15|slam-er|harpoon|gbu|boeing/i, syms: ["BA"] },
    { re: /hyunmoo|현무|천무|k239|k9|천궁|km-sam|l-sam|lsam|해성|haeseong|현궁/i, syms: ["012450.KS", "079550.KS"] },
    { re: /l-sam|lsam|천궁|km-sam|해성|현궁|비궁|lig/i, syms: ["079550.KS"] },
    { re: /kf-21|fa-50|수리온|lah/i, syms: ["047810.KS"] },
    { re: /k2\s*흑표|k2\s*전차|rotem/i, syms: ["064350.KS"] },
    { re: /skynex|skyshield|iris-t|leopard|panzerhaubitze|rheinmetall/i, syms: ["RHM.DE"] },
    { re: /taurus|타우러스|meteor|eurofighter|a400m/i, syms: ["RHM.DE", "HO.PA", "BA.L"] },
    { re: /storm\s*shadow|스톰\s*섀도|scalp|스칼프|aster|아스터|sea\s*viper|type\s*45|astute/i, syms: ["BA.L", "HO.PA", "LDO.MI"] },
    { re: /iron\s*dome|아이언\s*돔|iron\s*beam|아이언\s*빔|david|다윗|arrow|애로우|hermes|헤르메스|elbit|spyder/i, syms: ["ESLT"] },
    { re: /gripen|그리펜|rbs-15|rbs15|globaleye|carl-gustaf|nlaw|saab/i, syms: ["SAAB-B.ST"] },
    { re: /type\s*12|12식|type\s*03|03식|asm-3|f-2|mogami|미쓰비시/i, syms: ["7011.T"] },
    { re: /exocet|엑조세|mdcn|rafale|라팔|m51|asmp|thales/i, syms: ["HO.PA"] },
    { re: /samp\/t|aster|otomelara|leonardo|vulcano/i, syms: ["LDO.MI"] },
  ];

  const COUNTRY_TO_THEATER = {
    KOR: "KR",
    PRK: "KR",
    JPN: "EA",
    TWN: "EA",
    CHN: "EA",
    RUS: "EU",
    UKR: "EU",
    DEU: "EU",
    FRA: "EU",
    GBR: "EU",
    ISR: "ME",
    IRN: "ME",
    HOUTHI: "ME",
    HEZB: "ME",
    TUR: "ME",
    USA: "GLOBAL",
    IND: "GLOBAL",
  };

  function isKo() {
    try {
      return (window.WW3App?.getLang?.() || "ko") === "ko";
    } catch {
      return true;
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatUsdCompact(usd) {
    const n = Number(usd);
    if (!Number.isFinite(n) || n <= 0) return "";
    if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
    if (n >= 1e3) return `$${Math.round(n / 1e3).toLocaleString()}K`;
    return `$${Math.round(n).toLocaleString()}`;
  }

  function formatRangeKm(km) {
    const n = Number(km);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return `${n.toLocaleString()} km`;
  }

  function formatMach(m) {
    const n = Number(m);
    if (!Number.isFinite(n) || n <= 0) return "—";
    return n >= 1 ? `Mach ${n}` : `Mach ${n.toFixed(2)}`;
  }

  async function ensureData() {
    if (state.loaded && state.weaponsData) return;
    if (state.loading) return;
    state.loading = true;
    try {
      const [wRes, mRes, dRes, cRes] = await Promise.all([
        fetch("./data/weapons_range.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)),
        fetch("./data/market_dossiers.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("./data/warfare_doctrine.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("./data/active_conflicts.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      state.weaponsData = wRes;
      state.marketsData = mRes;
      state.doctrineData = dRes;
      state.conflictsData = cRes;
      state.loaded = Boolean(wRes && Array.isArray(wRes.weapons));
      updateTabCountBadge();
    } catch (err) {
      console.error("[WW3Arsenal] Failed to load weapons data:", err);
    } finally {
      state.loading = false;
    }
  }

  function updateTabCountBadge() {
    const badge = document.getElementById("arsenal-count-badge");
    const count = state.weaponsData?.weapons?.length || 0;
    if (badge && count > 0) badge.textContent = String(count);
  }

  function getNationMap() {
    const map = new Map();
    for (const n of state.weaponsData?.nations || []) {
      map.set(n.code, n);
    }
    return map;
  }

  function getWeaponMap() {
    const map = new Map();
    for (const w of state.weaponsData?.weapons || []) {
      map.set(w.id, w);
    }
    return map;
  }

  function getDefenseAssets() {
    const raw = state.marketsData?.assets || state.marketsData || {};
    const list = [];
    for (const [sym, item] of Object.entries(raw)) {
      if (item && item.tactical_profile && item.tactical_profile.domain !== "semiconductor") {
        list.push({ symbol: sym, ...item });
      }
    }
    return list;
  }

  function findRelatedDefenseStocks(weapon) {
    if (!weapon || !state.marketsData) return [];
    const assetsMap = state.marketsData.assets || state.marketsData || {};
    const hay = [
      weapon.id || "",
      weapon.name || "",
      weapon.summary || "",
      weapon.dossier?.platform || "",
      ...(weapon.match_keywords || []),
    ].join(" ");

    const matchedSyms = new Set();

    // 1) Explicit high-precision mapping
    for (const rule of WEAPON_STOCK_HINTS) {
      if (rule.re.test(hay)) {
        for (const sym of rule.syms) {
          if (assetsMap[sym]) matchedSyms.add(sym);
        }
      }
    }

    // 2) Auto-match against tactical_profile.weapons_en / weapons_ko
    if (matchedSyms.size < 3) {
      const hayLow = hay.toLowerCase();
      for (const def of getDefenseAssets()) {
        const tp = def.tactical_profile;
        const terms = [...(tp.weapons_en || []), ...(tp.weapons_ko || [])];
        for (const t of terms) {
          const clean = String(t).split("(")[0].trim().toLowerCase();
          if (clean.length >= 4 && hayLow.includes(clean)) {
            matchedSyms.add(def.symbol);
            break;
          }
        }
      }
    }

    return Array.from(matchedSyms)
      .slice(0, 3)
      .map((sym) => {
        const a = assetsMap[sym];
        return {
          symbol: sym,
          label: isKo() ? (a?.name_ko || a?.label_ko || a?.name || sym) : (a?.name || a?.label || sym),
        };
      });
  }

  function getFilteredWeapons() {
    const weapons = state.weaponsData?.weapons || [];
    const nationMap = getNationMap();
    const q = state.search.trim().toLowerCase();

    const filtered = weapons.filter((w) => {
      if (state.catFilter !== "ALL" && w.category !== state.catFilter) return false;
      if (state.countryFilter !== "ALL" && w.country !== state.countryFilter) return false;
      if (state.roleFilter === "offense" && w.role !== "offense") return false;
      if (state.roleFilter === "defense" && w.role !== "defense") return false;
      if (state.roleFilter === "dual" && !w.dossier?.dual_capable) return false;
      if (q) {
        const nat = nationMap.get(w.country);
        const hay = [
          w.name,
          w.id,
          w.country,
          nat?.name || "",
          w.summary || "",
          w.dossier?.platform || "",
          w.dossier?.warhead || "",
          w.dossier?.combat_record || "",
          ...(w.match_keywords || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (state.sortBy === "range_desc") {
      sorted.sort((a, b) => (Number(b.range_km) || 0) - (Number(a.range_km) || 0));
    } else if (state.sortBy === "speed_desc") {
      sorted.sort((a, b) => (Number(b.speed_mach) || 0) - (Number(a.speed_mach) || 0));
    } else if (state.sortBy === "cost_desc") {
      sorted.sort((a, b) => (Number(b.unit_cost_usd) || 0) - (Number(a.unit_cost_usd) || 0));
    } else if (state.sortBy === "cost_asc") {
      sorted.sort((a, b) => (Number(a.unit_cost_usd) || 1e12) - (Number(b.unit_cost_usd) || 1e12));
    } else if (state.sortBy === "name_asc") {
      sorted.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ko"));
    }
    return sorted;
  }

  function renderSubTabs() {
    const ko = isKo();
    const domCount = state.doctrineData?.domains?.length || 5;
    const tabs = [
      { id: "weapons", icon: "🎯", label: ko ? "무기 도감" : "Weapons Arsenal", badge: String(state.weaponsData?.weapons?.length || 77) },
      { id: "doctrine", icon: "🛰️", label: ko ? "현대전 브리핑 · CBRN" : "Modern Warfare & CBRN", badge: ko ? `${domCount}대 도메인` : `${domCount} Domains` },
      { id: "battlefield", icon: "📡", label: ko ? "실전 전장 인텔" : "Live Battlefield Intel", badge: ko ? "LIVE · 4대 전장" : "LIVE · 4 Fronts" },
    ];
    return `
      <div class="arsenal-subtabs" role="tablist" aria-label="${ko ? "무기 및 현대전 섹션" : "Arsenal & Modern Warfare sections"}">
        ${tabs
          .map(
            (t) => `
          <button
            type="button"
            role="tab"
            class="arsenal-subtab-btn${state.subTab === t.id ? " is-active" : ""}"
            data-arsenal-subtab="${t.id}"
            aria-selected="${state.subTab === t.id ? "true" : "false"}"
          >
            <span class="arsenal-subtab-ico" aria-hidden="true">${t.icon}</span>
            <span>${escapeHtml(t.label)}</span>
            <span class="arsenal-subtab-badge">${escapeHtml(t.badge)}</span>
          </button>
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderWeaponsView() {
    const ko = isKo();
    const weapons = state.weaponsData?.weapons || [];
    const cats = state.weaponsData?.categories || {};
    const nations = state.weaponsData?.nations || [];
    const nationMap = getNationMap();
    const weaponMap = getWeaponMap();
    const filtered = getFilteredWeapons();

    const offenseCount = weapons.filter((w) => w.role === "offense").length;
    const defenseCount = weapons.filter((w) => w.role === "defense").length;
    const dualCount = weapons.filter((w) => w.dossier?.dual_capable).length;
    const stockLinkedCount = weapons.filter((w) => findRelatedDefenseStocks(w).length > 0).length;

    const catCounts = {};
    for (const w of weapons) catCounts[w.category] = (catCounts[w.category] || 0) + 1;

    const catButtonsHtml = [
      `<button type="button" class="filter-btn${state.catFilter === "ALL" ? " is-active" : ""}" data-arsenal-cat="ALL">${ko ? "전체" : "All"} (${weapons.length})</button>`,
      ...Object.entries(cats).map(([key, info]) => {
        const cnt = catCounts[key] || 0;
        const active = state.catFilter === key ? " is-active" : "";
        return `<button type="button" class="filter-btn${active}" data-arsenal-cat="${escapeHtml(key)}"><span class="arsenal-cat-dot" style="background:${escapeHtml(info.color || "#60a5fa")}"></span>${escapeHtml(info.label || key)} (${cnt})</button>`;
      }),
    ].join("");

    const countryOptionsHtml = [
      `<option value="ALL"${state.countryFilter === "ALL" ? " selected" : ""}>${ko ? "전체 보유국 (17개국)" : "All Nations (17)"}</option>`,
      ...nations.map((n) => `<option value="${escapeHtml(n.code)}"${state.countryFilter === n.code ? " selected" : ""}>${escapeHtml(n.flag)} ${escapeHtml(n.name)}</option>`),
    ].join("");

    const cardsHtml = filtered.length
      ? filtered
          .map((w) => {
            const nat = nationMap.get(w.country) || { flag: "🌐", name: w.country };
            const cat = cats[w.category] || { label: w.category, short: w.category, color: "#64748b" };
            const isDef = w.role === "defense";
            const rolePill = isDef
              ? `<span class="arsenal-role-pill is-defense">${ko ? "🛡️ 방어" : "🛡️ DEF"}</span>`
              : `<span class="arsenal-role-pill is-offense">${ko ? "⚔️ 공격" : "⚔️ OFF"}</span>`;
            const dualPill = w.dossier?.dual_capable
              ? `<span class="arsenal-dual-pill" title="${ko ? "핵·재래식 탄두 겸용 플랫폼" : "Nuclear / conventional dual-capable"}">☢️ ${ko ? "핵겸용" : "DUAL"}</span>`
              : "";
            const costStr = formatUsdCompact(w.unit_cost_usd) || (w.cost_est ? String(w.cost_est).slice(0, 18) : "—");
            const counters = (w.dossier?.counter_ids || [])
              .map((cid) => weaponMap.get(cid))
              .filter(Boolean)
              .slice(0, 2);
            const stocks = findRelatedDefenseStocks(w);

            return `
              <article class="arsenal-card" data-weapon-id="${escapeHtml(w.id)}" role="button" tabindex="0" aria-label="${escapeHtml(w.name)}">
                <div class="arsenal-card-top">
                  <div class="arsenal-card-origin">
                    <span class="arsenal-flag">${escapeHtml(nat.flag)}</span>
                    <span class="arsenal-nation">${escapeHtml(nat.name)}</span>
                  </div>
                  <div class="arsenal-card-pills">
                    ${rolePill}
                    ${dualPill}
                  </div>
                </div>

                <div class="arsenal-card-title-row">
                  <h3 class="arsenal-card-title">${escapeHtml(w.name)}</h3>
                  <span class="arsenal-cat-pill" style="--cat-color:${escapeHtml(cat.color || "#60a5fa")}">${escapeHtml(cat.short || cat.label)}</span>
                </div>

                <div class="arsenal-specs-strip">
                  <div class="arsenal-spec-cell">
                    <span class="arsenal-spec-label">${ko ? "사거리" : "RANGE"}</span>
                    <strong class="arsenal-spec-val">${escapeHtml(formatRangeKm(w.range_km))}</strong>
                  </div>
                  <div class="arsenal-spec-cell">
                    <span class="arsenal-spec-label">${ko ? "속도" : "SPEED"}</span>
                    <strong class="arsenal-spec-val">${escapeHtml(formatMach(w.speed_mach))}</strong>
                  </div>
                  <div class="arsenal-spec-cell">
                    <span class="arsenal-spec-label">${ko ? "추정 단가" : "UNIT COST"}</span>
                    <strong class="arsenal-spec-val">${escapeHtml(costStr)}</strong>
                  </div>
                </div>

                <p class="arsenal-card-summary">${escapeHtml(w.summary || "")}</p>

                ${
                  counters.length
                    ? `<div class="arsenal-counter-line">
                        <span class="arsenal-counter-kicker">${isDef ? (ko ? "🎯 요격 대상" : "🎯 INTERCEPTS") : (ko ? "🛡️ 대응 체계" : "🛡️ COUNTERS")}</span>
                        <div class="arsenal-mini-pills">
                          ${counters.map((c) => `<span class="arsenal-counter-chip">${escapeHtml(c.name)}</span>`).join("")}
                        </div>
                      </div>`
                    : ""
                }

                <div class="arsenal-card-footer">
                  <div class="arsenal-stock-chips">
                    ${
                      stocks.length
                        ? stocks
                            .map(
                              (s) =>
                                `<button type="button" class="arsenal-stock-btn" data-open-stock="${escapeHtml(s.symbol)}" title="${escapeHtml(s.label)}">📈 ${escapeHtml(s.symbol)}</button>`
                            )
                            .join("")
                        : `<span class="arsenal-status-tag">${escapeHtml(w.dossier?.status || (ko ? "전력화" : "Active"))}</span>`
                    }
                  </div>
                  <span class="arsenal-open-cta">${ko ? "전술 도시에 →" : "Dossier →"}</span>
                </div>
              </article>
            `;
          })
          .join("")
      : `<div class="arsenal-empty">${ko ? "조건에 맞는 무기가 없습니다. 필터를 초기화해 보세요." : "No weapons match the current filters."}</div>`;

    return `
      <div class="arsenal-kpi-strip">
        <div class="arsenal-kpi-card">
          <span class="arsenal-kpi-label">${ko ? "수록 무기 체계" : "WEAPONS CATALOGED"}</span>
          <strong class="arsenal-kpi-val">${weapons.length}</strong>
        </div>
        <div class="arsenal-kpi-card">
          <span class="arsenal-kpi-label">${ko ? "주요 보유국·행위자" : "NATIONS / ACTORS"}</span>
          <strong class="arsenal-kpi-val">${nations.length}</strong>
        </div>
        <div class="arsenal-kpi-card">
          <span class="arsenal-kpi-label">${ko ? "창(공격) · 방패(방어)" : "OFFENSE / DEFENSE"}</span>
          <strong class="arsenal-kpi-val">${offenseCount} / ${defenseCount}</strong>
        </div>
        <div class="arsenal-kpi-card">
          <span class="arsenal-kpi-label">${ko ? "핵·재래식 겸용" : "DUAL-CAPABLE"}</span>
          <strong class="arsenal-kpi-val">${dualCount}</strong>
        </div>
        <div class="arsenal-kpi-card">
          <span class="arsenal-kpi-label">${ko ? "방산주 연결 무기" : "STOCK-LINKED"}</span>
          <strong class="arsenal-kpi-val">${stockLinkedCount}</strong>
        </div>
      </div>

      <div class="arsenal-toolbar">
        <div class="filter-group arsenal-cat-bar" role="group" aria-label="${ko ? "무기 카테고리 필터" : "Weapon category filter"}">
          ${catButtonsHtml}
        </div>
        <div class="arsenal-controls-row">
          <input
            id="arsenal-search-input"
            type="search"
            class="input-text arsenal-search"
            value="${escapeHtml(state.search)}"
            placeholder="${ko ? "무기명·국가·플랫폼·키워드 검색 (예: 패트리어트, 현무, 드론, 샤헤드)" : "Search weapon, nation, platform, keyword..."}"
          />
          <select id="arsenal-country-select" class="select-compact" aria-label="${ko ? "보유국 선택" : "Filter by nation"}">
            ${countryOptionsHtml}
          </select>
          <select id="arsenal-role-select" class="select-compact" aria-label="${ko ? "역할 선택" : "Filter by role"}">
            <option value="ALL"${state.roleFilter === "ALL" ? " selected" : ""}>${ko ? "역할: 전체" : "Role: All"}</option>
            <option value="offense"${state.roleFilter === "offense" ? " selected" : ""}>${ko ? "⚔️ 공격 (창)" : "⚔️ Offense"}</option>
            <option value="defense"${state.roleFilter === "defense" ? " selected" : ""}>${ko ? "🛡️ 방어 (방패)" : "🛡️ Defense"}</option>
            <option value="dual"${state.roleFilter === "dual" ? " selected" : ""}>${ko ? "☢️ 핵·재래식 겸용" : "☢️ Dual-Capable"}</option>
          </select>
          <select id="arsenal-sort-select" class="select-compact" aria-label="${ko ? "정렬 기준" : "Sort weapons"}">
            <option value="range_desc"${state.sortBy === "range_desc" ? " selected" : ""}>${ko ? "사거리 긴 순" : "Longest Range"}</option>
            <option value="speed_desc"${state.sortBy === "speed_desc" ? " selected" : ""}>${ko ? "속도(마하) 빠른 순" : "Fastest (Mach)"}</option>
            <option value="cost_desc"${state.sortBy === "cost_desc" ? " selected" : ""}>${ko ? "단가 높은 순" : "Highest Cost"}</option>
            <option value="cost_asc"${state.sortBy === "cost_asc" ? " selected" : ""}>${ko ? "단가 낮은 순 (비대칭)" : "Lowest Cost"}</option>
            <option value="name_asc"${state.sortBy === "name_asc" ? " selected" : ""}>${ko ? "이름순" : "Name A-Z"}</option>
          </select>
        </div>
      </div>

      <div class="arsenal-result-meta">
        <span>${ko ? `표시 중: ${filtered.length} / ${weapons.length}종` : `Showing ${filtered.length} of ${weapons.length} systems`}</span>
        ${
          state.catFilter !== "ALL" || state.countryFilter !== "ALL" || state.roleFilter !== "ALL" || state.search
            ? `<button type="button" class="btn-ghost arsenal-reset-btn" id="arsenal-reset-filters">${ko ? "필터 초기화" : "Reset Filters"}</button>`
            : ""
        }
      </div>

      <div class="arsenal-grid">${cardsHtml}</div>
    `;
  }

  function renderDoctrineView() {
    const ko = isKo();
    const domains = state.doctrineData?.domains || [];
    if (!domains.length) {
      return `<div class="arsenal-empty">${ko ? "현대전 브리핑 데이터를 불러오지 못했습니다." : "Modern warfare briefings unavailable."}</div>`;
    }
    const active = domains.find((d) => d.id === state.activeDomain) || domains[0];
    const weaponMap = getWeaponMap();
    const assetsMap = state.marketsData?.assets || state.marketsData || {};

    const selectorHtml = domains
      .map(
        (d) => `
      <button
        type="button"
        class="doctrine-pill-btn${d.id === active.id ? " is-active" : ""}"
        style="--dom-accent:${escapeHtml(d.accent || "#38bdf8")}"
        data-doctrine-domain="${escapeHtml(d.id)}"
      >
        <span aria-hidden="true">${d.icon}</span>
        <span>${escapeHtml(ko ? d.title_ko : d.title_en)}</span>
      </button>
    `
      )
      .join("");

    const shiftsHtml = (active.key_shifts || [])
      .map(
        (s, idx) => `
      <div class="doctrine-shift-card">
        <span class="doctrine-shift-num">0${idx + 1}</span>
        <h4>${escapeHtml(ko ? s.title_ko : s.title_en)}</h4>
        <p>${escapeHtml(ko ? s.body_ko : s.body_en)}</p>
      </div>
    `
      )
      .join("");

    const counterList = ko ? (active.countermeasures_ko || []) : (active.countermeasures_en || []);
    const cbrnHtml =
      Array.isArray(active.cbrn_matrix) && active.cbrn_matrix.length
        ? `
      <div class="doctrine-section">
        <div class="arsenal-box-kicker">☣️ ${ko ? "C · B · R · N 4대 위협 분류 · 국제 규범 · 민간 행동요령" : "C · B · R · N CLASSIFICATION, TREATIES & CIVIL RESPONSE"}</div>
        <div class="doctrine-cbrn-grid">
          ${active.cbrn_matrix
            .map(
              (c) => `
            <div class="doctrine-cbrn-card">
              <div class="doctrine-cbrn-head">
                <span class="doctrine-cbrn-code">${escapeHtml(c.code)}</span>
                <div>
                  <strong>${escapeHtml(ko ? c.name_ko : c.name_en)}</strong>
                  <div class="doctrine-cbrn-treaty">${escapeHtml(ko ? c.treaty_ko : c.treaty_en)}</div>
                </div>
              </div>
              <p class="doctrine-cbrn-posture"><strong>${ko ? "감시 초점:" : "Watch Focus:"}</strong> ${escapeHtml(ko ? c.posture_ko : c.posture_en)}</p>
              <p class="doctrine-cbrn-action"><strong>${ko ? "민간 방호:" : "Civil Defense:"}</strong> ${escapeHtml(ko ? c.action_ko : c.action_en)}</p>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
      `
        : "";

    const linkedWeapons = (active.linked_weapon_ids || []).map((id) => weaponMap.get(id)).filter(Boolean);
    const linkedTickers = (active.linked_tickers || []).filter((sym) => assetsMap[sym]);

    return `
      <div class="doctrine-shell">
        <div class="doctrine-selector" role="tablist" aria-label="${ko ? "현대전 5대 도메인 선택" : "Select modern warfare domain"}">
          ${selectorHtml}
        </div>

        <article class="doctrine-panel" style="--dom-accent:${escapeHtml(active.accent || "#38bdf8")}">
          <div class="doctrine-hero">
            <div class="doctrine-hero-top">
              <span class="doctrine-kicker">${escapeHtml(ko ? active.kicker_ko : active.kicker_en)}</span>
              <div class="row-actions-inline">
                ${
                  active.prep_link
                    ? `<button type="button" class="btn-chip" id="doctrine-jump-prep">🛡️ ${ko ? "대피 · 생존 가이드 →" : "Prep & Shelter →"}</button>`
                    : ""
                }
                <button type="button" class="btn-chip is-accent" id="doctrine-discuss-btn">💬 ${ko ? "워룸에서 토론" : "Discuss"}</button>
              </div>
            </div>
            <h3 class="doctrine-title"><span aria-hidden="true">${active.icon}</span> ${escapeHtml(ko ? active.title_ko : active.title_en)}</h3>
            <p class="doctrine-summary">${escapeHtml(ko ? active.summary_ko : active.summary_en)}</p>
            <div class="doctrine-asymmetry-bar">
              ⚡ ${escapeHtml(ko ? active.asymmetry_ko : active.asymmetry_en)}
            </div>
          </div>

          <div class="doctrine-section">
            <div class="arsenal-box-kicker">📌 ${ko ? "최신 전장 전술 변화" : "KEY MODERN BATTLEFIELD SHIFTS"}</div>
            <div class="doctrine-shifts-grid">${shiftsHtml}</div>
          </div>

          ${cbrnHtml}

          <div class="doctrine-section">
            <div class="arsenal-box-kicker">🛡️ ${ko ? "대응 교리 · 방호 및 복원력" : "COUNTERMEASURES & RESILIENCE"}</div>
            <ul class="doctrine-counter-list">
              ${counterList.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
            </ul>
          </div>

          <div class="doctrine-links-row">
            <div class="doctrine-link-box">
              <div class="arsenal-box-kicker">🎯 ${ko ? "연관 무기 체계 (클릭 시 도시에 열기)" : "LINKED WEAPON SYSTEMS"}</div>
              <div class="doctrine-chip-wrap">
                ${
                  linkedWeapons.length
                    ? linkedWeapons
                        .map(
                          (w) =>
                            `<button type="button" class="doctrine-weapon-chip" data-doctrine-weapon="${escapeHtml(w.id)}">${escapeHtml(w.name)}</button>`
                        )
                        .join("")
                    : `<span class="arsenal-modal-muted">—</span>`
                }
              </div>
            </div>
            <div class="doctrine-link-box">
              <div class="arsenal-box-kicker">📈 ${ko ? "연관 방산 · 반도체 종목" : "LINKED DEFENSE & SEMI STOCKS"}</div>
              <div class="doctrine-chip-wrap">
                ${
                  linkedTickers.length
                    ? linkedTickers
                        .map((sym) => {
                          const a = assetsMap[sym];
                          const lbl = ko ? (a?.name_ko || a?.label_ko || a?.name || sym) : (a?.name || a?.label || sym);
                          return `<button type="button" class="arsenal-stock-btn" data-open-stock="${escapeHtml(sym)}" title="${escapeHtml(lbl)}">📈 ${escapeHtml(sym)} · ${escapeHtml(lbl)}</button>`;
                        })
                        .join("")
                    : `<span class="arsenal-modal-muted">—</span>`
                }
              </div>
            </div>
          </div>
        </article>
      </div>
    `;
  }

  const TACTICAL_TAG_RULES = [
    { id: "drone", domainId: "drone", ico: "🛸", ko: "드론전", en: "Drone", re: /\b(drone|uav|fpv|shahed|geran|loitering|usv|quadcopter|unmanned)\b|드론|무인기|자폭드론|무인정/i },
    { id: "air_defense", domainId: "air_defense", ico: "🛡️", ko: "방공·요격", en: "Air Defense", re: /\b(air defense|intercept|patriot|iron dome|thaad|iris-t|arrow|sam|s-400|missile defense)\b|방공|요격|패트리어트|아이언\s*돔|사드/i },
    { id: "missile", domainId: "air_defense", ico: "🚀", ko: "미사일·타격", en: "Missile", re: /\b(ballistic|cruise missile|hypersonic|atacms|storm shadow|iskander|kinzhal|airstrike|rocket|salvo)\b|탄도미사일|순항미사일|극초음속|공습|미사일|포격/i },
    { id: "ew", domainId: "ew", ico: "📡", ko: "전자전·재밍", en: "EW / Jamming", re: /\b(electronic warfare|jamming|spoofing|gps|gnss|radar|cyber|subsea cable)\b|전자전|재밍|스푸핑|사이버|해저케이블/i },
    { id: "maritime", domainId: "drone", ico: "⚓", ko: "해상·봉쇄", en: "Maritime", re: /\b(red sea|hormuz|black sea|tanker|shipping|vessel|naval|blockade|anti-ship|fleet)\b|홍해|호르무즈|흑해|상선|유조선|해상|봉쇄|대함/i },
    { id: "cbrn", domainId: "cbrn", ico: "☣️", ko: "CBRN·원전", en: "CBRN / Nuclear", re: /\b(nuclear|zaporizhzhia|iaea|chemical|biological|radiological|opcw|uranium|warhead)\b|핵|원전|방사능|화생방|화학무기|자포리자/i },
  ];

  function formatRelativeTime(iso) {
    if (!iso) return "";
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return "";
    const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60000));
    const ko = isKo();
    if (diffMin < 60) return ko ? `${diffMin}분 전` : `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 48) return ko ? `${diffHr}시간 전` : `${diffHr}h ago`;
    const diffDay = Math.round(diffHr / 24);
    return ko ? `${diffDay}일 전` : `${diffDay}d ago`;
  }

  function getLiveBattlefieldSignals() {
    const appData = window.WW3App?.getData?.() || {};
    const rawSignals = Array.isArray(appData.signals) ? appData.signals : [];
    const weapons = state.weaponsData?.weapons || [];
    const conflicts = state.conflictsData?.conflicts || [];

    const items = [];
    for (const s of rawSignals) {
      if (!s || s.source_type === "market") continue;
      const title = String(s.title || "").trim();
      const summary = String(s.summary || "").trim();
      if (!title) continue;
      const hay = `${title} ${summary} ${s.theater || ""}`.toLowerCase();

      const matchedConflictIds = [];
      for (const cf of conflicts) {
        const pats = cf.match_patterns || [];
        const thCodes = cf.theater_codes || [];
        const hitPat = pats.some((p) => hay.includes(String(p).toLowerCase()));
        const hitTh = thCodes.includes(s.theater);
        if (hitPat || hitTh) matchedConflictIds.push(cf.id);
      }

      const matchedWeapons = [];
      for (const w of weapons) {
        const kws = w.match_keywords || [];
        for (const kw of kws) {
          const clean = String(kw || "").trim().toLowerCase();
          if (clean.length >= 3 && hay.includes(clean)) {
            matchedWeapons.push(w);
            break;
          }
        }
        if (matchedWeapons.length >= 3) break;
      }

      const tacticalTags = [];
      for (const rule of TACTICAL_TAG_RULES) {
        if (rule.re.test(hay)) tacticalTags.push(rule);
      }

      items.push({
        id: s.id || title.slice(0, 24),
        title,
        summary,
        sourceName: s.source_name || "OSINT Wire",
        url: s.url && s.url !== "#" ? s.url : "",
        timestamp: s.timestamp || "",
        theater: s.theater || "",
        impact: String(s.impact || "MEDIUM").toUpperCase(),
        corroboration: Number(s.corroboration) || 1,
        matchedConflictIds,
        matchedWeapons,
        tacticalTags,
      });
    }
    return items;
  }

  function renderBattlefieldView() {
    const ko = isKo();
    const conflicts = state.conflictsData?.conflicts || [];
    const weaponMap = getWeaponMap();
    const allLive = getLiveBattlefieldSignals();

    const activeConflict =
      state.activeConflict !== "ALL"
        ? conflicts.find((c) => c.id === state.activeConflict) || null
        : null;

    const conflictCardsHtml = conflicts
      .map((cf) => {
        const liveCount = allLive.filter((it) => it.matchedConflictIds.includes(cf.id)).length;
        const isSelected = state.activeConflict === cf.id;
        return `
          <button
            type="button"
            class="bf-conflict-card${isSelected ? " is-active" : ""}"
            style="--bf-accent:${escapeHtml(cf.accent || "#38bdf8")}"
            data-bf-conflict="${escapeHtml(cf.id)}"
          >
            <div class="bf-conflict-top">
              <span class="bf-conflict-flag">${escapeHtml(cf.flag)}</span>
              <span class="bf-conflict-live">${ko ? `실시간 ${liveCount}건` : `${liveCount} live`}</span>
            </div>
            <div class="bf-conflict-title">${escapeHtml(ko ? cf.title_ko : cf.title_en)}</div>
            <div class="bf-conflict-sub">${escapeHtml(ko ? cf.status_ko : cf.status_en)}</div>
          </button>
        `;
      })
      .join("");

    const selectedBriefHtml = activeConflict
      ? `
      <div class="bf-brief-panel" style="--bf-accent:${escapeHtml(activeConflict.accent || "#38bdf8")}">
        <div class="bf-brief-head">
          <div>
            <span class="doctrine-kicker">${escapeHtml(activeConflict.flag)} ${escapeHtml(ko ? activeConflict.region_ko : activeConflict.region_en)} · ${escapeHtml(ko ? activeConflict.status_ko : activeConflict.status_en)}</span>
            <h3>${escapeHtml(ko ? activeConflict.title_ko : activeConflict.title_en)}</h3>
          </div>
          <button type="button" class="btn-ghost" data-bf-conflict="ALL">${ko ? "전체 전장 보기" : "All Conflicts"}</button>
        </div>
        <p class="bf-brief-summary">${escapeHtml(ko ? activeConflict.summary_ko : activeConflict.summary_en)}</p>
        <div class="bf-lessons-box">
          <div class="arsenal-box-kicker">🔥 ${ko ? "검증된 실전 전훈 · 핵심 양상" : "VERIFIED BATTLEFIELD LESSONS"}</div>
          <ul class="doctrine-counter-list">
            ${(ko ? activeConflict.lessons_ko : activeConflict.lessons_en).map((l) => `<li>${escapeHtml(l)}</li>`).join("")}
          </ul>
        </div>
        <div class="doctrine-links-row">
          <div class="doctrine-link-box">
            <div class="arsenal-box-kicker">🎯 ${ko ? "실전 투입 주요 무기 (클릭 시 도시에)" : "FIELDED WEAPON SYSTEMS"}</div>
            <div class="doctrine-chip-wrap">
              ${(activeConflict.featured_weapon_ids || [])
                .map((wid) => weaponMap.get(wid))
                .filter(Boolean)
                .map((w) => `<button type="button" class="doctrine-weapon-chip" data-doctrine-weapon="${escapeHtml(w.id)}">${escapeHtml(w.name)}</button>`)
                .join("")}
            </div>
          </div>
          <div class="doctrine-link-box">
            <div class="arsenal-box-kicker">🛰️ ${ko ? "연관 현대전 교리" : "RELATED WARFARE DOCTRINES"}</div>
            <div class="doctrine-chip-wrap">
              ${(activeConflict.doctrine_ids || [])
                .map((did) => {
                  const dom = (state.doctrineData?.domains || []).find((d) => d.id === did);
                  if (!dom) return "";
                  return `<button type="button" class="bf-doctrine-jump-btn" data-bf-jump-doctrine="${escapeHtml(did)}">${dom.icon} ${escapeHtml(ko ? dom.title_ko : dom.title_en)}</button>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      </div>
      `
      : "";

    const filteredLive = allLive.filter((it) => {
      if (state.activeConflict !== "ALL" && !it.matchedConflictIds.includes(state.activeConflict)) return false;
      if (state.bfTagFilter !== "ALL" && !it.tacticalTags.some((t) => t.id === state.bfTagFilter)) return false;
      return true;
    });

    const tagFilterBar = [
      `<button type="button" class="filter-btn${state.bfTagFilter === "ALL" ? " is-active" : ""}" data-bf-tag="ALL">${ko ? "전체 전술 태그" : "All Tags"} (${allLive.length})</button>`,
      ...TACTICAL_TAG_RULES.map((rule) => {
        const cnt = allLive.filter((it) => it.tacticalTags.some((t) => t.id === rule.id)).length;
        return `<button type="button" class="filter-btn${state.bfTagFilter === rule.id ? " is-active" : ""}" data-bf-tag="${escapeHtml(rule.id)}">${rule.ico} ${escapeHtml(ko ? rule.ko : rule.en)} (${cnt})</button>`;
      }),
    ].join("");

    const feedHtml = filteredLive.length
      ? filteredLive
          .slice(0, 24)
          .map((it) => {
            const corrBadge =
              it.corroboration >= 2
                ? `<span class="bf-corr-pill is-verified">✓ ${ko ? `교차검증 ${it.corroboration}곳` : `Verified (${it.corroboration})`}</span>`
                : `<span class="bf-corr-pill">${ko ? "단일 속보" : "Single Wire"}</span>`;
            const impCls = it.impact === "CRITICAL" || it.impact === "HIGH" ? "is-high" : "";
            const titleEl = it.url
              ? `<a class="bf-feed-title" href="${escapeHtml(it.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.title)} ↗</a>`
              : `<div class="bf-feed-title">${escapeHtml(it.title)}</div>`;
            const weaponPills = it.matchedWeapons
              .map((w) => `<button type="button" class="doctrine-weapon-chip bf-mini-chip" data-doctrine-weapon="${escapeHtml(w.id)}">🎯 ${escapeHtml(w.name)}</button>`)
              .join("");
            const tacPills = it.tacticalTags
              .map((t) => `<button type="button" class="bf-tac-pill" data-bf-jump-doctrine="${escapeHtml(t.domainId)}">${t.ico} ${escapeHtml(ko ? t.ko : t.en)}</button>`)
              .join("");

            return `
              <article class="bf-feed-card ${impCls}">
                <div class="bf-feed-meta">
                  <span class="bf-feed-src">${escapeHtml(it.sourceName)}</span>
                  <span class="bf-feed-time">${escapeHtml(formatRelativeTime(it.timestamp))}</span>
                  ${corrBadge}
                </div>
                ${titleEl}
                ${it.summary ? `<p class="bf-feed-summary">${escapeHtml(it.summary)}</p>` : ""}
                ${
                  weaponPills || tacPills
                    ? `<div class="bf-feed-tags">${weaponPills}${tacPills}</div>`
                    : ""
                }
              </article>
            `;
          })
          .join("")
      : `<div class="arsenal-empty">${ko ? "선택한 전장·전술 태그에 매칭된 실시간 기사가 없습니다. 다른 전장이나 '전체'를 선택해 보세요." : "No live battlefield wires matched the selected conflict/tag."}</div>`;

    return `
      <div class="bf-shell">
        <div class="bf-conflict-grid">
          <button type="button" class="bf-conflict-card${state.activeConflict === "ALL" ? " is-active" : ""}" style="--bf-accent:#60a5fa" data-bf-conflict="ALL">
            <div class="bf-conflict-top">
              <span class="bf-conflict-flag">🌍</span>
              <span class="bf-conflict-live">${ko ? `전체 ${allLive.length}건` : `${allLive.length} live`}</span>
            </div>
            <div class="bf-conflict-title">${ko ? "전 세계 활성 전장" : "All Active Conflicts"}</div>
            <div class="bf-conflict-sub">${ko ? "실시간 OSINT · 무기 키워드 자동 매칭" : "Auto-tagged live OSINT wires"}</div>
          </button>
          ${conflictCardsHtml}
        </div>

        ${selectedBriefHtml}

        <div class="bf-stream-section">
          <div class="bf-stream-head">
            <div>
              <div class="arsenal-box-kicker">📡 ${ko ? "실시간 전장 OSINT 스트림 (무기 · 전술 자동 태깅)" : "LIVE BATTLEFIELD OSINT STREAM (AUTO-TAGGED)"}</div>
              <p class="bf-stream-hint">${ko ? "실시간 인텔 피드에서 무기 키워드와 현대전 전술 태그를 자동 추출했습니다. 미확인 속보와 복수 출처 교차검증 기사를 구분해 확인하세요." : "Live wires auto-matched with weapon keywords and tactical tags. Verify corroboration badges before acting."}</p>
            </div>
            <button type="button" class="btn-chip" id="bf-jump-signals">${ko ? "인텔 허브 전체 보기 →" : "Full Intel Hub →"}</button>
          </div>
          <div class="filter-group arsenal-cat-bar">${tagFilterBar}</div>
          <div class="bf-feed-list">${feedHtml}</div>
        </div>
      </div>
    `;
  }

  function renderPhasePreview(type) {
    if (type === "doctrine") return renderDoctrineView();
    return renderBattlefieldView();
  }

  function render() {
    const root = document.getElementById("arsenal-root");
    if (!root) return;
    const ko = isKo();

    if (!state.loaded) {
      root.innerHTML = `<div class="arsenal-loading">${ko ? "무기 체계 데이터를 불러오는 중..." : "Loading weapons arsenal..."}</div>`;
      return;
    }

    const bodyHtml =
      state.subTab === "weapons"
        ? renderWeaponsView()
        : renderPhasePreview(state.subTab);

    root.innerHTML = `
      <div class="section arsenal-shell">
        <div class="section-head">
          <div>
            <h2 class="section-title">${ko ? "무기 체계 · 현대전 인텔" : "Weapons Arsenal & Modern Warfare"}</h2>
            <span class="section-hint">${ko ? "글로벌 77종 핵심 무기 제원·창 vs 방패 대응체계·관련 방산주·실전 기록을 한눈에 분석합니다." : "Explore 77 global weapon systems, offense-vs-defense counters, defense primes & combat records."}</span>
          </div>
          <div class="row-actions-inline">
            <button type="button" class="btn-chip" id="arsenal-jump-map">🗺️ ${ko ? "지도에서 사거리 보기 →" : "View Ranges on Map →"}</button>
          </div>
        </div>
        ${renderSubTabs()}
        <div class="arsenal-body">${bodyHtml}</div>
      </div>
    `;

    bindEvents(root);
  }

  function bindEvents(root) {
    root.querySelector("#arsenal-jump-map")?.addEventListener("click", () => {
      window.WW3App?.switchTab?.("map");
    });

    root.querySelectorAll("[data-arsenal-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.subTab = btn.dataset.arsenalSubtab;
        render();
      });
    });

    root.querySelectorAll("[data-arsenal-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.catFilter = btn.dataset.arsenalCat;
        render();
      });
    });

    const searchEl = root.querySelector("#arsenal-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", (e) => {
        state.search = e.target.value || "";
        const pos = e.target.selectionStart;
        render();
        const nextInput = document.getElementById("arsenal-search-input");
        if (nextInput) {
          nextInput.focus();
          if (typeof pos === "number") nextInput.setSelectionRange(pos, pos);
        }
      });
    }

    root.querySelector("#arsenal-country-select")?.addEventListener("change", (e) => {
      state.countryFilter = e.target.value;
      render();
    });

    root.querySelector("#arsenal-role-select")?.addEventListener("change", (e) => {
      state.roleFilter = e.target.value;
      render();
    });

    root.querySelector("#arsenal-sort-select")?.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      render();
    });

    root.querySelector("#arsenal-reset-filters")?.addEventListener("click", () => {
      state.catFilter = "ALL";
      state.countryFilter = "ALL";
      state.roleFilter = "ALL";
      state.search = "";
      render();
    });

    root.querySelectorAll("[data-doctrine-domain]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeDomain = btn.dataset.doctrineDomain;
        render();
      });
    });

    root.querySelectorAll("[data-bf-conflict]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeConflict = btn.dataset.bfConflict;
        render();
      });
    });

    root.querySelectorAll("[data-bf-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.bfTagFilter = btn.dataset.bfTag;
        render();
      });
    });

    root.querySelectorAll("[data-bf-jump-doctrine]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeDomain = btn.dataset.bfJumpDoctrine;
        state.subTab = "doctrine";
        render();
      });
    });

    root.querySelector("#bf-jump-signals")?.addEventListener("click", () => {
      window.WW3App?.switchTab?.("signals");
    });

    root.querySelectorAll("[data-doctrine-weapon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.doctrineWeapon;
        if (wid) openWeapon(wid);
      });
    });

    root.querySelector("#doctrine-jump-prep")?.addEventListener("click", () => {
      window.WW3App?.switchTab?.("prep");
    });

    root.querySelector("#doctrine-discuss-btn")?.addEventListener("click", () => {
      const dom = (state.doctrineData?.domains || []).find((d) => d.id === state.activeDomain);
      if (!dom) return;
      const run = () => {
        window.WW3Community?.openTickerDiscussion?.({
          symbol: `DOCTRINE-${String(dom.id).toUpperCase()}`,
          label: isKo() ? dom.title_ko : dom.title_en,
          theater: "GLOBAL",
        });
      };
      if (window.WW3Community?.openTickerDiscussion) run();
      else window.WW3App?.ensureCommunity?.().then(run).catch(() => {});
    });

    root.querySelectorAll("[data-open-stock]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sym = btn.dataset.openStock;
        if (sym) window.WW3App?.openMarketDossier?.(sym);
      });
    });

    root.querySelectorAll(".arsenal-card[data-weapon-id]").forEach((card) => {
      const open = () => openWeapon(card.dataset.weaponId);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function openWeapon(weaponId) {
    const dlg = document.getElementById("weapon-dossier-dialog");
    const weaponMap = getWeaponMap();
    const w = weaponMap.get(weaponId);
    if (!dlg || !w) return;

    const ko = isKo();
    const nationMap = getNationMap();
    const nat = nationMap.get(w.country) || { flag: "🌐", name: w.country };
    const cat = state.weaponsData?.categories?.[w.category] || { label: w.category, color: "#60a5fa" };
    const d = w.dossier || {};
    const isDef = w.role === "defense";
    const counters = (d.counter_ids || []).map((cid) => weaponMap.get(cid)).filter(Boolean);
    const stocks = findRelatedDefenseStocks(w);
    const unitCost = Number(w.unit_cost_usd) || 0;

    const countersHtml = counters.length
      ? counters
          .map((c) => {
            const cNat = nationMap.get(c.country) || { flag: "🌐", name: c.country };
            const cCost = Number(c.unit_cost_usd) || 0;
            let ratioHtml = "";
            if (unitCost > 0 && cCost > 0) {
              const high = Math.max(unitCost, cCost);
              const low = Math.min(unitCost, cCost);
              const ratio = (high / low).toFixed(high / low >= 10 ? 0 : 1);
              ratioHtml = `<span class="arsenal-ratio-pill">${ko ? `비용비 1:${ratio}` : `Cost 1:${ratio}`}</span>`;
            }
            return `
              <button type="button" class="arsenal-counter-card" data-jump-weapon="${escapeHtml(c.id)}">
                <div class="arsenal-counter-card-top">
                  <span>${escapeHtml(cNat.flag)} <strong>${escapeHtml(c.name)}</strong></span>
                  ${ratioHtml}
                </div>
                <div class="arsenal-counter-card-sub">
                  ${escapeHtml(formatRangeKm(c.range_km))} · ${escapeHtml(formatMach(c.speed_mach))} · ${escapeHtml(formatUsdCompact(c.unit_cost_usd) || c.cost_est || "—")}
                </div>
              </button>
            `;
          })
          .join("")
      : `<div class="arsenal-modal-muted">${ko ? "등록된 직접 대응 체계가 없습니다." : "No direct counter systems listed."}</div>`;

    const stocksHtml = stocks.length
      ? stocks
          .map(
            (s) => `
            <button type="button" class="arsenal-modal-stock-btn" data-modal-stock="${escapeHtml(s.symbol)}">
              <span>📈 <strong>${escapeHtml(s.symbol)}</strong> · ${escapeHtml(s.label)}</span>
              <span>${ko ? "종목 도시에 →" : "Open Dossier →"}</span>
            </button>
          `
          )
          .join("")
      : `<div class="arsenal-modal-muted">${ko ? "연결된 상장 방산주가 없습니다 (국영·비상장 또는 비정규 행위자)." : "No listed defense prime linked (state-owned or non-state actor)."}</div>`;

    dlg.innerHTML = `
      <div class="modal-head">
        <div>
          <div class="arsenal-modal-kicker">
            <span>${escapeHtml(nat.flag)} ${escapeHtml(nat.name)}</span>
            <span>·</span>
            <span style="color:${escapeHtml(cat.color || "#60a5fa")}">${escapeHtml(cat.label)}</span>
            <span>·</span>
            <span>${isDef ? (ko ? "🛡️ 방어 체계" : "🛡️ Defense System") : (ko ? "⚔️ 공격 무기" : "⚔️ Offense System")}</span>
            ${d.dual_capable ? `<span class="arsenal-dual-pill">☢️ ${ko ? "핵·재래식 겸용" : "Dual-Capable"}</span>` : ""}
          </div>
          <h2 class="modal-title">${escapeHtml(w.name)}</h2>
        </div>
        <button type="button" class="btn-ghost" data-close-arsenal-modal>${ko ? "닫기" : "Close"}</button>
      </div>
      <div class="modal-body arsenal-modal-body">
        <p class="arsenal-modal-summary">${escapeHtml(w.summary || "")}</p>

        <div class="arsenal-modal-kpi-grid">
          <div class="arsenal-modal-kpi">
            <span>${ko ? "최대 사거리" : "MAX RANGE"}</span>
            <strong>${escapeHtml(formatRangeKm(w.range_km))}</strong>
          </div>
          <div class="arsenal-modal-kpi">
            <span>${ko ? "최고 속도" : "TOP SPEED"}</span>
            <strong>${escapeHtml(formatMach(w.speed_mach))}</strong>
          </div>
          <div class="arsenal-modal-kpi">
            <span>${ko ? "추정 단가" : "EST. UNIT COST"}</span>
            <strong>${escapeHtml(formatUsdCompact(w.unit_cost_usd) || w.cost_est || "—")}</strong>
          </div>
          <div class="arsenal-modal-kpi">
            <span>${ko ? "배치 상태" : "STATUS"}</span>
            <strong>${escapeHtml(d.status || "—")}</strong>
          </div>
        </div>

        ${
          w.secondary_ring?.label
            ? `<div class="arsenal-modal-note">📏 <strong>${ko ? "탄두·사거리 가변 정보:" : "Payload / Range Note:"}</strong> ${escapeHtml(w.secondary_ring.label)}</div>`
            : ""
        }

        <div class="arsenal-dossier-grid">
          <div class="arsenal-dossier-item">
            <span class="arsenal-dossier-label">${ko ? "발사 플랫폼" : "Launch Platform"}</span>
            <p>${escapeHtml(d.platform || "—")}</p>
          </div>
          <div class="arsenal-dossier-item">
            <span class="arsenal-dossier-label">${ko ? "탄두 · 위력" : "Warhead"}</span>
            <p>${escapeHtml(d.warhead || "—")}</p>
          </div>
          <div class="arsenal-dossier-item">
            <span class="arsenal-dossier-label">${ko ? "정밀도 (CEP)" : "Accuracy (CEP)"}</span>
            <p>${escapeHtml(d.cep_m || "—")}</p>
          </div>
          <div class="arsenal-dossier-item">
            <span class="arsenal-dossier-label">${ko ? "추정 보유량" : "Est. Stockpile"}</span>
            <p>${escapeHtml(d.stockpile_est || "—")}</p>
          </div>
        </div>

        ${
          d.combat_record
            ? `<div class="arsenal-combat-box">
                <div class="arsenal-box-kicker">🔥 ${ko ? "실전 투입 기록 · 전장 검증" : "COMBAT RECORD & FIELD HISTORY"}</div>
                <p>${escapeHtml(d.combat_record)}</p>
              </div>`
            : ""
        }

        ${(() => {
          const liveHits = getLiveBattlefieldSignals()
            .filter((it) => it.matchedWeapons.some((mw) => mw.id === w.id))
            .slice(0, 3);
          if (!liveHits.length) return "";
          return `
            <div class="arsenal-section-box">
              <div class="arsenal-box-kicker">📡 ${ko ? `최근 실시간 전장 언급 (${liveHits.length}건)` : `LIVE BATTLEFIELD MENTIONS (${liveHits.length})`}</div>
              <div class="arsenal-modal-stocks">
                ${liveHits
                  .map((h) =>
                    h.url
                      ? `<a class="bf-feed-title" href="${escapeHtml(h.url)}" target="_blank" rel="noopener noreferrer">· ${escapeHtml(h.title)} <span class="arsenal-source-txt">(${escapeHtml(h.sourceName)})</span> ↗</a>`
                      : `<div class="bf-feed-title">· ${escapeHtml(h.title)} <span class="arsenal-source-txt">(${escapeHtml(h.sourceName)})</span></div>`
                  )
                  .join("")}
              </div>
            </div>
          `;
        })()}

        <div class="arsenal-section-box">
          <div class="arsenal-box-kicker">${isDef ? (ko ? "🎯 창 vs 방패 · 주요 요격 대상" : "🎯 SPEAR VS SHIELD · PRIMARY TARGETS") : (ko ? "🛡️ 창 vs 방패 · 주요 대응·요격 체계" : "🛡️ SPEAR VS SHIELD · COUNTER SYSTEMS")}</div>
          ${d.counter_note ? `<p class="arsenal-counter-note">${escapeHtml(d.counter_note)}</p>` : ""}
          <div class="arsenal-counter-grid">${countersHtml}</div>
        </div>

        <div class="arsenal-section-box">
          <div class="arsenal-box-kicker">📈 ${ko ? "관련 상장 방산주 (클릭 시 종목 도시에 열기)" : "RELATED DEFENSE PRIMES"}</div>
          <div class="arsenal-modal-stocks">${stocksHtml}</div>
        </div>

        <div class="arsenal-modal-footer">
          <span class="arsenal-source-txt">${ko ? "출처:" : "Source:"} ${escapeHtml(w.source || "OSINT / CSIS / IISS")}</span>
          <div class="row-actions-inline">
            <button type="button" class="btn-chip" data-modal-map>🗺️ ${ko ? "지도에서 사거리 보기" : "Map Ranges"}</button>
            <button type="button" class="btn-chip is-accent" data-modal-discuss>💬 ${ko ? "워룸에서 토론하기" : "Discuss in War Room"}</button>
          </div>
        </div>
      </div>
    `;

    dlg.querySelector("[data-close-arsenal-modal]")?.addEventListener("click", () => dlg.close());

    dlg.querySelectorAll("[data-jump-weapon]").forEach((btn) => {
      btn.addEventListener("click", () => openWeapon(btn.dataset.jumpWeapon));
    });

    dlg.querySelectorAll("[data-modal-stock]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sym = btn.dataset.modalStock;
        dlg.close();
        if (sym) window.WW3App?.openMarketDossier?.(sym);
      });
    });

    dlg.querySelector("[data-modal-map]")?.addEventListener("click", () => {
      dlg.close();
      window.WW3App?.switchTab?.("map");
    });

    dlg.querySelector("[data-modal-discuss]")?.addEventListener("click", () => {
      dlg.close();
      const theater = COUNTRY_TO_THEATER[w.country] || "GLOBAL";
      const run = () => {
        window.WW3Community?.openTickerDiscussion?.({
          symbol: String(w.id || "").toUpperCase(),
          label: w.name,
          theater,
          priceStr: formatRangeKm(w.range_km),
          pctStr: formatMach(w.speed_mach),
        });
      };
      if (window.WW3Community?.openTickerDiscussion) run();
      else window.WW3App?.ensureCommunity?.().then(run).catch(() => {});
    });

    if (!dlg.open) dlg.showModal();
  }

  async function mount() {
    state.mounted = true;
    render();
    await ensureData();
    render();
  }

  function onLangChange() {
    if (state.mounted) render();
  }

  window.addEventListener("ww3:langchange", onLangChange);

  window.WW3Arsenal = {
    mount,
    openWeapon,
    onLangChange,
  };
})();
