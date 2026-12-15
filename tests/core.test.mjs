import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { transformWithOxc } from "vite";

const ROOT = process.cwd();

const TS_CACHE = new Map();
for (const tsFile of [
  "src/core/score-engine.ts",
  "src/core/i18n-base.ts",
  "src/data/readiness-catalog.ts",
  "src/data/domain-presets.ts",
  "src/core/live-score.ts",
  "src/core/formatters.ts",
  "src/core/loader.ts",
  "src/core/live-telemetry.ts",
  "src/core/funnel-telemetry.ts",
  "src/core/sim-engine.ts",
  "src/core/route-share.ts",
  "src/core/tactical-chrome.ts",
  "src/core/app-shell.ts",
  "src/core/app-events.ts",
  "src/core/tactical-ops.ts",
  "src/features/market-tape.ts",
  "src/features/readiness-planner.ts",
  "src/features/simulator.ts",
  "src/features/reports.ts",
  "src/features/pro-waitlist.ts",
  "src/features/ai-analyst.ts",
  "src/features/civilian-brief.ts",
  "src/features/war-markets.ts",
  "src/features/overview-hero.ts",
  "src/features/overview-theaters.ts",
  "src/features/comm-bridge.ts",
  "src/features/signals.ts",
  "src/features/survival-prep.ts",
]) {
  const raw = fs.readFileSync(path.join(ROOT, tsFile), "utf8");
  const { code } = await transformWithOxc(raw, tsFile, { lang: "ts", target: "es2022" });
  const vmSafe = code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*export\s*\{\s*\};?\s*$/gm, "");
  TS_CACHE.set(tsFile, vmSafe);
}

function loadBrowserScript(relPath, extraGlobals = {}) {
  const code = TS_CACHE.has(relPath)
    ? TS_CACHE.get(relPath)
    : fs.readFileSync(path.join(ROOT, relPath), "utf8");
  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };
  const win = {
    WW3_I18N_PACKS: {},
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    ...extraGlobals.window,
  };
  const ctx = {
    window: win,
    self: win,
    localStorage,
    navigator: { onLine: true, language: "en-US" },
    document: {
      getElementById: () => null,
      addEventListener: () => {},
      querySelector: () => null,
      body: { classList: { add: () => {}, remove: () => {}, contains: () => false } },
    },
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    URLSearchParams,
    encodeURIComponent,
    ...extraGlobals,
  };
  ctx.window = win;
  vm.runInNewContext(code, ctx, { filename: relPath });
  return { ctx, win, localStorage };
}

test("core/score-engine.ts: rhetoric dampening, admiralty code, 5-pillar hard cap, dedup clustering, cross-asset gate, J2 I&W, and implied probability", () => {
  const { win } = loadBrowserScript("src/core/score-engine.ts");
  const eng = win.WW3ScoreEngine;
  assert.ok(eng, "WW3ScoreEngine must attach to window");
  assert.equal(eng.DEFAULT_PILLARS_META.length, 5, "Must define 5 scoring pillars");

  assert.equal(eng.isRhetoricOnly("Analyst warns conflict could escalate by 2027"), true);
  assert.equal(eng.isRhetoricOnly("Air defense intercepted 14 drones over port"), false);
  assert.equal(eng.isNegatedOrRoutine("Annual scheduled joint exercise in Baltic"), true);

  const admOfficial = eng.getAdmiraltyCode({ channel: "CH-05", source_name: "NATO", verification_status: "CONFIRMED" });
  assert.ok(admOfficial && typeof admOfficial.code === "string", "Admiralty code must be returned");

  const lowProb = eng.computeImpliedProbability(20, 15, 0, []);
  const highProb = eng.computeImpliedProbability(75, 70, 18, []);
  assert.ok(lowProb.prob < highProb.prob, "Higher index score must yield higher 12M implied probability");
  assert.ok(lowProb.prob >= 0 && highProb.prob <= 100, "Probability must stay within 0-100");
  assert.equal(lowProb.horizon, "12M", "Implied probability horizon must be 12M");
  assert.ok(Array.isArray(highProb.term_structure) && highProb.term_structure.length === 6, "Must expose 6-point term structure");

  const nowIso = new Date().toISOString();
  // 1) Duplicate clustering check
  const dedupOnly = eng.computeFivePillarScore({
    signals: [
      { id: "d1", title: "Ballistic missile strikes port terminal in Red Sea", channel: "CH-01", theater: "ME-HORMUZ", source_name: "Reuters", timestamp: nowIso },
      { id: "d2", title: "Ballistic missile strikes port terminal in Red Sea", channel: "CH-01", theater: "ME-HORMUZ", source_name: "AP News", timestamp: nowIso },
      { id: "d3", title: "Ballistic missile strikes port terminal in Red Sea", channel: "CH-03", theater: "ME-HORMUZ", source_name: "ISW", timestamp: nowIso },
    ],
    marketTape: [],
    theaters: [{ id: "middle_east", base_score: 50 }],
  });
  assert.equal(dedupOnly.audit.duplicates_collapsed, 2, "Near-identical headlines must collapse into 1 cluster");

  // 2) Rhetoric superpower chatter cannot unlock 55% hard cap even when uncapped > 55
  const capped = eng.computeFivePillarScore({
    signals: [
      { id: "r1", title: "Analyst warns NATO-Russia direct clash could trigger Article 5", channel: "CH-01", theater: "EU-EAST", source_name: "BBC", timestamp: nowIso },
      { id: "k1", title: "Airstrikes and drone strike killed guards near Basra warships under blockade", channel: "CH-01", theater: "ME-HORMUZ", source_name: "Reuters", corroboration: 3, timestamp: nowIso },
      { id: "k2", title: "Ballistic missiles and air defense casualties near Aden submarine blockade", channel: "CH-03", theater: "ME-HORMUZ", source_name: "ISW", corroboration: 3, timestamp: nowIso },
      { id: "k3", title: "Embassy evacuated after tanker blockade and shelling killed crew in Strait of Hormuz", channel: "CH-01", theater: "ME-HORMUZ", source_name: "BBC", corroboration: 3, timestamp: nowIso },
      { id: "k4", title: "Hypersonic bombardment and drones killed garrison in Kharkiv amid mobilization", channel: "CH-01", theater: "EU-EAST", source_name: "AP News", corroboration: 3, timestamp: nowIso },
      { id: "k5", title: "Missile strikes and intercepted drones wounded troops around Odesa uranium depot", channel: "CH-03", theater: "EU-EAST", source_name: "OSINT", corroboration: 3, timestamp: nowIso },
      { id: "k6", title: "Shelling and airspace incursion scrambled aircraft carrier warhead patrol over Baltics", channel: "CH-01", theater: "EU-EAST", source_name: "AFP", corroboration: 3, timestamp: nowIso },
      { id: "k7", title: "Ballistic missiles and submarine strikes wounded crew near Luzon blockade", channel: "CH-01", theater: "EA-STRAIT", source_name: "Reuters", corroboration: 3, timestamp: nowIso },
      { id: "k8", title: "Airstrikes and drones caused casualties near Penghu mobilization radar", channel: "CH-03", theater: "EA-STRAIT", source_name: "Janes", corroboration: 3, timestamp: nowIso },
      { id: "k9", title: "Hypersonic missiles and warships killed patrol near Yeonpyeong warhead site", channel: "CH-01", theater: "KR-DMZ", source_name: "Yonhap", corroboration: 3, timestamp: nowIso },
      { id: "k10", title: "Bombardment and drones wounded border troops in Gangwon amid mobilization", channel: "CH-03", theater: "KR-DMZ", source_name: "NHK", corroboration: 3, timestamp: nowIso },
      { id: "k11", title: "Subsea cable cut and cyberattack triggered power grid blackout with missile strikes", channel: "CH-01", theater: "CYBER-GRID", source_name: "Reuters", corroboration: 3, timestamp: nowIso },
      { id: "k12", title: "Ordered departure and diplomatic alert issued amid Bab al-Mandab crisis", channel: "CH-01", theater: "ME-HORMUZ", source_name: "AFP", corroboration: 3, timestamp: nowIso },
    ],
    marketTape: [
      { symbol: "BZ=F", price: 118, pct_change: 11.5, z_score: 3.5 },
      { symbol: "^VIX", price: 38, pct_change: 22, z_score: 3.4 },
      { symbol: "GC=F", price: 2950, pct_change: 4.5, z_score: 3.1 },
      { symbol: "ITA", price: 170, pct_change: 4.8, z_score: 2.9 },
      { symbol: "ZW=F", price: 780, pct_change: 6.2, z_score: 2.8 },
      { symbol: "DX-Y.NYB", price: 109, pct_change: 1.8, z_score: 2.5 },
    ],
    theaters: [
      { id: "middle_east", base_score: 88 },
      { id: "eastern_europe", base_score: 84 },
      { id: "east_asia", base_score: 78 },
      { id: "korean_peninsula", base_score: 72 },
    ],
    physicalSensors: {
      firms: { total_hotspots: 60, by_theater: { "ME-HORMUZ": { status: "SURGE" }, "EU-EAST": { status: "SURGE" } } },
      internet: { critical_count: 2, active_outages: 3 },
    },
  });
  assert.ok(capped.pillarMap.superpower <= 3.5, "Rhetoric-only superpower chatter must stay capped <= 3.5p");
  assert.ok(capped.uncappedScore > 55, "High multi-front + market + intel stress should exceed 55 uncapped");
  assert.equal(capped.capApplied, true, "Score >55 without confirmed superpower trigger must hit hard cap");
  assert.equal(capped.score, 55, "Hard cap must hold composite score at 55");

  // Semiconductor cross-asset gate: standalone tech sell-off without kinetic war asset confirmation
  const semiOnly = eng.computeFivePillarScore({
    signals: [],
    marketTape: [{ symbol: "TSM", price: 140, pct_change: -9.5, z_score: 3.5 }],
    theaters: [{ id: "east_asia", base_score: 30 }],
  });
  const semiConfirmed = eng.computeFivePillarScore({
    signals: [],
    marketTape: [
      { symbol: "TSM", price: 140, pct_change: -9.5, z_score: 3.5 },
      { symbol: "BZ=F", price: 96, pct_change: 5.5, z_score: 2.6 },
    ],
    theaters: [{ id: "east_asia", base_score: 30 }],
  });
  assert.ok(semiOnly.pillarMap.markets < semiConfirmed.pillarMap.markets, "Standalone semi drop must not trigger kinetic market stress alone");

  // J2 10-indicator I&W panel
  const j2 = eng.computeJ2Indicators({
    signals: [
      { title: "Embassy evacuated after tanker struck in Strait of Hormuz", channel: "CH-01", verification_status: "CONFIRMED" },
    ],
    marketTape: [{ symbol: "BZ=F", price: 95, pct_change: 6, z_score: 2.5 }],
    physicalSensors: { firms: { total_hotspots: 18, by_theater: { "ME-HORMUZ": { status: "SURGE" } } } },
  });
  assert.equal(j2.items.length, 10, "J2 watchlist must return 10 structured I&W indicators");
  assert.ok(j2.triggered >= 2, "Confirmed evacuation/chokepoint + FIRMS surge must trigger J2 indicators");
});

test("core/tactical-ops.ts: default EU/ME watchlist, safety check-in message, watchlist rendering, and crisis mode toggle", () => {
  const bodyClasses = new Set();
  const overlayClasses = new Set(["is-hidden"]);
  const overlayEl = {
    classList: {
      add: (c) => overlayClasses.add(c),
      remove: (c) => overlayClasses.delete(c),
      contains: (c) => overlayClasses.has(c),
    },
    innerHTML: "",
    querySelectorAll: () => [],
  };
  const watchlistEl = {
    innerHTML: "",
    querySelectorAll: () => [],
  };
  const { win } = loadBrowserScript("src/core/tactical-ops.ts", {
    document: {
      getElementById: (id) => (id === "crisis-mode-overlay" ? overlayEl : id === "watchlist-checkin-section" ? watchlistEl : null),
      addEventListener: () => {},
      querySelector: () => null,
      body: {
        classList: {
          add: (c) => bodyClasses.add(c),
          remove: (c) => bodyClasses.delete(c),
          contains: (c) => bodyClasses.has(c),
        },
      },
    },
  });

  const ops = win.WW3TacticalOps;
  assert.ok(ops, "WW3TacticalOps must attach to window");
  assert.deepEqual(Array.from(ops.loadRegionWatchlist()), ["EU-EAST", "ME-HORMUZ"], "Default watchlist prioritizes Europe & Middle East");

  ops.init({
    escapeHtml: (s) => String(s ?? ""),
    formatDualClockShort: () => "12:30Z / 21:30L",
    getLang: () => "en",
    getStateData: () => ({ theaters: [], signals: [] }),
    getOfflineProtocols: () => [
      {
        id: "grid_down",
        tagEn: "GRID DOWN",
        tagKo: "정전",
        titleEn: "Grid Down",
        titleKo: "정전",
        ruleEn: "Preserve phone battery",
        ruleKo: "배터리 절약",
        stepsEn: ["Enable low power mode"],
        stepsKo: ["저전력 모드"],
      },
    ],
    loadSavedSheltersForCard: () => [],
    loadEmergencyCardData: () => ({ household: "", rallyLocal: "", rallyFar: "", outContact: "", shelterNote: "", medicalNote: "" }),
    loadPlannerState: () => ({ people: 4, horizon: 14, housing: "apartment", unit: "metric" }),
    printOfflineEmergencyCard: () => {},
    switchTab: () => {},
  });

  const enMsg = ops.buildSafetyCheckinMessage("safe_shelter", "Berlin Mitte", false);
  assert.match(enMsg, /\[SAFE CHECK-IN\]/);
  assert.match(enMsg, /\(4P\)/);
  assert.match(enMsg, /Berlin Mitte/);
  assert.match(enMsg, /12:30Z \/ 21:30L/);

  const koMsg = ops.buildSafetyCheckinMessage("safe_home", "파주", true);
  assert.match(koMsg, /\[안전 확인\]/);
  assert.match(koMsg, /\(4인 가구\)/);

  ops.openCrisisMode("grid_down");
  assert.equal(overlayClasses.has("is-hidden"), false, "Crisis overlay should open");
  assert.equal(bodyClasses.has("is-crisis-blackout"), true, "Body should enter blackout mode");
  assert.match(overlayEl.innerHTML, /CRISIS · BLACKOUT MODE/);

  ops.closeCrisisMode();
  assert.equal(overlayClasses.has("is-hidden"), true, "Crisis overlay should close");
  assert.equal(bodyClasses.has("is-crisis-blackout"), false, "Body should exit blackout mode");

  ops.renderWatchlistCheckinSection();
  assert.match(watchlistEl.innerHTML, /PINNED REGION WATCHLIST/);
  assert.match(watchlistEl.innerHTML, /sms:\?&body=/);
});

test("i18n packs: DE, PL, and AR register required institutional keys", () => {
  const { win } = loadBrowserScript("i18n-eu.js");
  const meCode = fs.readFileSync(path.join(ROOT, "i18n-me.js"), "utf8");
  vm.runInNewContext(meCode, { window: win });

  for (const lang of ["de", "pl", "ar"]) {
    const pack = win.WW3_I18N_PACKS[lang];
    assert.ok(pack, `Locale pack ${lang} must exist`);
    for (const key of ["subtitle", "manifestoBtn", "crisisModeBtn", "tabMoreLabs"]) {
      assert.ok(pack[key] && pack[key].length > 0, `Locale ${lang} missing key: ${key}`);
    }
  }
});

test("core/formatters.ts: XSS escaping, dual clock, tier badges, and household normalization", () => {
  const { win } = loadBrowserScript("src/core/formatters.ts");
  const fmt = win.WW3Formatters;
  assert.ok(fmt, "WW3Formatters must attach to window");

  assert.equal(fmt.escapeHtml('<script>"alert"</script>'), "&lt;script&gt;&quot;alert&quot;&lt;/script&gt;");
  assert.equal(fmt.safeHref("javascript:alert(1)"), "");
  assert.equal(fmt.safeHref("data:text/html,<script>"), "");
  assert.equal(fmt.clamp(120, 0, 100), 100);
  assert.equal(fmt.formatSigned(3.45, "p"), "+3.5p");

  const clock = fmt.formatTimestamp("2026-12-15T12:30:00Z");
  assert.match(clock, /^12-15 12:30Z · \d{2}:\d{2}L$/);
  assert.match(fmt.formatDualClockShort("2026-12-15T12:30:00Z"), /^12:30Z \/ \d{2}:\d{2}L$/);

  assert.equal(fmt.getSourceTierMeta({ channel: "CH-05", source_name: "NATO" }, false).cls, "is-t1");
  assert.equal(fmt.getSourceTierMeta({ channel: "CH-01", source_name: "Reuters" }, true).cls, "is-t2");
  assert.equal(fmt.getSourceTierMeta({ channel: "CH-03", source_name: "ISW" }, false).cls, "is-t3");
  assert.equal(fmt.getSourceTierMeta({ channel: "CH-02", source_name: "Brent" }, false).cls, "is-t4");

  assert.deepEqual(
    JSON.parse(JSON.stringify(fmt.normalizeHouseholdProfile({ people: 99, horizon: 999, housing: "bunker", unit: "invalid" }, "us"))),
    { people: 8, horizon: 3, housing: "apartment", unit: "us" }
  );
});

test("core/loader.ts: exposes all lazy module loaders", () => {
  const { win } = loadBrowserScript("src/core/loader.ts");
  const loader = win.WW3Loader;
  assert.ok(loader, "WW3Loader must attach to window");
  for (const fn of [
    "ensureLeaflet",
    "ensureLightweightCharts",
    "ensureMapModule",
    "ensureSheltersModule",
    "ensureMarketDossierModule",
    "ensureWargameModule",
    "ensureCommunityModule",
    "ensureArsenalModule",
  ]) {
    assert.equal(typeof loader[fn], "function", `WW3Loader.${fn} must be a function`);
  }
});

test("core/i18n-base & data catalogs: expose expected global contracts", () => {
  const { win: w1 } = loadBrowserScript("src/core/i18n-base.ts");
  assert.ok(w1.WW3I18nBase?.I18N?.en && w1.WW3I18nBase?.I18N?.ko, "EN/KO base dictionaries must load");
  assert.ok(w1.WW3I18nBase?.THEATER_LABELS?.en && w1.WW3I18nBase?.CHANNEL_BADGES?.en?.["CH-01"] && w1.WW3I18nBase?.CHANNEL_BADGES?.ko?.["CH-01"]);

  const { win: w2 } = loadBrowserScript("src/data/readiness-catalog.ts");
  assert.ok(Array.isArray(w2.WW3ReadinessCatalog?.OFFLINE_FIRST10_PROTOCOLS), "Offline protocols must be an array");
  assert.ok(w2.WW3ReadinessCatalog.OFFLINE_FIRST10_PROTOCOLS.length >= 4, "Must include at least 4 offline protocols");
  assert.ok(Array.isArray(w2.WW3ReadinessCatalog?.PREP_ZERO_COST_ACTIONS) && w2.WW3ReadinessCatalog.PREP_ZERO_COST_ACTIONS.length >= 4);

  const { win: w3 } = loadBrowserScript("src/data/domain-presets.ts");
  assert.ok(Array.isArray(w3.WW3DomainPresets?.SIM_COMBO_PRESETS) && w3.WW3DomainPresets.SIM_COMBO_PRESETS.length >= 3);
  assert.ok(Array.isArray(w3.WW3DomainPresets?.FALLBACK_THINK_TANK_REPORTS) && w3.WW3DomainPresets.FALLBACK_THINK_TANK_REPORTS.length >= 4);
  assert.ok(w3.WW3DomainPresets?.THEATER_PEEK_META && Object.keys(w3.WW3DomainPresets.THEATER_PEEK_META).length >= 4);
});

test("features/reports & features/ai-analyst: attach APIs and normalize fallback reports", () => {
  const { win: wData } = loadBrowserScript("src/data/domain-presets.ts");
  const { win: wI18n } = loadBrowserScript("src/core/i18n-base.ts");
  const sharedWin = {
    WW3DomainPresets: wData.WW3DomainPresets,
    WW3I18nBase: wI18n.WW3I18nBase,
  };

  let gridProps = null;
  let readerProps = null;
  let filterBarCount = 0;
  const { win: wRep } = loadBrowserScript("src/features/reports.ts", {
    window: sharedWin,
    mountReportsSyncStatus: () => {},
    mountReportsSummaryStrip: () => {},
    mountReportsFilterBar: () => { filterBarCount++; },
    mountReportsGrid: (_host, props) => { gridProps = props; },
    mountReportReader: (_host, props) => { readerProps = props; },
  });
  const repApi = wRep.WW3Reports;
  assert.ok(repApi, "WW3Reports must attach to window");
  for (const fn of ["init", "fetchLiveReports", "renderReports", "selectReportById", "resetReportsFilters", "getNormalizedReports"]) {
    assert.equal(typeof repApi[fn], "function", `WW3Reports.${fn} must be a function`);
  }
  const normalized = repApi.getNormalizedReports(wData.WW3DomainPresets.FALLBACK_THINK_TANK_REPORTS);
  assert.ok(Array.isArray(normalized) && normalized.length >= 4, "Fallback think-tank reports must normalize cleanly");
  assert.ok(typeof normalized[0]._normTh === "string" && typeof normalized[0]._hay === "string", "Normalized report must include _normTh and _hay");

  const repNodes = {
    "reports-grid": {},
    "reports-org-filters": {},
    "reports-theater-filters": {},
    "reports-topic-filters": {},
    "reports-summary-strip": {},
    "reports-sync-status": { className: "" },
    "reports-count-badge": { textContent: "" },
    "reports-showing-count": { textContent: "" },
    "report-reader": {},
  };
  const repState = {
    lang: "en",
    data: { think_tank_reports: wData.WW3DomainPresets.FALLBACK_THINK_TANK_REPORTS },
    reportsFilterOrg: "all",
    reportsFilterTheater: "all",
    reportsFilterTopic: "all",
    reportsFilterRecent7d: false,
    reportsSavedOnly: false,
    reportsSearch: "",
    reportsSort: "latest",
  };
  repApi.init({ state: repState, el: (id) => repNodes[id] || null });
  repApi.renderReports();
  assert.equal(filterBarCount, 3, "Reports must mount org, theater, and topic filter bars");
  assert.ok(gridProps && gridProps.reports.length >= 4, "Reports must mount grid island with fallback reports");
  assert.ok(readerProps && readerProps.report && readerProps.report._rid === gridProps.reports[0]._rid, "Reports must mount reader island for selected report");
  assert.equal(repApi.toggleReportBookmark(gridProps.reports[0]._rid), true, "Bookmark toggle should save report");

  const { win: wAi } = loadBrowserScript("src/features/ai-analyst.ts", { window: sharedWin });
  const aiApi = wAi.WW3AiAnalyst;
  assert.ok(aiApi, "WW3AiAnalyst must attach to window");
  for (const fn of ["init", "renderAiStaticChrome", "loadAiBriefing", "submitAiQuestion", "renderEmbassyMonitor", "initAiAnalyst"]) {
    assert.equal(typeof aiApi[fn], "function", `WW3AiAnalyst.${fn} must be a function`);
  }
});

test("features/war-markets & features/readiness-planner: attach APIs and sync household profile", () => {
  const { win: wData } = loadBrowserScript("src/data/domain-presets.ts");
  const { win: wCat } = loadBrowserScript("src/data/readiness-catalog.ts");
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const sharedWin = {
    WW3DomainPresets: wData.WW3DomainPresets,
    WW3ReadinessCatalog: wCat.WW3ReadinessCatalog,
    WW3Formatters: wFmt.WW3Formatters,
    addEventListener: () => {},
  };

  const { win: wWm } = loadBrowserScript("src/features/war-markets.ts", { window: sharedWin });
  assert.ok(wWm.WW3WarMarkets, "WW3WarMarkets must attach to window");
  for (const fn of ["init", "getTickerDiscussionCount", "refreshMarketDiscussionBadges", "renderWarMarketsBoard"]) {
    assert.equal(typeof wWm.WW3WarMarkets[fn], "function", `WW3WarMarkets.${fn} must be a function`);
  }

  const { win: wRp } = loadBrowserScript("src/features/readiness-planner.ts", {
    window: sharedWin,
    mountUnifiedHouseholdBar: () => {},
    mountReadinessPlannerIsland: () => {},
  });
  const rp = wRp.WW3ReadinessPlanner;
  assert.ok(rp, "WW3ReadinessPlanner must attach to window");
  const mockState = { lang: "en", prepPlanner: null, prepHouseholdSize: 2, supplies: null };
  rp.init({
    state: mockState,
    detectDefaultUnit: wFmt.WW3Formatters.detectDefaultUnit,
    normalizeHouseholdProfile: wFmt.WW3Formatters.normalizeHouseholdProfile,
  });
  const saved = rp.savePlannerState({ people: 5, horizon: 14, housing: "house", unit: "metric" });
  assert.equal(saved.people, 5);
  assert.equal(saved.horizon, 14);
  assert.equal(mockState.prepHouseholdSize, 5, "Saving planner state must sync prepHouseholdSize");
});

test("features/survival-prep & features/simulator: attach APIs and map score to readiness stage", () => {
  const { win: wCat } = loadBrowserScript("src/data/readiness-catalog.ts");
  const sharedWin = { WW3ReadinessCatalog: wCat.WW3ReadinessCatalog };

  const { win: wSp } = loadBrowserScript("src/features/survival-prep.ts", { window: sharedWin });
  const sp = wSp.WW3SurvivalPrep;
  assert.ok(sp, "WW3SurvivalPrep must attach to window");
  for (const fn of ["init", "getEffectiveMarket", "getStageForScore", "openPrepGearDossier", "detectActiveThreatAlerts", "renderSurvivalPrep"]) {
    assert.equal(typeof sp[fn], "function", `WW3SurvivalPrep.${fn} must be a function`);
  }
  assert.equal(sp.getStageForScore(15), 1, "Low score should map to Stage 1");
  assert.equal(sp.getStageForScore(85), 5, "Critical score should map to Stage 5");

  let impactProps = null;
  let filterCalls = [];
  let listProps = null;
  const { win: wSim } = loadBrowserScript("src/features/simulator.ts", {
    window: sharedWin,
    mountSimImpactDashboard: (_host, props) => { impactProps = props; },
    mountSimFilterBar: (_host, props) => { filterCalls.push(props); },
    mountScenarioList: (_host, props) => { listProps = props; },
  });
  const sim = wSim.WW3Simulator;
  assert.ok(sim, "WW3Simulator must attach to window");
  for (const fn of ["init", "renderSimImpactDashboard", "renderSimulator"]) {
    assert.equal(typeof sim[fn], "function", `WW3Simulator.${fn} must be a function`);
  }

  const nodes = {
    "sim-base-val": { textContent: "" },
    "sim-proj-val": { textContent: "" },
    "sim-active-count": { textContent: "" },
    "sim-diff-badge": { textContent: "", className: "" },
    "sim-impact-dashboard": {},
    "sim-tier-filters": {},
    "sim-theater-filters": {},
    "scenario-list": {},
  };
  const simState = {
    lang: "en",
    data: {
      what_if_scenarios: [
        { id: "sc1", title: "Hormuz Mine", delta: 8.5, tier: "near_term", theater_id: "middle_east" },
        { id: "sc2", title: "Diplomatic Truce", delta: -4.0, tier: "deescalation", theater_id: "eastern_europe" },
      ],
      theaters: [{ id: "middle_east", name: "Middle East", score: 62.4 }],
    },
    simTierFilter: "near_term",
    simTheaterFilter: "ALL",
    selectedScenarios: new Set(),
    customScenarios: [{ id: "c1", title: "Custom Shock", delta: 5.0, selected: true }],
  };
  let renderedCount = 0;
  let syncedCount = 0;
  sim.init({
    state: simState,
    el: (id) => nodes[id] || null,
    computeSimulationProjection: () => ({
      baseScore: 42.0, projScore: 47.0, activeCount: 1, effectiveDelta: 5.0, hasSim: true,
      hardCap: 55, capApplied: false, uncappedProj: 47.0, capUnlockedBySim: false,
      cascadeBonus: 0, linearDelta: 5.0, rawDelta: 5.0, cascadeReasonsKo: [], cascadeReasonsEn: [],
      pillarsBase: {}, pillarsProjected: {}, baseProb: 18.0, projProb: 22.0, baseStage: 2, projStage: 3,
      marketShocks: {
        brent: { current: 80, projected: 88, pct: 10 },
        krw: { current: 1350, projected: 1390, pct: 3 },
        gold: { current: 2400, projected: 2520, pct: 5 },
        vix: { current: 18, projected: 24, pts: 6 },
      },
    }),
    renderAll: () => { renderedCount++; },
    syncUrlState: () => { syncedCount++; },
  });
  sim.renderSimulator();
  assert.equal(nodes["sim-base-val"].textContent, "42.0%");
  assert.equal(nodes["sim-proj-val"].textContent, "47.0%");
  assert.equal(nodes["sim-active-count"].textContent, "1 active");
  assert.equal(nodes["sim-diff-badge"].textContent, "+5.0p");
  assert.ok(impactProps && impactProps.proj.projStage === 3, "Simulator must mount ImpactDashboard island");
  assert.equal(filterCalls.length, 2, "Simulator must mount tier & theater filter bars");
  assert.equal(listProps.scenarios.length, 1, "Tier filter must narrow scenario list to near_term");
  listProps.onTogglePreset("sc1", true);
  assert.equal(simState.selectedScenarios.has("sc1"), true);
  assert.equal(renderedCount, 1);
  assert.equal(syncedCount, 1);
  listProps.onRemoveCustom("c1");
  assert.equal(simState.customScenarios.length, 0);
});

test("features/signals: attaches API, infers market linkage, and cleans signal summaries", () => {
  const { win: wI18n } = loadBrowserScript("src/core/i18n-base.ts");
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const sharedWin = {
    WW3I18nBase: wI18n.WW3I18nBase,
    WW3Formatters: wFmt.WW3Formatters,
  };

  const { win: wSig } = loadBrowserScript("src/features/signals.ts", { window: sharedWin });
  const sigApi = wSig.WW3Signals;
  assert.ok(sigApi, "WW3Signals must attach to window");
  for (const fn of ["init", "inferSignalMarket", "cleanSignalSummary", "buildSignalCardHtml", "bindCiteButtons", "renderTrendingTopics", "renderSignals", "normalizeReportTheater"]) {
    assert.equal(typeof sigApi[fn], "function", `WW3Signals.${fn} must be a function`);
  }
  const mkt = sigApi.inferSignalMarket({ title: "Strait of Hormuz tanker disrupted", theater: "ME-HORMUZ" });
  assert.ok(mkt && typeof mkt.sym === "string", "Hormuz signal must map to a market symbol");
  assert.equal(sigApi.normalizeReportTheater("EA-TAIWAN"), "EA-STRAIT");
  assert.equal(sigApi.normalizeReportTheater("CYBER-SEA"), "CYBER-GRID");
});

test("Step 7 modules: overview-hero, live-telemetry & civilian-brief attach APIs and pure helpers", () => {
  const { win: wI18n } = loadBrowserScript("src/core/i18n-base.ts");
  const { win: wData } = loadBrowserScript("src/data/domain-presets.ts");
  const { win: wCat } = loadBrowserScript("src/data/readiness-catalog.ts");
  const sharedWin = {
    WW3I18nBase: wI18n.WW3I18nBase,
    WW3DomainPresets: wData.WW3DomainPresets,
    WW3ReadinessCatalog: wCat.WW3ReadinessCatalog,
  };

  const { win: wHero } = loadBrowserScript("src/features/overview-hero.ts", { window: sharedWin });
  const heroApi = wHero.WW3OverviewHero;
  assert.ok(heroApi, "WW3OverviewHero must attach to window");
  for (const fn of ["init", "renderPillarBreakdown", "renderHero", "buildMiniSparklineSvg", "renderTopDrivers", "renderCrowdMeter", "renderMarkers", "renderTrendSparkline"]) {
    assert.equal(typeof heroApi[fn], "function", `WW3OverviewHero.${fn} must be a function`);
  }
  assert.equal(heroApi.THEATER_CODE_TO_ZONE["ME-HORMUZ"], "middle_east");
  const spark = heroApi.buildMiniSparklineSvg([10, 15, 20], "#ef4444");
  assert.match(spark, /<svg[\s\S]*<polyline/);

  const { win: wTel } = loadBrowserScript("src/core/live-telemetry.ts", { window: sharedWin });
  const telApi = wTel.WW3LiveTelemetry;
  assert.ok(telApi, "WW3LiveTelemetry must attach to window");
  for (const fn of ["init", "fireBreakingAlert", "toggleBreakingAlerts", "updateDocumentTitle", "isWeekendMarketClosed", "apply24x7Tick", "pollLiveMarketsAndData", "pollLiveIntel", "pollLiveSensors"]) {
    assert.equal(typeof telApi[fn], "function", `WW3LiveTelemetry.${fn} must be a function`);
  }
  assert.equal(telApi.isWeekendMarketClosed(new Date("2026-12-19T12:00:00Z")), true, "Saturday UTC must be weekend closed");
  assert.equal(telApi.isWeekendMarketClosed(new Date("2026-12-16T12:00:00Z")), false, "Wednesday UTC must be market open");

  const { win: wCiv } = loadBrowserScript("src/features/civilian-brief.ts", { window: sharedWin });
  const civApi = wCiv.WW3CivilianBrief;
  assert.ok(civApi, "WW3CivilianBrief must attach to window");
  for (const fn of ["init", "renderCivilianClarityBrief", "renderReadinessQuickCheck", "renderReturnToTodayBanner", "openManifestoModal"]) {
    assert.equal(typeof civApi[fn], "function", `WW3CivilianBrief.${fn} must be a function`);
  }
});

test("PWA, Vite entrypoint & HTML contract: index.html mounts /src/main.ts and bundles all core modules", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  for (const hook of [
    'id="btn-crisis-mode"',
    'id="lang-menu"',
    'id="tabs-more-menu"',
    'id="prep-profile-summary-bar"',
    'id="watchlist-checkin-section"',
    'id="crisis-mode-overlay"',
    'src="/src/main.ts"',
  ]) {
    assert.ok(html.includes(hook), `index.html must include ${hook}`);
  }

  const mainTs = fs.readFileSync(path.join(ROOT, "src/main.ts"), "utf8");
  for (const mod of [
    "../styles.css",
    "../theme-institutional.css",
    "./styles/responsive-shell.css",
    "./core/score-engine",
    "./core/i18n-base",
    "../i18n-eu.js",
    "../i18n-me.js",
    "./core/formatters",
    "./core/loader",
    "./data/readiness-catalog",
    "./data/domain-presets",
    "./core/funnel-telemetry",
    "./core/sim-engine",
    "./core/route-share",
    "./core/tactical-chrome",
    "./core/app-shell",
    "./core/app-events",
    "./features/reports",
    "./features/ai-analyst",
    "./features/market-tape",
    "./features/war-markets",
    "./features/readiness-planner",
    "./features/survival-prep",
    "./features/simulator",
    "./features/signals",
    "./core/live-score",
    "./core/live-telemetry",
    "./features/overview-hero",
    "./features/overview-theaters",
    "./features/comm-bridge",
    "./features/civilian-brief",
    "./features/pro-waitlist",
    "./core/tactical-ops",
    "./app",
    "../sw-register.js",
  ]) {
    assert.ok(mainTs.includes(mod), `src/main.ts must import ${mod}`);
  }
});

test("Vite dist build contract (when dist/ exists): hashed split chunks, Preact islands chunk, auto-versioned sw.js & runtime static files", () => {
  const distDir = path.join(ROOT, "dist");
  if (!fs.existsSync(distDir)) return;

  const distHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
  for (const chunk of ["index", "islands", "i18n", "data-catalogs", "features"]) {
    assert.match(distHtml, new RegExp(`["']/assets/${chunk}-[A-Za-z0-9_-]+\\.js["']`), `dist/index.html must reference split chunk ${chunk}`);
  }
  assert.match(distHtml, /["']\/assets\/index-[A-Za-z0-9_-]+\.css["']/, "dist/index.html must reference content-hashed CSS bundle");

  const distSw = fs.readFileSync(path.join(distDir, "sw.js"), "utf8");
  assert.match(distSw, /ww3-shell-[a-f0-9]{8}/, "dist/sw.js must use auto-generated 8-char build hash cache name");
  for (const chunk of ["index", "islands", "i18n", "data-catalogs", "features"]) {
    assert.match(distSw, new RegExp(`/assets/${chunk}-[A-Za-z0-9_-]+\\.js`), `dist/sw.js must precache split chunk ${chunk}`);
  }
  assert.match(distSw, /\/assets\/index-[A-Za-z0-9_-]+\.css/, "dist/sw.js must precache hashed CSS bundle");

  for (const rel of [
    "manifest.json",
    "robots.txt",
    "sitemap.xml",
    "map.js",
    "shelters.js",
    "market-dossier.js",
    "wargame.js",
    "community.js",
    "arsenal.js",
    "data/tension.json",
    "data/supplies.json",
    "icons/icon-192.png",
  ]) {
    assert.ok(fs.existsSync(path.join(distDir, rel)), `dist/ must include runtime asset ${rel}`);
  }
});

test("api/og.js: parseSimCardParams clamps metrics and filters allowed scenarios", async () => {
  const { parseSimCardParams } = await import("../api/og.js");
  const params = new URLSearchParams({
    mode: "sim",
    base: "42.4",
    score: "150",
    prob: "38.5",
    stage: "9",
    brent: "18.5",
    krw: "-99",
    gold: "8.0",
    vix: "11.5",
    cap: "1",
    s: "hormuz_tanker_standoff,direct_clash,<script>,hormuz_tanker_standoff",
  });
  const parsed = parseSimCardParams(params);
  assert.equal(parsed.base, 42.4);
  assert.equal(parsed.score, 100);
  assert.equal(parsed.delta, 57.6);
  assert.equal(parsed.stage, 5);
  assert.equal(parsed.brent, 18.5);
  assert.equal(parsed.krw, -30);
  assert.equal(parsed.capUnlocked, true);
  assert.deepEqual(parsed.scenarios, ["Hormuz Tanker Standoff", "Great-Power Direct Clash"]);
});

test("features/pro-waitlist.ts & survival-prep.ts: waitlist payload sanitization and affiliate disclosure switching", () => {
  const { win: wWl } = loadBrowserScript("src/features/pro-waitlist.ts");
  const wl = wWl.WW3ProWaitlist;
  assert.ok(wl, "WW3ProWaitlist must attach to window");
  const clean = wl.sanitizeWaitlistInput({
    features: ["j2_alerts", "invalid_feat", "calm_digest", "j2_alerts"],
    wtpTier: "99_yr",
    email: "  user@example.com  ",
    note: "  Need   Sunday   brief  ",
  });
  assert.deepEqual(Array.from(clean.features), ["j2_alerts", "calm_digest"]);
  assert.equal(clean.wtpTier, "99_yr");
  assert.equal(clean.email, "user@example.com");
  assert.equal(clean.note, "Need Sunday brief");
  const msg = wl.buildWaitlistMessage(clean);
  assert.match(msg, /^\[PRO_WAITLIST\] tier=99_yr \| features=j2_alerts,calm_digest \| note=Need Sunday brief$/);
  wl.saveWaitlistSubmission({ ...clean, savedAt: "2026-12-15T00:00:00Z", synced: true });
  const loaded = wl.loadWaitlistSubmission();
  assert.equal(loaded.wtpTier, "99_yr");
  assert.equal(loaded.synced, true);

  const { win: wCat } = loadBrowserScript("src/data/readiness-catalog.ts");
  const { win: wSp } = loadBrowserScript("src/features/survival-prep.ts", {
    window: { WW3ReadinessCatalog: wCat.WW3ReadinessCatalog },
  });
  const sp = wSp.WW3SurvivalPrep;
  const neutral = sp.buildPrepDisclosureText({ amazon_tag: "", coupang_lptag: "" }, false);
  assert.equal(neutral.hasAffiliate, false);
  assert.match(neutral.text, /no sponsored placements/i);
  const activeEn = sp.buildPrepDisclosureText({ amazon_tag: "ww3prep-20", coupang_lptag: "" }, false);
  assert.equal(activeEn.hasAffiliate, true);
  assert.match(activeEn.text, /Amazon Associates/);
  const activeKo = sp.buildPrepDisclosureText({ amazon_tag: "", coupang_lptag: "AF12345" }, true);
  assert.equal(activeKo.hasAffiliate, true);
  assert.match(activeKo.text, /쿠팡 파트너스/);
});

test("core/funnel-telemetry.ts & api/funnel.js: strips PII, dispatches same-origin beacon, and validates edge payloads", async () => {
  const { validateFunnelPayload } = await import("../api/funnel.js");
  const valid = validateFunnelPayload({
    event: "pro_waitlist_submit",
    props: { tier: "99_yr", featureCount: 3, lang: "ko", email: "pii@example.com", ip: "1.2.3.4" },
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.event, "pro_waitlist_submit");
  assert.deepEqual(valid.props, { tier: "99_yr", featureCount: 3, lang: "ko" });
  assert.equal(validateFunnelPayload({ event: "evil_event", props: {} }).ok, false);
  assert.equal(validateFunnelPayload(null).ok, false);

  const beacons = [];
  const { win } = loadBrowserScript("src/core/funnel-telemetry.ts", {
    window: { location: { protocol: "https:", search: "" } },
    navigator: {
      onLine: true,
      language: "en-US",
      sendBeacon: (url, body) => {
        beacons.push({ url, body: String(body) });
        return true;
      },
    },
    document: {
      documentElement: { lang: "en" },
      getElementById: () => null,
      addEventListener: () => {},
      querySelector: () => null,
      body: { classList: { add: () => {}, remove: () => {}, contains: () => false } },
    },
  });
  const fn = win.WW3Funnel;
  assert.ok(fn, "WW3Funnel must attach to window");

  const rec = fn.track("pro_waitlist_submit", {
    tier: "99_yr",
    featureCount: 3,
    email: "secret@example.com",
    note: "private address",
  });
  assert.ok(rec, "Allowed event must be recorded");
  assert.deepEqual(JSON.parse(JSON.stringify(rec.props)), { tier: "99_yr", featureCount: 3 }, "PII fields must be stripped");
  assert.equal(fn.track("unknown_event", { tab: "overview" }), null, "Unknown events must be ignored");

  fn.track("pro_waitlist_open", { action: "modal_open" });
  fn.track("pro_waitlist_open", { action: "modal_open" });
  fn.track("sim_share", { action: "og_card_preview" });
  fn.track("tab_view", { tab: "overview" });
  fn.track("tab_view", { tab: "overview" });
  fn.track("crisis_mode_open", { action: "header_btn" });

  assert.equal(beacons.length, 6, "tab_view beacon must dedupe per tab per session while conversion events always fire");
  assert.equal(beacons[0].url, "/api/funnel");
  const firstPayload = JSON.parse(beacons[0].body);
  assert.equal(firstPayload.event, "pro_waitlist_submit");
  assert.equal(firstPayload.props.lang, "en");
  assert.equal(firstPayload.props.email, undefined);

  fn.setBeaconEnabled(false);
  assert.equal(fn.isBeaconEnabled(), false);
  fn.track("sim_share", { action: "url_copy" });
  assert.equal(beacons.length, 6, "Disabled beacon must not dispatch");

  const rates = fn.getConversionRates();
  assert.equal(rates.proOpens, 2);
  assert.equal(rates.proSubmits, 1);
  assert.equal(rates.proSubmitRatePct, 50);
  assert.equal(rates.simShares, 2);
  assert.equal(rates.crisisModeOpens, 1);

  fn.reset();
  assert.equal(fn.getConversionRates().totalEvents, 0);
});

test("core/sim-engine.ts, route-share.ts & tactical-chrome.ts: projection cascade, routing/share URL, and SFX toggle", () => {
  const { win: wData } = loadBrowserScript("src/data/domain-presets.ts");
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const sharedWin = { WW3DomainPresets: wData.WW3DomainPresets };

  const { win: wSim } = loadBrowserScript("src/core/sim-engine.ts", { window: sharedWin });
  const simEng = wSim.WW3SimEngine;
  assert.ok(simEng, "WW3SimEngine must attach to window");
  const simState = {
    data: {
      overall: { score: 45, hard_cap: 55, pillar_map: { fronts: 12, superpower: 8, intel: 10, markets: 9, diplomacy: 6 } },
      what_if_scenarios: [
        { id: "s1", title: "Hormuz Closure", delta: 8, theater_id: "middle_east", market_shocks: { brent_pct: 18, krw_pct: 4, gold_pct: 5, vix_pts: 8 } },
        { id: "s2", title: "Taiwan Blockade", delta: 7, theater_id: "east_asia", unlocks_cap: false },
      ],
      market_tape: [{ symbol: "BZ=F", price: 80 }],
    },
    selectedScenarios: new Set(["s1", "s2"]),
    customScenarios: [{ id: "c1", title: "Cyber", delta: 3, selected: true, superpower: false, impactType: "global" }],
  };
  simEng.init({ state: simState, clamp: wFmt.WW3Formatters.clamp, getStageForScore: (s) => (s >= 50 ? 3 : 2) });
  const proj = simEng.computeSimulationProjection();
  assert.equal(proj.hasSim, true);
  assert.equal(proj.activeCount, 3);
  assert.ok(proj.cascadeBonus > 0, "Multi-theater positive scenarios must trigger cascade bonus");
  assert.equal(proj.capApplied, true, "Hard cap must apply when no superpower/unlocks_cap trigger is active");
  assert.equal(proj.projScore, 55);
  assert.equal(simEng.getTheaterScenarioBoost("middle_east"), 8);
  assert.match(simEng.serializeCustomScenariosParam(), /^c1\|Cyber\|3\|1\|0\|global$/);

  const { win: wRoute } = loadBrowserScript("src/core/route-share.ts", {
    window: { location: { origin: "https://where-is-ww3.vercel.app", pathname: "/prep", search: "" } },
  });
  const rs = wRoute.WW3RouteShare;
  assert.ok(rs, "WW3RouteShare must attach to window");
  assert.equal(rs.resolveTabFromLocation(), "prep");
  rs.init({
    state: { lang: "en", activeTab: "simulator", selectedScenarios: new Set(["s1"]), customScenarios: [], data: simState.data },
    el: () => null,
    formatSigned: wFmt.WW3Formatters.formatSigned,
    formatTimestamp: wFmt.WW3Formatters.formatTimestamp,
    formatDistanceToOutbreak: (s) => `${(100 - s).toFixed(1)} PTS TO WW3`,
    getVerdictForScore: () => ["DEFCON 3", "Regional escalation"],
    computeSimulationProjection: () => proj,
    serializeCustomScenariosParam: () => "",
  });
  const shareUrl = rs.buildShareUrl(true);
  assert.match(shareUrl, /tab=simulator/);
  assert.match(shareUrl, /s=s1/);
  assert.match(rs.buildShareSummaryText(), /What-If \[Hormuz Closure\]/);

  const { win: wChrome } = loadBrowserScript("src/core/tactical-chrome.ts");
  const chrome = wChrome.WW3TacticalChrome;
  assert.ok(chrome, "WW3TacticalChrome must attach to window");
  const chromeState = { lang: "en", activeTab: "overview", sfxEnabled: false, alertsEnabled: false };
  chrome.init({
    state: chromeState,
    sfxStorageKey: "ww3-sfx-enabled",
    signalUiRef: { visibleIds: [] },
    el: () => null,
    escapeHtml: wFmt.WW3Formatters.escapeHtml,
    switchTab: () => {},
    selectSignalById: () => {},
    selectReportById: () => {},
    renderEmbassyMonitor: () => {},
  });
  chrome.toggleTacticalSfx();
  assert.equal(chromeState.sfxEnabled, true, "toggleTacticalSfx must flip sfxEnabled");
});

test("features/overview-theaters.ts & comm-bridge.ts: delta strip, warroom sensors, J2 I&W, and comm feed adapter", () => {
  const { win: wData } = loadBrowserScript("src/data/domain-presets.ts");
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const { win: wEng } = loadBrowserScript("src/core/score-engine.ts");
  const sharedWin = {
    WW3DomainPresets: wData.WW3DomainPresets,
    WW3ScoreEngine: wEng.WW3ScoreEngine,
  };

  const { win: wOt } = loadBrowserScript("src/features/overview-theaters.ts", { window: sharedWin });
  const ot = wOt.WW3OverviewTheaters;
  assert.ok(ot, "WW3OverviewTheaters must attach to window");

  const nodes = {
    "today-delta-strip": { innerHTML: "", classList: { remove: () => {}, add: () => {}, contains: () => false } },
    "overview-sensor-strip": { innerHTML: "" },
    "overview-theater-strip": { innerHTML: "", querySelectorAll: () => [] },
    "j2-iw-grid": { innerHTML: "", classList: { contains: () => false } },
    "j2-iw-summary": { textContent: "", className: "" },
    "j2-iw-title": { textContent: "" },
    "btn-toggle-j2-iw": { textContent: "", setAttribute: () => {} },
  };
  const sampleData = {
    overall: { score: 48.2, delta_24h: 2.4, top_drivers: [{ title: "Hormuz tanker escort" }] },
    theaters: [
      { id: "middle_east", code: "ME-HORMUZ", name: "Middle East", name_ko: "중동", score: 68.5, delta_24h: 3.2 },
      { id: "eastern_europe", code: "EU-EAST", name: "Eastern Europe", name_ko: "동유럽", score: 54.0, delta_24h: 1.0 },
    ],
    signals: [
      { id: "s1", title: "Hormuz escort deployed", channel: "CH-01", theater: "ME-HORMUZ", impact: "HIGH", verification_status: "CONFIRMED", timestamp: "2026-12-15T10:00:00Z" },
      { id: "s2", title: "Brent tape", channel: "CH-02", theater: "GLOBAL", impact: "LOW" },
    ],
    market_tape: [{ symbol: "BZ=F", label: "Brent", price: 84.2, pct_change: 4.5, category: "energy" }],
    seismic_events: [],
    physical_sensors: { firms: { ok: true, total_hotspots: 12, total_high_frp: 3 } },
  };
  ot.init({
    state: { lang: "en", data: sampleData, sseConnected: true, flashTelemetry: { adsb_mil: { ok: true, total_military: 42, alert_level: "ELEVATED" } } },
    el: (id) => nodes[id] || null,
    tacIcon: () => "",
    escapeHtml: wFmt.WW3Formatters.escapeHtml,
    clamp: wFmt.WW3Formatters.clamp,
    formatSigned: wFmt.WW3Formatters.formatSigned,
    formatRelativeTime: () => "5m ago",
    getTheaterScenarioBoost: () => 0,
    buildMiniSparklineSvg: () => "",
    renderMarkers: () => {},
    renderTrendingTopics: () => {},
    renderSignals: () => {},
    switchTab: () => {},
    ZONE_TO_THEATER_CODE: { middle_east: "ME-HORMUZ" },
    WW3Loader: { ensureMapModule: () => Promise.resolve() },
  });
  ot.renderTodayDeltaStrip();
  assert.match(nodes["today-delta-strip"].innerHTML, /\+2\.4p/);
  assert.match(nodes["today-delta-strip"].innerHTML, /Middle East 68\.5/);
  ot.renderOverviewWarRoom();
  assert.match(nodes["overview-sensor-strip"].innerHTML, /42 Airborne/);
  assert.match(nodes["overview-theater-strip"].innerHTML, /middle_east/);
  ot.renderJ2Watchlist();
  assert.match(nodes["j2-iw-grid"].innerHTML, /j2-iw-card/);

  const { win: wCb } = loadBrowserScript("src/features/comm-bridge.ts", { window: sharedWin });
  const cb = wCb.WW3CommBridge;
  assert.ok(cb, "WW3CommBridge must attach to window");
  const hudNode = { innerHTML: "", querySelectorAll: () => [], querySelector: () => null };
  cb.init({
    state: { lang: "en", data: sampleData },
    el: (id) => (id === "comm-hud-bar" ? hudNode : null),
    escapeHtml: wFmt.WW3Formatters.escapeHtml,
    safeHref: wFmt.WW3Formatters.safeHref,
    cleanSignalSummary: (s) => String(s || ""),
    theaterLabel: (c) => c,
    getDefconLevel: () => 3,
    switchTab: () => {},
  });
  const feed = cb.getBriefingFeedData();
  assert.equal(feed.signals.length, 1, "CH-02 market ticks must be filtered out of briefing feed");
  assert.ok(feed.reports.length >= 1, "Fallback think-tank reports must populate briefing feed");
  const attach = cb.getComposerAttachables();
  assert.equal(attach.markets.length, 1);
  cb.renderCommHud();
  assert.match(hudNode.innerHTML, /DEFCON 3/);
});

test("core/live-score.ts & features/market-tape.ts: price formatting, tape patching, driver dedup, and live score recalculation", () => {
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const { win: wEng } = loadBrowserScript("src/core/score-engine.ts");
  const { win: wMt } = loadBrowserScript("src/features/market-tape.ts");
  const mt = wMt.WW3MarketTape;
  assert.ok(mt, "WW3MarketTape must attach to window");

  assert.equal(mt.formatMarketPrice({ symbol: "KRW=X", price: 1385.4 }), "₩1,385");
  assert.equal(mt.formatMarketPrice({ symbol: "8035.T", price: 24500 }), "¥24,500");
  assert.equal(mt.formatMarketPrice({ symbol: "BA.L", unit: "gbp_p", price: 1345 }), "£13.45");
  assert.equal(mt.formatMarketPrice({ symbol: "^VIX", price: 21.45 }), "21.45");
  assert.equal(mt.formatMarketPrice({ symbol: "BTC-USD", price: 94210.8 }), "$94,211");
  assert.equal(mt.formatMarketPrice({ symbol: "BZ=F", price: 82.3 }), "$82.30");

  const patched = [];
  const tapeWrap = {
    dataset: { lang: "" },
    innerHTML: "",
    _syms: [],
    querySelectorAll: () => tapeWrap._syms,
    querySelector: (sel) => (tapeWrap._syms.some((s) => sel.includes(s)) ? {} : null),
  };
  const tapeQuotes = [
    { symbol: "BZ=F", label: "Brent Crude Oil", label_ko: "브렌트유", price: 85.4, pct_change: 3.2 },
    { symbol: "^SOX", label: "PHLX Semiconductor Index (SOX)", label_ko: "필라델피아 반도체 지수 (SOX)", price: 5120.5, pct_change: -1.4 },
  ];
  mt.init({
    state: { lang: "en", data: { market_tape: tapeQuotes }, flashSymbols: new Map([["BZ=F", "up"]]) },
    el: (id) => (id === "market-tape" ? tapeWrap : null),
    escapeHtml: wFmt.WW3Formatters.escapeHtml,
    patchSingleQuoteInDom: (q, dir) => patched.push({ sym: q.symbol, dir }),
  });
  mt.renderMarketTape();
  assert.match(tapeWrap.innerHTML, /data-ticker-sym="BZ=F"/);
  assert.match(tapeWrap.innerHTML, /tick-flash-up/);
  assert.match(tapeWrap.innerHTML, />SOX</);

  tapeWrap._syms = ["BZ=F", "^SOX"];
  mt.renderMarketTape();
  assert.equal(patched.length, 2, "Matching symbol list & lang must patch quotes in place");
  assert.deepEqual(patched[0], { sym: "BZ=F", dir: "up" });

  const { win: wLs } = loadBrowserScript("src/core/live-score.ts", {
    window: { WW3ScoreEngine: wEng.WW3ScoreEngine },
  });
  const ls = wLs.WW3LiveScore;
  assert.ok(ls, "WW3LiveScore must attach to window");

  const nowIso = new Date().toISOString();
  const deduped = ls.dedupeTopDriverSignals([
    { id: "a", title: "Ballistic missile strikes tanker in Strait of Hormuz", severity_score: 40, theater: "ME-HORMUZ", source_name: "Reuters", channel: "CH-01", impact: "HIGH", timestamp: nowIso },
    { id: "b", title: "Ballistic missile strikes oil tanker in Strait of Hormuz", severity_score: 38, theater: "ME-HORMUZ", source_name: "AP", channel: "CH-01", impact: "HIGH", timestamp: nowIso },
    { id: "c", title: "Subsea fiber cable cut disrupts Baltic power grid", severity_score: 30, theater: "CYBER-GRID", source_name: "BBC", channel: "CH-03", impact: "HIGH", timestamp: nowIso },
  ], 3);
  assert.equal(deduped.length, 2, "Near-duplicate top driver headlines must be collapsed");
  assert.deepEqual(Array.from(deduped.map((s) => s.id)), ["a", "c"]);

  const liveState = {
    data: {
      overall: { score: 40, delta_24h: 1.5 },
      theaters: [{ id: "middle_east", name: "Middle East", name_ko: "중동", base_score: 55, score: 55 }],
      signals: [
        { id: "s1", title: "Ballistic missile strikes tanker in Strait of Hormuz", severity_score: 40, theater: "ME-HORMUZ", source_name: "Reuters", channel: "CH-01", impact: "HIGH", corroboration: 3, timestamp: nowIso },
        { id: "s2", title: "Subsea fiber cable cut disrupts Baltic power grid", severity_score: 30, theater: "CYBER-GRID", source_name: "BBC", channel: "CH-03", impact: "HIGH", timestamp: nowIso },
      ],
      market_tape: [{ symbol: "BZ=F", price: 92, pct_change: 4.5, z_score: 2.2 }],
      channels: [{ id: "CH-01", score: 50, status: "ACTIVE" }],
    },
    rubric: null,
    initialDeltaBaseScore: null,
    prevLiveScore: null,
    lastScoreAudit: null,
  };
  ls.init({ state: liveState });
  const res = ls.recalculateLiveScore("live");
  assert.ok(res && typeof res.score === "number", "recalculateLiveScore must return FivePillarResult");
  assert.equal(liveState.data.overall.score, res.score);
  assert.equal(liveState.data.overall.delta_24h, 1.5, "Initial delta_24h should anchor initialDeltaBaseScore");
  assert.ok(Array.isArray(liveState.data.overall.top_drivers) && liveState.data.overall.top_drivers.length === 2);
  assert.match(liveState.data.overall.top_drivers[0].reason_tag, /3-Outlet Verified/);
  assert.match(liveState.data.overall.briefing_ko, /3차 세계대전 개전 지수/);
});

test("core/app-shell.ts: theme/i18n/RTL, DEFCON verdict helpers, tab router, and URL state restoration", () => {
  const { win: wI18n } = loadBrowserScript("src/core/i18n-base.ts");
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const docAttrs = {};
  const bodyDataset = {};
  const subtitleEl = { textContent: "" };
  const langCodeEl = { textContent: "" };
  const sigSearchEl = { value: "" };
  const events = [];
  const { win: wShell, localStorage } = loadBrowserScript("src/core/app-shell.ts", {
    window: {
      WW3I18nBase: wI18n.WW3I18nBase,
      WW3_I18N_PACKS: { ar: { subtitle: "مؤشر التوتر العالمي" } },
      location: { search: "?s=sc1,bad&c=c1|OilShock|8.5|1|0|energy&th=ME-HORMUZ&q=hormuz" },
      dispatchEvent: (ev) => events.push(ev),
      scrollTo: () => {},
      innerWidth: 1280,
    },
    CustomEvent: function CustomEvent(type, init) {
      this.type = type;
      this.detail = init?.detail;
    },
    document: {
      documentElement: { setAttribute: (k, v) => { docAttrs[k] = v; } },
      body: { dataset: bodyDataset, classList: { add: () => {}, remove: () => {}, contains: () => false } },
      getElementById: (id) =>
        id === "site-subtitle" ? subtitleEl : id === "lang-current-code" ? langCodeEl : id === "signal-search" ? sigSearchEl : null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
  });

  const shell = wShell.WW3AppShell;
  assert.ok(shell, "WW3AppShell must attach to window");
  assert.equal(shell.getDefconLevel(90), 1);
  assert.equal(shell.getDefconLevel(50), 3);
  assert.equal(shell.getDefconLevel(10), 5);

  const shellState = {
    lang: "en",
    activeTab: "overview",
    data: {
      overall: { score: 42 },
      what_if_scenarios: [{ id: "sc1", title: "Hormuz" }],
      trending_topics: [],
    },
    selectedScenarios: new Set(),
    customScenarios: [],
    theaterFilter: "ALL",
    searchQuery: "",
    reportsFilterTheater: "all",
    reportsFilterOrg: "all",
    reportsSearch: "",
    reportsLiveLoaded: false,
  };
  let signalsRendered = 0;
  let mapRendered = 0;
  let seoTab = "";
  shell.init({
    state: shellState,
    clamp: wFmt.WW3Formatters.clamp,
    resolveTabFromLocation: () => "signals",
    syncRouteSeoMeta: (t) => { seoTab = t; },
    renderSignals: () => { signalsRendered += 1; },
    renderTheatersAndChannels: () => { mapRendered += 1; },
  });

  shell.applyTheme("light");
  assert.equal(docAttrs["data-theme"], "light");
  assert.equal(localStorage.getItem("ww3-theme"), "light");

  shell.applyLang("ar");
  assert.equal(shellState.lang, "ar");
  assert.equal(docAttrs.dir, "rtl");
  assert.equal(langCodeEl.textContent, "AR");
  assert.equal(subtitleEl.textContent, "مؤشر التوتر العالمي");

  shell.applyLang("ko");
  assert.match(shell.formatDistanceToOutbreak(42), /58\.0p 남음/);
  assert.match(shell.getVerdictForScore(68)[0], /DEFCON 2/);

  shell.restoreUrlState();
  assert.equal(shellState.activeTab, "signals");
  assert.equal(shellState.selectedScenarios.has("sc1"), true);
  assert.equal(shellState.selectedScenarios.has("bad"), false);
  assert.equal(shellState.customScenarios.length, 1);
  assert.equal(shellState.customScenarios[0].title, "OilShock");
  assert.equal(shellState.theaterFilter, "ME-HORMUZ");
  assert.equal(sigSearchEl.value, "hormuz");
  assert.equal(seoTab, "signals");
  assert.ok(signalsRendered >= 1);

  shell.switchTab("theaters", false);
  assert.equal(shellState.activeTab, "map", "theaters alias must route to map tab");
  assert.equal(bodyDataset.route, "map");
  assert.ok(mapRendered >= 1);
});

test("core/app-events.ts: binds UI actions, custom scenario clamping/FIFO cap, signal reset, and theme toggle", () => {
  const { win: wFmt } = loadBrowserScript("src/core/formatters.ts");
  const makeEl = (extra = {}) => {
    const listeners = {};
    return {
      ...extra,
      listeners,
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
      querySelectorAll: () => [],
      classList: { toggle: () => {}, add: () => {}, remove: () => {} },
    };
  };
  const nodes = {
    "btn-theme-quick": makeEl(),
    "btn-signals-reset": makeEl(),
    "signal-search": makeEl({ value: "hormuz" }),
    "btn-toggle-pillars": makeEl(),
    "custom-scenario-form": makeEl(),
    "custom-scenario-title": makeEl({ value: "Oil Embargo" }),
    "custom-scenario-delta": makeEl({ value: "99" }),
    "custom-scenario-impact": makeEl({ value: "energy" }),
    "custom-scenario-superpower": makeEl({ checked: true }),
  };
  let appliedTheme = "";
  let signalsRendered = 0;
  let allRendered = 0;
  let pillarsRendered = 0;
  const { win } = loadBrowserScript("src/core/app-events.ts", {
    window: { addEventListener: () => {} },
    document: {
      documentElement: { getAttribute: () => "dark" },
      getElementById: (id) => nodes[id] || null,
      querySelectorAll: () => [],
      addEventListener: () => {},
    },
  });
  const evApi = win.WW3AppEvents;
  assert.ok(evApi, "WW3AppEvents must attach to window");

  const evState = {
    data: { overall: { score: 40 } },
    supplies: null,
    userVote: null,
    channelFilter: "CH-01",
    theaterFilter: "ME-HORMUZ",
    signalVerifyFilter: "CONFIRMED",
    signalPlatformFilter: "ALL",
    signalSort: "latest",
    signalHideMarkets: true,
    signalVisibleLimit: 50,
    searchQuery: "hormuz",
    activeTopic: { theater: "ME-HORMUZ" },
    prepFilterStage: "active",
    marketCatFilter: "ALL",
    marketSort: "shock",
    marketViewMode: "cards",
    customScenarios: [
      { id: "1", title: "A", delta: 1, selected: true, superpower: false, impactType: "global" },
      { id: "2", title: "B", delta: 1, selected: true, superpower: false, impactType: "global" },
      { id: "3", title: "C", delta: 1, selected: true, superpower: false, impactType: "global" },
      { id: "4", title: "D", delta: 1, selected: true, superpower: false, impactType: "global" },
      { id: "5", title: "E", delta: 1, selected: true, superpower: false, impactType: "global" },
    ],
    pillarDetailsExpanded: false,
    probTermExpanded: false,
    lastSyncAt: 0,
  };
  evApi.init({
    state: evState,
    clamp: wFmt.WW3Formatters.clamp,
    applyTheme: (t) => { appliedTheme = t; },
    renderSignals: () => { signalsRendered += 1; },
    renderTrendingTopics: () => {},
    renderAll: () => { allRendered += 1; },
    syncUrlState: () => {},
    renderPillarBreakdown: () => { pillarsRendered += 1; },
  });
  evApi.bindEvents();

  nodes["btn-theme-quick"].listeners.click();
  assert.equal(appliedTheme, "light");

  nodes["btn-signals-reset"].listeners.click();
  assert.equal(evState.channelFilter, "ALL");
  assert.equal(evState.theaterFilter, "ALL");
  assert.equal(evState.searchQuery, "");
  assert.equal(nodes["signal-search"].value, "");
  assert.equal(signalsRendered, 1);

  nodes["btn-toggle-pillars"].listeners.click();
  assert.equal(evState.pillarDetailsExpanded, true);
  assert.equal(pillarsRendered, 1);

  nodes["custom-scenario-form"].listeners.submit({ preventDefault: () => {} });
  assert.equal(evState.customScenarios.length, 5, "Custom scenarios must cap at 5 via FIFO");
  assert.equal(evState.customScenarios[4].title, "Oil Embargo");
  assert.equal(evState.customScenarios[4].delta, 25, "Delta must clamp to +25");
  assert.equal(evState.customScenarios[4].superpower, true);
  assert.equal(nodes["custom-scenario-title"].value, "");
  assert.equal(allRendered, 1);
});
