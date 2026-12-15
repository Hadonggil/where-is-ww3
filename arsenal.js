(() => {
  "use strict";

  const state = {
    loaded: false,
    loading: false,
    error: false,
    weaponsData: null,
    marketsData: null,
    doctrineData: null,
    conflictsData: null,
    weaponMedia: null,
    photoCache: new Map(),
    photoObserver: null,
    subTab: "weapons", // "weapons" | "doctrine" | "battlefield"
    activeDomain: "drone",
    activeConflict: "ALL",
    bfTagFilter: "ALL",
    bfVerifiedOnly: false,
    catFilter: "ALL",
    countryFilter: "ALL",
    roleFilter: "ALL", // "ALL" | "offense" | "defense" | "dual"
    sortBy: "range_desc",
    search: "",
    mounted: false,
    pendingUrlWeapon: null,
    searchTimer: null,
    isComposing: false,
    lastModalTrigger: null,
    cache: {
      weaponById: new Map(),
      nationByCode: new Map(),
      stocksByWeaponId: new Map(),
      weaponMatchers: [],
      conflictMatchers: [],
      liveSignalsRef: null,
      liveSignalsAt: "",
      liveSignals: [],
    },
  };

  // Curated weapon-keyword / ID → defense prime tickers mapping (supplemented by auto-matching market_dossiers.json)
  const WEAPON_STOCK_HINTS = [
    { re: /patriot|pac-3|pac3|thaad|atacms|himars|prsm|jassm|lrasm|f-35|aegis|sm-3|sm-6|tomahawk|harpoon|nsm|iron\s*dome/i, syms: ["LMT", "RTX"] },
    { re: /patriot|tomahawk|sm-3|sm-6|amraam|nasams|javelin|stinger|harpoon/i, syms: ["RTX"] },
    { re: /thaad|atacms|himars|prsm|jassm|lrasm|pac-3|f-35|aegis/i, syms: ["LMT"] },
    { re: /b-21|sentinel|gbi|northrop|global\s*hawk|triton/i, syms: ["NOC"] },
    { re: /virgini|columbia|abrams|stryker|general\s*dynamics/i, syms: ["GD"] },
    { re: /switchblade|스위치블레이드|aerovironment|loitering|배회탄|harop|하롭|자폭드론|fpv/i, syms: ["AVAV"] },
    { re: /palantir|himars|atacms|aegis|f-35|isr|c2/i, syms: ["PLTR"] },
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

  function wName(w, ko) {
    if (!w) return "";
    return ko ? (w.name || w.name_en || "") : (w.name_en || w.name || "");
  }

  function wSummary(w, ko) {
    if (!w) return "";
    return ko ? (w.summary || w.summary_en || "") : (w.summary_en || w.summary || "");
  }

  function wCost(w, ko) {
    if (!w) return "";
    return ko ? (w.cost_est || w.cost_est_en || "") : (w.cost_est_en || w.cost_est || "");
  }

  function wSource(w, ko) {
    if (!w) return "OSINT / CSIS / IISS";
    return ko ? (w.source || w.source_en || "OSINT / CSIS / IISS") : (w.source_en || w.source || "OSINT / CSIS / IISS");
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

  function compileKeywordMatcher(rawTerm) {
    const clean = String(rawTerm || "").trim();
    if (clean.length < 2) return null;
    if (/^[a-z0-9\s./-]+$/i.test(clean)) {
      if (clean.length < 3) return null;
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "i");
      return (text) => re.test(text);
    }
    const low = clean.toLowerCase();
    return (text) => text.includes(low);
  }

  function getWeaponDiscussionCount(w) {
    try {
      const list = window.WW3Community?.getPostsForTicker?.(String(w.id || "").toUpperCase(), w.name);
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  }

  function refreshWeaponDiscussionBadges() {
    const ko = isKo();
    document.querySelectorAll(".arsenal-comm-badge[data-weapon-comm-id]").forEach((badge) => {
      const wid = badge.getAttribute("data-weapon-comm-id") || "";
      const wname = badge.getAttribute("data-weapon-comm-name") || "";
      const count = getWeaponDiscussionCount({ id: wid, name: wname });
      badge.textContent = `💬 ${count}`;
      badge.title = ko ? `워룸 토론 ${count}건` : `${count} War Room thread(s)`;
      badge.classList.toggle("is-hidden", count <= 0);
    });
  }

  function buildIndexes() {
    const nationByCode = new Map();
    for (const n of state.weaponsData?.nations || []) nationByCode.set(n.code, n);
    const weaponById = new Map();
    for (const w of state.weaponsData?.weapons || []) weaponById.set(w.id, w);

    const stocksByWeaponId = new Map();
    const weaponMatchers = [];
    const assetsMap = state.marketsData?.assets || state.marketsData || {};
    const defAssets = getDefenseAssets();
    for (const w of state.weaponsData?.weapons || []) {
      const hay = [
        w.id || "",
        w.name || "",
        w.summary || "",
        w.dossier?.platform || "",
        ...(w.match_keywords || []),
      ].join(" ");
      const matchedSyms = new Set();
      for (const rule of WEAPON_STOCK_HINTS) {
        if (rule.re.test(hay)) {
          for (const sym of rule.syms) {
            if (assetsMap[sym]) matchedSyms.add(sym);
          }
        }
      }
      if (matchedSyms.size < 3) {
        const hayLow = hay.toLowerCase();
        for (const def of defAssets) {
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
      stocksByWeaponId.set(w.id, Array.from(matchedSyms).slice(0, 3));
      const fns = (w.match_keywords || []).map(compileKeywordMatcher).filter(Boolean);
      if (fns.length) weaponMatchers.push({ weapon: w, fns });
    }

    const conflictMatchers = (state.conflictsData?.conflicts || []).map((cf) => ({
      id: cf.id,
      theaterCodes: new Set(cf.theater_codes || []),
      fns: (cf.match_patterns || []).map(compileKeywordMatcher).filter(Boolean),
    }));

    state.cache.nationByCode = nationByCode;
    state.cache.weaponById = weaponById;
    state.cache.stocksByWeaponId = stocksByWeaponId;
    state.cache.weaponMatchers = weaponMatchers;
    state.cache.conflictMatchers = conflictMatchers;
    state.cache.liveSignalsRef = null;
  }

  async function ensureData(force = false) {
    if (!force && state.loaded && state.weaponsData) return;
    if (state.loading) return;
    state.loading = true;
    state.error = false;
    try {
      const [wRes, mRes, dRes, cRes, medRes] = await Promise.all([
        fetch("./data/weapons_range.json").then((r) => (r.ok ? r.json() : null)),
        fetch("./data/market_dossiers.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("./data/warfare_doctrine.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("./data/active_conflicts.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("./data/weapon_media.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      state.weaponsData = wRes;
      state.marketsData = mRes;
      state.doctrineData = dRes;
      state.conflictsData = cRes;
      state.weaponMedia = medRes;
      state.loaded = Boolean(wRes && Array.isArray(wRes.weapons));
      state.error = !state.loaded;
      if (state.loaded) {
        buildIndexes();
        updateTabCountBadge();
      }
    } catch (err) {
      state.error = true;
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
    return state.cache.nationByCode;
  }

  function getWeaponMap() {
    return state.cache.weaponById;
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
    const syms = state.cache.stocksByWeaponId.get(weapon.id) || [];
    if (!syms.length) return [];
    const assetsMap = state.marketsData.assets || state.marketsData || {};
    const ko = isKo();
    return syms.map((sym) => {
      const a = assetsMap[sym];
      return {
        symbol: sym,
        label: ko ? (a?.name_ko || a?.label_ko || a?.name || sym) : (a?.name || a?.label || sym),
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
          w.name_en || "",
          w.id,
          w.country,
          nat?.name || "",
          w.summary || "",
          w.summary_en || "",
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
    const ko = isKo();
    if (state.sortBy === "range_desc") {
      sorted.sort((a, b) => (Number(b.range_km) || 0) - (Number(a.range_km) || 0));
    } else if (state.sortBy === "speed_desc") {
      sorted.sort((a, b) => (Number(b.speed_mach) || 0) - (Number(a.speed_mach) || 0));
    } else if (state.sortBy === "cost_desc") {
      sorted.sort((a, b) => (Number(b.unit_cost_usd) || 0) - (Number(a.unit_cost_usd) || 0));
    } else if (state.sortBy === "cost_asc") {
      sorted.sort((a, b) => (Number(a.unit_cost_usd) || 1e12) - (Number(b.unit_cost_usd) || 1e12));
    } else if (state.sortBy === "name_asc") {
      sorted.sort((a, b) => wName(a, ko).localeCompare(wName(b, ko), ko ? "ko" : "en"));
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

  function calcRangeGaugePct(km) {
    const n = Number(km);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.max(8, Math.min(100, Math.round((Math.log10(n + 1) / Math.log10(16000)) * 100)));
  }

  function calcSpeedGaugePct(mach) {
    const n = Number(mach);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.max(10, Math.min(100, Math.round((Math.log10(n * 10 + 1) / Math.log10(251)) * 100)));
  }

  function renderWeaponBlueprintSvg(category, accent, isLarge = false) {
    const c = escapeHtml(accent || "#60a5fa");
    const cls = isLarge ? "arsenal-bp-svg is-large" : "arsenal-bp-svg";
    let art = "";
    if (category === "ballistic") {
      art = `
        <path d="M28 96 Q142 6 292 84" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.7"/>
        <circle cx="292" cy="84" r="10" fill="none" stroke="${c}" stroke-width="1.2" opacity="0.5"/>
        <circle cx="292" cy="84" r="3" fill="${c}"/>
        <g transform="translate(132,30) rotate(22)">
          <path d="M0 10 L18 4 L64 4 L78 10 L64 16 L18 16 Z" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.8"/>
          <path d="M8 4 L0 -3 L16 4 M8 16 L0 23 L16 16" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.2"/>
          <line x1="50" y1="4" x2="50" y2="16" stroke="${c}" stroke-width="1.2" opacity="0.8"/>
          <path d="M-14 10 L0 10" stroke="#f97316" stroke-width="2.2" stroke-linecap="round"/>
        </g>
      `;
    } else if (category === "defense") {
      art = `
        <path d="M46 100 A118 82 0 0 1 274 100" fill="${c}" fill-opacity="0.07" stroke="${c}" stroke-width="1.4" stroke-dasharray="4 4"/>
        <path d="M86 100 A78 54 0 0 1 234 100" fill="${c}" fill-opacity="0.09" stroke="${c}" stroke-width="1.2" opacity="0.75"/>
        <line x1="160" y1="100" x2="220" y2="34" stroke="${c}" stroke-width="1.8"/>
        <circle cx="220" cy="34" r="8" fill="none" stroke="#f43f5e" stroke-width="1.5"/>
        <path d="M215 29 L225 39 M225 29 L215 39" stroke="#f43f5e" stroke-width="1.6"/>
        <path d="M144 100 L152 84 L168 84 L176 100 Z" fill="${c}" fill-opacity="0.28" stroke="${c}" stroke-width="1.5"/>
        <rect x="155" y="68" width="10" height="16" rx="2" fill="${c}" fill-opacity="0.4" stroke="${c}" stroke-width="1.3"/>
      `;
    } else if (category === "cruise") {
      art = `
        <path d="M16 96 L78 86 L132 94 L198 80 L254 90 L306 82" fill="none" stroke="${c}" stroke-width="1.2" opacity="0.35"/>
        <path d="M24 68 L94 64 L164 68 L286 58" fill="none" stroke="${c}" stroke-width="1.3" stroke-dasharray="6 4" opacity="0.65"/>
        <g transform="translate(110,44)">
          <path d="M0 12 L14 7 L78 7 L96 12 L78 17 L14 17 Z" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.8"/>
          <path d="M36 7 L56 -10 L66 -10 L54 7 M36 17 L56 34 L66 34 L54 17" fill="${c}" fill-opacity="0.28" stroke="${c}" stroke-width="1.3"/>
          <path d="M8 7 L0 0 L16 7 M8 17 L0 24 L16 17" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.1"/>
        </g>
      `;
    } else if (category === "drone") {
      art = `
        <circle cx="160" cy="58" r="40" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 4" opacity="0.45"/>
        <circle cx="160" cy="58" r="22" fill="none" stroke="${c}" stroke-width="1" opacity="0.35"/>
        <path d="M160 24 L208 78 L174 72 L160 84 L146 72 L112 78 Z" fill="${c}" fill-opacity="0.22" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="160" cy="56" r="4" fill="${c}"/>
        <path d="M84 44 L96 52 L88 58 Z M236 44 L224 52 L232 58 Z" fill="${c}" fill-opacity="0.35" stroke="${c}" stroke-width="1.1"/>
      `;
    } else if (category === "maritime") {
      art = `
        <path d="M16 84 Q48 78 80 84 T144 84 T208 84 T272 84 T306 84" fill="none" stroke="${c}" stroke-width="1.4" opacity="0.55"/>
        <path d="M74 78 L92 60 L226 60 L252 78 Z" fill="${c}" fill-opacity="0.2" stroke="${c}" stroke-width="1.7"/>
        <path d="M124 60 L132 42 L176 42 L184 60 Z" fill="${c}" fill-opacity="0.28" stroke="${c}" stroke-width="1.4"/>
        <line x1="154" y1="42" x2="154" y2="24" stroke="${c}" stroke-width="1.6"/>
        <path d="M154 28 L170 22 M154 32 L140 27" stroke="${c}" stroke-width="1.2" opacity="0.75"/>
        <path d="M198 56 Q226 30 276 28" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="4 3"/>
      `;
    } else {
      art = `
        <circle cx="160" cy="60" r="42" fill="none" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 4" opacity="0.55"/>
        <circle cx="160" cy="60" r="26" fill="${c}" fill-opacity="0.08" stroke="${c}" stroke-width="1.2" opacity="0.75"/>
        <line x1="160" y1="14" x2="160" y2="106" stroke="${c}" stroke-width="1" opacity="0.4"/>
        <line x1="114" y1="60" x2="206" y2="60" stroke="${c}" stroke-width="1" opacity="0.4"/>
        <path d="M160 60 L192 34" stroke="${c}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="192" cy="34" r="4" fill="${c}"/>
        <path d="M72 78 L112 62 L72 46" fill="none" stroke="${c}" stroke-width="1.4" opacity="0.6"/>
        <path d="M248 78 L208 62 L248 46" fill="none" stroke="${c}" stroke-width="1.4" opacity="0.6"/>
      `;
    }
    return `
      <svg class="${cls}" viewBox="0 0 320 116" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g stroke="rgba(148,163,184,0.14)" stroke-width="0.6">
          <line x1="0" y1="29" x2="320" y2="29"/>
          <line x1="0" y1="58" x2="320" y2="58"/>
          <line x1="0" y1="87" x2="320" y2="87"/>
          <line x1="80" y1="0" x2="80" y2="116"/>
          <line x1="160" y1="0" x2="160" y2="116"/>
          <line x1="240" y1="0" x2="240" y2="116"/>
        </g>
        ${art}
      </svg>
    `;
  }

  function renderWeaponCardHtml(w, ctx) {
    const { ko, cats, nationMap } = ctx;
    const nat = nationMap.get(w.country) || { flag: "🌐", name: w.country };
    const cat = cats[w.category] || { label: w.category, short: w.category, color: "#64748b" };
    const catColor = cat.color || "#60a5fa";
    const isDef = w.role === "defense";
    const rolePill = isDef
      ? `<span class="arsenal-role-pill is-defense">${ko ? "🛡️ 방어" : "🛡️ DEF"}</span>`
      : `<span class="arsenal-role-pill is-offense">${ko ? "⚔️ 공격" : "⚔️ OFF"}</span>`;
    const dualPill = w.dossier?.dual_capable
      ? `<span class="arsenal-dual-pill" title="${ko ? "핵·재래식 탄두 겸용 플랫폼" : "Nuclear / conventional dual-capable"}">☢️ ${ko ? "핵겸용" : "DUAL"}</span>`
      : "";
    const dispName = wName(w, ko);
    const dispCost = wCost(w, ko);
    const costStr = formatUsdCompact(w.unit_cost_usd) || (dispCost ? String(dispCost).slice(0, 18) : "—");
    const stocks = findRelatedDefenseStocks(w);
    const commCount = getWeaponDiscussionCount(w);
    const commBadge = `<span class="market-card-comm-badge arsenal-comm-badge${commCount > 0 ? "" : " is-hidden"}" data-weapon-comm-id="${escapeHtml(w.id)}" data-weapon-comm-name="${escapeHtml(dispName)}" title="${escapeHtml(ko ? `워룸 토론 ${commCount}건` : `${commCount} War Room thread(s)`)}">💬 ${commCount}</span>`;
    const rangePct = calcRangeGaugePct(w.range_km);
    const speedPct = calcSpeedGaugePct(w.speed_mach);
    const localItem = state.weaponMedia?.items?.[w.id] || null;
    const hasLocalImg = Boolean(localItem?.local_img);
    const isVariant = Boolean(localItem?.is_variant) || Boolean(state.weaponMedia?.variant_ids?.includes?.(w.id));
    const photoBadgeHtml = hasLocalImg
      ? `<span class="arsenal-photo-badge${isVariant ? " is-variant" : ""}">${isVariant ? (ko ? "📷 참고" : "📷 REF") : (ko ? "📷 실사" : "📷 PHOTO")}</span>`
      : "";

    return `
      <article class="arsenal-card" data-weapon-id="${escapeHtml(w.id)}" style="--cat-color:${escapeHtml(catColor)}" role="button" tabindex="0" aria-label="${escapeHtml(dispName)}">
        <div class="arsenal-card-visual${hasLocalImg ? " has-photo" : ""}"${hasLocalImg ? ' data-photo-hydrated="1"' : ""}>
          ${hasLocalImg ? `<img class="arsenal-real-photo is-loaded" src="${escapeHtml(localItem.local_img)}" alt="${escapeHtml(dispName)}" loading="lazy" decoding="async" /><div class="arsenal-photo-scrim" aria-hidden="true"></div>` : ""}
          ${renderWeaponBlueprintSvg(w.category, catColor, false)}
          <div class="arsenal-card-visual-top">
            <div class="arsenal-card-origin">
              <span class="arsenal-flag">${escapeHtml(nat.flag)}</span>
              <span class="arsenal-nation">${escapeHtml(nat.name)}</span>
            </div>
            <div class="arsenal-card-pills">
              ${commBadge}
              ${rolePill}
              ${dualPill}
            </div>
          </div>
          <div class="arsenal-card-visual-foot">
            <div class="arsenal-card-visual-tags">
              <span class="arsenal-cat-pill" style="--cat-color:${escapeHtml(catColor)}">${escapeHtml(cat.short || cat.label)}</span>
              ${photoBadgeHtml}
            </div>
            <span class="arsenal-cost-pill">${escapeHtml(costStr)}</span>
          </div>
        </div>

        <div class="arsenal-card-body">
          <h3 class="arsenal-card-title">${escapeHtml(dispName)}</h3>

          <div class="arsenal-gauge-list">
            <div class="arsenal-gauge-row">
              <span class="arsenal-gauge-label">${ko ? "사거리" : "RANGE"}</span>
              <div class="arsenal-gauge-track"><span class="arsenal-gauge-fill" style="width:${rangePct}%"></span></div>
              <strong class="arsenal-gauge-val">${escapeHtml(formatRangeKm(w.range_km))}</strong>
            </div>
            <div class="arsenal-gauge-row">
              <span class="arsenal-gauge-label">${ko ? "속도" : "SPEED"}</span>
              <div class="arsenal-gauge-track"><span class="arsenal-gauge-fill is-speed" style="width:${speedPct}%"></span></div>
              <strong class="arsenal-gauge-val">${escapeHtml(formatMach(w.speed_mach))}</strong>
            </div>
          </div>

          <p class="arsenal-card-summary">${escapeHtml(wSummary(w, ko))}</p>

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
        </div>
      </article>
    `;
  }

  function renderDoctrineInfographicSvg(domainId, ko) {
    if (domainId === "drone") {
      return `
        <div class="doctrine-infographic-box">
          <div class="doctrine-infographic-head">
            <span>📊 ${ko ? "비대칭 비용 교환비 (로그 스케일)" : "ASYMMETRIC COST-EXCHANGE RATIO (LOG SCALE)"}</span>
            <span class="doctrine-infographic-sub">${ko ? "공격 1발 vs 요격 1발" : "Offense vs Interceptor"}</span>
          </div>
          <svg class="doctrine-infographic-svg" viewBox="0 0 640 132" role="img" aria-label="${ko ? "드론 대 방공미사일 비용 비교" : "Drone vs SAM cost comparison"}">
            <text x="12" y="28" fill="currentColor" font-size="11" font-weight="600">${ko ? "FPV 자폭 드론" : "FPV Loitering Drone"}</text>
            <rect x="156" y="16" width="34" height="16" rx="4" fill="#f97316"/>
            <text x="198" y="28" fill="#fb923c" font-size="11" font-family="monospace">$500 ~ $1K</text>

            <text x="12" y="60" fill="currentColor" font-size="11" font-weight="600">${ko ? "장거리 자폭 드론 (Shahed)" : "Long-Range OWA (Shahed)"}</text>
            <rect x="156" y="48" width="126" height="16" rx="4" fill="#f59e0b"/>
            <text x="290" y="60" fill="#fbbf24" font-size="11" font-family="monospace">$35K ~ $50K</text>

            <text x="12" y="92" fill="currentColor" font-size="11" font-weight="600">${ko ? "중거리 지대공 요격탄" : "Medium-Range SAM"}</text>
            <rect x="156" y="80" width="264" height="16" rx="4" fill="#38bdf8"/>
            <text x="428" y="92" fill="#7dd3fc" font-size="11" font-family="monospace">$500K ~ $1.2M</text>

            <text x="12" y="122" fill="currentColor" font-size="11" font-weight="600">${ko ? "상층 방공 요격탄 (PAC-3)" : "Upper-Tier SAM (PAC-3)"}</text>
            <rect x="156" y="110" width="386" height="16" rx="4" fill="#ef4444"/>
            <text x="550" y="122" fill="#f87171" font-size="11" font-family="monospace">$3.7M ~ $4M+</text>
          </svg>
        </div>
      `;
    }
    if (domainId === "ew") {
      return `
        <div class="doctrine-infographic-box">
          <div class="doctrine-infographic-head">
            <span>📡 ${ko ? "전자전 재밍 vs 다중 항법 생존 구조" : "EW JAMMING VS RESILIENT NAVIGATION"}</span>
            <span class="doctrine-infographic-sub">GNSS / RF / Optical / Fiber</span>
          </div>
          <svg class="doctrine-infographic-svg" viewBox="0 0 640 124" role="img" aria-label="${ko ? "전자전 재밍 구조" : "Electronic warfare jamming architecture"}">
            <rect x="14" y="18" width="164" height="86" rx="10" fill="rgba(168,85,247,0.12)" stroke="#a855f7" stroke-width="1.4"/>
            <text x="96" y="46" text-anchor="middle" fill="#c084fc" font-size="11" font-weight="700">${ko ? "GNSS · RF 재밍" : "GNSS / RF JAMMING"}</text>
            <text x="96" y="68" text-anchor="middle" fill="currentColor" opacity="0.78" font-size="10">${ko ? "GPS 기만 · 통신 두절" : "Spoofing & Link Denial"}</text>
            <text x="96" y="88" text-anchor="middle" fill="#e879f9" font-size="10" font-family="monospace">1.2–5.8 GHz DENIAL</text>

            <path d="M186 61 L234 61" stroke="#a855f7" stroke-width="2" stroke-dasharray="4 3"/>
            <polygon points="234,56 244,61 234,66" fill="#a855f7"/>

            <rect x="248" y="18" width="172" height="86" rx="10" fill="rgba(56,189,248,0.1)" stroke="#38bdf8" stroke-width="1.4"/>
            <text x="334" y="46" text-anchor="middle" fill="#38bdf8" font-size="11" font-weight="700">${ko ? "전파 우회 · AI 종말유도" : "OPTICAL / AI TERMINAL"}</text>
            <text x="334" y="68" text-anchor="middle" fill="currentColor" opacity="0.78" font-size="10">${ko ? "지형대조 · 관성항법(INS)" : "TERCOM / INS / Vision"}</text>
            <text x="334" y="88" text-anchor="middle" fill="#7dd3fc" font-size="10" font-family="monospace">RF-SILENT LOCK</text>

            <path d="M428 61 L466 61" stroke="#38bdf8" stroke-width="2"/>
            <polygon points="466,56 476,61 466,66" fill="#38bdf8"/>

            <rect x="480" y="18" width="146" height="86" rx="10" fill="rgba(16,185,129,0.1)" stroke="#10b981" stroke-width="1.4"/>
            <text x="553" y="46" text-anchor="middle" fill="#34d399" font-size="11" font-weight="700">${ko ? "광섬유 유선 드론" : "FIBER-OPTIC FPV"}</text>
            <text x="553" y="68" text-anchor="middle" fill="currentColor" opacity="0.78" font-size="10">${ko ? "재밍 완전 무력화" : "Immune to RF EW"}</text>
            <text x="553" y="88" text-anchor="middle" fill="#6ee7b7" font-size="10" font-family="monospace">5–20 km SPOOL</text>
          </svg>
        </div>
      `;
    }
    if (domainId === "air_defense") {
      return `
        <div class="doctrine-infographic-box">
          <div class="doctrine-infographic-head">
            <span>🛡️ ${ko ? "4중 다층 방공망 요격 고도 아키텍처" : "4-TIER LAYERED AIR & MISSILE DEFENSE"}</span>
            <span class="doctrine-infographic-sub">Exo → Upper → Mid → SHORAD</span>
          </div>
          <svg class="doctrine-infographic-svg" viewBox="0 0 640 132" role="img" aria-label="${ko ? "다층 방공망 고도 구조" : "Layered air defense altitude bands"}">
            <path d="M40 124 A280 112 0 0 1 600 124" fill="rgba(56,189,248,0.06)" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5 4"/>
            <path d="M110 124 A210 86 0 0 1 530 124" fill="rgba(99,102,241,0.08)" stroke="#818cf8" stroke-width="1.5"/>
            <path d="M185 124 A135 60 0 0 1 455 124" fill="rgba(16,185,129,0.1)" stroke="#34d399" stroke-width="1.5"/>
            <path d="M255 124 A65 32 0 0 1 385 124" fill="rgba(245,158,11,0.15)" stroke="#fbbf24" stroke-width="1.6"/>
            <text x="320" y="28" text-anchor="middle" fill="#7dd3fc" font-size="10.5" font-weight="700">${ko ? "외기권 · 상층 (40–150km+) : THAAD · SM-3 · Arrow-3 · L-SAM" : "EXO / UPPER (40–150km+): THAAD · SM-3 · Arrow-3 · L-SAM"}</text>
            <text x="320" y="56" text-anchor="middle" fill="#a5b4fc" font-size="10.5" font-weight="700">${ko ? "중고도 (15–40km) : Patriot PAC-3 · 천궁-II · SAMP/T" : "MID-TIER (15–40km): Patriot PAC-3 · KM-SAM · SAMP/T"}</text>
            <text x="320" y="84" text-anchor="middle" fill="#6ee7b7" font-size="10.5" font-weight="700">${ko ? "저고도 (1–15km) : Iron Dome · IRIS-T · NASAMS" : "LOW-TIER (1–15km): Iron Dome · IRIS-T · NASAMS"}</text>
            <text x="320" y="114" text-anchor="middle" fill="#fde68a" font-size="10" font-weight="700">${ko ? "근접·레이저 : Skynex · Iron Beam" : "SHORAD / LASER: Skynex · Iron Beam"}</text>
          </svg>
        </div>
      `;
    }
    if (domainId === "cyber_space") {
      return `
        <div class="doctrine-infographic-box">
          <div class="doctrine-infographic-head">
            <span>🛰️ ${ko ? "우주 궤도 · 해저케이블 · C2 신경망 계층" : "SPACE ORBIT, SUBSEA CABLES & C2 STACK"}</span>
            <span class="doctrine-infographic-sub">LEO / MEO / GEO + Subsea</span>
          </div>
          <svg class="doctrine-infographic-svg" viewBox="0 0 640 124" role="img" aria-label="${ko ? "우주 및 해저 인프라 계층" : "Space and subsea infrastructure stack"}">
            <rect x="14" y="12" width="612" height="28" rx="7" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="1.2"/>
            <text x="28" y="30" fill="#7dd3fc" font-size="11" font-weight="700">LEO (340–1,200 km)</text>
            <text x="210" y="30" fill="currentColor" font-size="11">${ko ? "저궤도 위성통신 (Starlink/Starshield) · 실시간 SAR/광학 정찰" : "LEO Comms (Starlink/Starshield) & Real-Time SAR/EO ISR"}</text>

            <rect x="14" y="48" width="612" height="28" rx="7" fill="rgba(99,102,241,0.12)" stroke="#818cf8" stroke-width="1.2"/>
            <text x="28" y="66" fill="#a5b4fc" font-size="11" font-weight="700">MEO / GEO</text>
            <text x="210" y="66" fill="currentColor" font-size="11">${ko ? "GPS/PNT 시각동기화 · 탄도미사일 조기경보 적외선 위성 (SBIRS)" : "GPS/PNT Timing & Missile-Warning IR Satellites (SBIRS)"}</text>

            <rect x="14" y="84" width="612" height="28" rx="7" fill="rgba(14,165,233,0.12)" stroke="#0ea5e9" stroke-width="1.2"/>
            <text x="28" y="102" fill="#38bdf8" font-size="11" font-weight="700">${ko ? "해저 · 지상 인프라" : "SUBSEA & GROUND"}</text>
            <text x="210" y="102" fill="currentColor" font-size="11">${ko ? "글로벌 인터넷 98% 해저광케이블 · 전력망 SCADA · 금융 결제망" : "98% Global Data Subsea Cables · Power Grid SCADA & Clearing"}</text>
          </svg>
        </div>
      `;
    }
    return `
      <div class="doctrine-infographic-box">
        <div class="doctrine-infographic-head">
          <span>☣️ ${ko ? "CBRN 경보 → 실내 대피 → 제독 4단계 대응 흐름" : "CBRN ALERT-TO-SHELTER 4-STEP RESPONSE FLOW"}</span>
          <span class="doctrine-infographic-sub">IAEA · OPCW · Civil Defense</span>
        </div>
        <svg class="doctrine-infographic-svg" viewBox="0 0 640 108" role="img" aria-label="${ko ? "CBRN 대응 흐름" : "CBRN response workflow"}">
          <rect x="10" y="20" width="142" height="68" rx="9" fill="rgba(234,179,8,0.12)" stroke="#eab308" stroke-width="1.3"/>
          <text x="81" y="46" text-anchor="middle" fill="#fde047" font-size="11" font-weight="700">01 ${ko ? "탐지·경보" : "DETECT"}</text>
          <text x="81" y="68" text-anchor="middle" fill="currentColor" opacity="0.8" font-size="10">${ko ? "IAEA·민방위 경보" : "IAEA / Civil Alert"}</text>

          <path d="M156 54 L172 54" stroke="#eab308" stroke-width="1.8"/>
          <rect x="176" y="20" width="142" height="68" rx="9" fill="rgba(249,115,22,0.12)" stroke="#f97316" stroke-width="1.3"/>
          <text x="247" y="46" text-anchor="middle" fill="#fb923c" font-size="11" font-weight="700">02 ${ko ? "실내 밀폐" : "SEAL INDOORS"}</text>
          <text x="247" y="68" text-anchor="middle" fill="currentColor" opacity="0.8" font-size="10">${ko ? "공조 차단·창문 밀폐" : "HVAC Off · Seal Gaps"}</text>

          <path d="M322 54 L338 54" stroke="#f97316" stroke-width="1.8"/>
          <rect x="342" y="20" width="142" height="68" rx="9" fill="rgba(239,68,68,0.12)" stroke="#ef4444" stroke-width="1.3"/>
          <text x="413" y="46" text-anchor="middle" fill="#f87171" font-size="11" font-weight="700">03 ${ko ? "차폐·대기" : "SHIELD 24–48H"}</text>
          <text x="413" y="68" text-anchor="middle" fill="currentColor" opacity="0.8" font-size="10">${ko ? "지하·중앙층 대피" : "Basement / Core Room"}</text>

          <path d="M488 54 L504 54" stroke="#ef4444" stroke-width="1.8"/>
          <rect x="508" y="20" width="122" height="68" rx="9" fill="rgba(16,185,129,0.12)" stroke="#10b981" stroke-width="1.3"/>
          <text x="569" y="46" text-anchor="middle" fill="#34d399" font-size="11" font-weight="700">04 ${ko ? "공식 안내" : "OFFICIAL INFO"}</text>
          <text x="569" y="68" text-anchor="middle" fill="currentColor" opacity="0.8" font-size="10">${ko ? "제독·이동 지시" : "Decon & Evacuate"}</text>
        </svg>
      </div>
    `;
  }

  function renderWeaponsView() {
    const ko = isKo();
    const weapons = state.weaponsData?.weapons || [];
    const cats = state.weaponsData?.categories || {};
    const nations = state.weaponsData?.nations || [];
    const nationMap = getNationMap();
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
      ? filtered.map((w) => renderWeaponCardHtml(w, { ko, cats, nationMap })).join("")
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
          <div class="doctrine-hero doctrine-hero-banner">
            <img
              class="doctrine-hero-img"
              src="./assets/warfare/${escapeHtml(active.id)}.svg"
              alt="${escapeHtml(ko ? active.title_ko : active.title_en)}"
              loading="lazy"
              decoding="async"
            />
            <div class="doctrine-hero-scrim" aria-hidden="true"></div>
            <div class="doctrine-hero-content">
              <div class="doctrine-hero-top">
                <span class="doctrine-kicker">${escapeHtml(ko ? active.kicker_ko : active.kicker_en)}</span>
                <div class="row-actions-inline">
                  <button type="button" class="btn-chip" id="doctrine-jump-prep">${ko ? "대응 생존 장비 보기 →" : "Counter-Gear Loadout →"}</button>
                  <button type="button" class="btn-chip is-accent" id="doctrine-discuss-btn">${ko ? "워룸에서 토론" : "Discuss"}</button>
                </div>
              </div>
              <h3 class="doctrine-title"><span aria-hidden="true">${active.icon}</span> ${escapeHtml(ko ? active.title_ko : active.title_en)}</h3>
              <p class="doctrine-summary">${escapeHtml(ko ? active.summary_ko : active.summary_en)}</p>
              <div class="doctrine-asymmetry-bar">
                ⚡ ${escapeHtml(ko ? active.asymmetry_ko : active.asymmetry_en)}
              </div>
            </div>
          </div>

          ${renderDoctrineInfographicSvg(active.id, ko)}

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
                            `<button type="button" class="doctrine-weapon-chip" data-doctrine-weapon="${escapeHtml(w.id)}">${escapeHtml(wName(w, ko))}</button>`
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
    const updatedAt = String(appData.updated_at || "");
    if (state.cache.liveSignalsRef === rawSignals && state.cache.liveSignalsAt === updatedAt) {
      return state.cache.liveSignals;
    }
    const weaponMatchers = state.cache.weaponMatchers || [];
    const conflictMatchers = state.cache.conflictMatchers || [];

    const items = [];
    for (const s of rawSignals) {
      if (!s || s.source_type === "market") continue;
      const title = String(s.title || "").trim();
      const summary = String(s.summary || "").trim();
      if (!title) continue;
      const titleLow = title.toLowerCase();
      const summaryLow = summary.toLowerCase();
      const hay = `${titleLow} ${summaryLow} ${String(s.theater || "").toLowerCase()}`;

      const matchedConflictIds = [];
      let relevanceScore = 0;
      for (const cm of conflictMatchers) {
        const hitTitle = cm.fns.some((fn) => fn(titleLow));
        const hitSum = !hitTitle && cm.fns.some((fn) => fn(summaryLow));
        const hitTh = cm.theaterCodes.has(s.theater);
        if (hitTitle || hitSum || hitTh) {
          matchedConflictIds.push(cm.id);
          relevanceScore += (hitTitle ? 3 : 0) + (hitSum ? 1 : 0) + (hitTh ? 2 : 0);
        }
      }

      const matchedWeapons = [];
      for (const wm of weaponMatchers) {
        const hitTitle = wm.fns.some((fn) => fn(titleLow));
        const hitSum = !hitTitle && wm.fns.some((fn) => fn(summaryLow));
        if (hitTitle || hitSum) {
          matchedWeapons.push(wm.weapon);
          relevanceScore += hitTitle ? 3 : 1;
        }
        if (matchedWeapons.length >= 3) break;
      }

      const tacticalTags = [];
      for (const rule of TACTICAL_TAG_RULES) {
        if (rule.re.test(hay)) {
          tacticalTags.push(rule);
          relevanceScore += 1;
        }
      }

      const corr = Number(s.corroboration) || 1;
      items.push({
        id: s.id || title.slice(0, 24),
        title,
        summary,
        sourceName: s.source_name || "OSINT Wire",
        url: s.url && s.url !== "#" ? s.url : "",
        timestamp: s.timestamp || "",
        tsMs: Date.parse(s.timestamp || "") || 0,
        theater: s.theater || "",
        impact: String(s.impact || "MEDIUM").toUpperCase(),
        corroboration: corr,
        relevanceScore,
        matchedConflictIds,
        matchedWeapons,
        tacticalTags,
      });
    }
    items.sort((a, b) => {
      const aVer = a.corroboration >= 2 ? 1 : 0;
      const bVer = b.corroboration >= 2 ? 1 : 0;
      if (bVer !== aVer) return bVer - aVer;
      if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
      return b.tsMs - a.tsMs;
    });
    state.cache.liveSignalsRef = rawSignals;
    state.cache.liveSignalsAt = updatedAt;
    state.cache.liveSignals = items;
    return items;
  }

  async function resolveWeaponPhoto(weaponId) {
    if (!weaponId) return null;
    if (state.photoCache.has(weaponId)) return state.photoCache.get(weaponId);
    const slug = state.weaponMedia?.wiki_slugs?.[weaponId];
    if (!slug) return null;
    const storageKey = `ww3_wphoto_v1_${weaponId}`;
    try {
      const cached = sessionStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        state.photoCache.set(weaponId, parsed);
        return parsed;
      }
    } catch {}
    const promise = fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, { mode: "cors" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const img = j?.thumbnail?.source || "";
        if (!img || !img.startsWith("https://upload.wikimedia.org/")) return null;
        const data = { img, credit: "Wikimedia Commons" };
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(data));
        } catch {}
        return data;
      })
      .catch(() => null);
    state.photoCache.set(weaponId, promise);
    const resolved = await promise;
    state.photoCache.set(weaponId, resolved);
    return resolved;
  }

  function hydrateWeaponPhoto(visualEl, weaponId, weaponName, isModal = false) {
    if (!visualEl || !weaponId || visualEl.dataset.photoHydrated === "1") return;
    if (!state.weaponMedia?.wiki_slugs?.[weaponId]) return;
    visualEl.dataset.photoHydrated = "1";
    resolveWeaponPhoto(weaponId).then((photo) => {
      if (!photo?.img || !visualEl.isConnected) return;
      const img = document.createElement("img");
      img.className = "arsenal-real-photo";
      img.src = photo.img;
      img.alt = weaponName || weaponId;
      img.loading = "lazy";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("load", () => {
        img.classList.add("is-loaded");
        visualEl.classList.add("has-photo");
        if (!isModal) {
          const tagsEl = visualEl.querySelector(".arsenal-card-visual-tags");
          if (tagsEl && !tagsEl.querySelector(".arsenal-photo-badge")) {
            const isVar = Boolean(state.weaponMedia?.variant_ids?.includes?.(weaponId));
            const ko = isKo();
            const badge = document.createElement("span");
            badge.className = `arsenal-photo-badge${isVar ? " is-variant" : ""}`;
            badge.textContent = isVar ? (ko ? "📷 참고" : "📷 REF") : (ko ? "📷 실사" : "📷 PHOTO");
            tagsEl.appendChild(badge);
          }
        }
      });
      img.addEventListener("error", () => {
        img.remove();
        visualEl.classList.remove("has-photo");
      });
      const scrim = document.createElement("div");
      scrim.className = "arsenal-photo-scrim";
      scrim.setAttribute("aria-hidden", "true");
      visualEl.insertBefore(scrim, visualEl.firstChild);
      visualEl.insertBefore(img, scrim);
      if (isModal) {
        const metaLeft = visualEl.querySelector(".arsenal-modal-visual-meta span:first-child");
        if (metaLeft) metaLeft.textContent = `📷 ${photo.credit}`;
      }
    });
  }

  function observeWeaponCardPhotos(scope) {
    if (!scope) return;
    scope.querySelectorAll(".arsenal-card-visual .arsenal-real-photo").forEach((img) => {
      if (img.dataset.errBound === "1") return;
      img.dataset.errBound = "1";
      img.addEventListener("error", () => {
        const vis = img.closest(".arsenal-card-visual");
        img.remove();
        vis?.classList.remove("has-photo");
        vis?.querySelector(".arsenal-photo-badge")?.remove();
      });
    });
    if (!state.weaponMedia?.wiki_slugs) return;
    const cards = Array.from(scope.querySelectorAll(".arsenal-card[data-weapon-id]")).filter(
      (c) => {
        const vis = c.querySelector(".arsenal-card-visual");
        return vis?.dataset.photoHydrated !== "1" && Boolean(state.weaponMedia.wiki_slugs[c.dataset.weaponId]);
      }
    );
    if (!cards.length) return;
    if (typeof IntersectionObserver === "undefined") {
      cards.slice(0, 12).forEach((c) => hydrateWeaponPhoto(c.querySelector(".arsenal-card-visual"), c.dataset.weaponId, c.getAttribute("aria-label"), false));
      return;
    }
    if (state.photoObserver) state.photoObserver.disconnect();
    state.photoObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          obs.unobserve(card);
          hydrateWeaponPhoto(card.querySelector(".arsenal-card-visual"), card.dataset.weaponId, card.getAttribute("aria-label"), false);
        }
      },
      { rootMargin: "160px 0px" }
    );
    cards.forEach((c) => state.photoObserver.observe(c));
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
            <div class="bf-conflict-map-wrap">
              <img class="bf-conflict-map-img" src="./assets/conflicts/${escapeHtml(cf.id)}.svg" alt="${escapeHtml(ko ? cf.title_ko : cf.title_en)}" loading="lazy" decoding="async" />
              <div class="bf-conflict-map-scrim" aria-hidden="true"></div>
              <div class="bf-conflict-top">
                <span class="bf-conflict-flag">${escapeHtml(cf.flag)}</span>
                <span class="bf-conflict-live">${ko ? `실시간 ${liveCount}건` : `${liveCount} live`}</span>
              </div>
            </div>
            <div class="bf-conflict-body">
              <div class="bf-conflict-title">${escapeHtml(ko ? cf.title_ko : cf.title_en)}</div>
              <div class="bf-conflict-sub">${escapeHtml(ko ? cf.status_ko : cf.status_en)}</div>
            </div>
          </button>
        `;
      })
      .join("");

    const selectedBriefHtml = activeConflict
      ? `
      <div class="bf-brief-panel" style="--bf-accent:${escapeHtml(activeConflict.accent || "#38bdf8")}">
        <div class="bf-brief-banner">
          <img class="bf-brief-banner-img" src="./assets/conflicts/${escapeHtml(activeConflict.id)}.svg" alt="${escapeHtml(ko ? activeConflict.title_ko : activeConflict.title_en)}" loading="lazy" decoding="async" />
          <div class="bf-brief-banner-scrim" aria-hidden="true"></div>
          <div class="bf-brief-head">
            <div>
              <span class="doctrine-kicker">${escapeHtml(activeConflict.flag)} ${escapeHtml(ko ? activeConflict.region_ko : activeConflict.region_en)} · ${escapeHtml(ko ? activeConflict.status_ko : activeConflict.status_en)}</span>
              <h3>${escapeHtml(ko ? activeConflict.title_ko : activeConflict.title_en)}</h3>
            </div>
            <button type="button" class="btn-ghost" data-bf-conflict="ALL">${ko ? "전체 전장 보기" : "All Conflicts"}</button>
          </div>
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
                .map((w) => `<button type="button" class="doctrine-weapon-chip" data-doctrine-weapon="${escapeHtml(w.id)}">${escapeHtml(wName(w, ko))}</button>`)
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

    const verifiedCount = allLive.filter((it) => it.corroboration >= 2).length;
    const filteredLive = allLive.filter((it) => {
      if (state.bfVerifiedOnly && it.corroboration < 2) return false;
      if (state.activeConflict !== "ALL" && !it.matchedConflictIds.includes(state.activeConflict)) return false;
      if (state.bfTagFilter !== "ALL" && !it.tacticalTags.some((t) => t.id === state.bfTagFilter)) return false;
      return true;
    });

    const tagFilterBar = [
      `<button type="button" class="filter-btn bf-verified-toggle${state.bfVerifiedOnly ? " is-active" : ""}" id="bf-verified-toggle">✓ ${ko ? "교차검증만" : "Verified Only"} (${verifiedCount})</button>`,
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
            const safeItUrl = typeof it.url === "string" && /^https?:\/\//i.test(it.url.trim()) ? it.url.trim() : "";
            const titleEl = safeItUrl
              ? `<a class="bf-feed-title" href="${escapeHtml(safeItUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.title)} ↗</a>`
              : `<div class="bf-feed-title">${escapeHtml(it.title)}</div>`;
            const weaponPills = it.matchedWeapons
              .map((w) => `<button type="button" class="doctrine-weapon-chip bf-mini-chip" data-doctrine-weapon="${escapeHtml(w.id)}">🎯 ${escapeHtml(wName(w, ko))}</button>`)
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
            <div class="bf-conflict-map-wrap">
              <img class="bf-conflict-map-img" src="./assets/conflicts/all_fronts.svg" alt="${ko ? "전 세계 활성 전장" : "All Active Conflicts"}" loading="lazy" decoding="async" />
              <div class="bf-conflict-map-scrim" aria-hidden="true"></div>
              <div class="bf-conflict-top">
                <span class="bf-conflict-flag">🌍</span>
                <span class="bf-conflict-live">${ko ? `전체 ${allLive.length}건` : `${allLive.length} live`}</span>
              </div>
            </div>
            <div class="bf-conflict-body">
              <div class="bf-conflict-title">${ko ? "전 세계 활성 전장" : "All Active Conflicts"}</div>
              <div class="bf-conflict-sub">${ko ? "실시간 OSINT · 무기 키워드 자동 매칭" : "Auto-tagged live OSINT wires"}</div>
            </div>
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

  function bindWeaponGridEvents(scope) {
    if (!scope) return;
    scope.querySelectorAll("[data-open-stock]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sym = btn.dataset.openStock;
        if (sym) window.WW3App?.openMarketDossier?.(sym);
      });
    });
    scope.querySelectorAll(".arsenal-card[data-weapon-id]").forEach((card) => {
      const open = () => openWeapon(card.dataset.weaponId, card);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
    observeWeaponCardPhotos(scope);
  }

  function resetWeaponFiltersInPlace(root) {
    state.catFilter = "ALL";
    state.countryFilter = "ALL";
    state.roleFilter = "ALL";
    state.search = "";
    if (root) {
      root.querySelectorAll("[data-arsenal-cat]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.arsenalCat === "ALL");
      });
      const searchEl = root.querySelector("#arsenal-search-input");
      if (searchEl) searchEl.value = "";
      const countryEl = root.querySelector("#arsenal-country-select");
      if (countryEl) countryEl.value = "ALL";
      const roleEl = root.querySelector("#arsenal-role-select");
      if (roleEl) roleEl.value = "ALL";
    }
    updateWeaponGridOnly();
  }

  function updateWeaponGridOnly() {
    const root = document.getElementById("arsenal-root");
    const gridEl = root?.querySelector(".arsenal-grid");
    const metaEl = root?.querySelector(".arsenal-result-meta");
    if (!gridEl || !metaEl || state.subTab !== "weapons") {
      render();
      return;
    }
    const ko = isKo();
    const weapons = state.weaponsData?.weapons || [];
    const cats = state.weaponsData?.categories || {};
    const nationMap = getNationMap();
    const weaponMap = getWeaponMap();
    const filtered = getFilteredWeapons();

    metaEl.innerHTML = `
      <span>${ko ? `표시 중: ${filtered.length} / ${weapons.length}종` : `Showing ${filtered.length} of ${weapons.length} systems`}</span>
      ${
        state.catFilter !== "ALL" || state.countryFilter !== "ALL" || state.roleFilter !== "ALL" || state.search
          ? `<button type="button" class="btn-ghost arsenal-reset-btn" id="arsenal-reset-filters">${ko ? "필터 초기화" : "Reset Filters"}</button>`
          : ""
      }
    `;
    metaEl.querySelector("#arsenal-reset-filters")?.addEventListener("click", () => {
      resetWeaponFiltersInPlace(root);
    });

    gridEl.innerHTML = filtered.length
      ? filtered.map((w) => renderWeaponCardHtml(w, { ko, cats, nationMap })).join("")
      : `<div class="arsenal-empty">${ko ? "조건에 맞는 무기가 없습니다. 필터를 초기화해 보세요." : "No weapons match the current filters."}</div>`;
    bindWeaponGridEvents(gridEl);
  }

  function render() {
    const root = document.getElementById("arsenal-root");
    if (!root) return;
    const ko = isKo();

    if (state.error && !state.loaded) {
      root.innerHTML = `
        <div class="arsenal-empty">
          <p style="margin:0 0 10px">${ko ? "무기 체계 데이터를 불러오지 못했습니다. 네트워크 상태를 확인한 뒤 다시 시도해 주세요." : "Failed to load weapons arsenal data. Please check your connection and retry."}</p>
          <button type="button" class="btn-chip is-accent" id="arsenal-retry-btn">↻ ${ko ? "다시 시도" : "Retry"}</button>
        </div>
      `;
      root.querySelector("#arsenal-retry-btn")?.addEventListener("click", async () => {
        state.error = false;
        render();
        await ensureData(true);
        render();
      });
      return;
    }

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
        syncArsenalUrl(null);
        render();
      });
    });

    root.querySelectorAll("[data-arsenal-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.catFilter = btn.dataset.arsenalCat;
        root.querySelectorAll("[data-arsenal-cat]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.arsenalCat === state.catFilter);
        });
        updateWeaponGridOnly();
      });
    });

    const searchEl = root.querySelector("#arsenal-search-input");
    if (searchEl) {
      const scheduleSearch = () => {
        clearTimeout(state.searchTimer);
        state.searchTimer = setTimeout(() => updateWeaponGridOnly(), 150);
      };
      searchEl.addEventListener("compositionstart", () => {
        state.isComposing = true;
      });
      searchEl.addEventListener("compositionend", (e) => {
        state.isComposing = false;
        state.search = e.target.value || "";
        scheduleSearch();
      });
      searchEl.addEventListener("input", (e) => {
        state.search = e.target.value || "";
        if (!state.isComposing) scheduleSearch();
      });
    }

    root.querySelector("#arsenal-country-select")?.addEventListener("change", (e) => {
      state.countryFilter = e.target.value;
      updateWeaponGridOnly();
    });

    root.querySelector("#arsenal-role-select")?.addEventListener("change", (e) => {
      state.roleFilter = e.target.value;
      updateWeaponGridOnly();
    });

    root.querySelector("#arsenal-sort-select")?.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      updateWeaponGridOnly();
    });

    root.querySelector("#arsenal-reset-filters")?.addEventListener("click", () => {
      resetWeaponFiltersInPlace(root);
    });

    root.querySelectorAll("[data-doctrine-domain]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeDomain = btn.dataset.doctrineDomain;
        syncArsenalUrl(null);
        render();
      });
    });

    root.querySelectorAll("[data-bf-conflict]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeConflict = btn.dataset.bfConflict;
        syncArsenalUrl(null);
        render();
      });
    });

    root.querySelector("#bf-verified-toggle")?.addEventListener("click", () => {
      state.bfVerifiedOnly = !state.bfVerifiedOnly;
      render();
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
        syncArsenalUrl(null);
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
      const domId = String(state.activeDomain || "").toLowerCase();
      const mapByDomain = {
        cbrn: { packId: "pack_cbrn", itemId: "respirator_mask" },
        ew_cyber: { packId: "pack_edc", itemId: "crank_radio" },
        cyber: { packId: "pack_edc", itemId: "crank_radio" },
        naval_blockade: { packId: "pack_family", itemId: "shelf_food" },
        maritime: { packId: "pack_family", itemId: "shelf_food" },
      };
      const target = mapByDomain[domId] || { packId: "pack_cbrn", itemId: "gobag_pack" };
      if (window.WW3App?.openPrepGear) {
        window.WW3App.openPrepGear(target);
      } else {
        window.WW3App?.switchTab?.("prep");
      }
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
    observeWeaponCardPhotos(root);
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
                  <span>${escapeHtml(cNat.flag)} <strong>${escapeHtml(wName(c, ko))}</strong></span>
                  ${ratioHtml}
                </div>
                <div class="arsenal-counter-card-sub">
                  ${escapeHtml(formatRangeKm(c.range_km))} · ${escapeHtml(formatMach(c.speed_mach))} · ${escapeHtml(formatUsdCompact(c.unit_cost_usd) || wCost(c, ko) || "—")}
                </div>
              </button>
            `;
          })
          .join("")
      : `<div class="arsenal-modal-muted">${ko ? "등록된 직접 대응 체계가 없습니다." : "No direct counter systems listed."}</div>`;

    const stocksHtml = stocks.length
      ? `
        <div class="arsenal-section-box">
          <div class="arsenal-box-kicker"><span class="arsenal-kicker-dot is-green"></span>${ko ? "DEFENSE PRIMES · 관련 상장 방산주" : "DEFENSE PRIMES · LISTED CONTRACTORS"}</div>
          <div class="arsenal-modal-stocks">
            ${stocks
              .map(
                (s) => `
                <button type="button" class="arsenal-modal-stock-btn" data-modal-stock="${escapeHtml(s.symbol)}">
                  <span><strong>${escapeHtml(s.symbol)}</strong> · ${escapeHtml(s.label)}</span>
                  <span class="arsenal-stock-arrow">${ko ? "종목 도시에 ↗" : "Dossier ↗"}</span>
                </button>
              `
              )
              .join("")}
          </div>
        </div>
      `
      : `<div class="arsenal-stock-empty-line"><span class="arsenal-stock-empty-kicker">DEFENSE PRIMES</span><span>${ko ? "연결된 상장 방산주 없음 (국영·비상장 또는 비정규 체계)" : "No listed defense prime linked (state-owned / non-state)"}</span></div>`;

    const rangePct = w.range_km > 0 ? Math.min(100, Math.max(8, Math.round((Math.log10(w.range_km + 1) / Math.log10(15001)) * 100))) : 0;
    const speedPct = w.speed_mach > 0 ? Math.min(100, Math.max(8, Math.round((Math.min(w.speed_mach, 25) / 25) * 100))) : 0;
    const costPct = unitCost > 0 ? Math.min(100, Math.max(8, Math.round((Math.log10(unitCost + 1) / Math.log10(200000001)) * 100))) : 0;
    const sysCode = String(w.id || "SYS").toUpperCase().replace(/[^A-Z0-9_-]/g, "");

    dlg.innerHTML = `
      <div class="arsenal-dossier-shell" style="--cat-color:${escapeHtml(cat.color || "#60a5fa")}">
        ${(() => {
          const localItem = state.weaponMedia?.items?.[w.id] || null;
          const hasLocalImg = Boolean(localItem?.local_img);
          const isVariant = Boolean(localItem?.is_variant) || Boolean(state.weaponMedia?.variant_ids?.includes?.(w.id));
          const creditLabel = hasLocalImg
            ? `${isVariant ? (ko ? "REF · " : "REF · ") : ""}${localItem.credit || "Wikimedia Commons"}${localItem.license ? ` · ${localItem.license}` : ""}`
            : `BLUEPRINT // ${cat.short || cat.label}`;
          const safeSrcUrl = typeof localItem?.source_url === "string" && /^https?:\/\//i.test(localItem.source_url.trim()) ? localItem.source_url.trim() : "";
          const metaLeftHtml = hasLocalImg && safeSrcUrl
            ? `<a class="arsenal-photo-credit-link" href="${escapeHtml(safeSrcUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(creditLabel)} ↗</a>`
            : `<span>${escapeHtml(creditLabel)}</span>`;
          return `
            <div class="arsenal-modal-visual arsenal-modal-hero${hasLocalImg ? " has-photo" : ""}" style="--cat-color:${escapeHtml(cat.color || "#60a5fa")}"${hasLocalImg ? ' data-photo-hydrated="1"' : ""}>
              ${hasLocalImg ? `<img class="arsenal-real-photo is-loaded" src="${escapeHtml(localItem.local_img)}" alt="${escapeHtml(w.name)}" decoding="async" /><div class="arsenal-photo-scrim" aria-hidden="true"></div>` : ""}
              ${renderWeaponBlueprintSvg(w.category, cat.color || "#60a5fa", true)}
              <div class="arsenal-hero-scrim" aria-hidden="true"></div>
              <div class="arsenal-hero-top">
                <div class="arsenal-hero-tags">
                  <span class="arsenal-sys-tag">SYS // ${escapeHtml(sysCode)}</span>
                  <span class="arsenal-cat-tag">${escapeHtml(cat.label)}</span>
                  <span class="arsenal-role-tag ${isDef ? "is-def" : "is-off"}">${isDef ? (ko ? "DEFENSE" : "DEFENSE") : (ko ? "OFFENSE" : "OFFENSE")}</span>
                  ${d.dual_capable ? `<span class="arsenal-dual-pill">${ko ? "NUCLEAR / DUAL" : "DUAL-CAPABLE"}</span>` : ""}
                </div>
                <button type="button" class="arsenal-hero-close" data-close-arsenal-modal aria-label="${ko ? "닫기" : "Close"}" title="ESC">✕</button>
              </div>
              <div class="arsenal-hero-bottom">
                <div class="arsenal-hero-identity">
                  <div class="arsenal-hero-nation">${escapeHtml(nat.flag)} ${escapeHtml(nat.name)}</div>
                  <h2 class="arsenal-hero-title">${escapeHtml(wName(w, ko))}</h2>
                </div>
                <div class="arsenal-modal-visual-meta">
                  ${metaLeftHtml}
                </div>
              </div>
            </div>
          `;
        })()}

        <div class="modal-body arsenal-modal-body">
          <p class="arsenal-modal-summary">${escapeHtml(wSummary(w, ko))}</p>

          <div class="arsenal-telemetry-strip">
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${ko ? "최대 사거리" : "MAX RANGE"}</span>
              <strong class="arsenal-telemetry-val">${escapeHtml(formatRangeKm(w.range_km))}</strong>
              <span class="arsenal-micro-bar"><i style="width:${rangePct}%"></i></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${ko ? "최고 속도" : "TOP SPEED"}</span>
              <strong class="arsenal-telemetry-val">${escapeHtml(formatMach(w.speed_mach))}</strong>
              <span class="arsenal-micro-bar"><i style="width:${speedPct}%"></i></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${ko ? "추정 단가" : "EST. UNIT COST"}</span>
              <strong class="arsenal-telemetry-val">${escapeHtml(formatUsdCompact(w.unit_cost_usd) || wCost(w, ko) || "—")}</strong>
              <span class="arsenal-micro-bar"><i style="width:${costPct}%"></i></span>
            </div>
            <div class="arsenal-telemetry-cell">
              <span class="arsenal-telemetry-lbl">${ko ? "배치 상태" : "STATUS"}</span>
              <strong class="arsenal-telemetry-val is-status">${escapeHtml(d.status || "—")}</strong>
              <span class="arsenal-status-bar"></span>
            </div>
          </div>

          ${
            w.secondary_ring?.label
              ? `<div class="arsenal-modal-note"><strong>${ko ? "RANGE / PAYLOAD NOTE" : "PAYLOAD / RANGE NOTE"}</strong> ${escapeHtml(w.secondary_ring.label)}</div>`
              : ""
          }

          <div class="arsenal-spec-sheet">
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${ko ? "LAUNCH PLATFORM · 발사 플랫폼" : "LAUNCH PLATFORM"}</span>
              <p>${escapeHtml(d.platform || "—")}</p>
            </div>
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${ko ? "WARHEAD · 탄두 · 위력" : "WARHEAD"}</span>
              <p>${escapeHtml(d.warhead || "—")}</p>
            </div>
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${ko ? "ACCURACY · 정밀도 (CEP)" : "ACCURACY (CEP)"}</span>
              <p>${escapeHtml(d.cep_m || "—")}</p>
            </div>
            <div class="arsenal-spec-cell">
              <span class="arsenal-dossier-label">${ko ? "STOCKPILE · 추정 보유량" : "EST. STOCKPILE"}</span>
              <p>${escapeHtml(d.stockpile_est || "—")}</p>
            </div>
          </div>

          ${
            d.combat_record
              ? `<div class="arsenal-combat-box">
                  <div class="arsenal-box-kicker"><span class="arsenal-kicker-dot is-amber"></span>${ko ? "COMBAT RECORD · 실전 투입 · 전장 검증" : "COMBAT RECORD · FIELD HISTORY"}</div>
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
                <div class="arsenal-box-kicker"><span class="arsenal-kicker-dot is-accent"></span>${ko ? `LIVE INTEL · 최근 전장 언급 (${liveHits.length}건)` : `LIVE INTEL · BATTLEFIELD MENTIONS (${liveHits.length})`}</div>
                <div class="arsenal-modal-stocks">
                  ${liveHits
                    .map((h) => {
                      const safeHitUrl = typeof h.url === "string" && /^https?:\/\//i.test(h.url.trim()) ? h.url.trim() : "";
                      return safeHitUrl
                        ? `<a class="bf-feed-title" href="${escapeHtml(safeHitUrl)}" target="_blank" rel="noopener noreferrer">· ${escapeHtml(h.title)} <span class="arsenal-source-txt">(${escapeHtml(h.sourceName)})</span> ↗</a>`
                        : `<div class="bf-feed-title">· ${escapeHtml(h.title)} <span class="arsenal-source-txt">(${escapeHtml(h.sourceName)})</span></div>`;
                    })
                    .join("")}
                </div>
              </div>
            `;
          })()}

          <div class="arsenal-section-box">
            <div class="arsenal-box-kicker"><span class="arsenal-kicker-dot is-intel"></span>${isDef ? (ko ? "SPEAR VS SHIELD · 주요 요격 대상" : "SPEAR VS SHIELD · PRIMARY TARGETS") : (ko ? "SPEAR VS SHIELD · 주요 대응·요격 체계" : "SPEAR VS SHIELD · COUNTER SYSTEMS")}</div>
            ${d.counter_note ? `<p class="arsenal-counter-note">${escapeHtml(d.counter_note)}</p>` : ""}
            <div class="arsenal-counter-grid">${countersHtml}</div>
          </div>

          ${stocksHtml}
        </div>

        <div class="arsenal-modal-footer">
          <span class="arsenal-source-txt">SRC // ${escapeHtml(wSource(w, ko))}</span>
          <div class="row-actions-inline">
            <button type="button" class="btn-chip arsenal-foot-btn" data-modal-prep>${d.dual_capable || w.category === "ballistic" ? (ko ? "CBRN 방호 장비" : "CBRN Gear") : (ko ? "대피 키트" : "Survival Kit")}</button>
            <button type="button" class="btn-chip arsenal-foot-btn" data-modal-map>${ko ? "지도에서 사거리 보기" : "Map Ranges"}</button>
            <button type="button" class="btn-chip is-accent arsenal-foot-btn" data-modal-discuss>${ko ? "워룸에서 토론하기" : "Discuss in War Room"}</button>
          </div>
        </div>
      </div>
    `;

    const modalVisual = dlg.querySelector(".arsenal-modal-visual");
    const modalLocalImg = modalVisual?.querySelector(".arsenal-real-photo");
    if (modalLocalImg) {
      modalLocalImg.addEventListener("error", () => {
        modalLocalImg.remove();
        modalVisual.classList.remove("has-photo");
        const metaLeft = modalVisual.querySelector(".arsenal-modal-visual-meta > :first-child");
        if (metaLeft) metaLeft.textContent = `BLUEPRINT · ${cat.short || cat.label}`;
      });
    } else {
      hydrateWeaponPhoto(modalVisual, w.id, w.name, true);
    }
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

    dlg.querySelector("[data-modal-prep]")?.addEventListener("click", () => {
      dlg.close();
      const target = d.dual_capable || w.category === "ballistic"
        ? { packId: "pack_cbrn", itemId: "respirator_mask" }
        : { packId: "pack_edc", itemId: "gobag_pack" };
      if (window.WW3App?.openPrepGear) {
        window.WW3App.openPrepGear(target);
      } else {
        window.WW3App?.switchTab?.("prep");
      }
    });

    dlg.querySelector("[data-modal-map]")?.addEventListener("click", () => {
      dlg.close();
      if (window.WW3App?.focusWeaponOnMap) {
        window.WW3App.focusWeaponOnMap(w.id, w.name);
      } else {
        window.WW3App?.switchTab?.("map");
      }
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

    dlg.dataset.owner = "arsenal";
    if (!dlg.dataset.arsenalBound) {
      dlg.dataset.arsenalBound = "1";
      dlg.addEventListener("click", (e) => {
        if (dlg.dataset.owner !== "arsenal" || e.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const outside = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        if (outside) dlg.close();
      });
      dlg.addEventListener("close", () => {
        if (dlg.dataset.owner === "arsenal") {
          syncArsenalUrl(null);
          if (state.lastModalTrigger && typeof state.lastModalTrigger.focus === "function") {
            const prev = state.lastModalTrigger;
            state.lastModalTrigger = null;
            requestAnimationFrame(() => prev.focus());
          }
        }
      });
    }
    if (!dlg.open) {
      if (document.activeElement && !dlg.contains(document.activeElement)) {
        state.lastModalTrigger = document.activeElement;
      }
      dlg.showModal();
    }
    syncArsenalUrl(w.id);
  }

  function applyUrlParams() {
    try {
      const params = new URLSearchParams(window.location.search);
      const sub = params.get("sub");
      if (sub === "weapons" || sub === "doctrine" || sub === "battlefield") state.subTab = sub;
      const dom = params.get("dom");
      if (dom) state.activeDomain = dom;
      const cf = params.get("cf");
      if (cf) state.activeConflict = cf;
      const wid = params.get("weapon");
      state.pendingUrlWeapon = wid ? String(wid).trim() : null;
    } catch {}
  }

  function syncArsenalUrl(openWeaponId = null) {
    try {
      if (document.body.dataset.route !== "arsenal") return;
      const params = new URLSearchParams();
      if (state.subTab !== "weapons") params.set("sub", state.subTab);
      if (state.subTab === "doctrine" && state.activeDomain) params.set("dom", state.activeDomain);
      if (state.subTab === "battlefield" && state.activeConflict && state.activeConflict !== "ALL") params.set("cf", state.activeConflict);
      if (openWeaponId) params.set("weapon", openWeaponId);
      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
      window.history.replaceState(null, "", nextUrl);
    } catch {}
  }

  function onLiveIntelRefresh() {
    state.cache.liveSignalsRef = null;
    if (state.mounted && state.loaded && document.body.dataset.route === "arsenal" && state.subTab === "battlefield") {
      render();
    }
  }

  async function mount() {
    state.mounted = true;
    applyUrlParams();
    render();
    await ensureData();
    render();
    if (state.pendingUrlWeapon) {
      const wid = state.pendingUrlWeapon;
      state.pendingUrlWeapon = null;
      if (getWeaponMap().has(wid)) openWeapon(wid);
    }
  }

  function onLangChange() {
    if (state.mounted) render();
  }

  window.addEventListener("ww3:langchange", onLangChange);
  window.addEventListener("ww3:telemetry", onLiveIntelRefresh);
  window.addEventListener("ww3:statechange", onLiveIntelRefresh);
  window.addEventListener("ww3:community-updated", refreshWeaponDiscussionBadges);

  window.WW3Arsenal = {
    mount,
    openWeapon,
    onLangChange,
  };
})();
