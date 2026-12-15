(() => {
  const DATA_URL = "./data/tension.json";
  const SUPPLIES_URL = "./data/supplies.json";
  const SUPPLY_MEDIA_URL = "./data/supply_media.json";
  const RUBRIC_URL = "./data/scoring_rubric.json";
  const THEME_KEY = "ww3-theme";
  const LANG_KEY = "ww3-lang";
  const VOTE_KEY = "ww3-crowd-vote";
  const PREP_OWNED_KEY = "ww3-prep-owned";
  const PREP_ZERO_COST_KEY = "ww3-prep-zero-cost";
  const PREP_PLANNER_KEY = "ww3-prep-planner";
  const PREP_EMG_CARD_KEY = "ww3-offline-emg-card";
  const PREP_MARKET_KEY = "ww3-prep-market";
  const PREP_HOUSEHOLD_KEY = "ww3-prep-household";
  const ALERT_KEY = "ww3-alerts-enabled";
  const SFX_KEY = "ww3-sfx-enabled";

  const WW3Loader = (() => {
    const cache = new Map();
    const resolvedKeys = new Set();
    const activeLoads = new Map();
    let toastEl = null;
    let lastFailedRetry = null;
    const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    const LEAFLET_CSS_SRI = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H";
    const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    const LEAFLET_JS_SRI = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH";
    const LWC_JS = "https://unpkg.com/lightweight-charts@4.2.3/dist/lightweight-charts.standalone.production.js";
    const LWC_JS_SRI = "sha384-stKllnUqA9AD0gsKCuUtf5XlqAW7PwIgDagoNsTWkjkBmJ/GZ/uHTgEBxdLV2VSK";

    function isKoUi() {
      return document.documentElement.lang === "ko";
    }

    function ensureToastEl() {
      if (toastEl && document.body.contains(toastEl)) return toastEl;
      toastEl = document.createElement("div");
      toastEl.id = "ww3-loader-toast";
      toastEl.className = "ww3-loader-toast is-hidden";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
      return toastEl;
    }

    function hideToast() {
      if (!toastEl) return;
      toastEl.classList.add("is-hidden");
      toastEl.classList.remove("is-error");
      toastEl.innerHTML = "";
    }

    function showLoadingToast(meta) {
      const node = ensureToastEl();
      const text = isKoUi() ? meta.labelKo : meta.labelEn;
      node.classList.remove("is-hidden", "is-error");
      node.innerHTML = `<span class="ww3-loader-spin" aria-hidden="true"></span><span class="ww3-loader-msg"></span>`;
      const msgEl = node.querySelector(".ww3-loader-msg");
      if (msgEl) msgEl.textContent = text;
    }

    function showErrorToast(meta, retryFn) {
      const node = ensureToastEl();
      lastFailedRetry = retryFn;
      const ko = isKoUi();
      const label = ko ? meta.shortKo : meta.shortEn;
      node.classList.remove("is-hidden");
      node.classList.add("is-error");
      node.innerHTML = `
        <span class="ww3-loader-msg"></span>
        <button type="button" class="ww3-loader-retry">${ko ? "다시 시도" : "Retry"}</button>
        <button type="button" class="ww3-loader-close" aria-label="${ko ? "닫기" : "Dismiss"}">✕</button>
      `;
      const msgEl = node.querySelector(".ww3-loader-msg");
      if (msgEl) {
        msgEl.textContent = ko
          ? `${label} 로드 실패 · 네트워크를 확인해 주세요`
          : `Failed to load ${label} · Check connection`;
      }
      node.querySelector(".ww3-loader-retry")?.addEventListener("click", () => {
        const fn = lastFailedRetry;
        lastFailedRetry = null;
        hideToast();
        if (typeof fn === "function") fn();
      });
      node.querySelector(".ww3-loader-close")?.addEventListener("click", () => {
        lastFailedRetry = null;
        hideToast();
      });
    }

    function setTabLoadingState(tabId, loading) {
      if (!tabId) return;
      const panel = document.getElementById(tabId);
      if (panel) panel.classList.toggle("is-module-loading", Boolean(loading));
    }

    function cached(key, factory) {
      if (!cache.has(key)) {
        const p = Promise.resolve().then(factory).catch((err) => {
          cache.delete(key);
          throw err;
        });
        cache.set(key, p);
      }
      return cache.get(key);
    }

    function tracked(key, meta, factory, opts = {}) {
      if (resolvedKeys.has(key)) return Promise.resolve();
      const silent = Boolean(opts?.silent);
      let revealTimer = null;
      if (!silent) {
        activeLoads.set(key, meta);
        revealTimer = window.setTimeout(() => {
          if (activeLoads.has(key)) {
            setTabLoadingState(meta.tabId, true);
            showLoadingToast(meta);
          }
        }, 120);
      }
      return cached(key, factory)
        .then((val) => {
          resolvedKeys.add(key);
          if (revealTimer) window.clearTimeout(revealTimer);
          activeLoads.delete(key);
          setTabLoadingState(meta.tabId, false);
          if (!silent) {
            const next = activeLoads.values().next().value;
            if (next) showLoadingToast(next);
            else if (!toastEl?.classList.contains("is-error")) hideToast();
          }
          return val;
        })
        .catch((err) => {
          if (revealTimer) window.clearTimeout(revealTimer);
          activeLoads.delete(key);
          setTabLoadingState(meta.tabId, false);
          if (!silent) {
            showErrorToast(meta, () => {
              tracked(key, meta, factory, opts).catch(() => {});
            });
          }
          throw err;
        });
    }

    function loadStylesheet(href, integrity) {
      return cached(`css:${href}`, () => new Promise((resolve, reject) => {
        if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) {
          resolve();
          return;
        }
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        if (integrity) {
          link.integrity = integrity;
          link.crossOrigin = "anonymous";
        }
        link.onload = () => resolve();
        link.onerror = () => reject(new Error(`Failed to load stylesheet: ${href}`));
        document.head.appendChild(link);
      }));
    }

    function loadScript(src, integrity) {
      return cached(`js:${src}`, () => new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`)) {
          resolve();
          return;
        }
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        if (integrity) {
          script.integrity = integrity;
          script.crossOrigin = "anonymous";
        }
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
        document.body.appendChild(script);
      }));
    }

    function ensureLeaflet() {
      return cached("lib:leaflet", () => Promise.all([
        loadStylesheet(LEAFLET_CSS, LEAFLET_CSS_SRI),
        window.L ? Promise.resolve() : loadScript(LEAFLET_JS, LEAFLET_JS_SRI),
      ]));
    }

    function ensureLightweightCharts() {
      return cached("lib:lwc", () =>
        window.LightweightCharts ? Promise.resolve() : loadScript(LWC_JS, LWC_JS_SRI)
      );
    }

    function ensureMapModule(opts) {
      return tracked(
        "mod:map",
        {
          tabId: "tab-map",
          shortEn: "World Map",
          shortKo: "세계지도",
          labelEn: "Loading world map & forces...",
          labelKo: "세계지도 · 군사력 모듈 불러오는 중...",
        },
        () => ensureLeaflet().then(() => (window.WW3Map ? undefined : loadScript("./map.js?v=20261283"))),
        opts
      );
    }

    function ensureSheltersModule(opts) {
      return tracked(
        "mod:shelters",
        {
          tabId: "tab-prep",
          shortEn: "Shelter Finder",
          shortKo: "대피소 탐색기",
          labelEn: "Loading nearby shelter finder...",
          labelKo: "주변 대피소 탐색기 불러오는 중...",
        },
        () => Promise.all([ensureLeaflet(), loadScript("./shelters.js?v=20261214")]),
        opts
      );
    }

    function ensureMarketDossierModule(opts) {
      return tracked(
        "mod:market-dossier",
        {
          tabId: null,
          shortEn: "Market Dossier",
          shortKo: "종목 도시에",
          labelEn: "Loading market dossier & charts...",
          labelKo: "종목 도시에 · 차트 불러오는 중...",
        },
        () =>
          ensureLightweightCharts().then(() =>
            window.WW3MarketDossier ? undefined : loadScript("./market-dossier.js?v=20261321")
          ),
        opts
      );
    }

    function ensureWargameModule(opts) {
      return tracked(
        "mod:wargame",
        {
          tabId: "tab-simulator",
          shortEn: "Strategic Wargame",
          shortKo: "전략 워게임",
          labelEn: "Loading strategic wargame...",
          labelKo: "전략 워게임 모듈 불러오는 중...",
        },
        () => (window.WW3Wargame ? Promise.resolve() : loadScript("./wargame.js?v=20261206")),
        opts
      );
    }

    function ensureCommunityModule(opts) {
      return tracked(
        "mod:community",
        {
          tabId: "tab-warroom",
          shortEn: "Community",
          shortKo: "커뮤니티",
          labelEn: "Loading community & auth...",
          labelKo: "커뮤니티 · 로그인 모듈 불러오는 중...",
        },
        () => import("./community.js?v=20261321").then(() => window.WW3Community?.ready),
        opts
      );
    }

    function ensureArsenalModule(opts) {
      return tracked(
        "mod:arsenal",
        {
          tabId: "tab-arsenal",
          shortEn: "Weapons & Warfare",
          shortKo: "무기 · 현대전",
          labelEn: "Loading weapons arsenal...",
          labelKo: "무기 도감 · 현대전 모듈 불러오는 중...",
        },
        () => (window.WW3Arsenal ? Promise.resolve() : loadScript("./arsenal.js?v=20261329")),
        opts
      );
    }

    return {
      ensureLeaflet,
      ensureLightweightCharts,
      ensureMapModule,
      ensureSheltersModule,
      ensureMarketDossierModule,
      ensureWargameModule,
      ensureCommunityModule,
      ensureArsenalModule,
    };
  })();
  window.WW3Loader = WW3Loader;

  const I18N = {
    en: {
      subtitle: "History warns us. Prepare calmly — live today with gratitude, not fear.",
      manifestoBtn: "MANIFESTO",
      crisisModeBtn: "CRISIS MODE",
      tabMoreLabs: "More & Labs",
      howItWorks: "GUIDE",
      dialProbKicker: "12M WAR PROBABILITY",
      pulseProbLabel: "12M IMPLIED PROBABILITY",
      probTermTitle: "OUTBREAK PROBABILITY TERM STRUCTURE",
      probTermNote: "Conditional hazard-rate curve · mean-reverting over 3–5Y",
      pulseMarketLabel: "WAR-RISK PREMIUM",
      pulseOsintLabel: "LIVE INTEL VOLUME",
      pulseCrowdLabel: "CROWD PANIC METER",
      pushFlashpoint: "REALISTIC COMBO SCENARIO PACKS (1-CLICK STRESS TEST):",
      copyLink: "Copy Link",
      copySummary: "Copy Text",
      saveCard: "Save PNG",
      reset: "Reset",
      discussWarRoom: "Discuss in War Room →",
      tabOverview: "Status",
      tabMap: "Fronts & Map",
      tabPrep: "Readiness",
      tabWarRoom: "War Room",
      tabIntelHub: "Intel Hub",
      tabSignals: "Intel Feed",
      tabReports: "Reports",
      reportsTitle: "Global Defense & Strategic Reports",
      reportsHint: "CSIS, ISW, RUSI, RAND, 38 North, ASPI & FAS — links directly to original reports.",
      refreshReports: "Refresh Reports",
      tabMarkets: "War Markets",
      tabArsenal: "Arsenal & Warfare",
      tabTheaters: "5 Fronts",
      tabSimulator: "What-If Lab",
      hubMapTitle: "World Map & Military Power",
      hubMapDesc: "Click global hotspots for live military intel & compare 18 nations' armed forces (1:1 VS)",
      hubMarketsTitle: "War Markets, FX, Semis & BTC",
      hubMarketsDesc: "Live Oil, NatGas, Wheat, Major FX (8), Semiconductor Security (7), Gold, PAXG & 24/7 Bitcoin war-risk tape",
      hubFrontsTitle: "5 Regional Fronts & Telemetry",
      hubFrontsDesc: "Compare Middle East, Europe/NATO, Taiwan, Korea & Cyber front temperatures and 4-channel weights",
      jumpToFrontsBtn: "5 Regional Fronts →",
      jumpToMarketsBtn: "War Markets →",
      jumpToWorldMapBtn: "Open World Map →",
      mapLayerZones: "Flashpoints",
      mapLayerIntel: "Live News Pins",
      mapLayerMil: "18 Militaries",
      legendZone: "Flashpoint Zone",
      legendIntel: "Live OSINT Pin",
      legendMil: "Military HQ & Forces",
      dossierTabIntel: "Live Regional Intel",
      dossierTabMil: "Military Power & VS",
      marketsBoardTitle: "War Markets & Supply-Chain Tape",
      marketsBoardHint: "Live stress across oil, grain, FX, chips, gold, VIX & 24/7 BTC.",
      subbarKicker: "OUTBREAK INDEX",
      backToMainGauge: "← Main Gauge",
      skipToMain: "Skip to main content",
      heroShareX: "Share on X",
      heroCopyLink: "Copy Snapshot",
      heroOpenSim: "What-If Sim →",
      citizenBarKicker: "CIVILIAN PREPAREDNESS",
      citizenBarDesc: "Check nearby shelters and stage-matched survival gear in under 30 seconds.",
      citizenKitBtn: "5-Stage Survival Kit →",
      editInLab: "Edit in What-If Lab →",
      hubTitle: "Explore Dedicated Channels",
      hubHint: "Open focused sub-pages for community threads, survival kits, What-If testing, or raw OSINT feeds",
      hubCommTitle: "WW3 Forum & Polls",
      hubCommDesc: "Discuss WW3 scenarios, share theories, upvote posts & vote on forecasts",
      hubPrepTitle: "Survival Kit & Lowest Prices",
      hubPrepDesc: "5-stage readiness checklist, hoarding radar & live Global/Korea price search",
      hubSimTitle: "What-If Escalation Lab",
      hubSimDesc: "Test Hormuz blockade, NATO clash & nuclear alerts on the 0–100% dial",
      hubIntelTitle: "Live OSINT & 5 Fronts",
      hubIntelDesc: "Inspect verified wire, Telegram OSINT, YouTube & 5 regional front temperatures",
      commTitle: "War Room Community · Live Geopolitical Forum",
      commSub: "Debate live tension shifts, What-If scenarios, OSINT signals, and survival prep — no login required",
      createPostBtn: "+ Create Post",
      commPromptText: "Share a household readiness setup, grounded OSINT check, or calm question...",
      warroomConductNote: "LOUNGE PRINCIPLE — Grounded Verification & Prepared Calm: Cite sources, share practical readiness setups, and avoid fear-mongering, unverified rumors, or personal info.",
      flairLabel: "TOPIC FLAIR",
      cancelBtn: "Cancel",
      aboutForumLabel: "FORUM IDENTITY",
      forumRulesDesc: "No login required. Open discussions on WW3 risks, geopolitics, scenarios & survival prep. Back claims with links or What-If models when possible.",
      forumModNote: "Auto-Moderation Active: 45s post / 12s comment cooldown · 3-report auto-quarantine · cryptographic tag lock.",
      predTitle: "FLASHPOINT POLLS",
      predHint: "Cast YES / NO forecasts on active geopolitical flashpoints — no signup required",
      sitroomTitle: "Global Situation Room",
      sitroomHint: "Share OSINT catches, geopolitical reads & What-If simulations",
      postDispatch: "Publish Post →",
      histTitle: "Where Are We vs. History?",
      histHint: "Click any historical crisis to compare (0% Peace → 100% War Declaration)",
      prepOverviewTitle: "Active Survival Protocol & Supply Check",
      openFullPrepCta: "Full 5-Stage Kit & Lowest Prices →",
      prepStagesTitle: "5-Stage Civilian Survival Protocol",
      trendTitle: "14-Day Outbreak Trajectory",
      warroomPreviewTitle: "War Room Live Pulse",
      joinWarRoomCta: "Open War Room & Forecast →",
      topAnalystsLabel: "TOP CONTRIBUTORS",
      proposePollBtn: "+ Propose",
      breakingTitle: "Top Breaking Signals",
      flashpointsTitle: "Regional Flashpoint Temperatures",
      flashpointsHint: "0–100% outbreak contribution & 24h shift",
      channelsTitle: "Multi-Channel Telemetry Weights",
      channelsHint: "5-Pillar rubric (capped at 55p without direct superpower triggers).",
      pillarBreakdownTitle: "5-PILLAR LIVE SCORE BREAKDOWN (0–100p)",
      pillarRubricBtn: "Rubric & Rules →",
      simProjection: "SCENARIO PROJECTION",
      simPresetsTitle: "Plausibility-Tiered Scenario Switches",
      addCustom: "+ Add & Encode in URL",
      customSuperpowerLabel: "Great-Power Trigger (Unlocks 55% Cap)",
      disclaimer: "For situational awareness only — composite outbreak distance index, not a deterministic war prediction.",
      dialLeft: "0 PEACE",
      dialRight: "100 WW3 OUTBREAK",
      scaleLeft: "0 PEACETIME",
      scaleRight: "100 WW3 DECLARATION",
      outbreakReached: "100p REACHED — WW3 OUTBREAK",
      crowdFar: "Far",
      crowdRising: "Rising",
      crowdCritical: "Critical",
      mapFocusGlobal: "Global",
      mapFocusME: "Hormuz / ME",
      mapFocusEU: "Europe / NATO",
      mapFocusEA: "Taiwan Strait",
      mapFocusKR: "Korea / DMZ",
      mapFocusCyber: "Arctic / Grid",
      mapStatusDefault: "Click any pin or country",
      theaterLabel: "THEATER",
      stanceLabel: "STANCE",
      callsignLabel: "CALLSIGN",
      flairDiscussion: "Discussion",
      flairAnalysis: "Analysis",
      flairScenario: "WW3 Scenario",
      flairSurvival: "Survival & Prep",
      flairOsint: "OSINT Intel",
      flairQuestion: "Question",
      thGlobal: "Global",
      thME: "Middle East · Hormuz",
      thEU: "Europe / NATO",
      thEA: "Indo-Pacific · Taiwan",
      thKR: "Korean Peninsula",
      thCyber: "Cyber · Subsea Grid",
      thMEShort: "Middle East",
      thEAShort: "Indo-Pacific",
      thKRShort: "Korea",
      thCyberShort: "Cyber / Grid",
      optAllFronts: "All Fronts",
      stanceChill: "Contained",
      stanceSpicy: "Escalating",
      stanceCooked: "Critical",
      addLinkBtn: "+ Add Reference Link",
      sortHot: "Hot",
      sortNew: "New",
      sortTop: "Top",
      sortDiscussed: "Most Discussed",
      launchPollBtn: "Launch",
      simBaseLabel: "Base",
      simProjLabel: "Projected",
      shareOnX: "Share on X",
      chAll: "All Sources",
      chWire: "Wire & News",
      chOsint: "OSINT & Defense",
      chOfficial: "Official MoD",
      chYt: "YouTube & Trends",
      chMarkets: "Markets",
      thAll: "All Theaters",
      mktAll: "All (26)",
      mktEnergy: "Energy",
      mktFood: "Food / Wheat",
      mktCurrency: "Major FX (8)",
      mktSemiconductor: "Semis (7)",
      mktCrypto: "Bitcoin",
      mktDefense: "Defense",
      mktSafeHaven: "Gold / VIX",
      methodTitle: "How the Index Works",
      closeBtn: "Close",
      topDriversLabel: "WHY THE DIAL MOVED · TOP 3 DRIVERS",
      viewAllSignalsBtn: "All Live Intel →",
      mapLayerNaval: "Naval / CSG",
      mapLayerSeismic: "Seismic / Nuclear",
      legendNaval: "Carrier / Strategic Fleet",
      legendSeismic: "USGS Seismic Watch",
      trendingKicker: "LIVE SURGE",
      topicViewMap: "View on World Map",
      topicViewPrep: "Survival Prep",
      topicClearFilter: "✕ Clear Filter",
      threatBridgeKicker: "LIVE THREAT → PREP",
      openTargetedPrep: "Targeted Prep →",
      postTitlePh: "Post title — e.g. Why simultaneous strait closures matter more than single strikes...",
      postBodyPh: "Write your full thoughts, thesis, scenario breakdown, or question (up to 3,000 chars)...",
      linkUrlPh: "Optional reference URL (news, map, X/YouTube link)...",
      linkTitlePh: "Optional link label...",
      searchPostsPh: "Search posts...",
      proposePollPh: "Propose YES/NO poll...",
      customScenarioPh: "Build your own realistic trigger (e.g. Suez LNG Tanker Attack)...",
      signalSearchPh: "Filter by keyword (e.g. Hormuz, NATO, carrier, drone)...",
      settingsLabel: "Settings",
      classBadge: "OSINT · Open Source",
      refreshNowBtn: "↻ Refresh",
      mapLayerFilterSummary: "Layer Filters (10)",
      mapLayerOrbat: "Force Posture (ORBAT)",
      mapLayerMaritime: "Maritime & Gray-Zone",
      mapLayerAlliances: "Alliances & Treaties",
      mapLayerWeaponRange: "Weapon Ranges",
      mapPresetSituation: "Situation",
      mapPresetMilitary: "Military / ORBAT",
      mapPresetMaritime: "Maritime / Econ",
      mapPresetWeapons: "Weapon Range",
      mapExpandBtn: "Expand",
      mapLegendToggle: "Map Legend",
      legendOrbat: "ORBAT Corps · Divisions · Fleets",
      legendMaritime: "Chokepoints · Subsea Cables · GPS Jamming",
      legendAlliance: "Mutual Defense Treaties · Strategic Axes",
      legendWeapon: "Weapon Range (Strike dashed · Air Defense solid)",
      prepTabShelter: "Nearby Shelters Map",
      prepTabKit: "Survival Kit & Gear",
      prepViewHintShelter: "Instant global search for bunkers, underground spaces & emergency hubs via OpenStreetMap",
      shelterDisclaimerHtml: "Reference data from OpenStreetMap &amp; Geoapify — not an official government registry. During an actual emergency, verify designated civil defense shelters via your local government or official emergency agency.",
      shelterFinderTitle: "Global Nearby Shelter & Emergency Hub Finder",
      shelterFinderHint: "Powered by global OpenStreetMap data · Your coordinates are used for search only and never stored.",
      shelterLocateBtn: "Use My Location",
      shelterAreaPh: "Enter city, station, or area (e.g. Tokyo, London, Kyiv, NYC, Seoul)",
      shelterAreaSearchBtn: "Search Area",
      shelterCatAll: "All",
      shelterCatShelter: "Bunkers & Shelters",
      shelterCatUnderground: "Underground",
      shelterCatEmergency: "Emergency & Medical",
      shelterCatPublic: "Public Hubs",
      shelterStatusDefault: "Click \"Use My Location\" or search any city/station worldwide. You can also click the map to move the search pin.",
      shelterDialogTitle: "Nearby Shelter Details",
      simModeWargame: "Strategic Wargame (4 Scenarios)",
      simModeCalc: "Single Shock Calculator (What-If)",
      simModeHintWargame: "4-turn branching wargame (D-7 → D+30) based on CSIS, RAND, IISS, ISW & EIA public studies",
      signalsAdvSummary: "Advanced Filters & Sort",
      reportsAdvSummary: "Advanced Filters & Topics",
      feedbackOpenBtn: "Send Feedback",
      feedbackTitle: "Feedback & Bug Report",
      feedbackDesc: "Share bugs, data/map errors, or feature ideas. No login required.",
      feedbackCatLabel: "Category",
      feedbackCatBug: "Bug Report",
      feedbackCatFeature: "Feature Idea",
      feedbackCatData: "News / Data Error",
      feedbackCatShelter: "Shelter / Map Error",
      feedbackCatOther: "Other",
      feedbackMsgLabel: "Message (10+ characters)",
      feedbackMsgPh: "Describe the issue, screen, or idea in detail.",
      feedbackEmailLabel: "Reply Email (Optional)",
      feedbackEmailPh: "name@example.com (optional)",
      feedbackSubmitBtn: "Send Feedback",
      methodBodyHtml: `
        <p><strong>1. 5-Pillar Absolute Outbreak Rubric (0–100%):</strong>Instead of opaque 30-day rolling drift, the dial sums five explicit, auditable pillars: <strong>① Multi-Front Conflict (0–25p)</strong>, <strong>② Great-Power &amp; Nuclear Posture (0–30p)</strong>, <strong>③ Live Wire &amp; OSINT Velocity (0–20p)</strong>, <strong>④ War Market Stress (0–15p)</strong>, and <strong>⑤ Diplomatic &amp; Maritime Alerts (0–10p)</strong>.</p>
        <p><strong>2. Hard-Cap Guardrail &amp; Rhetoric Dampening:</strong>Without confirmed superpower triggers (Pillar ② &lt; 4.0p — i.e., no direct great-power kinetic clash, Article 5, or nuclear posture shift), the total index is <strong>hard-capped at 55.0%</strong>. Headlines containing speculation or warnings (<em>"could"</em>, <em>"warns"</em>, <em>"fears"</em>, <em>"risk of"</em>) are dampened so rhetoric cannot masquerade as confirmed military action.</p>
        <p><strong>3. Same-Rubric Historical Calibration:</strong>All 5 historical crises — 1991 Cold War End (12%), 2014 Crimea (29%), 2022 Ukraine Invasion (59%), 1962 Cuban Missile Crisis (80%), and 1939 War Declarations (97%) — are scored on the exact same 5-pillar table so you can compare Today vs. History pillar-by-pillar.</p>
        <p><strong>4. Real-Time Recalculation:</strong>Every live market poll (45s), live wire/OSINT/seismic poll (60s), 24/7 BTC/PAXG tick, and manual ↻ refresh recalculates all 5 pillars directly from incoming data.</p>
      `,
    },
    ko: {
      subtitle: "역사는 경고하지만, 준비된 사람은 당황하지 않습니다 · 내일을 대비하고 오늘을 충실히",
      manifestoBtn: "선언문",
      crisisModeBtn: "위기 대응",
      tabMoreLabs: "심층 분석·라운지",
      howItWorks: "산출 기준",
      dialProbKicker: "12개월 전쟁 확률",
      pulseProbLabel: "12개월 내 발발 확률",
      probTermTitle: "기간별 누적 발발 확률 (TERM STRUCTURE)",
      probTermNote: "현 긴장 구조 유지 시 조건부 누적 추정 · 3~5년 평균 회귀 반영",
      pulseMarketLabel: "전쟁 리스크 프리미엄",
      pulseOsintLabel: "실시간 수집 첩보량",
      pulseCrowdLabel: "네티즌 체감 개전 위험",
      pushFlashpoint: "현실 복합 시나리오 팩 (원클릭 스트레스 테스트):",
      copyLink: "링크 복사",
      copySummary: "요약 복사",
      saveCard: "PNG 카드 저장",
      reset: "초기화",
      discussWarRoom: "워룸 라운지에서 토론 →",
      tabOverview: "현재 현황",
      tabMap: "전선 · 세계지도",
      tabPrep: "개인 대비",
      tabWarRoom: "워룸 라운지",
      tabIntelHub: "인텔 허브",
      tabSignals: "실시간 징후",
      tabReports: "국방 리포트",
      reportsTitle: "글로벌 국방·안보 싱크탱크 리포트",
      reportsHint: "주요 국방·안보 싱크탱크 7곳의 최신 브리핑 원문 링크.",
      refreshReports: "리포트 새로고침",
      tabMarkets: "전쟁 시장",
      tabArsenal: "무기 · 현대전",
      tabTheaters: "5대 전선",
      tabSimulator: "What-If",
      hubMapTitle: "세계 지도 · 실시간 분쟁 · 국방력 비교",
      hubMapDesc: "세계 지도의 분쟁 거점 클릭 한 번으로 실시간 군사 첩보 확인 및 18개국 군사력 1:1 VS 비교",
      hubMarketsTitle: "전쟁 시장 · 공급망 · 환율 · BTC",
      hubMarketsDesc: "브렌트유·천연가스·곡물·주요국 환율 8종·반도체 안보 7종·금·비트코인 26종 실시간 추적",
      hubFrontsTitle: "5대 전선 긴장도 · 수집 채널",
      hubFrontsDesc: "중동·동유럽/나토·대만해협·한반도·사이버 5대 전선 온도와 4대 채널 가중치 분석",
      jumpToFrontsBtn: "5대 전선 페이지 →",
      jumpToMarketsBtn: "전쟁 시장 페이지 →",
      jumpToWorldMapBtn: "세계 지도 열기 →",
      mapLayerZones: "5대 분쟁 해협",
      mapLayerIntel: "실시간 뉴스 핀",
      mapLayerMil: "18개국 군사력",
      legendZone: "화약고 권역",
      legendIntel: "실시간 첩보 핀",
      legendMil: "주요국 군사 거점",
      dossierTabIntel: "거점 실시간 첩보",
      dossierTabMil: "국방력 · 1:1 비교",
      marketsBoardTitle: "전쟁 시장 · 공급망 지표 대시보드",
      marketsBoardHint: "원자재·환율·반도체·금·방산·VIX·BTC 실시간 위험도.",
      subbarKicker: "개전 지수",
      backToMainGauge: "← 메인 계기판",
      skipToMain: "본문으로 바로가기",
      heroShareX: "X에 공유",
      heroCopyLink: "스냅샷 링크 복사",
      heroOpenSim: "What-If 시뮬레이터 →",
      citizenBarKicker: "시민 안전 · 생존 대비",
      citizenBarDesc: "현재 위치 기준 주변 대피소와 단계별 생존 키트를 30초 안에 점검하세요.",
      citizenKitBtn: "5단계 생존 키트 →",
      editInLab: "What-If 실험실로 이동 →",
      hubTitle: "세부 섹션 바로가기",
      hubHint: "커뮤니티 토론, 생존 키트, 가상 시뮬레이션, 실시간 첩보는 아래 전용 페이지에서 자세히 볼 수 있습니다",
      hubCommTitle: "WW3 자유 커뮤니티 & 예측 폴",
      hubCommDesc: "3차 대전 가능성, 정세 분석, 시나리오, 생존 팁을 레딧형 스레드로 자유롭게 토론하세요",
      hubPrepTitle: "단계별 생존 지침 · 최저가 찾기",
      hubPrepDesc: "현재 지수 맞춤 생존 준비 체크리스트, 사재기 레이더 & 글로벌·한국 최저가 검색",
      hubSimTitle: "What-If 개전 시뮬레이터",
      hubSimDesc: "호르무즈 봉쇄, 나토 교전, 전략핵 경보 스위치를 눌러 지수 변동을 실험해 보세요",
      hubIntelTitle: "실시간 OSINT 첩보 · 5대 전선",
      hubIntelDesc: "검증된 외신·텔레그램 OSINT·유튜브 속보 80건과 5대 전선별 긴장도를 확인하세요",
      commTitle: "워룸 커뮤니티 · 실시간 정세 토론",
      commSub: "로그인 없이 실시간 개전 지수, What-If 시나리오, OSINT 속보, 생존 대비를 자유롭게 토론하세요",
      createPostBtn: "+ 새 글 쓰기",
      commPromptText: "가정 대비 세팅 공유, 근거 있는 OSINT 교차 검증, 차분한 질문을 올려보세요...",
      warroomConductNote: "라운지 원칙 — 차분한 검증과 준비된 평온: 출처를 밝히고 현실적인 대비 세팅을 공유해 주세요. 공포 조장·미확인 루머·개인정보 노출은 삼가 주세요.",
      flairLabel: "말머리 (FLAIR)",
      cancelBtn: "취소",
      aboutForumLabel: "커뮤니티 프로필",
      forumRulesDesc: "로그인 없이 바로 글을 쓰고 대댓글로 토론할 수 있습니다. 시나리오·뉴스 링크를 함께 첨부하면 설득력이 높아집니다.",
      forumModNote: "자동 방어 활성: 글 45초·댓글 12초 쿨다운 · 3회 신고 시 자동 격리 · 기기 해시 사칭 방지.",
      predTitle: "전선별 예측 폴",
      predHint: "가입 없이 클릭 한 번으로 향후 30~60일 지정학 이벤트를 예측하세요",
      sitroomTitle: "글로벌 상황실 라운지",
      sitroomHint: "OSINT 포착 징후, 정세 해석, What-If 시나리오를 실시간으로 공유합니다",
      postDispatch: "게시물 올리기 →",
      histTitle: "역사적 위기와 비교하면 개전까지 어디쯤인가?",
      histHint: "0% 평화 → 100% 선전포고 기준 과거 위기와 비교해 보세요",
      prepOverviewTitle: "현재 단계별 생존 준비 지침 & 최저가 체크",
      openFullPrepCta: "5단계 전체 생존 키트 · 최저가 보기 →",
      prepStagesTitle: "5단계 시민 생존 프로토콜 (지수 실시간 연동)",
      trendTitle: "최근 14일 개전 지수 추세",
      warroomPreviewTitle: "실시간 워룸 & 예측 동향",
      joinWarRoomCta: "워룸에서 예측·토론 참여 →",
      topAnalystsLabel: "상위 기여 분석가",
      proposePollBtn: "+ 폴 제안",
      breakingTitle: "실시간 핵심 속보 · 징후",
      flashpointsTitle: "5대 전선별 긴장도",
      flashpointsHint: "0~100p 개전 기여도 및 24시간 변화",
      channelsTitle: "다중 채널 수집 가중치",
      channelsHint: "5대 평가 축 배점 (강대국 직접 충돌 전까지 최대 55p 상한).",
      pillarBreakdownTitle: "5대 절대 배점 실시간 산출 근거 (0~100p)",
      pillarRubricBtn: "기준표 보기 →",
      simProjection: "가상 시나리오 예측",
      simPresetsTitle: "개연성 단계별 시나리오 스위치",
      addCustom: "+ 추가 및 URL 공유 반영",
      customSuperpowerLabel: "강대국 직접 개입 (55% 상한 해제)",
      disclaimer: "공개 뉴스·OSINT·시장 변동성을 결합한 개전 거리 지표이며 확정적 전쟁 예언이 아닙니다.",
      dialLeft: "0 평화",
      dialRight: "100 3차 대전 개전",
      scaleLeft: "0 평시 기준",
      scaleRight: "100 선전포고 임계",
      outbreakReached: "100p 임계 도달 — 3차 세계대전 개전",
      crowdFar: "멀었음",
      crowdRising: "고조 중",
      crowdCritical: "임박 위험",
      mapFocusGlobal: "글로벌 전체",
      mapFocusME: "호르무즈 · 중동",
      mapFocusEU: "유럽 · 나토",
      mapFocusEA: "대만 해협",
      mapFocusKR: "한반도 · DMZ",
      mapFocusCyber: "북극 · 해저망",
      mapStatusDefault: "지도 핀이나 국가를 클릭하세요",
      theaterLabel: "전선 / 지역",
      stanceLabel: "위기 판단",
      callsignLabel: "닉네임",
      flairDiscussion: "자유 토론",
      flairAnalysis: "정세 분석",
      flairScenario: "WW3 시나리오",
      flairSurvival: "생존 · 대비",
      flairOsint: "OSINT 첩보",
      flairQuestion: "질문 · 의견",
      thGlobal: "글로벌 전체",
      thME: "중동 · 호르무즈",
      thEU: "유럽 · 나토",
      thEA: "인도태평양 · 대만",
      thKR: "한반도",
      thCyber: "사이버 · 해저망",
      thMEShort: "중동",
      thEAShort: "인도태평양",
      thKRShort: "한반도",
      thCyberShort: "사이버 · 인프라",
      optAllFronts: "모든 전선",
      stanceChill: "국지전 · 여유",
      stanceSpicy: "긴장 고조",
      stanceCooked: "개전 임박",
      addLinkBtn: "+ 참고 링크 첨부 (선택)",
      sortHot: "인기",
      sortNew: "최신",
      sortTop: "추천순",
      sortDiscussed: "댓글순",
      launchPollBtn: "폴 등록",
      simBaseLabel: "현재 기본",
      simProjLabel: "가상 예측",
      shareOnX: "X(트위터) 공유",
      chAll: "전체 출처",
      chWire: "외신 · 통신사",
      chOsint: "OSINT · 군사",
      chOfficial: "공식 국방·기구",
      chYt: "유튜브 · 트렌드",
      chMarkets: "전쟁 시장",
      thAll: "모든 전선",
      mktAll: "전체 (26종)",
      mktEnergy: "에너지",
      mktFood: "식량 · 곡물",
      mktCurrency: "주요국 환율 (8)",
      mktSemiconductor: "반도체 (7)",
      mktCrypto: "비트코인",
      mktDefense: "방산주",
      mktSafeHaven: "금 · VIX",
      topDriversLabel: "오늘 지수를 움직인 핵심 원인 TOP 3",
      viewAllSignalsBtn: "전체 실시간 징후 →",
      mapLayerNaval: "항모 · 전략전단",
      mapLayerSeismic: "지진 · 핵감시",
      legendNaval: "항모 전단 · 전략자산",
      legendSeismic: "USGS 지진 · 핵실험 감시",
      trendingKicker: "실시간 급상승",
      topicViewMap: "이 전선 지도 보기",
      topicViewPrep: "관련 대비 품목",
      topicClearFilter: "✕ 필터 해제",
      threatBridgeKicker: "실시간 위협 → 맞춤 대비",
      openTargetedPrep: "맞춤 대비 품목 보기 →",
      methodTitle: "지수 산출 기준 & 모델 설명",
      closeBtn: "닫기",
      postTitlePh: "글 제목 — 예: 단일 공습보다 해협 동시 봉쇄가 더 위험한 이유...",
      postBodyPh: "정세 분석, 가상 시나리오, 생존 팁이나 질문을 자유롭게 작성하세요 (최대 3,000자)...",
      linkUrlPh: "참고 링크 URL (뉴스, 지도, X/유튜브 등 선택)...",
      linkTitlePh: "링크 설명 (선택)...",
      searchPostsPh: "게시물 검색...",
      proposePollPh: "새 YES/NO 예측 폴 질문 입력 (10자 이상)...",
      customScenarioPh: "현실 가상 시나리오 추가 (예: 수에즈 LNG선 피격)...",
      signalSearchPh: "키워드 필터 (예: Hormuz, NATO, nuclear, Taiwan)...",
      settingsLabel: "설정",
      classBadge: "OSINT · 공개출처",
      refreshNowBtn: "↻ 새로고침",
      mapLayerFilterSummary: "레이어 필터 (10)",
      mapLayerOrbat: "부대 배치 (ORBAT)",
      mapLayerMaritime: "해상·회색지대",
      mapLayerAlliances: "동맹·방위조약망",
      mapLayerWeaponRange: "무기 사정거리",
      mapPresetSituation: "전황 요약",
      mapPresetMilitary: "군사·부대",
      mapPresetMaritime: "해상·경제",
      mapPresetWeapons: "무기 사거리",
      mapExpandBtn: "지도 확대",
      mapLegendToggle: "범례 보기 · Legend",
      legendOrbat: "ORBAT 군단·사단·함대",
      legendMaritime: "초크포인트 · 해저케이블 · GPS재밍",
      legendAlliance: "상호방위조약·전략축",
      legendWeapon: "무기 사정거리 (공격 점선 · 방공 실선)",
      prepTabShelter: "주변 대피소 지도",
      prepTabKit: "생존 키트 · 물품",
      prepViewHintShelter: "전 세계 OpenStreetMap 기반 주변 방공호·지하공간·응급 거점 즉시 탐색",
      shelterDisclaimerHtml: "참고용 OpenStreetMap·Geoapify 데이터입니다. 실제 위기 시 국내 공식 민방위 대피소는 <strong>국민재난안전포털</strong> 또는 <strong>안전디딤돌 앱</strong>에서 교차 확인하세요.",
      shelterFinderTitle: "글로벌 주변 대피소 · 응급 거점 찾기",
      shelterFinderHint: "전 세계 OpenStreetMap 기반 · 좌표는 검색에만 쓰이며 저장되지 않습니다.",
      shelterLocateBtn: "내 위치로 찾기",
      shelterAreaPh: "도시·역·동 입력 (예: 파주, Tokyo, London, Kyiv, NYC)",
      shelterAreaSearchBtn: "지역 검색",
      shelterCatAll: "전체",
      shelterCatShelter: "방공호·대피소",
      shelterCatUnderground: "지하공간",
      shelterCatEmergency: "응급·의료",
      shelterCatPublic: "공공 거점",
      shelterStatusDefault: "내 위치 버튼을 누르거나 전 세계 도시·역 이름을 검색하세요. 지도 클릭으로 기준점 이동도 가능합니다.",
      shelterDialogTitle: "주변 대피시설 상세",
      simModeWargame: "전략 워게임 (4대 시나리오)",
      simModeCalc: "단일 충격 계산기 (What-If)",
      simModeHintWargame: "CSIS · RAND · IISS · ISW · EIA 공개 연구 기반 4턴 분기 워게임 (D-7 → D+30)",
      signalsAdvSummary: "세부 필터 · 정렬",
      reportsAdvSummary: "세부 필터 · 주제",
      feedbackOpenBtn: "피드백 보내기",
      feedbackTitle: "피드백 · 버그 제보",
      feedbackDesc: "불편한 점, 데이터·지도 오류, 추가했으면 하는 기능을 남겨주세요. 로그인 없이도 보낼 수 있습니다.",
      feedbackCatLabel: "유형",
      feedbackCatBug: "버그 제보",
      feedbackCatFeature: "기능 제안",
      feedbackCatData: "뉴스·데이터 오류",
      feedbackCatShelter: "대피소·지도 오류",
      feedbackCatOther: "기타 의견",
      feedbackMsgLabel: "내용 (10자 이상)",
      feedbackMsgPh: "어떤 화면에서 어떤 문제나 아이디어가 있었는지 구체적으로 적어주세요.",
      feedbackEmailLabel: "답변받을 이메일 (선택)",
      feedbackEmailPh: "name@example.com (비워두어도 됩니다)",
      feedbackSubmitBtn: "피드백 보내기",
      methodBodyHtml: `
        <p><strong>1. 5대 절대 배점 루브릭 (0~100%):</strong>불투명한 상대 보정 대신 5개 객관 항목의 절대 점수를 합산합니다 — <strong>① 다중 전선·교전 구조 (0~25p)</strong>, <strong>② 강대국 군사·핵 태세 (0~30p)</strong>, <strong>③ 실시간 외신·OSINT 강도 (0~20p)</strong>, <strong>④ 전쟁 시장 스트레스 (0~15p)</strong>, <strong>⑤ 외교·물류·민간 경보 (0~10p)</strong>.</p>
        <p><strong>2. 강대국 미충돌 상한(55% 캡) &amp; 수사 감쇠:</strong>강대국 직접 교전·나토 5조·핵 태세 격상 등 확인된 트리거(②항목 4.0p 미만)가 없으면 총점은 <strong>최대 55.0%로 상한 제한</strong>됩니다. 또한 경고·추측·우려(<em>warns / could / fears</em>등) 성격의 기사는 실전 행동과 구분해 점수를 자동 감쇠합니다.</p>
        <p><strong>3. 역사적 위기 동일 루브릭 채점:</strong>1991년 냉전 종식(12%), 2014년 크림반도(29%), 2022년 우크라이나 침공(59%), 1962년 쿠바 미사일 위기(80%), 1939년 선전포고 전야(97%)를 <strong>오늘과 완전히 동일한 5대 배점표</strong>로 채점해 항목별 차이를 직접 비교할 수 있습니다.</p>
        <p><strong>4. 실시간·새로고침 즉시 재계산:</strong>45초 선물 시세 폴링, 60초 외신·OSINT·지진 속보 폴링, 24시간 BTC/PAXG 틱, 수동 새로고침(↻) 시마다 모든 5대 항목과 개전 퍼센트가 즉시 재계산됩니다.</p>
      `,
    },
  };

  const THEATER_LABELS = {
    en: {
      "ME-HORMUZ": "Middle East · Hormuz",
      "EU-EAST": "Europe · NATO",
      "CYBER-GRID": "Cyber · Grid",
      "KR-DMZ": "Korea",
      "EA-STRAIT": "Indo-Pacific",
      GLOBAL: "Global",
    },
    ko: {
      "ME-HORMUZ": "중동 · 호르무즈",
      "EU-EAST": "동유럽 · 나토",
      "CYBER-GRID": "사이버 · 인프라",
      "KR-DMZ": "한반도",
      "EA-STRAIT": "인도태평양",
      GLOBAL: "글로벌",
    },
  };

  const CHANNEL_BADGES = {
    en: { "CH-01": "WIRE", "CH-02": "MARKET", "CH-03": "OSINT / DEF", "CH-04": "YT / TRENDS", "CH-05": "OFFICIAL MoD" },
    ko: { "CH-01": "외신", "CH-02": "시장", "CH-03": "OSINT·군사", "CH-04": "유튜브·트렌드", "CH-05": "공식 국방" },
  };

  const state = {
    data: null,
    supplies: null,
    lang: "en",
    activeTab: "overview",
    selectedScenarios: new Set(),
    customScenarios: [],
    simTierFilter: "ALL",
    simTheaterFilter: "ALL",
    activeMarkerId: "ukraine_2022",
    channelFilter: "ALL",
    theaterFilter: "ALL",
    searchQuery: "",
    signalVerifyFilter: "ALL",
    signalPlatformFilter: "ALL",
    signalSort: "latest",
    signalHideMarkets: true,
    signalVisibleLimit: 25,
    userVote: null,
    ownedSupplies: new Set(),
    prepMarket: null,
    prepMode: "live",
    prepCustomScore: null,
    prepFilterStage: "active",
    prepHouseholdSize: 1,
    prepCategoryFilter: "ALL",
    prepMissingOnly: false,
    prepLoadoutPack: null,
    reportsFilterOrg: "all",
    reportsFilterTheater: "all",
    reportsFilterTopic: "all",
    reportsSearch: "",
    reportsSort: "latest",
    reportsLiveLoaded: false,
    reportsLiveLoading: false,
    marketCatFilter: "ALL",
    marketSort: "shock",
    marketViewMode: localStorage.getItem("ww3-mkt-view") === "table" ? "table" : "cards",
    flashSymbols: new Map(),
    wsConnected: false,
    wsInstance: null,
    wsFallbackTimer: null,
    sseConnected: false,
    sseInstance: null,
    sseRetryDelayMs: 5000,
    flashTelemetry: null,
    lastSyncAt: 0,
    lastFullFetchAt: 0,
    liveApiSupported: !window.location.hostname.endsWith(".github.io"),
    isSyncing: false,
    liveTickQueue: new Map(),
    initialDeltaBaseScore: null,
    activeTopic: null,
    liveIntelApiSupported: !window.location.hostname.endsWith(".github.io"),
    seenSignalIds: new Set(),
    newSignalIds: new Set(),
    alertsEnabled: false,
    sfxEnabled: false,
    lastDefconLevel: null,
    notifiedAlertKeys: new Set(),
    initialIntelSeeded: false,
    initialMarketsSeeded: false,
    sessionBaselineScore: null,
    rubric: null,
    lastScoreAudit: null,
    prevLiveScore: null,
    lastWsRecalcAt: 0,
    pillarDetailsExpanded: false,
    probTermExpanded: false,
  };

  const el = (id) =>document.getElementById(id);
  const tacIcon = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHref(url) {
    const s = String(url || "").trim();
    if (!/^https?:\/\//i.test(s)) return "";
    return escapeHtml(s);
  }

  function theaterLabel(code) {
    const map = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
    return map[code] || String(code || "");
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function formatSigned(val, suffix = "") {
    const sign = val >0 ? "+" : "";
    return `${sign}${val.toFixed(1)}${suffix}`;
  }

  const PREP_MARKETS = {
    us: { code: "us", label: "US ($)", symbol: "$", fxFromUsd: 1, roundTo: 1 },
    eu: { code: "eu", label: "EU (€)", symbol: "€", fxFromUsd: 0.92, roundTo: 1 },
    uk: { code: "uk", label: "UK (£)", symbol: "£", fxFromUsd: 0.79, roundTo: 1 },
    jp: { code: "jp", label: "JP (¥)", symbol: "¥", fxFromUsd: 152, roundTo: 100 },
    kr: { code: "kr", label: "KR (₩)", symbol: "₩", fxFromUsd: 1380, roundTo: 1000 },
    global: { code: "global", label: "WW ($)", symbol: "$", fxFromUsd: 1, roundTo: 1 },
  };
  const PREP_MARKET_ORDER = ["us", "eu", "uk", "jp", "kr", "global"];

  function getEffectiveMarket() {
    if (state.prepMarket && PREP_MARKETS[state.prepMarket]) {
      return state.prepMarket;
    }
    return state.lang === "ko" ? "kr" : "us";
  }

  function renderMarketSwitchHtml(activeMarket) {
    return PREP_MARKET_ORDER.map((code) => {
      const m = PREP_MARKETS[code];
      return `<button class="seg-btn ${activeMarket === code ? "is-active" : ""}" data-prep-market="${code}" type="button">${m.label}</button>`;
    }).join("");
  }

  function getStageForScore(score) {
    if (score >= 85) return 5;
    if (score >= 65) return 4;
    if (score >= 45) return 3;
    if (score >= 25) return 2;
    return 1;
  }

  function getStageMidpointScore(stage) {
    const map = { 1: 12, 2: 35, 3: 55, 4: 75, 5: 92 };
    return map[stage] ?? 12;
  }

  function getStageMinScore(stage) {
    const map = { 1: 0, 2: 25, 3: 45, 4: 65, 5: 85 };
    return map[stage] ?? 0;
  }

  function getSupplyItemQty(item) {
    const hh = clamp(Number(state.prepHouseholdSize) || 1, 1, 8);
    return item?.per_person ? hh : 1;
  }

  function getSupplyItemUnitAmount(item, market) {
    if (item?.no_purchase) return 0;
    if (market === "kr") {
      return Number(item.live_krw || item.ref_krw || 0);
    }
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us;
    const raw = Number(item.ref_usd || 0) * cfg.fxFromUsd;
    return cfg.roundTo >1 ? Math.round(raw / cfg.roundTo) * cfg.roundTo : Math.round(raw);
  }

  function getSupplyItemAmount(item, market) {
    return getSupplyItemUnitAmount(item, market) * getSupplyItemQty(item);
  }

  function formatSupplyPrice(item, market) {
    const isKo = state.lang === "ko";
    if (item?.no_purchase) {
      return isKo && item.cash_hint_ko ? item.cash_hint_ko : item.cash_hint || (isKo ? "현금 비축" : "Cash Reserve");
    }
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us;
    const qty = getSupplyItemQty(item);
    const amt = getSupplyItemAmount(item, market);
    const suffix = qty >1 ? (isKo ? ` (×${qty}인)` : ` (×${qty})`) : "";
    return `~${cfg.symbol}${amt.toLocaleString("en-US")}${suffix}`;
  }

  function formatBudgetTotal(amount, market) {
    const cfg = PREP_MARKETS[market] || PREP_MARKETS.us;
    return `${cfg.symbol}${Math.round(amount).toLocaleString("en-US")}`;
  }

  const PREP_CLICKS_KEY = "ww3_prep_clicks_v1";

  function trackPrepAffiliateClick(itemId, tier, merchant) {
    if (!itemId) return;
    try {
      const raw = localStorage.getItem(PREP_CLICKS_KEY);
      const store = raw ? JSON.parse(raw) : { total: 0, byItem: {}, byTier: {}, recent: [] };
      store.total = (store.total || 0) + 1;
      store.byItem[itemId] = (store.byItem[itemId] || 0) + 1;
      const tKey = tier || "primary";
      store.byTier[tKey] = (store.byTier[tKey] || 0) + 1;
      store.recent = [{ ts: new Date().toISOString(), itemId, tier: tKey, merchant: merchant || "", market: getEffectiveMarket() }, ...(store.recent || [])].slice(0, 50);
      localStorage.setItem(PREP_CLICKS_KEY, JSON.stringify(store));
      window.dispatchEvent(new CustomEvent("ww3:prep_click", { detail: { itemId, tier: tKey, merchant } }));
      if (typeof window.gtag === "function") {
        window.gtag("event", "prep_affiliate_click", { item_id: itemId, tier: tKey, merchant });
      }
      if (typeof window.plausible === "function") {
        window.plausible("PrepAffiliateClick", { props: { itemId, tier: tKey, merchant } });
      }
    } catch (_) {}
  }

  if (!window.__ww3PrepClickBound) {
    window.__ww3PrepClickBound = true;
    document.addEventListener("click", (e) => {
      const link = e.target?.closest?.("a[data-prep-track-item]");
      if (!link) return;
      trackPrepAffiliateClick(link.dataset.prepTrackItem, link.dataset.prepTrackTier, link.dataset.prepTrackMerchant);
    });
    window.WW3PrepAnalytics = {
      getSummary: () => {
        try {
          return JSON.parse(localStorage.getItem(PREP_CLICKS_KEY) || "{\"total\":0,\"byItem\":{},\"byTier\":{},\"recent\":[]}");
        } catch (_) {
          return { total: 0, byItem: {}, byTier: {}, recent: [] };
        }
      },
      clear: () => localStorage.removeItem(PREP_CLICKS_KEY),
    };
  }

  function buildCoupangUrl(queryText, affiliate) {
    const q = encodeURIComponent(queryText || "");
    const lptag = affiliate?.coupang_lptag || affiliate?.coupang_tag || "";
    const subid = affiliate?.coupang_subid || "ww3_prep";
    const affParams = lptag ? `&lptag=${encodeURIComponent(lptag)}&subid=${encodeURIComponent(subid)}` : "";
    return `https://www.coupang.com/np/search?q=${q}&sorter=scoreDesc${affParams}`;
  }

  function buildTierMarketUrl(item, tierKey, market, affiliate) {
    const pick = item.picks?.[tierKey];
    const isKr = market === "kr";
    if (isKr && pick?.direct_url_kr) return pick.direct_url_kr;
    if (!isKr && pick?.direct_url_us) return pick.direct_url_us;
    const qKo = pick?.query_ko || item.query_ko || item.name_ko || item.name;
    const qEn = pick?.query_en || item.query_en || item.name;
    if (isKr) return buildCoupangUrl(qKo, affiliate);
    const tag = affiliate?.amazon_tag ? `&tag=${encodeURIComponent(affiliate.amazon_tag)}` : "";
    const tldMap = { us: "com", eu: "de", uk: "co.uk", jp: "co.jp", global: "com" };
    const tld = tldMap[market] || "com";
    return `https://www.amazon.${tld}/s?k=${encodeURIComponent(qEn)}${tag}`;
  }

  function buildSupplyMarketLinks(item, market, affiliate) {
    const stdPick = item.picks?.standard;
    const qEn = encodeURIComponent(stdPick?.query_en || item.query_en || item.name);
    const qKo = encodeURIComponent(stdPick?.query_ko || item.query_ko || item.name_ko || item.name);
    const tag = affiliate?.amazon_tag ? `&tag=${encodeURIComponent(affiliate.amazon_tag)}` : "";
    const buildUrl = (host, path) => `https://${host}${path}`;
    const amz = (tld) => buildUrl(`www.amazon.${tld}`, `/s?k=${qEn}${tag}`);
    const ebay = (tld) => buildUrl(`www.ebay.${tld}`, `/sch/i.html?_nkw=${qEn}&LH_BIN=1&_sop=15`);
    const ali = (sub = "www") => buildUrl(`${sub}.aliexpress.com`, `/wholesale?SearchText=${sub === "ko" ? qKo : qEn}&SortType=price_asc`);
    const gshop = (gl) => buildUrl("www.google.com", `/search?tbm=shop&tbs=p_ord:p${gl ? `&gl=${gl}` : ""}&q=${qEn}`);
    const krPrimaryUrl = stdPick?.direct_url_kr || buildCoupangUrl(stdPick?.query_ko || item.query_ko || item.name_ko || item.name, affiliate);
    const usPrimaryUrl = stdPick?.direct_url_us || amz("com");

    const presets = {
      kr: {
        primary: {
          label: state.lang === "ko" ? "쿠팡 검증 모델 ↗" : "Coupang Pick ↗",
          url: krPrimaryUrl,
          isAmazon: false,
          merchant: "coupang",
        },
        secondary: [
          { label: state.lang === "ko" ? "네이버 최저가" : "Naver", url: item.live_url_ko || buildUrl("search.shopping.naver.com", `/search/all?query=${qKo}&sort=price_asc`), merchant: "naver" },
          { label: state.lang === "ko" ? "다나와" : "Danawa", url: buildUrl("search.danawa.com", `/dsearch.php?query=${qKo}&sort=priceASC`), merchant: "danawa" },
          { label: state.lang === "ko" ? "알리" : "AliExpress", url: ali("ko"), merchant: "aliexpress" },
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

  function toggleOwnedSupply(itemId) {
    if (!itemId) return;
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
        ? (adding ? `보유 체크됨 (총 ${cnt}종)` : `보유 해제됨 (총 ${cnt}종)`)
        : (adding ? `Marked owned (${cnt} total)` : `Unchecked (${cnt} total)`),
      adding ? "ok" : "info"
    );
    renderSurvivalPrep();
  }

  function simulateStageOnGauge(targetStage) {
    if (!state.data) return;
    const validIds = new Set((state.data.what_if_scenarios || []).map((sc) =>sc.id));
    state.selectedScenarios.clear();
    const picksByStage = {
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

  const PREP_LOADOUT_PACKS = [
    {
      id: "pack_edc",
      code: "PACK 01 // 72H EDC",
      accent: "#38bdf8",
      title_ko: "도심 72시간 코어 EDC 팩",
      title_en: "72H Urban Core EDC Pack",
      desc_ko: "평시·정전·지진·단수에 바로 쓰는 핵심 6종 · 입문 추천",
      desc_en: "6 all-hazards core essentials for blackouts, quakes & sudden evac",
      item_ids: ["bottled_water", "ifa_kit", "doc_pouch", "power_bank", "led_lantern", "crank_radio"],
    },
    {
      id: "pack_family",
      code: "PACK 02 // 14D FAMILY",
      accent: "#f59e0b",
      title_ko: "가족 2주 식수·식량 버퍼 팩",
      title_en: "14-Day Family Resilience Pack",
      desc_ko: "물류 마비·해협 봉쇄 대비 식량·정수·조리 10종 풀버퍼",
      desc_en: "10-item water, rations & off-grid cooking buffer against supply shocks",
      item_ids: ["bottled_water", "ifa_kit", "doc_pouch", "power_bank", "led_lantern", "personal_meds_warmth", "water_filter", "crank_radio", "shelf_food", "water_tabs", "camp_stove"],
    },
    {
      id: "pack_cbrn",
      code: "PACK 03 // CBRN PRO",
      accent: "#ef4444",
      title_ko: "고위험 대피 · CBRN 프로 로드아웃",
      title_en: "High-Threat Go-Bag & CBRN Pro",
      desc_ko: "방독면·40W 태양광·72h Go-Bag 중심 고내구 택티컬 세트",
      desc_en: "Respirator, 40W solar, 72h Go-Bag & filtration pro-grade tactical kit",
      item_ids: ["gobag_pack", "solar_panel", "respirator_mask", "water_filter", "crank_radio", "ifa_kit"],
    },
  ];

  const PREP_CAT_ACCENT = {
    water_food: "#38bdf8",
    power_comm: "#f59e0b",
    medical_protect: "#ef4444",
    evac_docs: "#34d399",
  };

  function renderPrepGearVisualSvg(category, accent, isLarge = false) {
    const cls = isLarge ? "arsenal-bp-svg is-large" : "prep-gear-svg";
    const stroke = escapeHtml(accent || "#38bdf8");
    const glyphs = {
      water_food: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M120 34 C120 34 94 68 94 86 A26 26 0 0 0 146 86 C146 68 120 34 120 34 Z" fill="${stroke}" fill-opacity="0.12"/><path d="M108 88 A12 12 0 0 0 120 100" stroke-opacity="0.85"/><rect x="166" y="48" width="46" height="58" rx="4" stroke-opacity="0.65"/><line x1="174" y1="64" x2="204" y2="64" stroke-opacity="0.5"/><line x1="174" y1="76" x2="198" y2="76" stroke-opacity="0.5"/><line x1="174" y1="88" x2="204" y2="88" stroke-opacity="0.5"/></g>`,
      power_comm: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="130,30 106,74 126,74 118,112 154,64 132,64" fill="${stroke}" fill-opacity="0.16"/><path d="M172 48 A28 28 0 0 1 172 96" stroke-opacity="0.65"/><path d="M184 38 A42 42 0 0 1 184 106" stroke-opacity="0.4"/><circle cx="162" cy="72" r="4" fill="${stroke}"/></g>`,
      medical_protect: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="94" y="40" width="64" height="64" rx="6" fill="${stroke}" fill-opacity="0.1"/><path d="M126 54 V90 M108 72 H144" stroke-width="3"/><path d="M186 44 L208 54 V74 C208 88 198 98 186 104 C174 98 164 88 164 74 V54 Z" stroke-opacity="0.72"/></g>`,
      evac_docs: `<g fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="104" y="44" width="54" height="64" rx="8" fill="${stroke}" fill-opacity="0.12"/><path d="M118 44 V34 A13 13 0 0 1 144 34 V44"/><line x1="104" y1="66" x2="158" y2="66" stroke-opacity="0.65"/><rect x="122" y="76" width="18" height="14" rx="2"/><path d="M176 52 H208 M176 68 H202 M176 84 H196" stroke-opacity="0.65"/></g>`,
    };
    return `<svg class="${cls}" viewBox="0 0 300 140" aria-hidden="true">${glyphs[category] || glyphs.evac_docs}</svg>`;
  }

  function openPrepGearDossier(itemId) {
    const dlg = el("prep-gear-dialog");
    const supplies = state.supplies;
    const item = (supplies?.items || []).find((it) => it.id === itemId);
    if (!dlg || !item) return;

    const isKo = state.lang === "ko";
    const market = getEffectiveMarket();
    const isOwned = state.ownedSupplies.has(item.id);
    const itemName = isKo && item.name_ko ? item.name_ko : item.name;
    const itemSpec = isKo && item.spec_ko ? item.spec_ko : item.spec;
    const itemWhy = isKo && item.why_ko ? item.why_ko : item.why;
    const shelfText = isKo && item.shelf_life_ko ? item.shelf_life_ko : item.shelf_life || (isKo ? "반영구 보관" : "Long-term");
    const priceLabel = formatSupplyPrice(item, market);
    const qty = getSupplyItemQty(item);
    const qtyText = item.per_person ? (isKo ? `개인별 ×${qty}인` : `Per-person ×${qty}`) : (isKo ? "가구 공용 1세트" : "Household ×1");
    const accent = PREP_CAT_ACCENT[item.category] || "#38bdf8";
    const catLabels = isKo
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
            name: isKo ? (item.picks?.essential?.model_ko || "입문 · 가성비") : (item.picks?.essential?.model_en || "Budget Essential"),
            note: isKo ? "최소 예산으로 핵심 규격만 빠르게 확보" : "Lowest-cost compliant baseline pick",
            url: buildTierMarketUrl(item, "essential", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
          {
            key: "standard",
            code: "TIER 02 // STANDARD ★",
            name: isKo ? (item.picks?.standard?.model_ko || "검증 베스트셀러") : (item.picks?.standard?.model_en || "Verified Standard"),
            note: isKo ? "리뷰·내구성 검증된 주력 추천 모델" : "Most reliable everyday & emergency balance",
            url: buildTierMarketUrl(item, "standard", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
          {
            key: "pro",
            code: "TIER 03 // TACTICAL PRO",
            name: isKo ? (item.picks?.pro?.model_ko || "고내구 택티컬 프로") : (item.picks?.pro?.model_en || "Pro Tactical Grade"),
            note: isKo ? "장기 정전·극한 환경 대응 고스펙 장비" : "Heavy-duty field-proven long-life gear",
            url: buildTierMarketUrl(item, "pro", market, supplies.affiliate),
            cta: merchantLabel,
            merchant: merchantKey,
          },
        ];

    const mediaItem = state.supplyMedia?.items?.[item.id] || null;
    const hasPhoto = Boolean(mediaItem?.local_img);
    const photoCreditHtml = hasPhoto && mediaItem?.source_url
      ? `<a class="arsenal-photo-credit-link" href="${escapeHtml(mediaItem.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(mediaItem.credit || "Wikimedia")} · ${escapeHtml(mediaItem.license || "CC")} ↗</a>`
      : `<span>${escapeHtml(priceLabel)}</span>`;

    dlg.innerHTML = `
      <div class="arsenal-dossier-shell" style="--cat-color:${escapeHtml(accent)}">
        <div class="arsenal-modal-visual arsenal-modal-hero${hasPhoto ? " has-photo" : ""}" style="--cat-color:${escapeHtml(accent)}">
          ${hasPhoto ? `<img class="arsenal-real-photo is-loaded" src="${escapeHtml(mediaItem.local_img)}" alt="${escapeHtml(itemName)}" decoding="async" onerror="this.remove()" /><div class="arsenal-photo-scrim" aria-hidden="true"></div>` : ""}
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
              <p>${escapeHtml(item.no_purchase ? (isKo ? "자택 방수 파우치에 소액권·동전으로 분산 보관" : "Store small bills in waterproof home pouch") : (isKo ? `보관 수명(${shelfText}) 기준 6개월마다 점검·순환 권장` : `Inspect & rotate every 6 months (${shelfText})`))}</p>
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
          <button type="button" class="btn-chip arsenal-foot-btn${isOwned ? " is-accent" : ""}" data-prep-modal-own="${escapeHtml(item.id)}">${isOwned ? (isKo ? "✓ 보유 완료 (해제)" : "✓ Owned (Unmark)") : (isKo ? "+ 보유 체크하기" : "+ Mark as Owned")}</button>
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

  function buildSupplyCardHtml(item, activeStage, market, affiliate, isCompact = false, threatPriorityInfo = null) {
    const isKo = state.lang === "ko";
    const isOwned = state.ownedSupplies.has(item.id);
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

    const catLabels = isKo
      ? { water_food: "식수·식량", power_comm: "전력·통신", medical_protect: "응급·방호", evac_docs: "대피·서류" }
      : { water_food: "Water/Food", power_comm: "Power/Comm", medical_protect: "Medical", evac_docs: "Evac/Docs" };
    const catLabel = catLabels[item.category] || "";
    const qty = getSupplyItemQty(item);
    const qtyText = item.per_person
      ? isKo ? `×${qty}인` : `×${qty}P`
      : isKo ? "공용 1세트" : "×1 Set";
    const shelfText = isKo && item.shelf_life_ko ? item.shelf_life_ko : item.shelf_life || "";
    const tagsHtml = isCompact
      ? ""
      : `<div class="prep-item-tags">
          ${catLabel ? `<span class="prep-meta-chip">${escapeHtml(catLabel)}</span>` : ""}
          <span class="prep-meta-chip is-qty">${escapeHtml(qtyText)}</span>
          ${shelfText ? `<span class="prep-meta-chip is-shelf">${escapeHtml(shelfText)}</span>` : ""}
        </div>`;

    const secondaryHtml = isCompact
      ? ""
      : links.secondary
          .slice(0, 3)
          .map(
            (s) =>
              `<a class="market-sub-link" href="${escapeHtml(s.url)}" data-prep-track-item="${escapeHtml(item.id)}" data-prep-track-tier="secondary" data-prep-track-merchant="${escapeHtml(s.merchant || s.label)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ↗</a>`
          )
          .join("");

    const footerHtml = item.no_purchase
      ? `<div class="prep-cash-note">${isKo ? "비용 0원 준비 — 집에 있는 소액권 현금·서류를 방수 파우치에 정리" : "Zero-cost step — organize small bills &amp; key docs in a waterproof pouch"}</div>`
      : `<div class="market-links-row">
          <button type="button" class="prep-dossier-btn is-primary-guide" data-prep-dossier="${escapeHtml(item.id)}">${isCompact ? (isKo ? "규격 · 가이드 →" : "Spec Guide →") : (isKo ? "규격 · 준비 가이드 →" : "Specs &amp; Guide →")}</button>
          <a class="prep-ref-link" href="${escapeHtml(links.primary.url)}" data-prep-track-item="${escapeHtml(item.id)}" data-prep-track-tier="primary" data-prep-track-merchant="${escapeHtml(links.primary.merchant || market)}" target="_blank" rel="noopener noreferrer">${isKo ? "참고 검색 ↗" : "Ref. Search ↗"}</a>
        </div>`;

    const mediaItem = state.supplyMedia?.items?.[item.id] || null;
    const hasPhoto = Boolean(mediaItem?.local_img);
    const visualHeaderHtml = isCompact
      ? ""
      : `<div class="prep-gear-visual${hasPhoto ? " has-photo" : ""}" style="--gear-accent:${escapeHtml(accent)}" data-prep-dossier="${escapeHtml(item.id)}" role="button" tabindex="0" aria-label="${escapeHtml(itemName)}">
          ${hasPhoto ? `<img class="prep-real-photo" src="${escapeHtml(mediaItem.local_img)}" alt="${escapeHtml(itemName)}" loading="lazy" decoding="async" onerror="this.remove()" /><div class="prep-photo-scrim" aria-hidden="true"></div>` : ""}
          ${renderPrepGearVisualSvg(item.category, accent, false)}
          <div class="prep-gear-visual-top">
            <span class="mono-tag ${stageBadgeClass}">${escapeHtml(stageBadge)}</span>
            <span class="prep-gear-price-pill">${escapeHtml(priceLabel)}${liveTag}</span>
          </div>
          <div class="prep-gear-visual-bottom">
            <span class="prep-gear-code">${escapeHtml(String(item.id || "").toUpperCase())}</span>
            <span class="prep-gear-inspect">${isKo ? "SPEC ↗" : "SPEC ↗"}</span>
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

  function detectActiveThreatAlerts(data, supplies) {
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
    const alerts = [];

    // 1. Nuclear / Strategic / Diplomatic Evacuation Alert
    const nucTopic = topicMap.get("nuclear_deterrence");
    const evacTopic = topicMap.get("diplomatic_evac");
    const nucSeismic = seismic.filter(
      (ev) =>ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && Number(ev.mag || 0) >= 3.8))
    );
    const nucActive = Boolean(nucTopic && (nucTopic.heat === "hot" || Number(nucTopic.mentions || 0) >= 3));
    const evacActive = Boolean(evacTopic && (evacTopic.heat === "hot" || Number(evacTopic.mentions || 0) >= 2));
    if (superpowerPts >0 || nucSeismic.length >0 || nucActive || evacActive) {
      const reasonsEn = [];
      const reasonsKo = [];
      if (superpowerPts >0) {
        reasonsEn.push(`Superpower trigger +${superpowerPts.toFixed(1)}p`);
        reasonsKo.push(`강대국 확전 트리거 +${superpowerPts.toFixed(1)}p`);
      }
      if (nucSeismic.length >0) {
        const topEv = nucSeismic[0];
        reasonsEn.push(`USGS M${Number(topEv.mag || 0).toFixed(1)} near ${topEv.watch_site || "watch site"}`);
        reasonsKo.push(`USGS M${Number(topEv.mag || 0).toFixed(1)} 지진 (${topEv.watch_site || "감시 구역"})`);
      }
      if (nucActive) {
        reasonsEn.push(`${nucTopic.tag || "#NuclearAlert"} (+${Number(nucTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${nucTopic.tag_ko || "#핵·전략무기"} (+${Number(nucTopic.surge_pct || 0)}%)`);
      }
      if (evacActive) {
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
      const isHigh = superpowerPts >0 || nucSeismic.length >0 || (nucTopic && nucTopic.heat === "hot");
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

    // 2. Energy & Maritime Chokepoint Shock
    const energyQuotes = ["BZ=F", "CL=F", "NG=F"].map((s) =>quoteMap.get(s)).filter(Boolean);
    const hotEnergy = energyQuotes.filter((q) =>Number(q.pct_change || 0) >= 3.0);
    const hormuzTopic = topicMap.get("hormuz");
    const hormuzActive = Boolean(hormuzTopic && (hormuzTopic.heat === "hot" || Number(hormuzTopic.mentions || 0) >= 3));
    if (hotEnergy.length >0 || hormuzActive) {
      const maxEnergy = hotEnergy.reduce((mx, q) =>Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn = [];
      const reasonsKo = [];
      for (const q of [...hotEnergy].sort((a, b) =>Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
        reasonsEn.push(`${q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
        reasonsKo.push(`${q.label_ko || q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
      }
      if (hormuzActive) {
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

    // 3. Food Corridor, Grain Spike & Hoarding Radar
    const foodQuotes = ["ZW=F", "ZC=F", "DBA"].map((s) =>quoteMap.get(s)).filter(Boolean);
    const hotFood = foodQuotes.filter((q) =>Number(q.pct_change || 0) >= 2.5);
    const grainTopic = topicMap.get("grain_food");
    const grainActive = Boolean(grainTopic && Number(grainTopic.mentions || 0) >= 2);
    const hoardingActive = Boolean(supplies?.hoarding_signal && supplies.hoarding_signal.status !== "CALM");
    if (hotFood.length >0 || grainActive || hoardingActive) {
      const maxFood = hotFood.reduce((mx, q) =>Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn = [];
      const reasonsKo = [];
      for (const q of [...hotFood].sort((a, b) =>Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
        reasonsEn.push(`${q.label || q.symbol} (${q.symbol}) +${Number(q.pct_change).toFixed(2)}%`);
        reasonsKo.push(`${q.label_ko || q.symbol} +${Number(q.pct_change).toFixed(2)}%`);
      }
      if (grainActive) {
        reasonsEn.push(`${grainTopic.tag || "#FoodCorridor"} (+${Number(grainTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${grainTopic.tag_ko || "#식량·곡물위기"} (+${Number(grainTopic.surge_pct || 0)}%)`);
      }
      if (hoardingActive) {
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

    // 4. Korean Peninsula / FX Capital Flight
    const krwQ = quoteMap.get("KRW=X");
    const krwPct = krwQ ? Number(krwQ.pct_change || 0) : 0;
    const krTopic = topicMap.get("korea_dmz");
    const krTopicActive = Boolean(krTopic && (krTopic.heat === "hot" || Number(krTopic.mentions || 0) >= 2));
    const krTh = theaterMap.get("KR-DMZ");
    const krDelta = krTh ? Number(krTh.delta_24h || 0) : 0;
    const krScore = krTh ? Number(krTh.score || 0) : 0;
    if (krwPct >= 0.8 || krTopicActive || krDelta >= 1.5 || krScore >= 55.0) {
      const reasonsEn = [];
      const reasonsKo = [];
      if (krwPct >= 0.8) {
        reasonsEn.push(`USD/KRW +${krwPct.toFixed(2)}%`);
        reasonsKo.push(`원/달러 환율 +${krwPct.toFixed(2)}%`);
      }
      if (krTopicActive) {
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

    // 5. Cyber & Subsea Grid Disruption
    const cyberTopic = topicMap.get("cyber_subsea");
    const cyberTopicActive = Boolean(cyberTopic && Number(cyberTopic.mentions || 0) >= 2);
    const cyberHighSigs = signals.filter((s) =>s.theater === "CYBER-GRID" && s.impact === "HIGH");
    if (cyberTopicActive || cyberHighSigs.length >0) {
      const reasonsEn = [];
      const reasonsKo = [];
      if (cyberTopicActive) {
        reasonsEn.push(`${cyberTopic.tag || "#SubseaCyber"} (+${Number(cyberTopic.surge_pct || 0)}%)`);
        reasonsKo.push(`${cyberTopic.tag_ko || "#해저케이블·사이버"} (+${Number(cyberTopic.surge_pct || 0)}%)`);
      }
      if (cyberHighSigs.length >0) {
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

  function getThreatPriorityMap(alerts) {
    const map = new Map();
    for (const alert of alerts || []) {
      for (const itemId of alert.item_ids || []) {
        if (!map.has(itemId)) {
          map.set(itemId, { alert, reason: alert.reason, reason_ko: alert.reason_ko });
        }
      }
    }
    return map;
  }

  function renderOverviewThreatBridge(activeAlerts, priorityMap) {
    const bridge = el("overview-threat-bridge");
    const summaryEl = el("overview-threat-summary");
    const chipsEl = el("overview-threat-chips");
    const ctaBtn = el("btn-overview-threat-prep");
    if (!bridge || !summaryEl || !chipsEl || !ctaBtn) return;

    if (!activeAlerts || activeAlerts.length === 0 || !state.supplies) {
      bridge.classList.add("is-hidden");
      return;
    }

    const isKo = state.lang === "ko";
    const top = activeAlerts[0];
    const extraCount = activeAlerts.length - 1;
    const title = isKo ? top.title_ko : top.title;
    const reason = isKo ? top.reason_ko : top.reason;
    summaryEl.textContent =
      extraCount >0
        ? isKo
          ? `${top.icon} ${title} (${reason}) 외 ${extraCount}건`
          : `${top.icon} ${title} (${reason}) +${extraCount} more`
        : `${top.icon} ${title} (${reason})`;

    const itemById = new Map((state.supplies.items || []).map((it) => [it.id, it]));
    const previewItems = Array.from(priorityMap.keys())
      .map((id) =>itemById.get(id))
      .filter(Boolean)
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

  function buildStage5PanelHtml(actions, isEmergency) {
    const isKo = state.lang === "ko";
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

  function bindPrepInteractiveHandlers(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-prep-own]").forEach((box) => {
      box.addEventListener("change", () =>toggleOwnedSupply(box.dataset.prepOwn));
    });
    rootEl.querySelectorAll("[data-prep-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.prepMarket = btn.dataset.prepMarket;
        localStorage.setItem(PREP_MARKET_KEY, state.prepMarket);
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-household]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = clamp(Number(btn.dataset.prepHousehold) || 1, 1, 8);
        syncHouseholdProfile({ people: val });
      });
    });
    rootEl.querySelectorAll("[data-prep-pack]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.prepPack || null;
        state.prepLoadoutPack = state.prepLoadoutPack === pid ? null : pid;
        if (state.prepLoadoutPack) {
          state.prepCategoryFilter = "ALL";
        }
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-dossier]").forEach((trigger) => {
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
    rootEl.querySelectorAll("[data-prep-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.prepLoadoutPack = null;
        state.prepCategoryFilter = btn.dataset.prepCat || "ALL";
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-missing-only]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.prepMissingOnly = !state.prepMissingOnly;
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.prepLoadoutPack = null;
        const val = btn.dataset.prepFilter;
        state.prepFilterStage =
          val === "active" || val === "stage_only" || val === "all" || val === "threat" ? val : "active";
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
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
    rootEl.querySelectorAll("[data-prep-select-stage]").forEach((btn) => {
      btn.addEventListener("click", () => {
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
    rootEl.querySelectorAll("[data-prep-sim-stage]").forEach((btn) => {
      btn.addEventListener("click", () =>simulateStageOnGauge(Number(btn.dataset.prepSimStage)));
    });
  }

  function renderSurvivalPrep() {
    if (!state.data || !state.supplies) return;
    const supplies = state.supplies;
    const isKo = state.lang === "ko";
    const market = getEffectiveMarket();

    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const hasSim = proj.hasSim;
    const liveScore = hasSim ? proj.projScore : baseScore;
    const liveStage = getStageForScore(liveScore);
    const liveStageMeta =
      (supplies.stages || []).find((st) =>st.stage === liveStage) || (supplies.stages || [])[0];

    const isCustom = state.prepMode === "custom" && Number.isFinite(state.prepCustomScore);
    const effectiveScore = isCustom ? clamp(state.prepCustomScore, 0, 100) : liveScore;
    const effectiveStage = getStageForScore(effectiveScore);
    const stageMeta =
      (supplies.stages || []).find((st) =>st.stage === effectiveStage) || (supplies.stages || [])[0];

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
      stageBadge.textContent = activeAlerts.length >0 ? `${liveStageMeta.code}·${activeAlerts.length}` : liveStageMeta.code;
      stageBadge.className = `tab-count ${liveStage >= 4 ? "is-danger" : liveStage === 3 || activeAlerts.length >0 ? "is-amber" : ""}`;
    }

    const items = supplies.items || [];
    const requiredItems = items.filter((it) =>it.stage <= Math.min(4, effectiveStage));
    const stageOnlyItems = items.filter((it) =>it.stage === effectiveStage);
    const ownedRequired = requiredItems.filter((it) =>state.ownedSupplies.has(it.id));
    const missingRequired = requiredItems.filter((it) => !state.ownedSupplies.has(it.id));
    const readinessPct =
      requiredItems.length >0 ? Math.round((ownedRequired.length / requiredItems.length) * 100) : 100;
    const gapBudget = missingRequired.reduce(
      (sum, it) =>sum + getSupplyItemAmount(it, market),
      0
    );

    const stageTitle = isKo ? stageMeta.title_ko : stageMeta.title;
    const stageStance = isKo ? stageMeta.stance_ko : stageMeta.stance;
    const stageDirective = isKo ? stageMeta.directive_ko : stageMeta.directive;
    const liveStance = isKo ? liveStageMeta.stance_ko : liveStageMeta.stance;

    const hubPrepMeta = el("hub-prep-meta");
    if (hubPrepMeta) {
      const liveRequired = items.filter((it) =>it.stage <= Math.min(4, liveStage));
      const liveOwned = liveRequired.filter((it) =>state.ownedSupplies.has(it.id));
      const liveReadiness = liveRequired.length >0 ? Math.round((liveOwned.length / liveRequired.length) * 100) : 100;
      const threatSuffixKo = activeAlerts.length >0 ? ` · 위협경보 ${activeAlerts.length}건` : "";
      const threatSuffixEn = activeAlerts.length >0 ? ` · ${activeAlerts.length} live alert(s)` : "";
      hubPrepMeta.textContent = isKo
        ? `현재 ${liveStageMeta.code} (${liveStance}) · 준비율 ${liveReadiness}%${threatSuffixKo}`
        : `${liveStageMeta.code} active (${liveStance}) · ${liveReadiness}% ready${threatSuffixEn}`;
    }

    // 1. Overview compact Survival Protocol card (when present)
    const overviewCard = el("overview-prep-card");
    if (overviewCard) {
      const topMissingOrStage = items.filter((it) =>it.stage === Math.min(4, liveStage)).slice(0, 3);
      const previewContent =
        liveStage === 5
          ? buildStage5PanelHtml(supplies.stage5_actions, true)
          : `<div class="prep-items-grid is-compact">${topMissingOrStage
              .map((it) =>buildSupplyCardHtml(it, liveStage, market, supplies.affiliate, true))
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

    // 2. Full Survival Kit Tab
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
        modeBar.querySelectorAll("[data-prep-mode]").forEach((btn) => {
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
        const sliderEl = modeBar.querySelector("#prep-score-slider");
        if (sliderEl) {
          sliderEl.addEventListener("input", () => {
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
              ? isKo ? "미리보기 (실시간 동일)" : "PREVIEW (LIVE)"
              : isKo ? "미리보기 중" : "PREVIEWING";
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
              .map((id) =>itemById.get(id))
              .filter(Boolean)
              .map((it) => (isKo && it.name_ko ? it.name_ko : it.name))
              .slice(0, 4);
            const actionLinks = (al.action_ids || [])
              .map((id) =>actionById.get(id))
              .filter(Boolean)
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
                    `<button type="button" class="prep-hh-btn ${hhSize === n ? "is-active" : ""}" data-prep-household="${n}">${isKo ? (n === 4 ? "4인+" : `${n}인`) : (n === 4 ? "4+" : `${n}P`)}</button>`
                )
                .join("")}
            </div>
          </div>
          <div class="prep-filter-row">
            ${
              priorityMap.size >0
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
                  `<button type="button" class="prep-cat-btn ${state.prepCategoryFilter === c.id ? "is-active" : ""}" data-prep-cat="${c.id}">${escapeHtml(c.label)}</button>`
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
            copyWithFeedback(copyShopBtn, isKo ? `✓ ${stageTitle} 필수 물품 모두 보유 완료!` : `✓ All ${stageTitle} essentials stocked!`, isKo ? "모두 보유!" : "All Ready!");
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
          if (resetOwnedBtn.dataset.armed !== "1") {
            resetOwnedBtn.dataset.armed = "1";
            resetOwnedBtn.classList.add("is-accent");
            resetOwnedBtn.textContent = isKo ? "한 번 더 클릭 시 초기화" : "Click again to reset";
            window.setTimeout(() => {
              if (resetOwnedBtn.isConnected && resetOwnedBtn.dataset.armed === "1") {
                resetOwnedBtn.dataset.armed = "0";
                resetOwnedBtn.classList.remove("is-accent");
                resetOwnedBtn.textContent = isKo ? `보유 초기화 (${state.ownedSupplies.size})` : `Reset Owned (${state.ownedSupplies.size})`;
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
          WW3Loader.ensureCommunityModule().then(() => {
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
          }).catch(() => {});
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
        const pkItems = pk.item_ids.map((id) => itemById.get(id)).filter(Boolean);
        const ownedCnt = pkItems.filter((it) => state.ownedSupplies.has(it.id)).length;
        const missingPk = pkItems.filter((it) => !state.ownedSupplies.has(it.id));
        const pct = pkItems.length ? Math.round((ownedCnt / pkItems.length) * 100) : 0;
        const remBudget = missingPk.reduce((sum, it) => sum + getSupplyItemAmount(it, market), 0);
        const isActive = state.prepLoadoutPack === pk.id;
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
              <span>${missingPk.length === 0 ? (isKo ? "✓ 로드아웃 완료" : "✓ Loadout Ready") : (isKo ? `미보유 ${missingPk.length}종 · ${formatBudgetTotal(remBudget, market)}` : `${missingPk.length} missing · ${formatBudgetTotal(remBudget, market)}`)}</span>
              <span class="prep-pack-cta">${isActive ? (isKo ? "필터 해제" : "Active ✓") : (isKo ? "구성품 보기 →" : "Inspect →")}</span>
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
      const activeHazard = state.prepHazardFilter && state.prepHazardFilter !== "ALL" ? getPrepHazardById(state.prepHazardFilter) : null;
      const activePack = state.prepLoadoutPack ? PREP_LOADOUT_PACKS.find((p) => p.id === state.prepLoadoutPack) : null;
      if (activeHazard) {
        const hazSet = new Set(activeHazard.item_ids);
        visibleItems = items.filter((it) => hazSet.has(it.id));
      } else if (activePack) {
        const packSet = new Set(activePack.item_ids);
        visibleItems = items.filter((it) => packSet.has(it.id));
      } else if (state.prepFilterStage === "threat" && priorityMap.size > 0) {
        visibleItems = items
          .filter((it) => priorityMap.has(it.id))
          .sort((a, b) => Number(state.ownedSupplies.has(a.id)) - Number(state.ownedSupplies.has(b.id)) || a.stage - b.stage);
      } else if (state.prepFilterStage === "active") {
        visibleItems = requiredItems;
      } else if (state.prepFilterStage === "stage_only") {
        visibleItems = effectiveStage === 5 ? items : stageOnlyItems;
      }
      if (state.prepCategoryFilter && state.prepCategoryFilter !== "ALL") {
        visibleItems = visibleItems.filter((it) => it.category === state.prepCategoryFilter);
      }
      if (state.prepMissingOnly) {
        visibleItems = visibleItems.filter((it) => !state.ownedSupplies.has(it.id));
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
          .map((it) =>buildSupplyCardHtml(it, effectiveStage, market, supplies.affiliate, false, priorityMap.get(it.id) || null))
          .join("");
        bindPrepInteractiveHandlers(grid);
      }
    }

    const disc = el("prep-disclosure");
    if (disc) {
      const affNote = isKo
        ? "비용이 들지 않는 기본 대비가 언제나 1순위입니다. 모든 장비 안내는 광고·협찬이 아닌 재난·민방위 표준 기준이며, 외부 링크는 규격 참고용입니다."
        : "Zero-cost foundational readiness always comes first. All checklists follow neutral civil-defense standards (FEMA / MSB / BBK) with no sponsored placements; outbound search links are optional spec references.";
      disc.textContent = affNote;
    }
  }

  function formatDistanceToOutbreak(score) {
    const remaining = Math.max(0, 100 - clamp(score, 0, 100));
    if (remaining <= 0.05) {
      return I18N[state.lang].outbreakReached;
    }
    return state.lang === "ko"
      ? `선전포고(100p)까지 ${remaining.toFixed(1)}p 남음`
      : `${remaining.toFixed(1)} PTS TO WW3 DECLARATION`;
  }

  function getVerdictForScore(score) {
    if (state.lang === "ko") {
      if (score >= 98)
        return ["3차 세계대전 개전 · 선전포고 임계 도달", "전면전 임계선(100p) 도달. 강대국 간 선전포고 및 직접 충돌이 현실화된 상태입니다."];
      if (score >= 85)
        return ["DEFCON 1 · 개전 직전 (총동원 단계)", "1939년 개전 전야 수준입니다. 비상 물자, 대피 경로 및 가족 연락망을 즉시 점검하세요."];
      if (score >= 65)
        return ["DEFCON 2 · 강대국 직접 대치 국면", "쿠바 미사일 위기급 대치 국면입니다. 연료·현금·비상식량 점검이 필요한 경고 구간입니다."];
      if (score >= 45)
        return ["DEFCON 3 · 대규모 지역전 격화", "2022년 우크라이나 침공 당시 수준의 충격파입니다. 에너지·해협 봉쇄 여부를 예의주시하세요."];
      if (score >= 25)
        return ["DEFCON 4 · 국지전 지속 (전면전 여유 구간)", "다중 전선에서 국지전과 군비 경쟁이 진행 중이나, 3차 대전(100p)까지는 아직 상당한 여력이 있습니다."];
      return ["DEFCON 5 · 글로벌 평화 상태", "강대국 간 직접 충돌 징후가 거의 없는 평시 상태입니다. 안심하고 일상을 유지하세요."];
    }
    if (score >= 98)
      return ["WW3 OUTBREAK · FORMAL DECLARATION", "100p threshold reached. Great-power war declarations & direct strategic clash active."];
    if (score >= 85)
      return ["DEFCON 1 · IMMINENT WAR DECLARATION", "Eve of global war (1939 level). Mobilization & nuclear posture near breaking point."];
    if (score >= 65)
      return ["DEFCON 2 · SUPERPOWER BRINKMANSHIP", "Cuban-Missile-grade standoff. Direct great-power confrontation & nuclear signaling."];
    if (score >= 45)
      return ["DEFCON 3 · MAJOR REGIONAL ESCALATION", "2022 Ukraine-scale shockwaves. Multi-theater kinetic strikes & supply-route disruption."];
    if (score >= 25)
      return ["DEFCON 4 · CONTAINED PROXY FRICTION", "Regional wars & arms buildup continue, but ~60 points of headroom remain before WW3."];
    return ["DEFCON 5 · GLOBAL PEACETIME", "Rare planetary calm. Great-power channels open; outbreak risk remains minimal."];
  }

  function formatTimestamp(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    const lhh = String(d.getHours()).padStart(2, "0");
    const lmin = String(d.getMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${min}Z · ${lhh}:${lmin}L`;
  }

  function formatDualClockShort(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const uh = String(d.getUTCHours()).padStart(2, "0");
    const um = String(d.getUTCMinutes()).padStart(2, "0");
    const lh = String(d.getHours()).padStart(2, "0");
    const lm = String(d.getMinutes()).padStart(2, "0");
    return `${uh}:${um}Z / ${lh}:${lm}L`;
  }

  function getSourceTierMeta(sig, isKo) {
    const ch = String(sig?.channel || "").toUpperCase();
    const src = String(sig?.source_name || "").toLowerCase();
    if (ch === "CH-05" || /\b(mod|dod|nato|un |iaea|usgs|centcom|pentagon|ministry|idf|gov|embassy|state dept)\b/i.test(src)) {
      return {
        cls: "is-t1",
        label: isKo ? "T1 공식" : "T1 OFFICIAL",
        title: isKo ? "Tier 1: 정부·국방부·국제기구 공식 발표" : "Tier 1: Official Government / MoD / International Agency",
      };
    }
    if (ch === "CH-01" || /\b(reuters|ap |associated press|afp|bloomberg|bbc|ft|financial times|wsj|nyt|guardian|dw|al jazeera)\b/i.test(src)) {
      return {
        cls: "is-t2",
        label: isKo ? "T2 통신·주요지" : "T2 WIRE",
        title: isKo ? "Tier 2: 글로벌 통신사 및 검증된 주요 외신" : "Tier 2: Major Wire Service & Verified News Desk",
      };
    }
    if (ch === "CH-03" || /\b(isw|csis|rusi|rand|osint|defense|janes|38 north|aspi|fas|bellingcat)\b/i.test(src)) {
      return {
        cls: "is-t3",
        label: isKo ? "T3 OSINT·연구" : "T3 OSINT",
        title: isKo ? "Tier 3: 국방 싱크탱크·OSINT 전문 분석" : "Tier 3: Defense Think-Tank & OSINT Analysis",
      };
    }
    return {
      cls: "is-t4",
      label: isKo ? "T4 시장·소셜" : "T4 FEED",
      title: isKo ? "Tier 4: 시장 시세·소셜 트렌드 보조 신호" : "Tier 4: Market Tick / Social Velocity Signal",
    };
  }

  function applyTheme(theme) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeVal === resolved);
    });
    const quickThemeBtn = el("btn-theme-quick");
    if (quickThemeBtn) {
      quickThemeBtn.textContent = resolved === "light" ? "LIGHT" : "DARK";
      quickThemeBtn.setAttribute("aria-pressed", String(resolved === "light"));
      quickThemeBtn.dataset.currentTheme = resolved;
    }
    if (state.data) renderTrendSparkline();
    window.dispatchEvent(new CustomEvent("ww3:themechange", { detail: { theme: resolved } }));
  }

  const SUPPORTED_LANGS = ["en", "ko"];

  function resolveSupportedLang(raw) {
    const code = String(raw || "").toLowerCase().trim().split(/[-_]/)[0];
    return SUPPORTED_LANGS.includes(code) && I18N[code] ? code : "en";
  }

  function detectInitialLang() {
    try {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      if (urlLang) return resolveSupportedLang(urlLang);
    } catch {}
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved) return resolveSupportedLang(saved);
    } catch {}
    try {
      const primary = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || "en";
      const code = String(primary).toLowerCase().split(/[-_]/)[0];
      if (SUPPORTED_LANGS.includes(code) && I18N[code]) return code;
    } catch {}
    return "en";
  }

  function registerLocalePack(code, dictObj) {
    const norm = String(code || "").toLowerCase().trim();
    if (!norm || !dictObj || typeof dictObj !== "object") return false;
    I18N[norm] = { ...I18N.en, ...(I18N[norm] || {}), ...dictObj };
    if (!SUPPORTED_LANGS.includes(norm)) SUPPORTED_LANGS.push(norm);
    return true;
  }

  if (window.WW3_I18N_PACKS && typeof window.WW3_I18N_PACKS === "object") {
    Object.entries(window.WW3_I18N_PACKS).forEach(([k, v]) => registerLocalePack(k, v));
  }

  function applyLang(lang) {
    const resolved = resolveSupportedLang(lang);
    state.lang = resolved;
    document.documentElement.setAttribute("lang", resolved);
    document.documentElement.setAttribute("dir", resolved === "ar" ? "rtl" : "ltr");
    try { localStorage.setItem(LANG_KEY, resolved); } catch {}
    window.dispatchEvent(new CustomEvent("ww3:langchange", { detail: { lang: resolved } }));
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.lang === resolved);
    });
    const langCodeEl = el("lang-current-code");
    if (langCodeEl) langCodeEl.textContent = resolved.toUpperCase();

    const dict = { ...I18N.en, ...(I18N[resolved] || {}) };
    el("site-subtitle").textContent = dict.subtitle;
    if (el("dial-label-left")) el("dial-label-left").textContent = dict.dialLeft;
    if (el("dial-label-right")) el("dial-label-right").textContent = dict.dialRight;
    if (el("scale-label-left")) el("scale-label-left").textContent = dict.scaleLeft;
    if (el("scale-label-right")) el("scale-label-right").textContent = dict.scaleRight;
    if (el("btn-open-feedback")) el("btn-open-feedback").textContent = resolved === "ko" ? "피드백 보내기" : "Send Feedback";
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.dataset.i18n;
      if (dict[key]) node.textContent = dict[key];
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      const key = node.dataset.i18nPlaceholder;
      if (dict[key]) node.setAttribute("placeholder", dict[key]);
    });
    document.querySelectorAll("[data-i18n-html]").forEach((node) => {
      const key = node.dataset.i18nHtml;
      if (dict[key]) node.innerHTML = dict[key];
    });

    updateAlertToggleUi();
    updateSfxToggleUi();
    if (state.data) renderAll();
  }

  const SIM_COMBO_PRESETS = [
    {
      id: "me_energy_shock",
      label: "Middle East Energy Shock",
      label_ko: "중동 에너지 쇼크",
      sub: "Gulf Refinery Strike + Hormuz Tanker Standoff",
      sub_ko: "걸프 정유 드론 타격 + 호르무즈 유조선 대치",
      scenarioIds: ["gulf_refinery_drone", "hormuz_tanker_standoff"],
      isDeesc: false,
    },
    {
      id: "eu_winter_break",
      label: "Eastern Europe Escalation",
      label_ko: "동유럽 확전 분기점",
      sub: "Ukraine Grid Blitz + NATO Airspace Shootdown",
      sub_ko: "러 겨울 전력망 공습 + 나토 영공 오폭·격추",
      scenarioIds: ["ukraine_winter_grid", "nato_airspace_incident"],
      isDeesc: false,
    },
    {
      id: "ea_dual_flash",
      label: "Northeast Asia Dual Tension",
      label_ko: "동북아 동시 긴장",
      sub: "Taiwan Gray-Zone + DPRK Nuke/NLL Provocation",
      sub_ko: "대만 회색지대 포위 + 북 7차 핵징후·NLL 교전",
      scenarioIds: ["taiwan_grayzone_boarding", "dprk_nuke_nll_provocation"],
      isDeesc: false,
    },
    {
      id: "diplomatic_thaw",
      label: "Diplomatic Thaw & Truce",
      label_ko: "외교 해빙 · 휴전",
      sub: "Ukraine Ceasefire + Red Sea Safe Corridor",
      sub_ko: "우크라 휴전 타결 + 중동·홍해 안전 항로 합의",
      scenarioIds: ["ukraine_holiday_ceasefire", "redsea_maritime_deal"],
      isDeesc: true,
    },
  ];

  const PILLAR_MAX_MAP = { fronts: 25, superpower: 30, intel: 20, markets: 15, diplomacy: 10 };

  const CUSTOM_IMPACT_PROFILES = {
    energy: {
      pillars: { fronts: 0.25, superpower: 0.1, intel: 0.2, markets: 0.3, diplomacy: 0.15 },
      shocksPerPt: { brent_pct: 1.8, krw_pct: 0.3, gold_pct: 0.5, vix_pts: 0.7 },
    },
    finance: {
      pillars: { fronts: 0.15, superpower: 0.2, intel: 0.2, markets: 0.3, diplomacy: 0.15 },
      shocksPerPt: { brent_pct: 0.5, krw_pct: 0.5, gold_pct: 0.45, vix_pts: 0.9 },
    },
    global: {
      pillars: { fronts: 0.25, superpower: 0.25, intel: 0.2, markets: 0.2, diplomacy: 0.1 },
      shocksPerPt: { brent_pct: 1.1, krw_pct: 0.35, gold_pct: 0.55, vix_pts: 0.85 },
    },
    deesc: {
      pillars: { fronts: 0.25, superpower: 0.2, intel: 0.2, markets: 0.2, diplomacy: 0.15 },
      shocksPerPt: { brent_pct: 1.0, krw_pct: 0.25, gold_pct: 0.45, vix_pts: 0.6 },
    },
  };

  function computeSimulationProjection() {
    const overall = state.data?.overall || {};
    const baseScore = clamp(Number(overall.score) || 0, 0, 100);
    const hardCap = Number.isFinite(Number(overall.hard_cap)) ? Number(overall.hard_cap) : 55.0;
    const basePillarsRaw = overall.pillar_map || {};
    const pillarsBase = {
      fronts: Number(basePillarsRaw.fronts) || 0,
      superpower: Number(basePillarsRaw.superpower) || 0,
      intel: Number(basePillarsRaw.intel) || 0,
      markets: Number(basePillarsRaw.markets) || 0,
      diplomacy: Number(basePillarsRaw.diplomacy) || 0,
    };
    const pillarDeltas = { fronts: 0, superpower: 0, intel: 0, markets: 0, diplomacy: 0 };
    const shockTotals = { brent_pct: 0, krw_pct: 0, gold_pct: 0, vix_pts: 0 };

    let linearDelta = 0;
    let capUnlockedBySim = false;
    let activeCount = 0;
    let positiveCount = 0;
    const theaterCounts = {};

    for (const sc of state.data?.what_if_scenarios || []) {
      if (!state.selectedScenarios.has(sc.id)) continue;
      activeCount += 1;
      const d = Number(sc.delta) || 0;
      linearDelta += d;
      if (d >0) {
        positiveCount += 1;
        const tid = sc.theater_id || "global";
        theaterCounts[tid] = (theaterCounts[tid] || 0) + 1;
      }
      if (sc.unlocks_cap) capUnlockedBySim = true;
      if (sc.pillars) {
        for (const k of Object.keys(pillarDeltas)) {
          pillarDeltas[k] += Number(sc.pillars[k]) || 0;
        }
      }
      if (sc.market_shocks) {
        shockTotals.brent_pct += Number(sc.market_shocks.brent_pct) || 0;
        shockTotals.krw_pct += Number(sc.market_shocks.krw_pct) || 0;
        shockTotals.gold_pct += Number(sc.market_shocks.gold_pct) || 0;
        shockTotals.vix_pts += Number(sc.market_shocks.vix_pts) || 0;
      }
    }

    for (const c of state.customScenarios) {
      if (!c.selected) continue;
      activeCount += 1;
      const d = Number(c.delta) || 0;
      linearDelta += d;
      if (d >0) {
        positiveCount += 1;
        const tid = c.impactType || "global";
        theaterCounts[tid] = (theaterCounts[tid] || 0) + 1;
      }
      if (c.superpower) capUnlockedBySim = true;
      const prof = CUSTOM_IMPACT_PROFILES[c.impactType] || CUSTOM_IMPACT_PROFILES.global;
      for (const k of Object.keys(pillarDeltas)) {
        pillarDeltas[k] += d * (prof.pillars[k] || 0.2);
      }
      shockTotals.brent_pct += d * prof.shocksPerPt.brent_pct;
      shockTotals.krw_pct += d * prof.shocksPerPt.krw_pct;
      shockTotals.gold_pct += d * prof.shocksPerPt.gold_pct;
      shockTotals.vix_pts += d * prof.shocksPerPt.vix_pts;
    }

    // Non-Linear Cascading Escalation Engine (Multi-front overstretch + same-theater spiral + alliance trigger)
    let cascadeBonus = 0;
    const cascadeReasonsEn = [];
    const cascadeReasonsKo = [];
    if (positiveCount >= 2 && linearDelta >0) {
      const distinctTheaters = Object.keys(theaterCounts).length;
      if (distinctTheaters >= 3) {
        cascadeBonus += 6.5;
        cascadeReasonsEn.push("Multi-Front Overstretch (3+ theaters: +6.5p)");
        cascadeReasonsKo.push("다중 전선 동시 과부하 (3개+ 전선: +6.5p)");
      } else if (distinctTheaters === 2) {
        cascadeBonus += 3.0;
        cascadeReasonsEn.push("Cross-Theater Contagion (2 theaters: +3.0p)");
        cascadeReasonsKo.push("2개 전선 동시 확전 파급 (+3.0p)");
      }
      let sameTheaterExtras = 0;
      for (const cnt of Object.values(theaterCounts)) {
        if (cnt >= 2) sameTheaterExtras += cnt - 1;
      }
      if (sameTheaterExtras >0) {
        const spiralPts = Math.min(5.0, sameTheaterExtras * 2.5);
        cascadeBonus += spiralPts;
        cascadeReasonsEn.push(`Same-Theater Escalation Spiral (+${spiralPts.toFixed(1)}p)`);
        cascadeReasonsKo.push(`단일 전선 연쇄 확전 스파이럴 (+${spiralPts.toFixed(1)}p)`);
      }
      if (capUnlockedBySim) {
        cascadeBonus += 3.5;
        cascadeReasonsEn.push("Alliance / Superpower Retaliation Cascade (+3.5p)");
        cascadeReasonsKo.push("동맹 자동개입·강대국 보복 연쇄 (+3.5p)");
      }
      cascadeBonus = Math.round(Math.min(15.0, cascadeBonus) * 10) / 10;
      if (cascadeBonus >0) {
        pillarDeltas.fronts += cascadeBonus * 0.45;
        pillarDeltas.superpower += cascadeBonus * 0.35;
        pillarDeltas.markets += cascadeBonus * 0.2;
      }
    }

    const rawDelta = linearDelta + cascadeBonus;
    const hasSim = activeCount >0;
    const baseAlreadyAboveCap = baseScore >hardCap + 0.05;
    const uncappedProj = clamp(baseScore + rawDelta, 0, 100);
    let projScore = uncappedProj;
    let capApplied = false;

    if (hasSim && rawDelta >0 && !capUnlockedBySim && !baseAlreadyAboveCap && uncappedProj >hardCap) {
      projScore = hardCap;
      capApplied = true;
    }
    projScore = Math.round(projScore * 10) / 10;
    const effectiveDelta = Math.round((projScore - baseScore) * 10) / 10;

    const pillarsProjected = {};
    for (const k of Object.keys(pillarsBase)) {
      pillarsProjected[k] = Math.round(clamp(pillarsBase[k] + pillarDeltas[k], 0, PILLAR_MAX_MAP[k]) * 10) / 10;
    }

    const predMarkets = state.data?.prediction_markets || [];
    const engine = window.WW3ScoreEngine;
    const baseMktScore = clamp((pillarsBase.markets / 15) * 100, 0, 100);
    const projMktScore = clamp((pillarsProjected.markets / 15) * 100, 0, 100);
    const baseProbObj = engine?.computeImpliedProbability
      ? engine.computeImpliedProbability(baseScore, baseMktScore, pillarsBase.superpower, predMarkets)
      : null;
    const projProbObj = engine?.computeImpliedProbability
      ? engine.computeImpliedProbability(projScore, projMktScore, pillarsProjected.superpower, predMarkets)
      : null;
    const baseProb = Number.isFinite(Number(baseProbObj?.prob_12m_pct)) ? Number(baseProbObj.prob_12m_pct) : clamp(baseScore * 0.4, 1, 95);
    const projProb = Number.isFinite(Number(projProbObj?.prob_12m_pct)) ? Number(projProbObj.prob_12m_pct) : clamp(projScore * 0.4, 1, 95);

    const tape = state.data?.market_tape || [];
    const findQuote = (sym, fallback) => {
      const q = tape.find((item) =>item.symbol === sym);
      return Number.isFinite(Number(q?.price)) ? Number(q.price) : fallback;
    };
    const brentCur = findQuote("BZ=F", 83.0);
    const krwCur = findQuote("KRW=X", 1325.0);
    const goldCur = findQuote("GC=F", 3750.0);
    const vixCur = findQuote("^VIX", 23.0);

    const brentPct = Math.round(clamp(shockTotals.brent_pct, -35, 80) * 10) / 10;
    const krwPct = Math.round(clamp(shockTotals.krw_pct, -12, 25) * 10) / 10;
    const goldPct = Math.round(clamp(shockTotals.gold_pct, -20, 40) * 10) / 10;
    const vixPts = Math.round(clamp(shockTotals.vix_pts, -12, 45) * 10) / 10;

    const marketShocks = {
      brent: { current: brentCur, projected: Math.round(brentCur * (1 + brentPct / 100) * 100) / 100, pct: brentPct },
      krw: { current: krwCur, projected: Math.round(krwCur * (1 + krwPct / 100)), pct: krwPct },
      gold: { current: goldCur, projected: Math.round(goldCur * (1 + goldPct / 100)), pct: goldPct },
      vix: { current: vixCur, projected: Math.round(clamp(vixCur + vixPts, 10, 90) * 10) / 10, pts: vixPts },
    };

    return {
      baseScore,
      linearDelta: Math.round(linearDelta * 10) / 10,
      cascadeBonus,
      cascadeReasonsEn,
      cascadeReasonsKo,
      rawDelta: Math.round(rawDelta * 10) / 10,
      uncappedProj: Math.round(uncappedProj * 10) / 10,
      projScore,
      effectiveDelta,
      hardCap,
      capApplied,
      capUnlockedBySim,
      hasSim,
      activeCount,
      pillarsBase,
      pillarsProjected,
      baseProb,
      projProb,
      marketShocks,
      baseStage: getStageForScore(baseScore),
      projStage: getStageForScore(projScore),
    };
  }

  function getSimulatedDelta() {
    if (!state.data) return 0;
    return computeSimulationProjection().effectiveDelta;
  }

  function getActiveScenarioCount() {
    return state.selectedScenarios.size + state.customScenarios.filter((c) =>c.selected).length;
  }

  function getTheaterScenarioBoost(theaterId) {
    if (!state.data) return 0;
    let boost = 0;
    for (const sc of state.data.what_if_scenarios) {
      if (state.selectedScenarios.has(sc.id) && sc.theater_id === theaterId) boost += sc.delta;
    }
    return boost;
  }

  function serializeCustomScenariosParam() {
    return state.customScenarios
      .map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}|${c.superpower ? 1 : 0}|${c.impactType || "global"}`)
      .join(";");
  }

  const TAB_TO_PATH = {
    overview: "/",
    prep: "/prep",
    map: "/map",
    signals: "/intel",
    arsenal: "/arsenal",
    markets: "/markets",
    simulator: "/simulator",
    reports: "/reports",
    warroom: "/warroom",
  };
  const PATH_TO_TAB = {
    "/": "overview",
    "/status": "overview",
    "/overview": "overview",
    "/readiness": "prep",
    "/prep": "prep",
    "/map": "map",
    "/markets": "markets",
    "/arsenal": "arsenal",
    "/warfare": "arsenal",
    "/intel": "signals",
    "/signals": "signals",
    "/reports": "reports",
    "/simulator": "simulator",
    "/community": "warroom",
    "/warroom": "warroom",
  };

  function resolveTabFromLocation() {
    const cleanPath = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
    if (PATH_TO_TAB[cleanPath]) return PATH_TO_TAB[cleanPath];
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") || "overview";
  }

  function syncUrlState(pushHistory = false) {
    const existingPost = new URLSearchParams(window.location.search).get("post");
    const params = new URLSearchParams();
    if (state.activeTab === "warroom" && existingPost) params.set("post", existingPost);
    if (state.activeTab === "signals") {
      if (state.theaterFilter && state.theaterFilter !== "ALL") params.set("th", state.theaterFilter);
      if (state.searchQuery && state.searchQuery.trim()) params.set("q", state.searchQuery.trim().slice(0, 60));
    } else if (state.activeTab === "reports") {
      if (state.reportsFilterTheater && state.reportsFilterTheater !== "all") params.set("th", state.reportsFilterTheater);
      if (state.reportsFilterOrg && state.reportsFilterOrg !== "all") params.set("org", state.reportsFilterOrg);
      if (state.reportsSearch && state.reportsSearch.trim()) params.set("q", state.reportsSearch.trim().slice(0, 60));
    }
    if (state.selectedScenarios.size >0) params.set("s", Array.from(state.selectedScenarios).join(","));
    if (state.customScenarios.length >0) {
      params.set("c", serializeCustomScenariosParam());
    }
    const targetPath = TAB_TO_PATH[state.activeTab] || "/";
    const qs = params.toString();
    const nextUrl = qs ? `${targetPath}?${qs}` : targetPath;
    const curUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl === curUrl) return;
    if (pushHistory) {
      window.history.pushState({ tab: state.activeTab }, "", nextUrl);
    } else {
      window.history.replaceState({ tab: state.activeTab }, "", nextUrl);
    }
  }

  function buildShareUrl(forceSimulatorTab = false) {
    const params = new URLSearchParams();
    if (forceSimulatorTab) params.set("tab", "simulator");
    if (state.selectedScenarios.size >0) params.set("s", Array.from(state.selectedScenarios).join(","));
    if (state.customScenarios.length >0) {
      params.set("c", serializeCustomScenariosParam());
    }
    const qs = params.toString();
    return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ""}`;
  }

  function buildShareSummaryText() {
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const simDelta = proj.effectiveDelta;
    const projScore = proj.projScore;
    const distLabel = formatDistanceToOutbreak(projScore);
    const titles = [
      ...state.data.what_if_scenarios
        .filter((sc) =>state.selectedScenarios.has(sc.id))
        .map((sc) => (state.lang === "ko" && sc.short_label_ko ? sc.short_label_ko : sc.short_label || sc.title)),
      ...state.customScenarios.filter((c) =>c.selected).map((c) =>c.title),
    ];
    if (titles.length === 0) {
      return `WHERE IS WW3? Global Tension Index is ${baseScore.toFixed(1)}/100 (${distLabel}). Prepare calmly — live today with gratitude, not fear.\n${buildShareUrl(false)}`;
    }
    return `WHERE IS WW3? What-If [${titles.join(" + ")}]: Global Tension Index ${baseScore.toFixed(1)} → ${projScore.toFixed(1)}/100 (${formatSigned(simDelta, "p")}).\nExplore & prepare calmly: ${buildShareUrl(true)}`;
  }

  function openShareOnX() {
    const text = buildShareSummaryText();
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  let _appToastTimer = null;
  function showAppToast(msg, tone = "info") {
    const toast = el("app-toast");
    if (!toast || !msg) return;
    toast.textContent = String(msg);
    toast.classList.remove("is-hidden", "is-ok", "is-warn");
    if (tone === "ok") toast.classList.add("is-ok");
    else if (tone === "warn") toast.classList.add("is-warn");
    if (_appToastTimer) clearTimeout(_appToastTimer);
    _appToastTimer = setTimeout(() => {
      toast.classList.add("is-hidden");
    }, 2400);
  }

  async function copyWithFeedback(buttonEl, text, copiedLabel = "Copied!") {
    const original = buttonEl.textContent;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(area);
    }
    buttonEl.textContent = copied ? copiedLabel : "Failed";
    if (copied) buttonEl.classList.add("is-copied");
    showAppToast(copied ? copiedLabel : (state.lang === "ko" ? "복사 실패" : "Copy failed"), copied ? "ok" : "warn");
    window.setTimeout(() => {
      buttonEl.textContent = original;
      buttonEl.classList.remove("is-copied");
    }, 1700);
  }

  function downloadShareCardPng() {
    if (!state.data) return;
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const simDelta = proj.effectiveDelta;
    const hasSim = proj.hasSim;
    const activeScore = hasSim ? proj.projScore : baseScore;
    const distLabel = formatDistanceToOutbreak(activeScore);
    const [tierText, realityText] = getVerdictForScore(activeScore);

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0b0d10";
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = "#12161b";
    ctx.strokeStyle = "#2b3543";
    ctx.lineWidth = 2;
    ctx.fillRect(44, 44, 1112, 542);
    ctx.strokeRect(44, 44, 1112, 542);

    ctx.fillStyle = "#ef4444";
    ctx.font = "700 22px 'IBM Plex Mono', monospace";
    ctx.fillText("WHERE IS WW3? · 0% PEACE → 100% WW3 OUTBREAK", 88, 104);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 112px 'Space Grotesk', sans-serif";
    ctx.fillText(`${activeScore.toFixed(1)}%`, 88, 236);

    ctx.fillStyle = "#f59e0b";
    ctx.font = "600 28px 'IBM Plex Mono', monospace";
    const subMetric = hasSim
      ? `BASE ${baseScore.toFixed(1)}% → SIMULATED (${formatSigned(simDelta, "p")}) · ${distLabel}`
      : `24H ${formatSigned(state.data.overall.delta_24h, "p")} · ${distLabel}`;
    ctx.fillText(subMetric, 88, 286);

    ctx.fillStyle = "#1e2530";
    ctx.fillRect(88, 322, 1024, 20);
    ctx.fillStyle = activeScore >= 65 ? "#ef4444" : "#f59e0b";
    ctx.fillRect(88, 322, (1024 * activeScore) / 100, 20);

    ctx.fillStyle = "#f1f5f9";
    ctx.font = "700 26px 'Space Grotesk', sans-serif";
    ctx.fillText(tierText, 88, 392);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "400 22px sans-serif";
    ctx.fillText(realityText.slice(0, 88), 88, 430);

    const activeTitles = [
      ...state.data.what_if_scenarios
        .filter((sc) =>state.selectedScenarios.has(sc.id))
        .map((sc) => `${sc.short_label || sc.title} (${formatSigned(sc.delta, "p")})`),
      ...state.customScenarios.filter((c) =>c.selected).map((c) => `${c.title} (${formatSigned(c.delta, "p")})`),
    ];
    if (activeTitles.length >0) {
      ctx.fillStyle = "#ef4444";
      ctx.font = "600 20px 'IBM Plex Mono', monospace";
      ctx.fillText(`TRIGGERS: ${activeTitles.slice(0, 3).join("  +  ")}`, 88, 488);
    }

    ctx.fillStyle = "#64748b";
    ctx.font = "500 17px 'IBM Plex Mono', monospace";
    ctx.fillText(`UPDATED ${formatTimestamp(state.data.updated_at)} · OSINT + DEFENSE + WAR-RISK MARKETS`, 88, 546);

    const link = document.createElement("a");
    link.download = `where-is-ww3-${activeScore.toFixed(1)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  function formatMarketPrice(q) {
    const p = Number(q.price || 0);
    if (q.unit === "cents") return `${p.toFixed(2)}¢`;
    if (q.unit === "krw" || q.unit === "krw_stock" || q.symbol === "KRW=X" || String(q.symbol || "").endsWith(".KS")) {
      return `₩${Math.round(p).toLocaleString("en-US")}`;
    }
    if (q.unit === "jpy_int" || String(q.symbol || "").endsWith(".T")) return `¥${Math.round(p).toLocaleString("en-US")}`;
    if (q.unit === "eur") return `€${p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (q.unit === "gbp_p") return `£${(p / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (q.unit === "sek") return `${p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kr`;
    if (q.unit === "jpy" || q.symbol === "JPY=X") return `¥${p.toFixed(2)}`;
    if (q.unit === "cny" || q.symbol === "CNY=X") return `¥${p.toFixed(4)}`;
    if (q.unit === "twd" || q.symbol === "TWD=X") return `NT$${p.toFixed(2)}`;
    if (q.unit === "eurusd" || q.symbol === "EURUSD=X") return `$${p.toFixed(4)}`;
    if (q.unit === "gbpusd" || q.symbol === "GBPUSD=X") return `$${p.toFixed(4)}`;
    if (q.unit === "chf" || q.symbol === "CHF=X") return `CHF ${p.toFixed(4)}`;
    if (q.unit === "index" || q.symbol === "^VIX" || q.symbol === "DX-Y.NYB" || q.symbol === "^SOX") {
      return p >= 1000 ? p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : p.toFixed(2);
    }
    if (q.symbol === "BTC-USD") return `$${Math.round(p).toLocaleString("en-US")}`;
    return `$${p.toFixed(2)}`;
  }

  function renderMarketTape() {
    const tape = state.data.market_tape || [];
    const wrap = el("market-tape");
    if (!tape.length) {
      wrap.innerHTML = `<span class="ticker-loading">Market telemetry offline</span>`;
      return;
    }
    const existingNodes = wrap.querySelectorAll("[data-ticker-sym]");
    if (
      existingNodes.length === tape.length &&
      wrap.dataset.lang === state.lang &&
      tape.every((q) =>wrap.querySelector(`[data-ticker-sym="${q.symbol}"]`))
    ) {
      for (const q of tape) {
        patchSingleQuoteInDom(q, state.flashSymbols.get(q.symbol) || null);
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
        const shortName = (state.lang === "ko" && q.label_ko ? q.label_ko : q.label)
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

  function renderDialBenchmarks() {
    const g = el("dial-benchmarks");
    g.innerHTML = "";
    for (const m of state.data.historical_markers || []) {
      const angleDeg = -180 + (clamp(m.score, 0, 100) / 100) * 180;
      const rad = (angleDeg * Math.PI) / 180;
      const cx = 180;
      const cy = 178;
      const r1 = 155;
      const r2 = 163;
      const rt = 175;
      const x1 = cx + r1 * Math.cos(rad);
      const y1 = cy + r1 * Math.sin(rad);
      const x2 = cx + r2 * Math.cos(rad);
      const y2 = cy + r2 * Math.sin(rad);
      const xt = cx + rt * Math.cos(rad);
      const yt = cy + rt * Math.sin(rad);

      const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
      group.innerHTML = `
        <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--line-strong)" stroke-width="1.5" />
        <text x="${xt.toFixed(1)}" y="${yt.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" class="dial-pin-label">'${String(m.year).slice(2)}</text>
      `;
      group.addEventListener("click", () => {
        state.activeMarkerId = m.id;
        renderMarkers();
      });
      g.appendChild(group);
    }
  }

  const DRIVER_STOPWORDS = new Set([
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "live",
    "news", "says", "said", "after", "amid", "war", "update", "updates", "report",
    "new", "has", "have", "are", "was", "were", "will", "its", "his", "her",
  ]);

  const DRIVER_TOKEN_CACHE = new Map();
  const signalUiRef = { visibleIds: [], clusterById: new Map(), renderInspector: null };

  function extractDriverTokens(title) {
    const key = String(title || "");
    const cached = DRIVER_TOKEN_CACHE.get(key);
    if (cached) return cached;
    const raw = key.toLowerCase().replace(/[^a-z0-9가-힣\s]/g, " ");
    const tokens = new Set();
    for (const w of raw.split(/\s+/)) {
      if (w.length >= 3 && !DRIVER_STOPWORDS.has(w)) tokens.add(w);
    }
    if (DRIVER_TOKEN_CACHE.size > 600) DRIVER_TOKEN_CACHE.clear();
    DRIVER_TOKEN_CACHE.set(key, tokens);
    return tokens;
  }

  function selectSignalById(id, scrollIntoView = false) {
    const listEl = el("signal-list");
    if (!id || !listEl || !signalUiRef.clusterById.has(id)) return;
    state.selectedSignalId = id;
    listEl.querySelectorAll(".signal-card.is-selected").forEach((c) => c.classList.remove("is-selected"));
    const card = listEl.querySelector(`.signal-card[data-sig-id="${CSS.escape(id)}"]`);
    if (card) {
      card.classList.add("is-selected");
      if (scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (typeof signalUiRef.renderInspector === "function") {
      signalUiRef.renderInspector(signalUiRef.clusterById.get(id));
    }
  }

  function isNearDuplicateSignal(tokensA, tokensB) {
    if (!tokensA.size || !tokensB.size) return false;
    let overlap = 0;
    for (const t of tokensA) {
      if (tokensB.has(t)) overlap += 1;
    }
    const denom = Math.min(tokensA.size, tokensB.size);
    return denom > 0 && overlap / denom >= 0.45;
  }

  function dedupeTopDriverSignals(signals, limit = 3) {
    const sorted = [...(signals || [])].sort(
      (a, b) => Number(b.severity_score || 0) - Number(a.severity_score || 0)
    );
    const picked = [];
    const pickedTokens = [];
    for (const s of sorted) {
      const tok = extractDriverTokens(s.title);
      if (pickedTokens.some((prev) => isNearDuplicateSignal(prev, tok))) continue;
      picked.push(s);
      pickedTokens.push(tok);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  function recalculateLiveScore(triggerSource = "live") {
    if (!state.data || !window.WW3ScoreEngine) return null;
    const prevScore = Number(state.data.overall?.score ?? 0);
    const res = window.WW3ScoreEngine.computeFivePillarScore({
      signals: state.data.signals || [],
      marketTape: state.data.market_tape || [],
      seismicEvents: state.data.seismic_events || [],
      theaters: state.data.theaters || [],
      rubric: state.rubric,
      physicalSensors: state.data.physical_sensors || null,
      triggerSource,
    });
    if (!res) return null;

    if (state.initialDeltaBaseScore === null) {
      const prevDelta = Number(state.data.overall?.delta_24h || 0);
      state.initialDeltaBaseScore = res.score - prevDelta;
    }
    state.prevLiveScore = prevScore;
    state.lastScoreAudit = res.audit;

    if (Array.isArray(res.updatedTheaters) && res.updatedTheaters.length) {
      state.data.theaters = res.updatedTheaters;
    }

    const nextDelta = Math.round((res.score - state.initialDeltaBaseScore) * 10) / 10;
    const sortedTh = [...(state.data.theaters || [])].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
    const topTh = sortedTh[0];
    const sigCount = (state.data.signals || []).length;
    const signedDelta = `${nextDelta >= 0 ? "+" : ""}${nextDelta.toFixed(1)}p`;

    state.data.overall = {
      ...(state.data.overall || {}),
      score: res.score,
      uncapped_score: res.uncappedScore,
      cap_applied: res.capApplied,
      hard_cap: res.hardCap,
      points_to_ww3: res.points_to_ww3,
      pillars: res.pillars,
      pillar_map: res.pillarMap,
      layers: res.layers,
      delta_24h: nextDelta,
      briefing: `WW3 Outbreak Index stands at ${res.score.toFixed(1)} / 100 (${res.points_to_ww3.toFixed(1)}p below 100p War Declaration · 24H ${signedDelta})${topTh ? `, led by ${topTh.name}` : ""}. Tracking ${sigCount} verified signals across wire, defense press, OSINT, and war-risk markets.`,
      briefing_ko: `현재 3차 세계대전 개전 지수는 ${res.score.toFixed(1)}점(100p 선전포고 임계까지 ${res.points_to_ww3.toFixed(1)}p 여유 · 24H ${signedDelta})${topTh ? `이며 '${topTh.name_ko || topTh.name}' 전선이 가장 뜨겁습니다.` : "입니다."} 외신·군사 전문지·OSINT·시장에서 검증된 ${sigCount}건의 징후를 실시간 추적 중입니다.`,
    };

    if (Array.isArray(state.data.channels) && res.channels) {
      for (const ch of state.data.channels) {
        const chVal = res.channels[ch.id];
        if (chVal !== undefined && chVal !== null) {
          const nextScore = typeof chVal === "object" ? Number(chVal.score) : Number(chVal);
          if (Number.isFinite(nextScore)) {
            ch.score = nextScore;
          }
          ch.status =
            typeof chVal === "object" && chVal.status
              ? chVal.status
              : Number(ch.score || 0) >= 75
                ? "SPIKE"
                : Number(ch.score || 0) >= 45
                  ? "ACTIVE"
                  : "BASELINE";
        }
      }
    }

    const rankedSignals = dedupeTopDriverSignals(state.data.signals || [], 3);
    if (rankedSignals.length) {
      state.data.overall.top_drivers = rankedSignals.map((s, idx) => ({
        rank: idx + 1,
        title: s.title,
        theater: s.theater || "GLOBAL",
        delta_effect: s.delta_effect || `+${(Number(s.severity_score || 12) / 25).toFixed(1)}`,
        url: s.url || "#",
        reason_tag: s.corroboration >1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name || "LIVE",
        reason_tag_ko: s.corroboration >1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name || "LIVE",
      }));
    }
    return res;
  }

  function renderPillarBreakdown() {
    const panel = el("pillar-breakdown-panel");
    const grid = el("pillar-bars-grid");
    const capBadge = el("pillar-cap-badge");
    const auditText = el("live-audit-text");
    const toggleBtn = el("btn-toggle-pillars");
    if (!grid || !state.data) return;

    const isKo = state.lang === "ko";
    const expanded = Boolean(state.pillarDetailsExpanded);
    if (panel) panel.classList.toggle("is-compact", !expanded);
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", String(expanded));
      toggleBtn.textContent = expanded
        ? isKo ? "근거 접기 ▴" : "Hide Basis ▴"
        : isKo ? "근거 펼치기 ▾" : "Show Basis ▾";
    }
    const overall = state.data.overall || {};
    const pillars = Array.isArray(overall.pillars) ? overall.pillars : [];
    const capApplied = Boolean(overall.cap_applied);
    const hardCap = Number(overall.hard_cap || 55);

    if (capBadge) {
      const spScore = Number(overall.pillar_map?.superpower || 0);
      const curScore = Number(overall.score || 0);
      if (capApplied) {
        capBadge.className = "pillar-cap-badge is-capped";
        capBadge.textContent = isKo
          ? `강대국 실전 미감지 · 최대 ${hardCap.toFixed(0)}p 상한 적용`
          : `NO SUPERPOWER TRIGGER · CAPPED AT ${hardCap.toFixed(0)}p`;
      } else if (spScore >= 10.0 || (spScore >= 4.0 && curScore >= hardCap)) {
        capBadge.className = "pillar-cap-badge is-unlocked";
        capBadge.textContent = isKo
          ? `강대국 트리거 감지 (${spScore.toFixed(1)}p) · 상한 해제`
          : `SUPERPOWER TRIGGER (${spScore.toFixed(1)}p) · CAP UNLOCKED`;
      } else if (spScore >= 4.0) {
        capBadge.className = "pillar-cap-badge";
        capBadge.textContent = isKo
          ? `강대국 경계 신호 ${spScore.toFixed(1)}p · 현재 ${hardCap.toFixed(0)}p 상한 미만`
          : `SUPERPOWER WATCH ${spScore.toFixed(1)}p · BELOW ${hardCap.toFixed(0)}p CAP`;
      } else {
        capBadge.className = "pillar-cap-badge";
        capBadge.textContent = isKo
          ? `절대 100p 루브릭 · 강대국 미충돌 시 상한 ${hardCap.toFixed(0)}p`
          : `ABSOLUTE 100p RUBRIC · ${hardCap.toFixed(0)}p CAP WITHOUT SUPERPOWER TRIGGER`;
      }
    }

    if (!pillars.length) {
      grid.innerHTML = `<span class="row-desc">${isKo ? "5대 항목 계산 중..." : "Computing 5-pillar breakdown..."}</span>`;
    } else {
      grid.innerHTML = pillars
        .map((p) => {
          const pct = clamp((Number(p.score || 0) / Math.max(1, Number(p.max || 1))) * 100, 0, 100);
          const label = isKo ? p.label_ko || p.label : p.label;
          const basis = isKo ? p.basis_ko || p.basis : p.basis;
          const toneClass = pct >= 70 ? "is-high" : pct >= 40 ? "is-mid" : "is-low";
          return `
            <div class="pillar-card ${toneClass}" data-pillar="${escapeHtml(p.id)}">
              <div class="pillar-card-top">
                <span class="pillar-name">${escapeHtml(label)}</span>
                <span class="pillar-pts mono"><strong>${Number(p.score || 0).toFixed(1)}</strong><span class="pillar-max">/${Number(p.max || 0)}p</span></span>
              </div>
              <div class="pillar-bar-track">
                <div class="pillar-bar-fill" style="width:${pct.toFixed(1)}%"></div>
              </div>
              <div class="pillar-basis" title="${escapeHtml(basis)}">${escapeHtml(basis)}</div>
            </div>
          `;
        })
        .join("");
    }

    if (auditText) {
      const a = state.lastScoreAudit;
      if (a) {
        const t = new Date(a.updated_at || Date.now());
        const hhmmss = t.toLocaleTimeString(isKo ? "ko-KR" : "en-US", { hour12: false });
        const srcLabels = {
          initial: isKo ? "초기 스냅샷" : "Initial Snapshot",
          snapshot: isKo ? "전체 스냅샷" : "Snapshot Sync",
          markets: isKo ? "선물 시세 갱신" : "Live Markets",
          intel: isKo ? "외신·OSINT 갱신" : "Live Intel",
          sensors: isKo ? "위성·통신 센서 갱신" : "Physical Sensors",
          flash: isKo ? "실시간 플래시 푸시" : "Flash Push",
          ws: isKo ? "24/7 실시간 틱" : "24/7 WS Tick",
        };
        const srcLabel = srcLabels[a.trigger_source] || a.trigger_source || "LIVE";
        const clCount = a.cluster_count ?? (a.wire_count + a.osint_count);
        const dupCollapsed = a.duplicates_collapsed ?? 0;
        const sigmaShocks = a.sigma_shocks ?? 0;
        const firmsCount = a.physical_firms_hotspots ?? 0;
        const netOutages = a.physical_net_outages ?? 0;
        const sensorOnline = a.physical_sensors_online ?? 0;
        const sensorPart = sensorOnline >0
          ? isKo
            ? ` · 위성 열원 ${firmsCount}건 · 인터넷 단절 ${netOutages}건`
            : ` · FIRMS ${firmsCount} hotspots · IODA ${netOutages} outages`
          : "";
        const ft = state.flashTelemetry;
        let flashPart = "";
        if (ft) {
          const adsb = ft.adsb_mil;
          if (adsb?.ok) {
            const milTotal = Number(adsb.total_military ?? adsb.total_mil ?? 0);
            const special = Number(adsb.strategic_count || 0) + Number(adsb.isr_count || 0);
            flashPart += isKo
              ? ` · 군용기 ${milTotal}대${special >0 ? `(전략·정찰 ${special})` : ""}`
              : ` · ${milTotal} mil-air${special >0 ? ` (${special} strat/ISR)` : ""}`;
          }
          const uaActive = Number(ft.air_raid?.ukraine?.active_count || 0);
          const ilActive = Number(ft.air_raid?.israel?.active_count || 0);
          if (uaActive >0 || ilActive >0) {
            flashPart += isKo
              ? ` · 공습경보 UA ${uaActive}/IL ${ilActive}`
              : ` · Sirens UA ${uaActive}/IL ${ilActive}`;
          }
        }
        auditText.textContent = isKo
          ? `방금 재계산 (${hhmmss} · ${srcLabel}) · 고유 사건 ${clCount}개(중복 ${dupCollapsed}건 제거) · 선물 ${a.market_count}종(2σ 이탈 ${sigmaShocks}종) · 지진 ${a.seismic_count}건${sensorPart}${flashPart} · 수사 감쇠 ${a.rhetoric_dampened}건`
          : `Recalculated ${hhmmss} (${srcLabel}) · ${clCount} unique events (${dupCollapsed} dupes collapsed) · ${a.market_count} markets (${sigmaShocks} ≥2σ) · ${a.seismic_count} seismic${sensorPart}${flashPart} · ${a.rhetoric_dampened} rhetoric-dampened`;
        auditText.title = auditText.textContent;
      } else {
        auditText.textContent = isKo ? "실시간 데이터 동기화 대기 중..." : "Waiting for live telemetry sync...";
      }
    }
    renderOverviewWarRoom();
  }

  function renderHero() {
    const { overall, signals, pulse_metrics: pulse, market_tape: tape } = state.data;
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const simDelta = proj.effectiveDelta;
    const hasSim = proj.hasSim;
    const activeScore = hasSim ? proj.projScore : baseScore;

    el("data-mode").textContent = `${(signals || []).length} SIGNALS`;
    el("updated-at").textContent = formatTimestamp(state.data.updated_at);
    const sigBadge = el("signal-count-badge");
    if (sigBadge) {
      const cnt = (signals || []).length;
      sigBadge.textContent = String(cnt);
      sigBadge.classList.toggle("is-hidden", cnt <= 0);
    }
    const viewAllBtn = el("btn-view-all-signals");
    if (viewAllBtn) {
      viewAllBtn.textContent =
        state.lang === "ko"
          ? `수집된 실시간 징후 ${(signals || []).length}건 전체 보기 →`
          : `Explore all ${(signals || []).length} live signals →`;
    }

    // Rotate SVG needle (-90deg = 0%, +90deg = 100%)
    const activeDeg = -90 + (activeScore / 100) * 180;
    const baseDeg = -90 + (baseScore / 100) * 180;
    el("dial-needle").setAttribute("transform", `rotate(${activeDeg.toFixed(1)} 180 178)`);

    const ghost = el("dial-ghost-needle");
    if (hasSim) {
      ghost.classList.remove("is-hidden");
      ghost.setAttribute("transform", `rotate(${baseDeg.toFixed(1)} 180 178)`);
    } else {
      ghost.classList.add("is-hidden");
    }

    const scoreEl = el("display-score");
    scoreEl.textContent = activeScore.toFixed(1);
    scoreEl.classList.toggle("is-sim", hasSim);

    const d24 = el("delta-24h");
    if (hasSim) {
      d24.textContent = `${formatSigned(simDelta, "p")} SIM`;
      d24.className = `delta-badge ${simDelta >= 0 ? "is-up" : "is-down"}`;
    } else {
      d24.textContent = `24H ${formatSigned(overall.delta_24h, "p")}`;
      d24.className = `delta-badge ${overall.delta_24h >= 0 ? "is-up" : "is-down"}`;
    }

    el("midnight-text").textContent = formatDistanceToOutbreak(activeScore);
    el("midnight-clock").classList.toggle("is-critical", activeScore >= 65);

    const defconLevel = getDefconLevel(activeScore);
    document.body.dataset.defcon = String(defconLevel);
    const tickerDefcon = el("ticker-defcon-tag");
    if (tickerDefcon) tickerDefcon.textContent = `DEFCON ${defconLevel}`;
    if (state.lastDefconLevel !== null && defconLevel < state.lastDefconLevel) {
      playTacSound("defcon");
    }
    state.lastDefconLevel = defconLevel;

    const [tierText, realityText] = getVerdictForScore(activeScore);
    const tierEl = el("tier-pill");
    tierEl.textContent = tierText;
    tierEl.classList.toggle("is-critical", activeScore >= 65);
    el("sim-indicator").classList.toggle("is-hidden", !hasSim);
    el("reality-headline").textContent = realityText;

    // 3 Pulse Cards (Dual-Metric: 12M Implied Probability + War-Risk Premium + Live Intel)
    const isKo = state.lang === "ko";
    const remainingPts = Math.max(0, 100 - clamp(activeScore, 0, 100));
    const sortedTheaters = [...(state.data.theaters || [])].sort(
      (a, b) =>Number(b.score || 0) - Number(a.score || 0)
    );
    const hottest = sortedTheaters[0];
    const hotName = hottest ? (isKo ? hottest.name_ko || hottest.name : hottest.name) : "";
    const deltaForBrief = hasSim ? simDelta : Number(overall.delta_24h || 0);
    const totalSigCount = (signals || []).length;
    el("overall-briefing").textContent = isKo
      ? `현재 3차 세계대전 개전 지수는 ${activeScore.toFixed(1)}점(100p 선전포고 임계까지 ${remainingPts.toFixed(1)}p 여유 · 24H ${formatSigned(deltaForBrief, "p")})이며${hotName ? ` '${hotName}'이 가장 뜨겁습니다.` : "."} 외신·군사 전문지·OSINT·시장에서 검증된 ${totalSigCount}건의 징후를 실시간 추적 중입니다.`
      : `Current WW3 outbreak index sits at ${activeScore.toFixed(1)} / 100 (${remainingPts.toFixed(1)}p below the 100p declaration threshold · 24H ${formatSigned(deltaForBrief, "p")})${hotName ? `, led by ${hotName}.` : "."} Tracking ${totalSigCount} verified dispatches across defense wires, OSINT, and markets.`;

    const mktChannelScore = Number(state.data?.channels?.[1]?.score ?? 50);
    const spPts = Number(overall?.layers?.superpower ?? 0);
    const predMarkets = Array.isArray(state.data?.prediction_markets) ? state.data.prediction_markets : [];
    const probInfo = window.WW3ScoreEngine?.computeImpliedProbability
      ? window.WW3ScoreEngine.computeImpliedProbability(activeScore, mktChannelScore, spPts, predMarkets)
      : null;
    const probSeverity = probInfo ? (probInfo.prob >= 35 ? " is-critical" : probInfo.prob >= 15 ? " is-elevated" : "") : "";
    const probEl = el("pulse-prob-val");
    const probSubEl = el("pulse-prob-sub");
    if (probInfo && probEl && probSubEl) {
      probEl.textContent = `~${probInfo.prob.toFixed(1)}%${hasSim ? " (SIM)" : ""}`;
      probEl.className = `pulse-val${probSeverity}`;
      probSubEl.textContent = isKo ? probInfo.note_ko : probInfo.note_en;
    }

    const termNoteEl = el("prob-term-note");
    if (termNoteEl && probInfo) {
      if (probInfo.source === "polymarket_ensemble") {
        termNoteEl.textContent = isKo
          ? `Polymarket 실측 ${probInfo.polymarket_count}종 앙상블 · 3~5년 평균 회귀 반영`
          : `Polymarket ensemble (${probInfo.polymarket_count} live) · mean-reverting over 3–5Y`;
      } else {
        termNoteEl.textContent = I18N[state.lang].probTermNote;
      }
    }

    const termPanel = el("prob-term-panel");
    const termSummary = el("prob-term-summary");
    const termToggle = el("btn-toggle-prob-term");
    if (termPanel) {
      termPanel.classList.toggle("is-compact", !state.probTermExpanded);
    }
    if (termToggle) {
      termToggle.setAttribute("aria-expanded", String(Boolean(state.probTermExpanded)));
      termToggle.textContent = state.probTermExpanded
        ? isKo ? "곡선 접기 ▴" : "Hide Curve ▴"
        : isKo ? "곡선 펼치기 ▾" : "Show Curve ▾";
    }
    if (termSummary && probInfo && Array.isArray(probInfo.term_structure)) {
      const pick = probInfo.term_structure.filter((h) => ["24h", "30d", "12m"].includes(String(h.key || h.id || "").toLowerCase()));
      const list = pick.length >= 2 ? pick : probInfo.term_structure.slice(0, 3);
      termSummary.textContent = list.map((h) => `${isKo ? h.label_ko : h.label_en} ${h.formatted}`).join(" · ");
    }

    const termGrid = el("prob-term-grid");
    if (termGrid && probInfo && Array.isArray(probInfo.term_structure)) {
      termGrid.innerHTML = probInfo.term_structure
        .map((h) => {
          const sev = h.prob >= 35 ? " is-critical" : h.prob >= 15 ? " is-elevated" : "";
          const label = isKo ? h.label_ko : h.label_en;
          const barWidth = Math.max(2, Math.min(100, h.prob));
          return `
            <div class="prob-term-cell${h.isAnchor ? " is-anchor" : ""}">
              <div class="prob-term-top">
                <span class="prob-term-horizon">${escapeHtml(label)}</span>
                <strong class="prob-term-val${sev}">${escapeHtml(h.formatted)}</strong>
              </div>
              <div class="prob-term-track"><div class="prob-term-fill${sev}" style="width:${barWidth.toFixed(1)}%"></div></div>
            </div>
          `;
        })
        .join("");
    }

    const backingEl = el("prob-market-backing");
    if (backingEl) {
      const topMarkets = probInfo?.top_markets || [];
      if (topMarkets.length >0) {
        const kicker = isKo ? "POLYMARKET 실측 근거" : "POLYMARKET LIVE BACKING";
        const pills = topMarkets
          .map((m) => {
            const shortTitle = String(m.title || "").length >42 ? `${String(m.title).slice(0, 40)}…` : String(m.title || "");
            return `<a class="prob-market-pill" href="${escapeHtml(m.url || "https://polymarket.com/")}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(shortTitle)}</span><strong>${Number(m.yes_pct).toFixed(1)}%</strong><span>↗</span></a>`;
          })
          .join("");
        backingEl.innerHTML = `<span class="prob-backing-kicker">${kicker}</span>${pills}`;
        backingEl.classList.remove("is-hidden");
      } else {
        backingEl.innerHTML = "";
        backingEl.classList.add("is-hidden");
      }
    }

    const brent = (tape || []).find((q) =>q.symbol === "BZ=F") || (tape || [])[0];
    const gold = (tape || []).find((q) =>q.symbol === "GC=F");
    if (brent && gold) {
      const goldFmt = Math.round(gold.price).toLocaleString("en-US");
      el("pulse-market-val").textContent = isKo
        ? `유가 $${brent.price.toFixed(1)} · 금 $${goldFmt}`
        : `Oil $${brent.price.toFixed(1)} · Gold $${goldFmt}`;
      el("pulse-market-sub").textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
    } else {
      el("pulse-market-val").textContent = `${state.data.channels?.[1]?.score ?? "--"} / 100`;
    }

    const totalSig = (signals || []).length;
    const corrob = pulse?.multi_source_clusters ?? 0;
    const rawScanned = state.data.raw_scanned_count || totalSig;
    el("pulse-intel-val").textContent = isKo ? `${totalSig}건 수집 첩보` : `${totalSig} Active Dispatches`;
    el("pulse-intel-sub").textContent = isKo
      ? `${rawScanned}건 스캔 · ${corrob}건 복수 외신 검증`
      : `${rawScanned} scanned · ${corrob} multi-outlet verified`;

    renderCrowdMeter(baseScore);
    renderPillarBreakdown();
    renderTopDrivers();
    renderHeroTriggers(baseScore, activeScore, simDelta, hasSim);
    updateDocumentTitle(activeScore, hasSim);

    // Compact Sub-Page Status Bar & Main Sim Banner
    const subScore = el("subbar-score");
    const subProb = el("subbar-prob");
    const subTier = el("subbar-tier");
    const subDist = el("subbar-dist");
    const subReset = el("subbar-reset-sim");
    if (subScore) subScore.textContent = `${activeScore.toFixed(1)} / 100${hasSim ? " (SIM)" : ""}`;
    if (subProb && probInfo) {
      subProb.textContent = isKo
        ? `12개월 전쟁확률 ~${probInfo.prob.toFixed(1)}%`
        : `12M PROB ~${probInfo.prob.toFixed(1)}%`;
      subProb.className = `subbar-prob-pill${probSeverity}`;
    }
    if (subTier) {
      subTier.textContent = tierText;
      subTier.className = `tier-pill subbar-tier ${activeScore >= 65 ? "is-critical" : ""}`;
    }
    if (subDist) subDist.textContent = formatDistanceToOutbreak(activeScore);
    if (subReset) subReset.classList.toggle("is-hidden", !hasSim);

    const mainSimBanner = el("main-sim-banner");
    const mainSimText = el("main-sim-text");
    if (mainSimBanner && mainSimText) {
      mainSimBanner.classList.toggle("is-hidden", !hasSim);
      if (hasSim) {
        mainSimText.textContent =
          state.lang === "ko"
            ? `가상 시나리오 시뮬레이션 적용 중 (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`
            : `What-If Simulation Active (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`;
      }
    }

    const hubMarketsMeta = el("hub-markets-meta");
    if (hubMarketsMeta) {
      const mktCount = (tape || []).length;
      const chMarket = (state.data.channels || []).find((c) =>c.id === "market_stress");
      const mktScore = chMarket ? Number(chMarket.score || 0).toFixed(1) : "--";
      hubMarketsMeta.textContent =
        state.lang === "ko"
          ? `${mktCount}개 전쟁 자산 실시간 · 시장 스트레스 ${mktScore}%`
          : `${mktCount} live war assets · Market stress ${mktScore}%`;
    }
    const hubFrontsMeta = el("hub-fronts-meta");
    if (hubFrontsMeta) {
      const ths = state.data.theaters || [];
      const hottest = [...ths].sort((a, b) =>Number(b.score || 0) - Number(a.score || 0))[0];
      const hotName = hottest ? (state.lang === "ko" && hottest.name_ko ? hottest.name_ko : hottest.name) : "--";
      const hotScore = hottest ? Number(hottest.score || 0).toFixed(1) : "--";
      hubFrontsMeta.textContent =
        state.lang === "ko"
          ? `최고 긴장: ${hotName} (${hotScore}%) · ${(state.data.channels || []).length}대 수집 채널`
          : `Hottest: ${hotName} (${hotScore}%) · ${(state.data.channels || []).length} telemetry channels`;
    }
    const hubSimMeta = el("hub-sim-meta");
    if (hubSimMeta) {
      const cnt = getActiveScenarioCount();
      hubSimMeta.textContent =
        state.lang === "ko"
          ? cnt >0
            ? `현재 ${cnt}개 가상 시나리오 활성화 (${formatSigned(simDelta, "p")})`
            : `${(state.data.what_if_scenarios || []).length}개 개전·완화 시나리오 스위치`
          : cnt >0
            ? `${cnt} scenario(s) active (${formatSigned(simDelta, "p")})`
            : `${(state.data.what_if_scenarios || []).length} preset switches + custom URL builder`;
    }
  }

  const THEATER_CODE_TO_ZONE = {
    "ME-HORMUZ": "middle_east",
    "EU-EAST": "eastern_europe",
    "EA-STRAIT": "east_asia",
    "KR-DMZ": "korean_peninsula",
    "CYBER-GRID": "cyber_infra",
    GLOBAL: "global",
  };

  const ZONE_TO_THEATER_CODE = Object.fromEntries(
    Object.entries(THEATER_CODE_TO_ZONE).map(([code, zone]) => [zone, code])
  );

  function buildMiniSparklineSvg(values, strokeColor, width = 88, height = 24) {
    const nums = (values || []).map(Number).filter((n) =>Number.isFinite(n));
    if (nums.length < 2) return "";
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = Math.max(0.001, max - min);
    const padX = 3;
    const padY = 3;
    const pts = nums.map((val, idx) => {
      const x = padX + (idx / (nums.length - 1)) * (width - padX * 2);
      const y = height - padY - ((val - min) / span) * (height - padY * 2);
      return [x, y];
    });
    const pointStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const [lx, ly] = pts[pts.length - 1];
    return `
      <svg class="mini-sparkline" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
        <polyline fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${pointStr}" />
        <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.2" fill="${strokeColor}" />
      </svg>
    `;
  }

  function renderTopDrivers() {
    const grid = el("top-drivers-grid");
    if (!grid || !state.data) return;
    const isKo = state.lang === "ko";
    const thMap = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
    const rawDrivers = state.data.overall?.top_drivers;
    const drivers =
      Array.isArray(rawDrivers) && rawDrivers.length >0
        ? dedupeTopDriverSignals(rawDrivers, 3)
        : dedupeTopDriverSignals(state.data.signals || [], 3).map((s, idx) => ({
            rank: idx + 1,
            title: s.title,
            theater: s.theater || "GLOBAL",
            delta_effect: s.delta_effect || "+0.5",
            url: s.url || "#",
            reason_tag: s.corroboration >1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name,
            reason_tag_ko: s.corroboration >1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name,
          }));

    if (!drivers.length) {
      grid.innerHTML = `<span class="row-desc">${isKo ? "핵심 요인 분석 중..." : "Analyzing top drivers..."}</span>`;
      return;
    }

    grid.innerHTML = drivers
      .map((d, idx) => {
        const reason = isKo && d.reason_tag_ko ? d.reason_tag_ko : d.reason_tag || "";
        const thCode = d.theater || "GLOBAL";
        const thName = thMap[thCode] || thCode;
        const zoneId = THEATER_CODE_TO_ZONE[thCode] || "global";
        const hasUrl = typeof d.url === "string" && /^https?:\/\//i.test(d.url);
        const titleHtml = hasUrl
          ? `<a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer" class="driver-link">${escapeHtml(d.title)}</a>`
          : `<span>${escapeHtml(d.title)}</span>`;
        return `
          <article class="driver-card">
            <div class="driver-top">
              <span class="driver-rank">#${d.rank || idx + 1}</span>
              <span class="driver-reason">${escapeHtml(reason)}</span>
              <span class="driver-delta">${escapeHtml(String(d.delta_effect || "+0.0"))}p</span>
            </div>
            <div class="driver-title">${titleHtml}</div>
            <div class="driver-foot">
              <span class="channel-pill">${escapeHtml(thName)}</span>
              <button class="link-btn" data-driver-zone="${escapeHtml(zoneId)}" type="button">${tacIcon("globe")} ${isKo ? "지도" : "Map"}</button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-driver-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.driverZone || "global";
        WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusZone?.(zone)).catch(() => {});
      });
    });
  }

  function renderCrowdMeter() {
    const scoreEl = el("crowd-score-val");
    const metaEl = el("crowd-vote-meta");
    const isKo = state.lang === "ko";
    if (scoreEl && scoreEl.dataset.liveCrowd !== "1") {
      if (state.userVote !== null) {
        scoreEl.textContent = `${Number(state.userVote).toFixed(1)}%`;
        if (metaEl) {
          metaEl.textContent = isKo
            ? `내 투표 반영 (${state.userVote}%) · 실시간 집계 연동 중`
            : `Your vote (${state.userVote}%) · syncing live poll`;
        }
      } else {
        scoreEl.textContent = "--%";
        if (metaEl) {
          metaEl.textContent = isKo
            ? "투표에 참여하면 실시간 군중 체감 지수가 집계됩니다"
            : "Vote to join the live community sentiment poll";
        }
      }
    }
    document.querySelectorAll(".crowd-btn").forEach((btn) => {
      btn.classList.toggle("is-voted", Number(btn.dataset.vote) === state.userVote);
    });
  }

  function renderHeroTriggers(baseScore, activeScore, simDelta, hasSim) {
    const wrap = el("hero-trigger-pills");
    if (!wrap) return;
    wrap.innerHTML = "";
    const isKo = state.lang === "ko";
    const scMap = new Map((state.data.what_if_scenarios || []).map((sc) => [sc.id, sc]));

    for (const pack of SIM_COMBO_PRESETS) {
      const validIds = pack.scenarioIds.filter((id) =>scMap.has(id));
      if (validIds.length === 0) continue;
      const allSelected = validIds.every((id) =>state.selectedScenarios.has(id));
      const sumDelta = validIds.reduce((acc, id) =>acc + (Number(scMap.get(id)?.delta) || 0), 0);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sim-bundle-pill ${allSelected ? "is-active" : ""} ${pack.isDeesc ? "is-deesc" : ""}`;
      btn.innerHTML = `
        <div class="sim-bundle-top">
          <span>${allSelected ? "✓ " : ""}${escapeHtml(isKo ? pack.label_ko : pack.label)}</span>
          <span class="trigger-delta">${formatSigned(sumDelta, "p")}</span>
        </div>
        <div class="sim-bundle-sub">${escapeHtml(isKo ? pack.sub_ko : pack.sub)}</div>
      `;
      btn.addEventListener("click", () => {
        if (allSelected) {
          for (const id of validIds) state.selectedScenarios.delete(id);
        } else {
          state.selectedScenarios.clear();
          for (const id of validIds) state.selectedScenarios.add(id);
        }
        renderAll();
        syncUrlState();
      });
      wrap.appendChild(btn);
    }

    const actions = el("hero-sim-actions");
    if (actions) {
      if (hasSim) {
        actions.classList.remove("is-hidden");
        const simSum = el("hero-sim-summary");
        if (simSum) simSum.textContent = `${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}% (${formatSigned(simDelta, "p")})`;
      } else {
        actions.classList.add("is-hidden");
      }
    }
  }

  function renderMarkers() {
    const { overall } = state.data;
    const markers = (state.rubric?.historical_markers && state.rubric.historical_markers.length)
      ? state.rubric.historical_markers
      : (state.data.historical_markers || []);
    const isKo = state.lang === "ko";
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const simDelta = proj.effectiveDelta;
    const hasSim = proj.hasSim;
    const simScore = proj.projScore;
    const compareScore = hasSim ? simScore : baseScore;

    el("scale-fill").style.width = `${baseScore}%`;
    el("needle-current").style.left = `${baseScore}%`;
    el("delta-7d").textContent = `7D ${formatSigned(overall.delta_7d, "p")}`;

    const simFill = el("scale-sim-fill");
    const simNeedle = el("needle-sim");
    if (hasSim) {
      simFill.classList.remove("is-hidden");
      simNeedle.classList.remove("is-hidden");
      simFill.style.width = `${simScore}%`;
      simNeedle.style.left = `${simScore}%`;
    } else {
      simFill.classList.add("is-hidden");
      simNeedle.classList.add("is-hidden");
    }

    const bandsWrap = el("scale-bands");
    const bands = state.rubric?.scale_bands || [
      { min: 0, max: 25, label: "Peacetime", label_ko: "평시·저긴장" },
      { min: 25, max: 50, label: "Regional / Proxy", label_ko: "국지·대리전" },
      { min: 50, max: 70, label: "Pre-Outbreak", label_ko: "확전 경계" },
      { min: 70, max: 90, label: "Brink of WW3", label_ko: "개전 직전" },
      { min: 90, max: 100, label: "WW3 Outbreak", label_ko: "선전포고" },
    ];
    if (bandsWrap) {
      bandsWrap.innerHTML = bands
        .map((b) => {
          const width = Math.max(5, Number(b.max) - Number(b.min));
          const isHere = compareScore >= b.min && (compareScore < b.max || (b.max === 100 && compareScore <= 100));
          const lbl = isKo ? b.label_ko || b.label : b.label;
          return `<div class="scale-band-seg ${isHere ? "is-current" : ""}" style="flex:${width}"><span class="scale-band-range mono">${b.min}–${b.max}%</span><span class="scale-band-label">${escapeHtml(lbl)}</span></div>`;
        })
        .join("");
    }

    const pinWrap = el("scale-markers");
    const pillsWrap = el("marker-pills");
    pinWrap.innerHTML = "";
    pillsWrap.innerHTML = "";

    for (const m of markers) {
      const isActive = m.id === state.activeMarkerId;
      const mLabel = isKo && m.label_ko ? m.label_ko : m.label;

      const pin = document.createElement("div");
      pin.className = `scale-pin ${isActive ? "is-active" : ""}`;
      pin.style.left = `${clamp(m.score, 0, 100)}%`;
      pin.dataset.year = String(m.year);
      pin.addEventListener("click", () => {
        state.activeMarkerId = m.id;
        renderMarkers();
      });
      pinWrap.appendChild(pin);

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `marker-pill ${isActive ? "is-active" : ""}`;
      pill.textContent = `${m.year} ${mLabel} (${m.score}%)`;
      pill.addEventListener("click", () => {
        state.activeMarkerId = m.id;
        renderMarkers();
      });
      pillsWrap.appendChild(pill);
    }

    const active = markers.find((m) =>m.id === state.activeMarkerId) || markers[0];
    if (active) {
      const gap = compareScore - active.score;
      const aLabel = isKo && active.label_ko ? active.label_ko : active.label;
      const aNote = isKo && active.note_ko ? active.note_ko : active.note;
      el("marker-detail-title").textContent = `${active.year} · ${aLabel} (${active.score}%)`;
      el("marker-detail-gap").textContent =
        gap >= 0
          ? (isKo ? `기준점보다 +${gap.toFixed(1)}p 높음` : `+${gap.toFixed(1)}p ABOVE BENCHMARK`)
          : (isKo ? `기준점보다 ${Math.abs(gap).toFixed(1)}p 낮음` : `${Math.abs(gap).toFixed(1)}p BELOW BENCHMARK`);
      el("marker-detail-note").textContent = aNote;

      const cmpWrap = el("marker-pillar-compare");
      if (cmpWrap && active.pillars) {
        const todayMap = overall.pillar_map || {};
        const defs = state.rubric?.pillars || window.WW3ScoreEngine?.DEFAULT_PILLARS_META || [];
        const rowsHtml = defs
          .map((def) => {
            const maxPts = Number(def.max || 1);
            const todayPts = Number(todayMap[def.id] ?? 0);
            const histPts = Number(active.pillars[def.id] ?? 0);
            const diff = todayPts - histPts;
            const todayPct = clamp((todayPts / maxPts) * 100, 0, 100);
            const histPct = clamp((histPts / maxPts) * 100, 0, 100);
            const pName = isKo ? def.label_ko || def.label : def.label;
            const diffClass = diff >0.4 ? "is-higher" : diff < -0.4 ? "is-lower" : "is-even";
            return `
              <div class="cmp-row">
                <div class="cmp-row-head">
                  <span class="cmp-pillar-label">${escapeHtml(pName)} <span class="mono-tag">/${maxPts}p</span></span>
                  <span class="cmp-nums mono">
                    <span class="cmp-today-val">${isKo ? "현재" : "NOW"} ${todayPts.toFixed(1)}</span>
                    <span class="cmp-sep">vs</span>
                    <span class="cmp-hist-val">${active.year} ${histPts.toFixed(1)}</span>
                    <span class="cmp-diff ${diffClass}">(${diff >= 0 ? "+" : ""}${diff.toFixed(1)}p)</span>
                  </span>
                </div>
                <div class="cmp-bars">
                  <div class="cmp-bar-track"><div class="cmp-bar-today" style="width:${todayPct.toFixed(1)}%"></div></div>
                  <div class="cmp-bar-track"><div class="cmp-bar-hist" style="width:${histPct.toFixed(1)}%"></div></div>
                </div>
              </div>
            `;
          })
          .join("");
        cmpWrap.innerHTML = `
          <div class="cmp-header">
            <span class="cmp-title">${isKo ? `동일 5대 루브릭 1:1 비교 (현재 ${baseScore.toFixed(1)}% vs ${active.year} ${active.score}%)` : `SAME-RUBRIC 5-PILLAR COMPARISON (TODAY ${baseScore.toFixed(1)}% vs ${active.year} ${active.score}%)`}</span>
            <span class="cmp-legend"><i class="cmp-dot-today"></i>${isKo ? "현재" : "Today"} <i class="cmp-dot-hist"></i>${active.year}</span>
          </div>
          <div class="cmp-grid">${rowsHtml}</div>
        `;
      }
    }
  }

  function renderTrendSparkline() {
    const svg = el("trend-svg");
    const history = state.data.history || [];
    if (history.length < 2) return;

    const styles = getComputedStyle(document.documentElement);
    const gridColor = styles.getPropertyValue("--chart-grid").trim() || "#1e2631";
    const lineColor = styles.getPropertyValue("--accent").trim() || "#ef4444";
    const textColor = styles.getPropertyValue("--text-dim").trim() || "#64748b";
    const dotColor = styles.getPropertyValue("--text").trim() || "#f1f5f9";

    const w = 800;
    const h = 130;
    const padX = 18;
    const padY = 24;
    const scores = history.map((d) =>d.score);
    const minVal = Math.max(0, Math.floor(Math.min(...scores) - 4));
    const maxVal = Math.min(100, Math.ceil(Math.max(...scores) + 4));
    const span = Math.max(1, maxVal - minVal);

    const points = history.map((item, idx) => {
      const x = padX + (idx / (history.length - 1)) * (w - padX * 2);
      const y = h - padY - ((item.score - minVal) / span) * (h - padY * 2);
      return { x, y, ...item };
    });

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const midY = (h / 2).toFixed(1);
    const first = points[0];
    const last = points[points.length - 1];

    svg.innerHTML = `
      <line x1="0" y1="${midY}" x2="${w}" y2="${midY}" stroke="${gridColor}" stroke-dasharray="4 4" stroke-width="1" />
      <polyline fill="none" stroke="${lineColor}" stroke-width="2.4" points="${polyline}" />
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4.5" fill="${dotColor}" />
      <text x="${padX}" y="16" fill="${textColor}" font-family="IBM Plex Mono, monospace" font-size="11">${first.date.slice(5)} (${first.score.toFixed(1)}%)</text>
      <text x="${w - padX}" y="16" text-anchor="end" fill="${dotColor}" font-family="IBM Plex Mono, monospace" font-size="11">${last.date.slice(5)} (${last.score.toFixed(1)}%)</text>
    `;
  }

  function formatRelativeTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "--";
    const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    const isKo = state.lang === "ko";
    if (diffSec < 60) return isKo ? "방금 전" : "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return isKo ? `${diffMin}분 전` : `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return isKo ? `${diffHr}시간 전` : `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return isKo ? `${diffDay}일 전` : `${diffDay}d ago`;
  }

  function formatUtcShort(ts) {
    const t = Date.parse(ts || "");
    if (Number.isNaN(t)) return "";
    const d = new Date(t);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}Z`;
  }

  function inferSignalMarket(sig) {
    const txt = `${sig?.title || ""} ${sig?.summary || ""}`.toLowerCase();
    if (/hormuz|oil|crude|tanker|opec|refiner|brent|red sea|houthi/.test(txt)) return { sym: "BZ=F", ko: "브렌트유", en: "Brent" };
    if (/natural gas|lng|pipeline|gazprom/.test(txt)) return { sym: "NG=F", ko: "천연가스", en: "NatGas" };
    if (/wheat|grain|food corridor|black sea export/.test(txt)) return { sym: "ZW=F", ko: "국제 밀", en: "Wheat" };
    if (/tsmc|taiwan|semiconductor|chip|foundry|asml|strait/.test(txt)) return { sym: "TSM", ko: "TSMC", en: "TSMC" };
    if (/samsung|hynix|hbm|korea|pyongyang|dprk|icbm|dmz|seoul/.test(txt)) return { sym: "KRW=X", ko: "원/달러", en: "USD/KRW" };
    if (/nuclear|warhead|icbm|defcon|gold|safe haven/.test(txt)) return { sym: "GC=F", ko: "국제 금", en: "Gold" };
    if (/bitcoin|btc|crypto/.test(txt)) return { sym: "BTC-USD", ko: "BTC", en: "BTC" };
    if (/defense|missile|patriot|f-35|lockheed|raytheon|artillery|drone/.test(txt)) return { sym: "ITA", ko: "미 방산", en: "Defense" };
    const byTheater = {
      "ME-HORMUZ": { sym: "BZ=F", ko: "브렌트유", en: "Brent" },
      "EU-EAST": { sym: "NG=F", ko: "천연가스", en: "NatGas" },
      "EA-STRAIT": { sym: "TSM", ko: "TSMC", en: "TSMC" },
      "KR-DMZ": { sym: "KRW=X", ko: "원/달러", en: "USD/KRW" },
      "CYBER-GRID": { sym: "^VIX", ko: "VIX", en: "VIX" },
    };
    return byTheater[sig?.theater] || { sym: "GC=F", ko: "국제 금", en: "Gold" };
  }

  function showMapReturnToIntelChip(itemId, sourceTab = "signals") {
    const toolbar = document.querySelector("#tab-map .map-toolbar");
    if (!toolbar) return;
    let btn = el("btn-map-back-intel");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "btn-map-back-intel";
      btn.type = "button";
      btn.className = "btn-chip btn-map-back-intel";
      toolbar.appendChild(btn);
      btn.addEventListener("click", () => {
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

  function cleanSignalSummary(raw, title = "") {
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

  function buildSignalCardHtml(sig, foldedSignals = [], isSelected = false) {
    const thMap = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
    const chMap = CHANNEL_BADGES[state.lang] || CHANNEL_BADGES.en;
    const theaterName = thMap[sig.theater] || sig.theater;
    const channelName = chMap[sig.channel] || sig.channel;
    const safeTitle = escapeHtml(sig.title);
    const hasUrl = typeof sig.url === "string" && /^https?:\/\//i.test(sig.url);
    const headlineHtml = hasUrl
      ? `<a class="signal-link" href="${escapeHtml(sig.url)}" target="_blank" rel="noopener noreferrer">${safeTitle}</a>`
      : safeTitle;

    const corrob = Number(sig.corroboration || 1);
    const isKo = state.lang === "ko";
    const newBadgeHtml = sig.flash || state.newSignalIds.has(sig.id)
      ? `<span class="new-sig-pill">${isKo ? "속보 NEW" : "LIVE NEW"}</span>`
      : "";
    const vStatus = String(sig.verification_status || "").toUpperCase();
    const vConf = Number(sig.verification_confidence || 0);
    let verifyBadgeHtml = "";
    if (vStatus === "CONFIRMED") {
      verifyBadgeHtml = `<span class="verify-pill is-confirmed" title="${isKo ? `교차·공식 확인 신뢰도 ${vConf}%` : `Confirmed credibility ${vConf}%`}">${isKo ? `✓ 확인됨${vConf >0 ? ` ${vConf}%` : ""}` : `✓ CONFIRMED${vConf >0 ? ` ${vConf}%` : ""}`}</span>`;
    } else if (vStatus === "CORROBORATED") {
      verifyBadgeHtml = `<span class="verify-pill is-corroborated" title="${isKo ? `다중 출처 교차검증 ${vConf}%` : `Cross-corroborated ${vConf}%`}">${isKo ? `✓ 교차검증${vConf >0 ? ` ${vConf}%` : ""}` : `✓ CORROBORATED${vConf >0 ? ` ${vConf}%` : ""}`}</span>`;
    } else if (vStatus === "SINGLE_SOURCE") {
      verifyBadgeHtml = `<span class="verify-pill is-single" title="${isKo ? "단독 출처 · 추가 교차검증 대기" : "Single source · awaiting corroboration"}">${isKo ? "○ 단독출처" : "○ SINGLE SOURCE"}</span>`;
    } else if (vStatus === "UNVERIFIED_RUMOR") {
      verifyBadgeHtml = `<span class="verify-pill is-rumor" title="${isKo ? `미확인·단독 루머 감쇠 (${vConf}%)` : `Unverified rumor dampened (${vConf}%)`}">${isKo ? `미확인 감쇠${vConf >0 ? ` ${vConf}%` : ""}` : `UNVERIFIED${vConf >0 ? ` ${vConf}%` : ""}`}</span>`;
    }
    const corrobHtml =
      corrob >1 && !verifyBadgeHtml
        ? `<span class="corrob-pill">${isKo ? `✓ ${corrob}개 출처 교차검증` : `✓ ${corrob} SOURCES`}</span>`
        : "";

    const related = Array.isArray(sig.related_sources) ? sig.related_sources : [];
    let relatedHtml = "";
    if (related.length >0) {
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
    const deltaClass = Number.isFinite(deltaNum) && deltaNum >0.01 ? "is-up" : Number.isFinite(deltaNum) && deltaNum < -0.01 ? "is-down" : "is-flat";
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

    const matchedWeapons = sig.channel !== "CH-02"
      ? (window.WW3Map?.matchWeaponsInText?.(`${sig.title || ""} ${cleanSignalSummary(sig.summary, sig.title)}`) || [])
      : [];
    const weaponActionHtml = matchedWeapons.length
      ? `<button
          class="discuss-sig-btn is-weapon-link"
          type="button"
          data-sig-weapons="${escapeHtml(matchedWeapons.map((w) =>w.id).join(","))}"
          data-sig-wtitle="${escapeHtml(sig.title || "")}"
          data-sig-wsource="${escapeHtml(sig.source_name || "")}"
          data-sig-wurl="${escapeHtml(sig.url || "")}"
        >${isKo ? "사정거리" : "Range"} · ${escapeHtml(matchedWeapons[0].name.split("(")[0].trim())}${matchedWeapons.length >1 ? ` +${matchedWeapons.length - 1}` : ""}</button>`
      : "";

    const mkt = inferSignalMarket(sig);
    const mktLabel = isKo ? `시장 · ${mkt.ko}` : `Mkt · ${mkt.en}`;
    const aiLabel = isKo ? "AI 분석" : "Ask AI";
    const dualClock = formatDualClockShort(sig.timestamp) || formatUtcShort(sig.timestamp);
    const srcTier = getSourceTierMeta(sig, isKo);
    const srcTierHtml = `<span class="src-tier-pill ${srcTier.cls}" title="${escapeHtml(srcTier.title)}">${escapeHtml(srcTier.label)}</span>`;
    const selectedClass = isSelected ? " is-selected" : "";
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
        ${(() => { const cs = cleanSignalSummary(sig.summary, sig.title); return cs ? `<div class="signal-summary">${escapeHtml(cs)}</div>` : ""; })()}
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

  function bindCiteButtons(container) {
    if (!container) return;
    container.querySelectorAll("[data-cite-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const detail = {
          title: btn.dataset.citeTitle || "",
          url: btn.dataset.citeUrl || "",
          source: btn.dataset.citeSource || "",
          theater: btn.dataset.citeTheater || "GLOBAL",
        };
        WW3Loader.ensureCommunityModule().then(() => {
          window.dispatchEvent(new CustomEvent("ww3:citesignal", { detail }));
        }).catch(() => {});
      });
    });
    container.querySelectorAll("[data-sig-map-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.sigMapZone || "global";
        const sigId = btn.dataset.sigId || "";
        const repId = btn.dataset.repId || "";
        WW3Loader.ensureMapModule().then(() => {
          window.WW3Map?.focusZone?.(zone);
          if (repId) showMapReturnToIntelChip(repId, "reports");
          else if (sigId) showMapReturnToIntelChip(sigId, "signals");
        }).catch(() => {});
      });
    });
    container.querySelectorAll("[data-rep-signals-th]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const th = normalizeReportTheater(btn.dataset.repSignalsTh || "ALL");
        state.theaterFilter = th;
        state.channelFilter = "ALL";
        state.signalVerifyFilter = "ALL";
        state.signalPlatformFilter = "ALL";
        state.searchQuery = "";
        state.activeTopic = null;
        state.signalVisibleLimit = 25;
        if (el("signal-search")) el("signal-search").value = "";
        el("theater-filters")?.querySelectorAll("[data-th]").forEach((b) => b.classList.toggle("is-active", b.dataset.th === th));
        switchTab("signals");
        renderSignals();
      });
    });
    container.querySelectorAll("[data-sig-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sym = btn.dataset.sigMarket || "";
        if (!sym) return;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      });
    });
    container.querySelectorAll("[data-sig-ai-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const title = btn.dataset.sigAiTitle || "";
        const theater = btn.dataset.sigAiTheater || "";
        const source = btn.dataset.sigAiSource || "";
        const isReport = btn.dataset.sigAiKind === "report";
        if (!title) return;
        const q = isReport
          ? (state.lang === "ko"
              ? `[국방 리포트 · ${source} · ${theater}] "${title}" 핵심 요지와 한국 안보·전쟁 시장 영향을 3줄로 브리핑해줘.`
              : `Brief the key takeaways, strategic escalation risk, and war-market implications of defense report [${source} · ${theater}] "${title}" in 3 concise points.`)
          : (state.lang === "ko"
              ? `[${theater} · ${source}] "${title}" 징후의 확전 리스크와 전쟁 시장·민간 대비 영향을 3줄로 분석해줘.`
              : `Analyze escalation risk, war-market impact, and civilian preparedness implications of [${theater} · ${source}] "${title}" in 3 concise points.`);
        switchTab("overview");
        const input = el("ai-ask-input");
        if (input) input.value = q;
        const sec = document.querySelector(".ai-analyst-section");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
        submitAiQuestion(q);
      });
    });
    container.querySelectorAll("[data-sig-weapons]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ids = String(btn.dataset.sigWeapons || "").split(",").filter(Boolean);
        if (!ids.length) return;
        const meta = {
          title: btn.dataset.sigWtitle || "",
          source: btn.dataset.sigWsource || "",
          url: btn.dataset.sigWurl || "",
        };
        WW3Loader.ensureMapModule().then(() => window.WW3Map?.openWeaponFromIntel?.(ids, meta)).catch(() => {});
      });
    });
  }

  function renderTrendingTopics() {
    const bar = el("trending-topics-bar");
    const list = el("trending-topics-list");
    if (!bar || !list || !state.data) return;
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
        const isSel = state.activeTopic?.id === t.id;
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

    list.querySelectorAll("[data-topic-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = topics.find((item) =>item.id === btn.dataset.topicId);
        if (!chosen) return;
        if (state.activeTopic?.id === chosen.id) {
          state.activeTopic = null;
          state.searchQuery = "";
          state.signalVisibleLimit = 25;
          if (el("signal-search")) el("signal-search").value = "";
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
        if (el("signal-search")) el("signal-search").value = state.searchQuery;
        el("channel-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.th === "ALL"));
        switchTab("signals");
        renderTrendingTopics();
        renderSignals();
      });
    });
  }

  function renderSignals() {
    const allSignals = state.data.signals || [];
    const isKo = state.lang === "ko";
    if (state.activeTab === "signals") syncUrlState(false);

    // Overview Top 5 Verified Flash Feed (prioritize live flash + CONFIRMED/CORROBORATED non-market dispatches)
    const topEl = el("overview-top-signals");
    if (topEl) {
      const rankSig = (s) => {
        let r = 0;
        if (s.flash || state.newSignalIds.has(s.id)) r += 40;
        if (s.verification_status === "CONFIRMED") r += 30;
        else if (s.verification_status === "CORROBORATED") r += 20;
        else if (s.verification_status === "UNVERIFIED_RUMOR") r -= 25;
        if (s.impact === "HIGH") r += 12;
        if (s.channel === "CH-02") r -= 15;
        return r;
      };
      const topVerified = [...allSignals]
        .sort((a, b) =>rankSig(b) - rankSig(a))
        .slice(0, 5);
      topEl.innerHTML = topVerified.map((s) => buildSignalCardHtml(s)).join("");
      bindCiteButtons(topEl);
      topEl.querySelectorAll(".signal-card[data-sig-id]").forEach((card) => {
        card.classList.add("is-overview-deeplink");
        card.addEventListener("click", (e) => {
          if (e.target.closest("a, button, summary, details")) return;
          const id = card.dataset.sigId || "";
          if (!id) return;
          state.selectedSignalId = id;
          state.channelFilter = "ALL";
          state.theaterFilter = "ALL";
          state.signalPlatformFilter = "ALL";
          state.signalVerifyFilter = "ALL";
          state.searchQuery = "";
          state.activeTopic = null;
          if (el("signal-search")) el("signal-search").value = "";
          switchTab("signals");
          renderSignals();
          requestAnimationFrame(() => {
            const target = el("signal-list")?.querySelector(`.signal-card[data-sig-id="${CSS.escape(id)}"]`);
            target?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        });
      });
    }

    // Update i18n labels for Sort, Verify Filters & Hide Markets toggle
    const sortLabels = {
      latest: isKo ? "최신순" : "Latest",
      impact: isKo ? "영향도순" : "Impact",
      verified: isKo ? "✓ 신뢰도순" : "✓ Verified",
    };
    el("signal-sort-btns")?.querySelectorAll("[data-sig-sort]").forEach((btn) => {
      const k = btn.dataset.sigSort;
      if (sortLabels[k]) btn.textContent = sortLabels[k];
      btn.classList.toggle("is-active", k === state.signalSort);
    });

    const vfLabels = {
      ALL: isKo ? "전체" : "All",
      VERIFIED: isKo ? "✓ 검증됨" : "✓ Verified",
      CONFIRMED: isKo ? "확인됨" : "Confirmed",
      CORROBORATED: isKo ? "교차검증" : "Corroborated",
      SINGLE: isKo ? "단독" : "Single",
      HIGH: isKo ? "HIGH" : "HIGH",
      FLASH: isKo ? "속보" : "Flash",
    };
    el("signal-verify-filters")?.querySelectorAll("[data-sig-vf]").forEach((btn) => {
      const k = btn.dataset.sigVf;
      if (vfLabels[k]) btn.textContent = vfLabels[k];
      btn.classList.toggle("is-active", k === state.signalVerifyFilter);
    });

    const pfCounts = {};
    allSignals.forEach((s) => {
      const t = String(s.source_type || "rss").toLowerCase();
      pfCounts[t] = (pfCounts[t] || 0) + 1;
    });
    const pfLabels = {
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
    el("signal-platform-filters")?.querySelectorAll("[data-sig-pf]").forEach((btn) => {
      const k = btn.dataset.sigPf;
      const cnt = k === "ALL" ? allSignals.length : (pfCounts[k] || 0);
      if (pfLabels[k]) btn.textContent = pfLabels[k];
      btn.classList.toggle("is-active", k === state.signalPlatformFilter);
      btn.classList.toggle("is-hidden", k !== "ALL" && cnt === 0 && k !== state.signalPlatformFilter);
    });

    const hideMktChk = el("signal-hide-markets");
    const hideMktTxt = el("signal-hide-markets-text");
    if (hideMktChk) hideMktChk.checked = state.signalHideMarkets && state.channelFilter !== "CH-02";
    if (hideMktTxt) hideMktTxt.textContent = isKo ? "시장 틱 숨김" : "Hide Market Ticks";

    // Flash Alert 1-line Banner (top non-market HIGH verified dispatch)
    const flashBanner = el("signals-flash-banner");
    if (flashBanner) {
      const nonMktSignals = allSignals.filter((s) => s.channel !== "CH-02");
      const flashCandidate = [...nonMktSignals]
        .filter((s) => s.impact === "HIGH" && (s.verification_status === "CONFIRMED" || s.verification_status === "CORROBORATED"))
        .sort((a, b) => {
          const fa = (a.flash || state.newSignalIds.has(a.id)) ? 1 : 0;
          const fb = (b.flash || state.newSignalIds.has(b.id)) ? 1 : 0;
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
        flashBanner.querySelector("[data-flash-focus-th]")?.addEventListener("click", (e) => {
          const th = e.currentTarget.dataset.flashFocusTh || "ALL";
          state.theaterFilter = th;
          state.signalVerifyFilter = "HIGH";
          state.signalVisibleLimit = 25;
          el("theater-filters")?.querySelectorAll("[data-th]").forEach((b) => b.classList.toggle("is-active", b.dataset.th === th));
          renderSignals();
        });
      } else {
        flashBanner.classList.add("is-hidden");
      }
    }

    // Verification & Severity Summary Strip (all interactive)
    const sumStrip = el("signals-summary-strip");
    if (sumStrip) {
      const confirmedCnt = allSignals.filter((s) =>s.verification_status === "CONFIRMED").length;
      const corrobCnt = allSignals.filter((s) =>s.verification_status === "CORROBORATED").length;
      const singleCnt = allSignals.filter((s) =>s.verification_status === "SINGLE_SOURCE").length;
      const highCnt = allSignals.filter((s) =>s.impact === "HIGH").length;
      const mktCnt = allSignals.filter((s) =>s.channel === "CH-02").length;
      const mktShown = !state.signalHideMarkets || state.channelFilter === "CH-02";
      sumStrip.innerHTML = `
        <button type="button" class="sig-sum-btn ${state.signalVerifyFilter === "ALL" ? "is-active" : ""}" data-sum-vf="ALL"><span>${isKo ? "전체 첩보" : "TOTAL"}</span><strong>${allSignals.length}</strong></button>
        <button type="button" class="sig-sum-btn is-confirmed ${state.signalVerifyFilter === "CONFIRMED" ? "is-active" : ""}" data-sum-vf="CONFIRMED"><span>${isKo ? "✓ 확인됨" : "✓ CONFIRMED"}</span><strong>${confirmedCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-corroborated ${state.signalVerifyFilter === "CORROBORATED" ? "is-active" : ""}" data-sum-vf="CORROBORATED"><span>${isKo ? "✓ 교차검증" : "✓ CORROBORATED"}</span><strong>${corrobCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-single ${state.signalVerifyFilter === "SINGLE" ? "is-active" : ""}" data-sum-vf="SINGLE"><span>${isKo ? "○ 단독출처" : "○ SINGLE"}</span><strong>${singleCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-high ${state.signalVerifyFilter === "HIGH" ? "is-active" : ""}" data-sum-vf="HIGH"><span>${isKo ? "HIGH 긴급" : "HIGH"}</span><strong>${highCnt}</strong></button>
        <button type="button" class="sig-sum-btn is-mkt ${mktShown ? "is-active" : ""}" data-sum-mkt="toggle" title="${isKo ? "시장 시세 틱 표시 전환" : "Toggle market ticks"}"><span>${isKo ? "시장 틱" : "MARKET TICKS"}</span><strong>${mktCnt}</strong></button>
      `;
      sumStrip.querySelectorAll("[data-sum-vf]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.dataset.sumVf || "ALL";
          state.signalVerifyFilter = state.signalVerifyFilter === next && next !== "ALL" ? "ALL" : next;
          state.signalVisibleLimit = 25;
          renderSignals();
        });
      });
      sumStrip.querySelector("[data-sum-mkt]")?.addEventListener("click", () => {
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

    // Intel HUD: Signal Velocity (12 buckets) + Theater Concentration Bar
    const hudEl = el("signals-intel-hud");
    if (hudEl) {
      const intelOnly = allSignals.filter((s) => s.channel !== "CH-02");
      const stamps = intelOnly.map((s) => Date.parse(s.timestamp || "")).filter((t) => !Number.isNaN(t));
      const maxTs = stamps.length ? Math.max(...stamps) : Date.now();
      const minTs = stamps.length ? Math.min(...stamps) : maxTs - 72 * 3600 * 1000;
      const spanMs = Math.max(6 * 3600 * 1000, maxTs - minTs);
      const BUCKETS = 12;
      const counts = new Array(BUCKETS).fill(0);
      stamps.forEach((t) => {
        const idx = Math.min(BUCKETS - 1, Math.max(0, Math.floor(((t - minTs) / spanMs) * BUCKETS)));
        counts[idx] += 1;
      });
      const peak = Math.max(1, ...counts);
      const spanHrs = Math.round(spanMs / (3600 * 1000));
      const barsHtml = counts.map((c, idx) => {
        const pct = Math.max(12, Math.round((c / peak) * 100));
        const isHot = c >= Math.max(3, Math.ceil(peak * 0.75));
        return `<span class="vel-bar${isHot ? " is-hot" : ""}" style="height:${pct}%" title="${isKo ? `구간 ${idx + 1}: ${c}건` : `Slot ${idx + 1}: ${c} dispatches`}"></span>`;
      }).join("");

      const thOrder = ["GLOBAL", "EU-EAST", "ME-HORMUZ", "EA-STRAIT", "KR-DMZ", "CYBER-GRID"];
      const thColors = {
        "GLOBAL": "var(--intel)",
        "EU-EAST": "var(--accent)",
        "ME-HORMUZ": "var(--amber)",
        "EA-STRAIT": "#60a5fa",
        "KR-DMZ": "var(--green)",
        "CYBER-GRID": "#c084fc",
      };
      const thCounts = {};
      intelOnly.forEach((s) => { thCounts[s.theater] = (thCounts[s.theater] || 0) + 1; });
      const totalIntel = Math.max(1, intelOnly.length);
      const segHtml = thOrder.filter((th) => thCounts[th] > 0).map((th) => {
        const pct = ((thCounts[th] / totalIntel) * 100).toFixed(1);
        return `<span class="th-seg" style="width:${pct}%;background:${thColors[th] || "var(--intel)"}" title="${escapeHtml(theaterLabel(th))}: ${thCounts[th]}"></span>`;
      }).join("");
      const thChipsHtml = thOrder.filter((th) => thCounts[th] > 0).map((th) => {
        const active = state.theaterFilter === th;
        return `<button type="button" class="hud-th-chip${active ? " is-active" : ""}" data-hud-th="${th}"><span class="hud-th-dot" style="background:${thColors[th]}"></span><span>${escapeHtml(theaterLabel(th))}</span><strong>${thCounts[th]}</strong></button>`;
      }).join("");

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
      hudEl.querySelectorAll("[data-hud-th]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const th = btn.dataset.hudTh || "ALL";
          state.theaterFilter = state.theaterFilter === th ? "ALL" : th;
          state.signalVisibleLimit = 25;
          el("theater-filters")?.querySelectorAll("[data-th]").forEach((b) => b.classList.toggle("is-active", b.dataset.th === state.theaterFilter));
          renderSignals();
        });
      });
    }

    // Filtered Full Feed
    const q = state.searchQuery.trim().toLowerCase();
    const effectiveHideMkt = state.signalHideMarkets && state.channelFilter !== "CH-02";
    const filtered = allSignals.filter((sig) => {
      if (effectiveHideMkt && sig.channel === "CH-02") return false;
      if (state.channelFilter !== "ALL" && sig.channel !== state.channelFilter) return false;
      if (state.theaterFilter !== "ALL" && sig.theater !== state.theaterFilter) return false;
      if (state.signalPlatformFilter !== "ALL") {
        const st = String(sig.source_type || "rss").toLowerCase();
        if (st !== state.signalPlatformFilter) return false;
      }
      const vs = String(sig.verification_status || "").toUpperCase();
      if (state.signalVerifyFilter === "VERIFIED") {
        if (vs !== "CONFIRMED" && vs !== "CORROBORATED") return false;
      } else if (state.signalVerifyFilter === "CONFIRMED") {
        if (vs !== "CONFIRMED") return false;
      } else if (state.signalVerifyFilter === "CORROBORATED") {
        if (vs !== "CORROBORATED") return false;
      } else if (state.signalVerifyFilter === "SINGLE") {
        if (vs !== "SINGLE_SOURCE") return false;
      } else if (state.signalVerifyFilter === "HIGH") {
        if (sig.impact !== "HIGH") return false;
      } else if (state.signalVerifyFilter === "FLASH") {
        if (!sig.flash && !state.newSignalIds.has(sig.id)) return false;
      }
      if (q) {
        const hay = `${sig.title} ${cleanSignalSummary(sig.summary, sig.title)} ${sig.source_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sort
    const impactRank = { HIGH: 3, MED: 2, LOW: 1 };
    const verifyRank = { CONFIRMED: 4, CORROBORATED: 3, SINGLE_SOURCE: 2, "": 1, UNVERIFIED_RUMOR: 0 };
    const tsVal = (s) => {
      const t = Date.parse(s.timestamp || "");
      return Number.isNaN(t) ? 0 : t;
    };
    const absDelta = (s) =>Math.abs(Number.parseFloat(String(s.delta_effect || "0")) || 0);

    filtered.sort((a, b) => {
      if (state.signalSort === "impact") {
        const ir = (impactRank[b.impact] || 0) - (impactRank[a.impact] || 0);
        if (ir !== 0) return ir;
        const dr = absDelta(b) - absDelta(a);
        if (dr !== 0) return dr;
        return tsVal(b) - tsVal(a);
      }
      if (state.signalSort === "verified") {
        const vr = (verifyRank[String(b.verification_status || "").toUpperCase()] ?? 1) - (verifyRank[String(a.verification_status || "").toUpperCase()] ?? 1);
        if (vr !== 0) return vr;
        const cr = Number(b.verification_confidence || 0) - Number(a.verification_confidence || 0);
        if (cr !== 0) return cr;
        return tsVal(b) - tsVal(a);
      }
      const aMkt = a.channel === "CH-02" ? 1 : 0;
      const bMkt = b.channel === "CH-02" ? 1 : 0;
      if (aMkt !== bMkt) return aMkt - bMkt;
      const aFlash = a.flash || state.newSignalIds.has(a.id) ? 1 : 0;
      const bFlash = b.flash || state.newSignalIds.has(b.id) ? 1 : 0;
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
    const clustered = [];
    for (const sig of filtered) {
      if (sig.channel === "CH-02") {
        clustered.push({ primary: sig, folded: [], tokens: null, ts: tsVal(sig) });
        continue;
      }
      const sigTokens = extractDriverTokens(sig.title);
      const sigTs = tsVal(sig);
      let matchedCluster = null;
      if (sigTokens.size >= 2) {
        for (const cl of clustered) {
          if (!cl.tokens || cl.primary.channel === "CH-02") continue;
          const sameTheater =
            cl.primary.theater === sig.theater ||
            cl.primary.theater === "GLOBAL" ||
            sig.theater === "GLOBAL";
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
    el("feed-showing-count").textContent =
      foldedTotal > 0
        ? isKo
          ? `${clustered.length}개 사건 중 ${visibleClusters.length}개 표시 (유사 보도 ${foldedTotal}건 접힘 · 총 ${filtered.length}건)`
          : `Showing ${visibleClusters.length} of ${clustered.length} events (${foldedTotal} similar folded · ${filtered.length} total)`
        : isKo
          ? `${filtered.length}건 중 ${visibleClusters.length}건 표시`
          : `Showing ${visibleClusters.length} of ${filtered.length}`;

    const listEl = el("signal-list");
    const inspectorEl = el("signal-inspector");
    const loadMoreWrap = el("signals-load-more-wrap");
    const loadMoreBtn = el("btn-signals-load-more");

    const renderInspector = (cl) => {
      if (!inspectorEl) return;
      if (!cl || !cl.primary) {
        inspectorEl.innerHTML = `<div class="inspector-empty">${isKo ? "왼쪽 피드에서 징후를 선택하면 검증 근거와 교차 출처 도시에가 표시됩니다." : "Select a dispatch from the feed to inspect verification evidence and cross-sources."}</div>`;
        return;
      }
      const sig = cl.primary;
      const folded = Array.isArray(cl.folded) ? cl.folded : [];
      const thMap = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
      const chMap = CHANNEL_BADGES[state.lang] || CHANNEL_BADGES.en;
      const adm = window.WW3ScoreEngine?.getAdmiraltyCode?.(sig);
      const vConf = Math.max(0, Math.min(100, Number(sig.verification_confidence || 0)));
      const vStatus = String(sig.verification_status || "").toUpperCase();
      const flagMap = isKo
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
        ? `<ul class="insp-link-list">${related.map((r) => {
            const rh = safeHref(r.url);
            return `<li><span class="insp-src-tag">${escapeHtml(r.source_name || "")}</span>${rh ? `<a href="${rh}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.title || "")} ↗</a>` : `<span>${escapeHtml(r.title || "")}</span>`}</li>`;
          }).join("")}</ul>`
        : `<p class="insp-muted">${isKo ? "등록된 교차 출처가 없습니다." : "No corroborating outlets attached."}</p>`;
      const foldedListHtml = folded.length
        ? `<div class="insp-block"><div class="insp-block-title">${isKo ? `병합된 유사 보도 (${folded.length})` : `FOLDED CLUSTER (${folded.length})`}</div><ul class="insp-link-list">${folded.map((f) => {
            const fh = safeHref(f.url);
            return `<li><span class="insp-src-tag">${escapeHtml(f.source_name || "")}</span>${fh ? `<a href="${fh}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.title || "")} ↗</a>` : `<span>${escapeHtml(f.title || "")}</span>`}</li>`;
          }).join("")}</ul></div>`
        : "";
      const sigHref = safeHref(sig.url);
      const mapZone = THEATER_CODE_TO_ZONE[sig.theater] || "global";
      const matchedWeapons = sig.channel !== "CH-02"
        ? (window.WW3Map?.matchWeaponsInText?.(`${sig.title || ""} ${cleanSignalSummary(sig.summary, sig.title)}`) || [])
        : [];
      const weaponBtn = matchedWeapons.length
        ? `<button class="discuss-sig-btn is-weapon-link" type="button" data-sig-weapons="${escapeHtml(matchedWeapons.map((w) => w.id).join(","))}" data-sig-wtitle="${escapeHtml(sig.title || "")}" data-sig-wsource="${escapeHtml(sig.source_name || "")}" data-sig-wurl="${escapeHtml(sig.url || "")}">${isKo ? "사정거리" : "Range"} · ${escapeHtml(matchedWeapons[0].name.split("(")[0].trim())}</button>`
        : "";
      const inspMkt = inferSignalMarket(sig);
      const inspThName = thMap[sig.theater] || sig.theater;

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
        ${(() => { const cs = cleanSignalSummary(sig.summary, sig.title); return cs ? `<p class="insp-summary">${escapeHtml(cs)}</p>` : `<p class="insp-summary is-no-excerpt">${state.lang === "ko" ? "원문 피드에서 별도 본문 발췌를 제공하지 않는 속보입니다. 아래 '원문 보기' 또는 'AI 분석' 버튼으로 핵심 내용을 확인하세요." : "No body excerpt provided by this wire feed. Use 'Open Source' or 'Ask AI' below to inspect full details."}</p>`; })()}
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
      inspectorEl.querySelectorAll("[data-sig-prep-pack]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openPrepGear({
            packId: btn.dataset.sigPrepPack || null,
            itemId: btn.dataset.sigPrepItem || null,
          });
        });
      });
    };

    if (filtered.length === 0) {
      signalUiRef.visibleIds = [];
      signalUiRef.clusterById = new Map();
      signalUiRef.renderInspector = renderInspector;
      listEl.innerHTML = `<div class="signal-card"><span class="row-desc">${isKo ? "선택한 필터 조건에 해당하는 징후가 없습니다." : "No signals match the selected filter."}</span></div>`;
      if (loadMoreWrap) loadMoreWrap.classList.add("is-hidden");
      renderInspector(null);
      return;
    }

    const clusterById = new Map(visibleClusters.map((cl) => [String(cl.primary.id || ""), cl]));
    signalUiRef.visibleIds = visibleClusters.map((cl) => String(cl.primary.id || "")).filter(Boolean);
    signalUiRef.clusterById = clusterById;
    signalUiRef.renderInspector = renderInspector;
    if (!state.selectedSignalId || !clusterById.has(String(state.selectedSignalId))) {
      state.selectedSignalId = String(visibleClusters[0].primary.id || "");
    }

    listEl.innerHTML = visibleClusters
      .map((cl) => buildSignalCardHtml(cl.primary, cl.folded, String(cl.primary.id || "") === String(state.selectedSignalId)))
      .join("");
    bindCiteButtons(listEl);
    renderInspector(clusterById.get(String(state.selectedSignalId)) || visibleClusters[0]);

    if (listEl.dataset.delegated !== "1") {
      listEl.dataset.delegated = "1";
      listEl.addEventListener("click", (e) => {
        if (e.target.closest("a, button, summary, details")) return;
        const card = e.target.closest(".signal-card[data-sig-id]");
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

  const MARKET_GEOPOL_META = {
    "BZ=F": { thKo: "호르무즈", thEn: "Hormuz", dir: 1, sig: 2.2 },
    "CL=F": { thKo: "중동·에너지", thEn: "ME Energy", dir: 1, sig: 2.3 },
    "NG=F": { thKo: "유럽·가스", thEn: "EU Gas", dir: 1, sig: 3.5 },
    "ZW=F": { thKo: "흑해·동유럽", thEn: "Black Sea", dir: 1, sig: 1.8 },
    "ZC=F": { thKo: "흑해·곡물", thEn: "Grain Corridor", dir: 1, sig: 1.6 },
    DBA: { thKo: "글로벌 식량", thEn: "Global Food", dir: 1, sig: 1.0 },
    "GC=F": { thKo: "글로벌 안전", thEn: "Safe Haven", dir: 1, sig: 1.1 },
    "PAXG-USD": { thKo: "주말 전쟁금", thEn: "24/7 War Gold", dir: 1, sig: 1.1 },
    "DX-Y.NYB": { thKo: "달러 기축", thEn: "USD Reserve", dir: 1, sig: 0.45 },
    "KRW=X": { thKo: "한반도", thEn: "Korea / DMZ", dir: 1, sig: 0.6 },
    "EURUSD=X": { thKo: "유럽·나토", thEn: "EU / NATO", dir: -1, sig: 0.55 },
    "JPY=X": { thKo: "아시아 안전", thEn: "Asia Haven", dir: -1, sig: 0.65 },
    "CNY=X": { thKo: "중국·대만", thEn: "China / Taiwan", dir: 1, sig: 0.35 },
    "GBPUSD=X": { thKo: "영국·유럽", thEn: "UK / Europe", dir: -1, sig: 0.55 },
    "CHF=X": { thKo: "유럽 안전", thEn: "Swiss Haven", dir: -1, sig: 0.55 },
    "TWD=X": { thKo: "대만해협", thEn: "Taiwan Strait", dir: 1, sig: 0.4 },
    ITA: { thKo: "미 방산", thEn: "US Defense", dir: 1, sig: 1.2 },
    "BTC-USD": { thKo: "24/7 유동성", thEn: "24/7 Risk", dir: -1, sig: 3.0 },
    "^VIX": { thKo: "글로벌 공포", thEn: "Global Fear", dir: 1, sig: 6.0 },
    "^SOX": { thKo: "글로벌 공급망", thEn: "Global Chips", dir: -1, sig: 2.2 },
    TSM: { thKo: "대만·실리콘실드", thEn: "Taiwan Fab", dir: -1, sig: 2.5 },
    "005930.KS": { thKo: "한반도 반도체", thEn: "Korea Fab", dir: -1, sig: 2.2 },
    "000660.KS": { thKo: "한반도 HBM", thEn: "Korea HBM", dir: -1, sig: 2.8 },
    ASML: { thKo: "유럽 EUV", thEn: "EU EUV", dir: -1, sig: 2.4 },
    "8035.T": { thKo: "일본 장비", thEn: "Japan Tools", dir: -1, sig: 2.5 },
    NVDA: { thKo: "AI·군사연산", thEn: "AI Compute", dir: -1, sig: 3.0 },
  };

  function getTickerDiscussionCount(symbol, name) {
    try {
      const list = window.WW3Community?.getPostsForTicker?.(symbol, name);
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  }

  function refreshMarketDiscussionBadges() {
    const isKo = state.lang === "ko";
    document.querySelectorAll(".market-card-comm-badge[data-comm-sym]").forEach((badge) => {
      const sym = badge.getAttribute("data-comm-sym") || "";
      const name = badge.getAttribute("data-comm-name") || "";
      const count = getTickerDiscussionCount(sym, name);
      badge.textContent = `💬 ${count}`;
      badge.title = isKo ? `워룸 토론 ${count}건` : `${count} War Room thread(s)`;
      badge.classList.toggle("is-hidden", count <= 0);
    });
  }

  window.addEventListener("ww3:community-updated", refreshMarketDiscussionBadges);

  function renderWarMarketsBoard() {
    const tape = state.data.market_tape || [];
    const badge = el("market-count-badge");
    if (badge) badge.textContent = String(tape.length);
    const isKo = state.lang === "ko";
    const allMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="ALL"]');
    if (allMktBtn) {
      allMktBtn.textContent = isKo ? `전체 (${tape.length}종)` : `All (${tape.length})`;
    }
    const fxCount = tape.filter((q) =>q.category === "currency").length;
    const fxMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="currency"]');
    if (fxMktBtn && fxCount >0) {
      fxMktBtn.textContent = isKo ? `주요국 환율 (${fxCount})` : `Major FX (${fxCount})`;
    }
    const defCount = tape.filter((q) => q.category === "defense").length;
    const defMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="defense"]');
    if (defMktBtn) defMktBtn.textContent = isKo ? `방산주 (${defCount})` : `Defense (${defCount})`;
    const semiCount = tape.filter((q) =>q.category === "semiconductor").length;
    const semiMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="semiconductor"]');
    if (semiMktBtn && semiCount >0) {
      semiMktBtn.textContent = isKo ? `반도체 (${semiCount})` : `Semis (${semiCount})`;
    }

    const sortLabels = {
      shock: isKo ? "변동폭 순" : "Top Movers",
      stress: isKo ? "위기압력 순" : "War Stress",
      default: isKo ? "기본 순" : "Default",
    };
    document.querySelectorAll("#market-sort-btns [data-mkt-sort]").forEach((btn) => {
      const key = btn.dataset.mktSort;
      if (sortLabels[key]) btn.textContent = sortLabels[key];
      btn.classList.toggle("is-active", key === state.marketSort);
    });
    const viewLabels = {
      cards: isKo ? "카드" : "Cards",
      table: isKo ? "스캐너" : "Scanner",
    };
    document.querySelectorAll("#market-view-btns [data-mkt-view]").forEach((btn) => {
      const key = btn.dataset.mktView;
      if (viewLabels[key]) btn.textContent = viewLabels[key];
      btn.classList.toggle("is-active", key === state.marketViewMode);
    });

    const isWeekendClosed = isWeekendMarketClosed();

    const enriched = tape.map((q, idx) => {
      const meta = MARKET_GEOPOL_META[q.symbol] || { thKo: "글로벌", thEn: "Global", dir: 1, sig: 1.5 };
      const pct = Number(q.pct_change || 0);
      const shockRatio = Math.abs(pct) / Math.max(0.2, meta.sig);
      const stressZ = (pct * meta.dir) / Math.max(0.2, meta.sig);
      return { ...q, _idx: idx, _meta: meta, _pct: pct, _shockRatio: shockRatio, _stressZ: stressZ };
    });

    const stressBar = el("markets-stress-summary");
    if (stressBar) {
      const chMkt = (state.data.channels || []).find((c) =>c.id === "market_stress");
      const topAbsMover = [...enriched].sort((a, b) =>Math.abs(b._pct) - Math.abs(a._pct))[0];
      const sigmaCount = enriched.filter((q) =>q._shockRatio >= 2.0).length;
      const mktScoreStr = chMkt ? `${Number(chMkt.score || 0).toFixed(1)}% (${formatSigned(Number(chMkt.delta_24h || 0), "p")})` : "--";
      const mktStatus = chMkt?.status || "ACTIVE";
      const topName = topAbsMover ? (isKo && topAbsMover.label_ko ? topAbsMover.label_ko : topAbsMover.label) : "--";
      const topPct = topAbsMover ? `${topAbsMover._pct >= 0 ? "+" : ""}${topAbsMover._pct.toFixed(2)}%` : "--";
      const sessionLabel = isWeekendClosed
        ? isKo
          ? "주말 휴장 (종가 고정) · BTC/PAXG 24/7"
          : "Weekend Closed (Frozen) · BTC/PAXG 24/7"
        : state.wsConnected
          ? isKo
            ? "정규·선물장 + 24/7 WS 연결"
            : "Markets Open + 24/7 WS Live"
          : isKo
            ? "정규·선물장 45초 동기화"
            : "Markets Open · 45s Sync";
      stressBar.innerHTML = `
        <span class="stress-pill-item"><strong>${isKo ? "CH-02 시장 스트레스" : "CH-02 MARKET STRESS"}</strong> ${escapeHtml(mktScoreStr)} · <span class="mono-tag">${escapeHtml(mktStatus)}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "24H 최대 변동(|%|)" : "TOP 24H MOVE (|%|)"}</strong> ${escapeHtml(topName)} <span class="delta-badge ${topAbsMover && topAbsMover._pct >= 0 ? "is-up" : "is-down"}">${escapeHtml(topPct)}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "이상변동(≥2σ)" : "ANOMALIES (≥2σ)"}</strong> <span class="mono-tag">${sigmaCount} / ${tape.length}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "장 운영" : "SESSION"}</strong> ${escapeHtml(sessionLabel)}</span>
      `;
    }

    const mktLife = el("markets-life-impact");
    if (mktLife) {
      const findQ = (syms) => enriched.find((q) => syms.includes(String(q.symbol || "").toUpperCase()));
      const oilQ = findQ(["BZ=F", "CL=F", "USO"]);
      const grainQ = findQ(["ZW=F", "ZC=F", "WEAT", "DBA"]);
      const semiQ = findQ(["^SOX", "SOXX", "TSM", "NVDA"]);
      const vixQ = findQ(["^VIX", "VIXY"]);
      const goldQ = findQ(["GC=F", "GLD", "PAXG-USD"]);

      const oilPct = Number(oilQ?._pct || 0);
      const grainPct = Number(grainQ?._pct || 0);
      const semiPct = Number(semiQ?._pct || 0);
      const vixVal = Number(vixQ?.price || 0);
      const goldPct = Number(goldQ?._pct || 0);

      const fuelStress = oilPct >= 2.5;
      const foodStress = grainPct >= 2.0 || semiPct <= -2.5;
      const calmStress = vixVal >= 25 || goldPct >= 2.0 || sigmaCount >= 4;

      const cards = [
        {
          tone: fuelStress ? "is-watch" : "is-calm",
          tag: isKo ? "주유 · 난방비" : "FUEL & HEATING",
          stat: oilQ ? `${oilQ.symbol} ${oilPct >= 0 ? "+" : ""}${oilPct.toFixed(2)}%` : "LIVE",
          text: fuelStress
            ? (isKo ? "국제 유가 상승 압력 확대 — 단기 주유·운송비 상승 가능성. 연료는 평소 반 탱크 이상 유지하되 사재기는 불필요합니다." : "Oil pressure rising — pump and delivery costs may firm up. Keep your tank calmly above half without panic buying.")
            : (isKo ? "에너지·유가 흐름이 비교적 안정적입니다. 평소 생활 예산과 이동 계획을 그대로 유지하셔도 됩니다." : "Energy pricing is relatively steady — routine commuting and household utility budgets apply normally."),
        },
        {
          tone: foodStress ? "is-watch" : "is-calm",
          tag: isKo ? "장바구니 · 물류" : "GROCERIES & SHIPPING",
          stat: grainQ ? `${grainQ.symbol} ${grainPct >= 0 ? "+" : ""}${grainPct.toFixed(2)}%` : (semiQ ? `${semiQ.symbol} ${semiPct >= 0 ? "+" : ""}${semiPct.toFixed(2)}%` : "LIVE"),
          text: foodStress
            ? (isKo ? "곡물 또는 반도체·공급망 지표 변동성 확대 — 자주 먹는 식자재·생필품만 14일 순환 비축으로 차분히 관리하세요." : "Food or supply-chain proxies show added volatility — quietly rotate a normal 14-day pantry buffer of staples you already eat.")
            : (isKo ? "식량·물류 공급망 지표에 특이 충격이 없습니다. 평상시 장보기 리듬을 유지하며 여유 있게 순환 비축하세요." : "No acute shock in grain or supply-chain indicators — stick to normal grocery routines and steady pantry rotation."),
        },
        {
          tone: calmStress ? "is-watch" : "is-calm",
          tag: isKo ? "가계 안정 · 변동성" : "HOUSEHOLD CALM SIGNAL",
          stat: vixQ && vixVal > 0 ? `VIX ${vixVal.toFixed(1)}` : (goldQ ? `GOLD ${goldPct >= 0 ? "+" : ""}${goldPct.toFixed(2)}%` : "STEADY"),
          text: calmStress
            ? (isKo ? "단기 금융 변동성·안전자산 선호가 높아졌습니다. 뉴스 속보에 감정적으로 반응하지 말고 소액 비상 현금과 일상 루틴을 지키세요." : "Short-term market volatility is elevated. Avoid headline-driven decisions—keep small emergency cash ready and stay grounded.")
            : (isKo ? "시장이 지정학 뉴스를 차분히 소화하고 있습니다. 과도한 불안 없이 오늘의 일상에 집중해도 좋은 구간입니다." : "Markets are digesting geopolitical headlines calmly — no signal of systemic disruption to everyday household life."),
        },
      ];

      mktLife.innerHTML = `
        <div class="life-impact-box">
          <div class="life-impact-head">
            <div>
              <span class="life-impact-kicker">${isKo ? "PLAIN-ENGLISH TRANSLATION // 이 시세가 내 일상에 미치는 영향" : "PLAIN-ENGLISH TRANSLATION // WHAT THESE MARKETS MEAN FOR YOUR HOUSEHOLD"}</span>
            </div>
            <button type="button" class="btn-ghost" data-mkt-life-prep="1">${isKo ? "72h~60d 가족 계산기 →" : "72h–60d Family Planner →"}</button>
          </div>
          <div class="life-impact-grid">
            ${cards.map((c) => `
              <div class="life-impact-card ${c.tone}">
                <div class="life-impact-card-top">
                  <strong>${escapeHtml(c.tag)}</strong>
                  <span class="mono-tag">${escapeHtml(c.stat)}</span>
                </div>
                <p>${escapeHtml(c.text)}</p>
              </div>
            `).join("")}
          </div>
        </div>
      `;
      mktLife.querySelector("[data-mkt-life-prep]")?.addEventListener("click", () => {
        switchTab("prep");
        window.setTimeout(() => el("prep-planner-section")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
      });
    }

    const predStrip = el("markets-prediction-strip");
    if (predStrip) {
      const preds = Array.isArray(state.data.prediction_markets) ? state.data.prediction_markets.slice(0, 4) : [];
      if (preds.length >0) {
        predStrip.classList.remove("is-hidden");
        predStrip.innerHTML = `
          <div class="markets-pred-head">
            <span>${isKo ? "POLYMARKET 전쟁·지정학 예측시장 (실시간 확률)" : "POLYMARKET WAR & GEOPOLITICAL ODDS (LIVE)"}</span>
            <span class="mono-tag">${preds.length} ${isKo ? "개 활성 마켓" : "LIVE MARKETS"}</span>
          </div>
          <div class="markets-pred-grid">
            ${preds
              .map((m) => {
                const pctVal = Number(m.yes_pct ?? m.prob ?? 0);
                const isHigh = pctVal >= 40;
                const title = String(m.title || m.question || "");
                return `
                  <a class="markets-pred-card" href="${escapeHtml(m.url || "https://polymarket.com/")}" target="_blank" rel="noopener noreferrer">
                    <span class="markets-pred-q" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
                    <strong class="markets-pred-pct ${isHigh ? "is-high" : ""}">YES ${pctVal.toFixed(1)}% ↗</strong>
                  </a>
                `;
              })
              .join("")}
          </div>
        `;
      } else {
        predStrip.classList.add("is-hidden");
        predStrip.innerHTML = "";
      }
    }

    const grid = el("war-markets-grid");
    if (!grid) return;
    const catLabels = {
      energy: isKo ? "에너지" : "ENERGY",
      food: isKo ? "식량·곡물" : "FOOD / GRAIN",
      currency: isKo ? "외환·달러" : "FX / CURRENCY",
      semiconductor: isKo ? "반도체 안보" : "SEMICONDUCTOR",
      crypto: isKo ? "24/7 크립토" : "CRYPTO 24/7",
      safe_haven: isKo ? "안전자산" : "SAFE HAVEN",
      defense: isKo ? "방산" : "DEFENSE",
      volatility: isKo ? "변동성" : "VOLATILITY",
      macro: isKo ? "매크로" : "MACRO",
    };

    const filtered = enriched.filter((q) => {
      const cat = q.category || "macro";
      if (state.marketCatFilter === "ALL") return true;
      if (state.marketCatFilter === "defense") {
        return cat === "defense";
      }
      if (state.marketCatFilter === "safe_haven") {
        return cat === "safe_haven" || cat === "volatility";
      }
      return cat === state.marketCatFilter;
    });

    if (state.marketSort === "shock") {
      filtered.sort((a, b) =>b._shockRatio - a._shockRatio || Math.abs(b._pct) - Math.abs(a._pct));
    } else if (state.marketSort === "stress") {
      filtered.sort((a, b) =>b._stressZ - a._stressZ || b._shockRatio - a._shockRatio);
    } else {
      filtered.sort((a, b) =>a._idx - b._idx);
    }

    const getTzClock = (tz) => {
      try {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          weekday: "short",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(new Date());
        const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
        const isWknd = map.weekday === "Sat" || map.weekday === "Sun";
        const mins = (Number(map.hour) % 24) * 60 + Number(map.minute || 0);
        return { isWknd, mins };
      } catch {
        return { isWknd: isWeekendClosed, mins: 720 };
      }
    };
    const nyClock = getTzClock("America/New_York");
    const krClock = getTzClock("Asia/Seoul");
    const jpClock = getTzClock("Asia/Tokyo");
    const US_EQUITY_SYMS = new Set(["TSM", "NVDA", "ASML", "ITA", "DBA", "^SOX", "^VIX"]);

    const getMarketSessionTag = (sym) => {
      if (ALWAYS_24X7_SYMBOLS.has(sym)) {
        return {
          cls: "is-247",
          closed: false,
          label: state.wsConnected ? "24×7 LIVE" : "24×7",
          title: isKo ? "연중무휴 24시간 실시간 시세" : "24/7 continuous trading",
        };
      }
      if (sym.endsWith(".KS")) {
        const open = !krClock.isWknd && krClock.mins >= 540 && krClock.mins < 930;
        return open
          ? { cls: "is-live", closed: false, label: isKo ? "KRX 장중" : "KRX LIVE", title: isKo ? "한국거래소 정규장 운영 중 (09:00–15:30 KST)" : "KRX regular session (09:00–15:30 KST)" }
          : { cls: "is-closed", closed: true, label: isKo ? "KRX 휴장" : "KRX CLOSED", title: isKo ? "한국거래소 휴장 · 최근 종가 기준" : "KRX closed · Last close" };
      }
      if (sym.endsWith(".T")) {
        const open = !jpClock.isWknd && jpClock.mins >= 540 && jpClock.mins < 930;
        return open
          ? { cls: "is-live", closed: false, label: isKo ? "TSE 장중" : "TSE LIVE", title: isKo ? "도쿄거래소 정규장 운영 중 (09:00–15:30 JST)" : "TSE regular session (09:00–15:30 JST)" }
          : { cls: "is-closed", closed: true, label: isKo ? "TSE 휴장" : "TSE CLOSED", title: isKo ? "도쿄거래소 휴장 · 최근 종가 기준" : "TSE closed · Last close" };
      }
      if (US_EQUITY_SYMS.has(sym)) {
        if (!nyClock.isWknd && nyClock.mins >= 570 && nyClock.mins < 960) {
          return { cls: "is-live", closed: false, label: isKo ? "미 정규장" : "US LIVE", title: isKo ? "미국 정규장 운영 중 (09:30–16:00 ET)" : "US regular hours (09:30–16:00 ET)" };
        }
        if (!nyClock.isWknd && ((nyClock.mins >= 240 && nyClock.mins < 570) || (nyClock.mins >= 960 && nyClock.mins < 1200))) {
          return { cls: "is-extended", closed: false, label: isKo ? "시간외" : "EXTENDED", title: isKo ? "미국 프리·애프터마켓 시간외 거래" : "US pre/after-hours session" };
        }
        return { cls: "is-closed", closed: true, label: isKo ? "휴장" : "CLOSED", title: isKo ? "미국 증시 휴장 · 최근 종가 기준" : "US market closed · Last close" };
      }
      if (isWeekendClosed) {
        return { cls: "is-closed", closed: true, label: isKo ? "주말 휴장" : "CLOSED", title: isKo ? "글로벌 선물·외환 주말 휴장" : "Global futures/FX weekend close" };
      }
      return { cls: "is-live", closed: false, label: isKo ? "24×5 장중" : "24×5 LIVE", title: isKo ? "글로벌 선물·외환 평일 24시간 거래 중" : "Global 24×5 futures/FX session" };
    };

    const isTableView = state.marketViewMode === "table";
    grid.classList.toggle("is-table-view", isTableView);

    const rowModels = filtered.map((q) => {
      const sign = q._pct >= 0 ? "+" : "";
      const isUp = q._pct >= 0;
      const cat = q.category || "macro";
      const name = isKo && q.label_ko ? q.label_ko : q.label;
      const note = isKo && q.war_signal_ko ? q.war_signal_ko : q.war_signal || "";
      const sparkStroke =
        q._stressZ >= 1.8
          ? "var(--accent)"
          : q._stressZ >= 0.75
            ? "var(--amber)"
            : q._stressZ <= -0.75
              ? "var(--green)"
              : "var(--intel)";
      const sess = getMarketSessionTag(q.symbol);
      const liveBadge = `<span class="mkt-session-tag ${sess.cls}" title="${escapeHtml(sess.title)}">${escapeHtml(sess.label)}</span>`;
      const commCount = getTickerDiscussionCount(q.symbol, name);
      const commBadge = `<span class="market-card-comm-badge${commCount > 0 ? "" : " is-hidden"}" data-comm-sym="${escapeHtml(q.symbol)}" data-comm-name="${escapeHtml(name)}" title="${escapeHtml(isKo ? `워룸 토론 ${commCount}건` : `${commCount} War Room thread(s)`)}">💬 ${commCount}</span>`;
      const theaterTag = isKo ? q._meta.thKo : q._meta.thEn;
      const metaLine = `${catLabels[cat] || cat.toUpperCase()} · ${theaterTag}`;
      const flashDir = state.flashSymbols.get(q.symbol);
      const flashClass = flashDir === "up" ? "tick-flash-up" : flashDir === "down" ? "tick-flash-down" : "";
      const shockBadge = q._shockRatio >= 1.8
        ? `<span class="market-shock-pill" title="${isKo ? "평시 변동성 대비 이상 변동 배수" : "Volatility anomaly multiple"}">${q._shockRatio.toFixed(1)}σ</span>`
        : "";
      let stressClass = "is-stress-neutral";
      let dirBadge = "";
      if (q._stressZ >= 1.8) {
        stressClass = "is-stress-high";
        dirBadge = `<span class="market-dir-pill is-stress-high">${isKo ? "고위기 압력 ↑" : "HIGH STRESS ↑"}</span>`;
      } else if (q._stressZ >= 0.75) {
        stressClass = "is-stress-warn";
        dirBadge = `<span class="market-dir-pill is-stress">${isKo ? "위기압력 ↑" : "STRESS ↑"}</span>`;
      } else if (q._stressZ <= -0.75) {
        stressClass = "is-stress-calm";
        dirBadge = `<span class="market-dir-pill is-calm">${isKo ? "진정압력 ↓" : "EASING ↓"}</span>`;
      }
      const openHint = isKo ? `${name} 차트·위기 인과관계 열기` : `Open ${name} chart & dossier`;
      return { q, sign, isUp, name, note, sparkStroke, sess, liveBadge, commBadge, theaterTag, metaLine, flashClass, shockBadge, stressClass, dirBadge, openHint };
    });

    if (isTableView) {
      const rowsHtml = rowModels
        .map((m) => {
          const sparkSvg = buildMiniSparklineSvg(m.q.sparkline, m.sparkStroke, 72, 18);
          const shockCell = m.shockBadge || `<span class="mkt-scan-sigma-muted">${m.q._shockRatio.toFixed(1)}σ</span>`;
          const stressCell = m.dirBadge || `<span class="mkt-scan-neutral">${isKo ? "중립" : "Neutral"}</span>`;
          return `
            <tr class="mkt-scan-row ${m.stressClass} ${m.q._shockRatio >= 1.8 ? "is-hot" : ""} ${m.sess.closed ? "is-session-closed" : ""} ${m.flashClass}" data-card-sym="${escapeHtml(m.q.symbol)}" role="button" tabindex="0" aria-label="${escapeHtml(m.openHint)}" title="${escapeHtml(m.openHint)}">
              <td class="mkt-scan-asset">
                <div class="mkt-scan-name">${escapeHtml(m.name)}</div>
                <div class="mkt-scan-sub"><span>${escapeHtml(m.q.symbol)}</span><span>·</span><span>${escapeHtml(m.theaterTag)}</span></div>
              </td>
              <td class="mkt-scan-num mkt-scan-price">${escapeHtml(formatMarketPrice(m.q))}</td>
              <td class="mkt-scan-num"><span class="delta-badge ${m.isUp ? "is-up" : "is-down"}">${m.sign}${m.q._pct.toFixed(2)}%</span></td>
              <td class="mkt-scan-num">${shockCell}</td>
              <td class="mkt-scan-stress">${stressCell}</td>
              <td class="mkt-scan-spark">${sparkSvg || "--"}</td>
              <td class="mkt-scan-sess">${m.commBadge}${m.liveBadge}</td>
            </tr>
          `;
        })
        .join("");
      grid.innerHTML = `
        <div class="mkt-scanner-wrap">
          <table class="mkt-scanner-table">
            <thead>
              <tr>
                <th>${isKo ? "종목 / 전선" : "Asset / Front"}</th>
                <th class="is-num">${isKo ? "현재가" : "Price"}</th>
                <th class="is-num">24H</th>
                <th class="is-num">${isKo ? "변동(σ)" : "Shock"}</th>
                <th>${isKo ? "위기압력" : "War Stress"}</th>
                <th>14D</th>
                <th>${isKo ? "장 상태" : "Session"}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
      return;
    }

    grid.innerHTML = rowModels
      .map((m) => {
        const sparkSvg = buildMiniSparklineSvg(m.q.sparkline, m.sparkStroke, 88, 22);
        return `
          <article class="market-card is-clickable ${m.stressClass} ${m.q._shockRatio >= 1.8 ? "is-hot" : ""} ${m.sess.closed ? "is-session-closed" : ""} ${m.flashClass}" data-card-sym="${escapeHtml(m.q.symbol)}" role="button" tabindex="0" aria-label="${escapeHtml(m.openHint)}" title="${escapeHtml(m.openHint)}">
            <div class="market-card-top">
              <span class="market-meta-line">${escapeHtml(m.metaLine)}</span>
              <span class="signal-tags">${m.commBadge}${m.liveBadge}<span class="market-card-open-ico" aria-hidden="true">↗</span></span>
            </div>
            <div class="market-card-id-row">
              <div class="market-card-title">${escapeHtml(m.name)}</div>
              <span class="market-card-sym">${escapeHtml(m.q.symbol)}</span>
            </div>
            <div class="market-card-price-row">
              <strong class="market-card-price">${escapeHtml(formatMarketPrice(m.q))}</strong>
              <span class="signal-tags">${m.shockBadge}<span class="delta-badge ${m.isUp ? "is-up" : "is-down"}">${m.sign}${m.q._pct.toFixed(2)}%</span></span>
            </div>
            ${
              sparkSvg || m.dirBadge
                ? `<div class="market-spark-row">${sparkSvg ? `<div class="market-spark-wrap"><span class="mono-tag">14D</span>${sparkSvg}</div>` : "<span></span>"}${m.dirBadge}</div>`
                : ""
            }
            <p class="market-card-note">${escapeHtml(m.note)}</p>
          </article>
        `;
      })
      .join("");
  }

  function renderTheatersAndChannels() {
    const isKo = state.lang === "ko";
    const theaters = state.data.theaters || [];
    const thBadge = el("theater-count-badge");
    if (thBadge) thBadge.textContent = String(theaters.length || 5);
    const theaterEl = el("theater-list");
    theaterEl.innerHTML = "";
    for (const th of theaters) {
      const boost = getTheaterScenarioBoost(th.id);
      const effective = clamp(th.score + boost, 0, 100);
      const boostNote = boost !== 0 ? ` → ${isKo ? "가상" : "SIM"} ${effective.toFixed(1)}%` : "";
      const tName = isKo && th.name_ko ? th.name_ko : th.name;
      const tStatus = isKo && th.status_ko ? th.status_ko : th.status;
      const mapBtnLabel = `${tacIcon("globe")}${isKo ? "지도 보기" : "View on Map"}`;
      const sigBtnLabel = `${tacIcon("radio")}${isKo ? "전선 징후" : "Front Intel"}`;
      const thSpark = buildMiniSparklineSvg(th.history, effective >= 65 ? "var(--accent)" : "var(--amber)", 92, 22);

      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(tName)}</span>
          <div class="row-actions-inline">
            ${thSpark}
            <span class="row-metric">${th.score.toFixed(1)}% (${formatSigned(th.delta_24h, "p")})${boostNote}</span>
            <button class="btn-chip" data-focus-zone="${escapeHtml(th.id)}" type="button">${mapBtnLabel}</button>
            <button class="btn-chip" data-front-signals="${escapeHtml(th.id)}" type="button">${sigBtnLabel}</button>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${effective >= 75 ? "is-high" : ""}" style="width: ${effective}%"></div>
        </div>
        <div class="row-desc">${escapeHtml(tStatus)}</div>
      `;
      theaterEl.appendChild(row);
    }

    theaterEl.querySelectorAll("[data-focus-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.focusZone;
        WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusZone?.(zone)).catch(() => {});
      });
    });

    theaterEl.querySelectorAll("[data-front-signals]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rawId = btn.dataset.frontSignals || "ALL";
        const thId = ZONE_TO_THEATER_CODE[rawId] || rawId;
        state.theaterFilter = thId;
        state.channelFilter = "ALL";
        state.activeTopic = null;
        state.searchQuery = "";
        if (el("signal-search")) el("signal-search").value = "";
        el("channel-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) =>b.classList.toggle("is-active", b.dataset.th === thId));
        renderTrendingTopics();
        renderSignals();
        switchTab("signals");
      });
    });

    const layersStrip = el("layers-breakdown-strip");
    if (layersStrip && Array.isArray(state.data.overall?.pillars) && state.data.overall.pillars.length) {
      const total = Number(state.data.overall.score || 0).toFixed(1);
      layersStrip.innerHTML =
        state.data.overall.pillars
          .map(
            (p) =>
              `<span class="stress-pill-item"><strong>${escapeHtml(isKo ? p.label_ko || p.label : p.label)}</strong> ${Number(p.score || 0).toFixed(1)}p <span class="mono-tag">/${Number(p.max || 0)}p</span></span>`
          )
          .join("") +
        `<span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>`;
    } else if (layersStrip && state.data.overall?.layers) {
      const ly = state.data.overall.layers;
      const total = Number(state.data.overall.score || 0).toFixed(1);
      layersStrip.innerHTML = `
        <span class="stress-pill-item"><strong>${isKo ? "1계층 · 구조적 마찰" : "L1 · STRUCTURAL"}</strong> ${Number(ly.structural || 0).toFixed(1)}p <span class="mono-tag">8–28p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "2계층 · 실시간 속도" : "L2 · VELOCITY"}</strong> ${Number(ly.velocity || 0).toFixed(1)}p <span class="mono-tag">2–34p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "3계층 · 강대국 직격" : "L3 · SUPERPOWER"}</strong> ${Number(ly.superpower || 0).toFixed(1)}p <span class="mono-tag">0–38p</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "합산 개전 지수" : "OUTBREAK TOTAL"}</strong> <span class="delta-badge is-up">${escapeHtml(total)}%</span></span>
      `;
    }

    const channelEl = el("channel-list");
    channelEl.innerHTML = "";
    for (const ch of state.data.channels || []) {
      const cName = isKo && ch.name_ko ? ch.name_ko : ch.name;
      const badgeClass = ch.status === "SPIKE" ? "is-spike" : ch.status === "ACTIVE" ? "is-ok" : "";
      const weightWord = isKo ? "가중치" : "Weight";
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(cName)}</span>
          <span class="row-metric">${ch.score.toFixed(1)}% (${formatSigned(ch.delta_24h, "p")})</span>
        </div>
        <div class="channel-meta-row">
          <span>${escapeHtml(ch.source_hint)} · ${weightWord} ${Math.round(ch.weight * 100)}%</span>
          <span class="status-badge ${badgeClass}">${escapeHtml(ch.status)}</span>
        </div>
      `;
      channelEl.appendChild(row);
    }
  }

  function renderSimImpactDashboard(proj) {
    const dash = el("sim-impact-dashboard");
    if (!dash) return;
    const isKo = state.lang === "ko";

    let capClass = "";
    let capText = isKo
      ? `강대국 직접 충돌 미포함 시 최대 ${proj.hardCap.toFixed(0)}% 상한 적용`
      : `Capped at ${proj.hardCap.toFixed(0)}% without a great-power trigger`;
    if (proj.capApplied) {
      capClass = "is-capped";
      capText = isKo
        ? `강대국 트리거 미포함 → ${proj.hardCap.toFixed(1)}% 상한 유지 (원시 합산 ${proj.uncappedProj.toFixed(1)}%)`
        : `No great-power trigger → capped at ${proj.hardCap.toFixed(1)}% (raw ${proj.uncappedProj.toFixed(1)}%)`;
    } else if (proj.hasSim && proj.capUnlockedBySim) {
      capClass = "is-unlocked";
      capText = isKo
        ? "강대국 직접 개입 트리거 포함 → 55% 구조적 상한 해제"
        : "Great-power trigger active → 55% structural cap unlocked";
    }

    const pillarDefs = [
      { key: "fronts", max: 25, label: isKo ? "전선 구조" : "Fronts" },
      { key: "superpower", max: 30, label: isKo ? "강대국·핵" : "Superpower" },
      { key: "intel", max: 20, label: isKo ? "외신·OSINT" : "Wire/OSINT" },
      { key: "markets", max: 15, label: isKo ? "전쟁 시장" : "Markets" },
      { key: "diplomacy", max: 10, label: isKo ? "외교·물류" : "Diplo/Grid" },
    ];

    const pillarsHtml = pillarDefs
      .map((p) => {
        const bVal = proj.pillarsBase[p.key] || 0;
        const pVal = proj.pillarsProjected[p.key] || 0;
        const diff = Math.round((pVal - bVal) * 10) / 10;
        const bPct = clamp((bVal / p.max) * 100, 0, 100);
        const pPct = clamp((pVal / p.max) * 100, 0, 100);
        const diffCls = diff >0 ? "is-up" : diff < 0 ? "is-down" : "";
        return `
          <div class="sim-pillar-item">
            <div class="sim-pillar-row">
              <span>${escapeHtml(p.label)}</span>
              <span class="sim-pillar-nums">${bVal.toFixed(1)} → <strong class="${diffCls}">${pVal.toFixed(1)}</strong>/${p.max}</span>
            </div>
            <div class="sim-pillar-track">
              <div class="sim-pillar-base" style="width:${bPct}%"></div>
              <div class="sim-pillar-proj ${diff < 0 ? "is-down" : ""}" style="width:${pPct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const probDiff = Math.round((proj.projProb - proj.baseProb) * 10) / 10;
    const probCls = probDiff >0 ? "is-up" : probDiff < 0 ? "is-down" : "";
    const stageChanged = proj.projStage !== proj.baseStage;
    const stageLabel = stageChanged
      ? `STAGE ${proj.baseStage} → STAGE ${proj.projStage}`
      : isKo
        ? `STAGE ${proj.projStage} 유지`
        : `STAGE ${proj.projStage} unchanged`;

    const mk = proj.marketShocks;
    const shockItems = [
      {
        name: isKo ? "브렌트유 (BZ=F)" : "Brent Crude (BZ=F)",
        val: `$${mk.brent.current.toFixed(1)} → $${mk.brent.projected.toFixed(1)}`,
        delta: formatSigned(mk.brent.pct, "%"),
        cls: mk.brent.pct >0 ? "is-up" : mk.brent.pct < 0 ? "is-down" : "is-flat",
      },
      {
        name: isKo ? "원·달러 (USD/KRW)" : "USD / KRW",
        val: `₩${Math.round(mk.krw.current).toLocaleString()} → ₩${Math.round(mk.krw.projected).toLocaleString()}`,
        delta: formatSigned(mk.krw.pct, "%"),
        cls: mk.krw.pct >0 ? "is-up" : mk.krw.pct < 0 ? "is-down" : "is-flat",
      },
      {
        name: isKo ? "국제 금 (GC=F)" : "Gold Futures (GC=F)",
        val: `$${Math.round(mk.gold.current).toLocaleString()} → $${Math.round(mk.gold.projected).toLocaleString()}`,
        delta: formatSigned(mk.gold.pct, "%"),
        cls: mk.gold.pct >0 ? "is-up" : mk.gold.pct < 0 ? "is-down" : "is-flat",
      },
      {
        name: isKo ? "공포지수 (VIX)" : "Volatility (VIX)",
        val: `${mk.vix.current.toFixed(1)} → ${mk.vix.projected.toFixed(1)}`,
        delta: formatSigned(mk.vix.pts, "pt"),
        cls: mk.vix.pts >0 ? "is-up" : mk.vix.pts < 0 ? "is-down" : "is-flat",
      },
    ];

    dash.innerHTML = `
      <div class="sim-impact-head">
        <span class="sim-impact-title">${isKo ? "실시간 파급 효과 시뮬레이션 (이게 터지면 내 삶·시장은?)" : "LIVE IMPACT PREVIEW (MARKETS, PROBABILITY & PREPAREDNESS)"}</span>
        <span class="sim-cap-pill ${capClass}">${escapeHtml(capText)}</span>
      </div>
      ${
        proj.cascadeBonus >0
          ? `<div class="sim-cascade-banner">
              <div class="sim-cascade-head">
                <span class="sim-cascade-tag">${isKo ? "비선형 연쇄 확전 시너지" : "NON-LINEAR CASCADING ESCALATION"}</span>
                <strong class="sim-cascade-math">${isKo ? `단순 합산 ${formatSigned(proj.linearDelta, "p")} + 연쇄 가중 +${proj.cascadeBonus.toFixed(1)}p = ${formatSigned(proj.rawDelta, "p")}` : `Linear ${formatSigned(proj.linearDelta, "p")} + Cascade +${proj.cascadeBonus.toFixed(1)}p = ${formatSigned(proj.rawDelta, "p")}`}</strong>
              </div>
              <div class="sim-cascade-reasons">${(isKo ? proj.cascadeReasonsKo : proj.cascadeReasonsEn).map((r) => `<span class="sim-cascade-chip">${escapeHtml(r)}</span>`).join("")}</div>
            </div>`
          : ""
      }
      <div class="sim-impact-grid">
        <div class="sim-impact-card">
          <div class="sim-impact-card-label">${isKo ? "5대 지표(Pillar) 예상 변화" : "5-PILLAR PROJECTED SHIFT"}</div>
          <div class="sim-pillar-list">${pillarsHtml}</div>
        </div>
        <div class="sim-impact-card">
          <div class="sim-impact-card-label">${isKo ? "12개월 내재 확전 확률 & 민간 대비" : "12M IMPLIED PROBABILITY & STAGE"}</div>
          <div class="sim-kpi-shift">
            <span class="sim-kpi-base">~${proj.baseProb.toFixed(1)}%</span>
            <span class="sim-arrow">→</span>
            <span class="sim-kpi-proj ${probCls}">~${proj.projProb.toFixed(1)}%</span>
            <span class="delta-badge ${probCls}">${formatSigned(probDiff, "%p")}</span>
          </div>
          <div class="sim-kpi-note">
            ${
              proj.hasSim
                ? isKo
                  ? "선택된 시나리오의 지수·강대국·시장 스트레스를 5대 지표 모델에 실시간 반영한 추정치입니다."
                  : "Recalculated live from your selected triggers across index, great-power, and market stress."
                : isKo
                  ? "아래 시나리오나 상단 복합 팩을 클릭하면 확률·자산 충격·생존 단계가 즉시 갱신됩니다."
                  : "Toggle any scenario or combo pack to stress-test war odds, market shocks, and survival stage."
            }
          </div>
          <div class="sim-stage-box">
            <span class="sim-stage-badge">${escapeHtml(stageLabel)}</span>
            <button type="button" class="btn-ghost" data-sim-jump-prep="1">${isKo ? "생존 키트 확인 →" : "Open Survival Kit →"}</button>
          </div>
        </div>
        <div class="sim-impact-card">
          <div class="sim-impact-card-label">${isKo ? "실시간 시세 기준 예상 시장 충격" : "ESTIMATED MARKET SHOCK (LIVE ANCHOR)"}</div>
          <div class="sim-shock-grid">
            ${shockItems
              .map(
                (item) => `
              <div class="sim-shock-item">
                <span class="sim-shock-name">${escapeHtml(item.name)}</span>
                <span class="sim-shock-val">${escapeHtml(item.val)}</span>
                <span class="sim-shock-delta ${item.cls}">${escapeHtml(item.delta)}</span>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    dash.querySelector("[data-sim-jump-prep]")?.addEventListener("click", () => {
      switchTab("prep");
    });
  }

  function renderSimulator() {
    const isKo = state.lang === "ko";
    const proj = computeSimulationProjection();

    el("sim-base-val").textContent = `${proj.baseScore.toFixed(1)}%`;
    el("sim-proj-val").textContent = `${proj.projScore.toFixed(1)}%`;
    el("sim-active-count").textContent = isKo ? `${proj.activeCount}개 활성화` : `${proj.activeCount} active`;

    const diffBadge = el("sim-diff-badge");
    diffBadge.textContent = formatSigned(proj.effectiveDelta, "p");
    diffBadge.className = `delta-badge ${proj.effectiveDelta >0 ? "is-up" : proj.effectiveDelta < 0 ? "is-down" : ""}`;

    renderSimImpactDashboard(proj);

    const impactSel = el("custom-scenario-impact");
    if (impactSel) {
      const optLabels = isKo
        ? { energy: "에너지·유가 충격", finance: "환율·반도체 충격", global: "전반적 글로벌 충격", deesc: "긴장 완화·외교" }
        : { energy: "Energy / Oil", finance: "FX / Semis", global: "Global Shock", deesc: "De-Escalation" };
      Array.from(impactSel.options).forEach((opt) => {
        if (optLabels[opt.value]) opt.textContent = optLabels[opt.value];
      });
    }

    const scenarios = state.data.what_if_scenarios || [];
    const tierDefs = [
      { id: "ALL", label: isKo ? `전체 (${scenarios.length})` : `All (${scenarios.length})` },
      { id: "near_term", label: isKo ? "현실 시나리오 (30–90일)" : "Near-Term (30–90d)" },
      { id: "escalation", label: isKo ? "단계적 확전" : "Escalation" },
      { id: "tail_risk", label: isKo ? "테일 리스크" : "Tail Risk" },
      { id: "deescalation", label: isKo ? "긴장 완화·외교" : "De-Escalation" },
    ];
    const tierWrap = el("sim-tier-filters");
    if (tierWrap) {
      tierWrap.innerHTML = "";
      for (const t of tierDefs) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `sim-filter-btn ${state.simTierFilter === t.id ? "is-active" : ""}`;
        b.textContent = t.label;
        b.addEventListener("click", () => {
          state.simTierFilter = t.id;
          renderSimulator();
        });
        tierWrap.appendChild(b);
      }
    }

    const theaterMap = new Map((state.data.theaters || []).map((th) => [th.id, th]));
    const theaterDefs = [
      { id: "ALL", label: isKo ? "전 전선" : "All Theaters" },
      { id: "middle_east", label: isKo ? "중동" : "Middle East" },
      { id: "eastern_europe", label: isKo ? "동유럽" : "Eastern Europe" },
      { id: "east_asia", label: isKo ? "동아시아·대만" : "East Asia" },
      { id: "korean_peninsula", label: isKo ? "한반도" : "Korean Peninsula" },
      { id: "cyber_infra", label: isKo ? "사이버·인프라" : "Cyber & Infra" },
    ];
    const thWrap = el("sim-theater-filters");
    if (thWrap) {
      thWrap.innerHTML = "";
      for (const th of theaterDefs) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `sim-filter-btn ${state.simTheaterFilter === th.id ? "is-active" : ""}`;
        b.textContent = th.label;
        b.addEventListener("click", () => {
          state.simTheaterFilter = th.id;
          renderSimulator();
        });
        thWrap.appendChild(b);
      }
    }

    const listEl = el("scenario-list");
    listEl.innerHTML = "";

    const filteredScenarios = scenarios.filter((sc) => {
      if (state.simTierFilter !== "ALL" && (sc.tier || "escalation") !== state.simTierFilter) return false;
      if (state.simTheaterFilter !== "ALL" && sc.theater_id !== state.simTheaterFilter) return false;
      return true;
    });

    const tierLabelMap = isKo
      ? { near_term: "높은 개연성", escalation: "단계적 확전", tail_risk: "테일 리스크", deescalation: "긴장 완화" }
      : { near_term: "Near-Term", escalation: "Escalation", tail_risk: "Tail Risk", deescalation: "De-Escalation" };

    for (const sc of filteredScenarios) {
      const checked = state.selectedScenarios.has(sc.id);
      const isNeg = sc.delta < 0;
      const tier = sc.tier || (isNeg ? "deescalation" : "escalation");
      const sTitle = isKo && sc.title_ko ? sc.title_ko : sc.title;
      const sRat = isKo && sc.rationale_ko ? sc.rationale_ko : sc.rationale;
      const oddsTxt = isKo && sc.odds_hint_ko ? sc.odds_hint_ko : sc.odds_hint || "";
      const thObj = theaterMap.get(sc.theater_id);
      const thName = thObj ? (isKo && thObj.name_ko ? thObj.name_ko : thObj.name) : "";
      const thScore = thObj && Number.isFinite(Number(thObj.score)) ? Number(thObj.score).toFixed(1) : null;
      const plausCls = isNeg ? "is-deesc" : sc.plausibility === "high" ? "is-high" : sc.plausibility === "low" ? "is-low" : "is-medium";

      const label = document.createElement("label");
      label.className = `scenario-row is-tier-${tier}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "scenario-check";
      checkbox.checked = checked;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) state.selectedScenarios.add(sc.id);
        else state.selectedScenarios.delete(sc.id);
        playTacSound("click");
        renderAll();
        syncUrlState();
      });

      const body = document.createElement("div");
      body.className = "scenario-body";
      body.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(sTitle)}</span>
          <span class="scenario-delta ${isNeg ? "is-neg" : "is-pos"}">${formatSigned(sc.delta, "p")}</span>
        </div>
        <div class="scenario-meta-strip">
          <span class="sim-meta-pill ${plausCls}">${escapeHtml(tierLabelMap[tier] || tier)}${oddsTxt ? ` · ${escapeHtml(oddsTxt)}` : ""}</span>
          ${thScore ? `<span class="sim-meta-pill is-heat">${escapeHtml(thName)} ${thScore}%</span>` : ""}
          ${sc.unlocks_cap ? `<span class="sim-meta-pill is-cap">${isKo ? "55% 상한 해제" : "Unlocks 55% Cap"}</span>` : ""}
        </div>
        <div class="row-desc">${escapeHtml(sRat)}</div>
      `;
      label.appendChild(checkbox);
      label.appendChild(body);
      listEl.appendChild(label);
    }

    if (filteredScenarios.length === 0) {
      const empty = document.createElement("div");
      empty.className = "row-desc";
      empty.style.padding = "16px 4px";
      empty.textContent = isKo
        ? "선택한 필터 조건에 해당하는 시나리오가 없습니다."
        : "No scenarios match the selected tier & theater filters.";
      listEl.appendChild(empty);
    }

    const impactLabelMap = isKo
      ? { energy: "에너지·유가", finance: "환율·반도체", global: "글로벌 충격", deesc: "긴장 완화" }
      : { energy: "Energy/Oil", finance: "FX/Semis", global: "Global", deesc: "De-Esc" };

    for (const custom of state.customScenarios) {
      const isNeg = custom.delta < 0;
      const row = document.createElement("div");
      row.className = `scenario-row ${isNeg ? "is-tier-deescalation" : "is-tier-escalation"}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "scenario-check";
      checkbox.checked = custom.selected;
      checkbox.addEventListener("change", () => {
        custom.selected = checkbox.checked;
        renderAll();
        syncUrlState();
      });

      const body = document.createElement("div");
      body.className = "scenario-body";
      body.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(custom.title)}<span class="custom-tag">CUSTOM</span></span>
          <span class="scenario-delta ${isNeg ? "is-neg" : "is-pos"}">${formatSigned(custom.delta, "p")}</span>
        </div>
        <div class="scenario-meta-strip">
          <span class="sim-meta-pill">${escapeHtml(impactLabelMap[custom.impactType || "global"] || "Global")}</span>
          ${custom.superpower ? `<span class="sim-meta-pill is-cap">${isKo ? "55% 상한 해제" : "Unlocks 55% Cap"}</span>` : ""}
        </div>
        <div class="row-desc">${isKo ? "공유 URL에 자동 인코딩됨" : "Encoded directly in share URL"} · <button class="link-btn" data-remove-custom="${escapeHtml(custom.id)}" type="button">${isKo ? "삭제" : "Remove"}</button></div>
      `;
      row.appendChild(checkbox);
      row.appendChild(body);
      listEl.appendChild(row);
    }

    listEl.querySelectorAll("[data-remove-custom]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        state.customScenarios = state.customScenarios.filter((c) =>c.id !== btn.dataset.removeCustom);
        renderAll();
        syncUrlState();
      });
    });
  }

  const FALLBACK_THINK_TANK_REPORTS = [
    {
      id: "ref-csis",
      org: "CSIS",
      org_name: "CSIS",
      org_name_ko: "CSIS (전략국제문제연구소)",
      title: "Missile Threat, ChinaPower & Beyond Parallel — Multi-Theater Strategic Briefings",
      summary: "CSIS primary defense portal covering missile defense, Taiwan Strait scenarios, and Korean Peninsula satellite imagery.",
      published_at: "",
      theater: "EA-TAIWAN",
      topic: "missile",
      url: "https://www.csis.org/analysis",
    },
    {
      id: "ref-isw",
      org: "ISW",
      org_name: "ISW",
      org_name_ko: "ISW (전쟁연구소)",
      title: "Daily Russian Offensive Campaign, Iran & Taiwan Operational Assessments",
      summary: "Institute for the Study of War daily battlefield maps, force-posture tracking, and escalation analyses.",
      published_at: "",
      theater: "EU-EAST",
      topic: "strategy",
      url: "https://www.understandingwar.org/",
    },
    {
      id: "ref-rusi",
      org: "RUSI",
      org_name: "RUSI",
      org_name_ko: "RUSI (영국 왕립합동군사연)",
      title: "European Defense Industrial Surge, Drone Warfare & Maritime Chokepoints",
      summary: "Royal United Services Institute briefings on NATO readiness, electronic warfare, and naval attrition.",
      published_at: "",
      theater: "EU-EAST",
      topic: "maritime",
      url: "https://rusi.org/explore-our-research/publications",
    },
    {
      id: "ref-rand",
      org: "RAND",
      org_name: "RAND",
      org_name_ko: "RAND (랜드연구소)",
      title: "Great-Power Escalation Management & Nuclear Deterrence Wargames",
      summary: "RAND National Security research reports on crisis stability, deterrence ladders, and defense posture.",
      published_at: "",
      theater: "GLOBAL",
      topic: "nuclear",
      url: "https://www.rand.org/topics/national-security.html",
    },
    {
      id: "ref-38north",
      org: "38NORTH",
      org_name: "38 North",
      org_name_ko: "38 North (북한 위성·핵 분석)",
      title: "Commercial Satellite Imagery Analysis: Yongbyon, Punggye-ri & DPRK Missiles",
      summary: "Stimson Center 38 North imagery-based assessments of North Korean nuclear and ICBM infrastructure.",
      published_at: "",
      theater: "KR-DMZ",
      topic: "nuclear",
      url: "https://www.38north.org/",
    },
    {
      id: "ref-aspi",
      org: "ASPI",
      org_name: "ASPI",
      org_name_ko: "ASPI (호주 전략정책연)",
      title: "Indo-Pacific Gray-Zone Deterrence, Subsea Cables & Cyber Resilience",
      summary: "The Strategist analysis on Taiwan Strait security, critical seabed infrastructure, and Indo-Pacific alliances.",
      published_at: "",
      theater: "CYBER-SEA",
      topic: "cyber",
      url: "https://www.aspistrategist.org.au/",
    },
    {
      id: "ref-fas",
      org: "FAS",
      org_name: "FAS",
      org_name_ko: "FAS (미국과학자연맹·핵태세)",
      title: "Status of World Nuclear Forces & Nuclear Notebook Tracker",
      summary: "Federation of American Scientists authoritative estimates of global nuclear arsenals and alert postures.",
      published_at: "",
      theater: "GLOBAL",
      topic: "nuclear",
      url: "https://fas.org/initiative/status-world-nuclear-forces/",
    },
  ];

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

  const REPORT_THEATER_LABELS = {
    en: {
      "EU-EAST": "EU / NATO",
      "ME-HORMUZ": "ME / Hormuz",
      "EA-TAIWAN": "Taiwan / Indo-Pac",
      "EA-STRAIT": "Taiwan / Indo-Pac",
      "KR-DMZ": "Korea / DMZ",
      "CYBER-SEA": "Cyber / Subsea",
      "CYBER-GRID": "Cyber / Subsea",
      GLOBAL: "Global / Nuclear",
    },
    ko: {
      "EU-EAST": "동유럽·나토",
      "ME-HORMUZ": "중동·호르무즈",
      "EA-TAIWAN": "대만·인태",
      "EA-STRAIT": "대만·인태",
      "KR-DMZ": "한반도",
      "CYBER-SEA": "사이버·해저",
      "CYBER-GRID": "사이버·해저",
      GLOBAL: "글로벌·핵",
    },
  };

  const REPORT_THEATER_TO_ZONE = {
    "EU-EAST": "eastern_europe",
    "ME-HORMUZ": "middle_east",
    "EA-TAIWAN": "east_asia",
    "EA-STRAIT": "east_asia",
    "KR-DMZ": "korean_peninsula",
    "CYBER-SEA": "cyber_infra",
    "CYBER-GRID": "cyber_infra",
    GLOBAL: "global",
  };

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

  function renderOverviewWarRoom() {
    if (!state.data) return;
    const isKo = state.lang === "ko";

    const thTitle = el("overview-theaters-title");
    if (thTitle) thTitle.textContent = isKo ? "5대 전선 실시간 위험도" : "5 REGIONAL FRONTS · LIVE RISK";
    const shelterBtn = el("btn-overview-open-shelter");
    if (shelterBtn) shelterBtn.textContent = isKo ? "주변 대피소 찾기 →" : "Find Nearby Shelters →";
    const mapBtn = el("btn-overview-open-map");
    if (mapBtn) mapBtn.textContent = isKo ? "세계 지도·전력 보기 →" : "World Map & Forces →";
    const flashTitle = el("overview-flash-title");
    if (flashTitle) flashTitle.textContent = isKo ? "실시간 교차검증 속보 (TOP 5)" : "LIVE VERIFIED FLASH FEED (TOP 5)";

    const sensorStrip = el("overview-sensor-strip");
    if (sensorStrip) {
      const ft = state.flashTelemetry;
      const adsb = ft?.adsb_mil;
      const air = ft?.air_raid;
      const firms = state.data.physical_sensors?.firms;
      const sigs = state.data.signals || [];
      const confirmedCnt = sigs.filter((s) =>s.verification_status === "CONFIRMED").length;
      const corrobCnt = sigs.filter((s) =>s.verification_status === "CORROBORATED").length;

      const adsbTotal = adsb?.ok ? Number(adsb.total_military ?? adsb.total_mil ?? 0) : null;
      const adsbSpecial = adsb?.ok ? Number(adsb.strategic_count || 0) + Number(adsb.isr_count || 0) : 0;
      const adsbTankers = adsb?.ok ? Number(adsb.theater_tanker_count || 0) : 0;
      const adsbAlert = adsb?.alert_level === "HIGH" || adsb?.alert_level === "ELEVATED";

      const uaActive = Number(air?.ukraine?.active_count || 0);
      const ilActive = Number(air?.israel?.active_count || 0);
      const sirenActive = uaActive + ilActive >0;

      const firmsTotal = firms?.ok ? Number(firms.total_hotspots || 0) : null;
      const firmsHigh = firms?.ok ? Number(firms.total_high_frp || 0) : 0;

      sensorStrip.innerHTML = `
        <div class="sensor-tile${adsbAlert ? " is-alert" : adsbTotal !== null ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "ADS-B 군용기 레이더" : "ADS-B MIL RADAR"}</span>
            <span class="mono-tag">${adsb?.ok ? (adsb.alert_level || "LIVE") : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${adsbTotal !== null ? (isKo ? `${adsbTotal}대 비행 중` : `${adsbTotal} Airborne`) : (isKo ? "연결 대기" : "Connecting...")}</strong>
          <span class="sensor-tile-sub">${adsbTotal !== null ? (isKo ? `전략·정찰 ${adsbSpecial} · 전구 급유 ${adsbTankers}` : `Strat/ISR ${adsbSpecial} · Tankers ${adsbTankers}`) : (isKo ? "adsb.lol 30초 실시간" : "adsb.lol 30s live")}</span>
        </div>
        <div class="sensor-tile${sirenActive ? " is-alert" : air?.ok ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "실시간 공습경보" : "AIR RAID SIRENS"}</span>
            <span class="mono-tag">${sirenActive ? "ACTIVE" : air?.ok ? "CLEAR" : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${air?.ok ? (isKo ? `우크라 ${uaActive}주 · 이스라엘 ${ilActive}` : `UA ${uaActive} · IL ${ilActive}`) : (isKo ? "연결 대기" : "Connecting...")}</strong>
          <span class="sensor-tile-sub">${sirenActive ? (isKo ? "실시간 공습경보 발령 중 (20초)" : "Live air-raid alerts active (20s)") : (isKo ? "우크라·이스라엘 20초 감시" : "Ukraine & Israel 20s watch")}</span>
        </div>
        <div class="sensor-tile${firmsHigh >= 15 ? " is-alert" : firmsTotal !== null ? " is-ok" : ""}">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "NASA 위성 열원" : "NASA FIRMS 24H"}</span>
            <span class="mono-tag">${firms?.ok ? "VIIRS" : "SYNC"}</span>
          </div>
          <strong class="sensor-tile-val">${firmsTotal !== null ? (isKo ? `열원 ${firmsTotal}건` : `${firmsTotal} Hotspots`) : (isKo ? "동기화 중" : "Syncing...")}</strong>
          <span class="sensor-tile-sub">${firmsTotal !== null ? (isKo ? `고열원(화재·폭발) ${firmsHigh}건 탐지` : `${firmsHigh} high-FRP anomalies`) : (isKo ? "분쟁지역 24H 열화상" : "Conflict zone thermal scan")}</span>
        </div>
        <div class="sensor-tile is-ok">
          <div class="sensor-tile-head">
            <span class="sensor-tile-kicker">${isKo ? "3단계 교차검증" : "INTEL VERIFICATION"}</span>
            <span class="mono-tag">${state.sseConnected ? "SSE" : "LIVE"}</span>
          </div>
          <strong class="sensor-tile-val">${isKo ? `확인 ${confirmedCnt} · 교차 ${corrobCnt}` : `${confirmedCnt} Conf · ${corrobCnt} Corrob`}</strong>
          <span class="sensor-tile-sub">${isKo ? `전체 ${sigs.length}건 중 오보·루머 자동 감쇠` : `Auto-filtered across ${sigs.length} signals`}</span>
        </div>
      `;
    }

    const theaterStrip = el("overview-theater-strip");
    if (theaterStrip) {
      const theaters = [...(state.data.theaters || [])].sort((a, b) =>Number(b.score || 0) - Number(a.score || 0));
      theaterStrip.innerHTML = theaters
        .map((th) => {
          const score = Number(th.score || 0);
          const delta = Number(th.delta_24h || 0);
          const sign = delta >0 ? "+" : "";
          const color = score >= 70 ? "#ef4444" : score >= 50 ? "#f59e0b" : "#38bdf8";
          const label = isKo && th.name_ko ? th.name_ko : th.name;
          return `
            <button type="button" class="theater-mini-card" data-overview-theater="${escapeHtml(th.id)}">
              <div class="theater-mini-top">
                <span class="theater-mini-name">${escapeHtml(label)}</span>
                <span class="theater-mini-score" style="color:${color}">${score.toFixed(1)}</span>
              </div>
              <div class="theater-mini-track"><div class="theater-mini-fill" style="width:${clamp(score, 4, 100)}%;background:${color}"></div></div>
              <span class="theater-mini-delta">24H ${sign}${delta.toFixed(1)}p</span>
            </button>
          `;
        })
        .join("");
      theaterStrip.querySelectorAll("[data-overview-theater]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const focusKey = btn.getAttribute("data-overview-theater");
          if (focusKey) openTheaterPeekModal(focusKey);
        });
      });
    }
  }

  const THEATER_PEEK_META = {
    eastern_europe: {
      tickers: ["NG=F", "ZW=F", "EURUSD=X", "ASML"],
      briefKo: "나토 동부전선·우크라이나 전황, 흑해 곡물·유럽 천연가스 공급망 및 핵 억지 수사를 집중 추적합니다.",
      briefEn: "Tracks NATO eastern flank posture, Ukraine kinetic ops, Black Sea grain & EU gas supply risk.",
    },
    middle_east: {
      tickers: ["BZ=F", "CL=F", "GC=F", "ITA"],
      briefKo: "호르무즈 해협·홍해 해상 봉쇄 리스크, 이스라엘·이란 직접 교전 징후 및 국제 유가·방산 반응을 추적합니다.",
      briefEn: "Tracks Strait of Hormuz & Red Sea chokepoint risk, direct regional clashes, and crude/defense pricing.",
    },
    east_asia: {
      tickers: ["TSM", "^SOX", "TWD=X", "8035.T"],
      briefKo: "대만해협 ADIZ·해상 회색지대 압박, 미·중 인도태평양 억지력 및 글로벌 첨단 반도체 공급망(실리콘 실드)을 감시합니다.",
      briefEn: "Monitors Taiwan Strait ADIZ/naval pressure, Indo-Pacific deterrence, and global leading-edge chip supply.",
    },
    korean_peninsula: {
      tickers: ["KRW=X", "005930.KS", "000660.KS", "^VIX"],
      briefKo: "한반도 DMZ·북한 탄도미사일·핵 활동(합참·IAEA)과 원/달러 환율 및 한국 메모리·HBM 공급망 충격을 추적합니다.",
      briefEn: "Tracks Korean Peninsula missile/nuclear posture (ROK JCS/IAEA), USD/KRW, and memory/HBM supply chain.",
    },
    cyber_infra: {
      tickers: ["NVDA", "^SOX", "BTC-USD", "^VIX"],
      briefKo: "해저 광케이블 절단, 국가 기간망·전력망 사이버 공격 및 위성·통신 마비 징후를 추적합니다.",
      briefEn: "Monitors subsea cable sabotage, national grid cyber incidents, and satellite/telecom disruptions.",
    },
  };

  function openTheaterPeekModal(theaterId) {
    const dlg = el("theater-peek-dialog");
    if (!dlg || !state.data) return;
    const th = (state.data.theaters || []).find((t) =>t.id === theaterId);
    if (!th) return;

    const isKo = state.lang === "ko";
    const score = Number(th.score || 0);
    const delta = Number(th.delta_24h || 0);
    const sign = delta >0 ? "+" : "";
    const color = score >= 70 ? "#dc2626" : score >= 50 ? "#d97706" : "#0284c7";
    const name = isKo && th.name_ko ? th.name_ko : th.name;
    const statusText = isKo && th.status_ko ? th.status_ko : th.status || "";
    const meta = THEATER_PEEK_META[th.id] || { tickers: ["BZ=F", "GC=F", "^VIX"], briefKo: "", briefEn: "" };

    const tapeBySym = new Map((state.data.market_tape || []).map((q) => [q.symbol, q]));
    const tickerHtml = meta.tickers
      .map((sym) =>tapeBySym.get(sym))
      .filter(Boolean)
      .map((q) => {
        const pct = Number(q.pct_change || 0);
        const pctSign = pct >0 ? "+" : "";
        const pctCls = pct >0.05 ? "is-pos" : pct < -0.05 ? "is-neg" : "is-flat";
        const shortLbl = isKo && q.label_ko ? q.label_ko.split("(")[0].trim() : q.symbol;
        return `
          <div class="tpeek-ticker">
            <span class="tpeek-ticker-name">${escapeHtml(shortLbl)}</span>
            <span class="tpeek-ticker-sym">${escapeHtml(q.symbol)}</span>
            <strong class="tpeek-ticker-pct ${pctCls}">${pctSign}${pct.toFixed(2)}%</strong>
          </div>
        `;
      })
      .join("");

    const thSignals = (state.data.signals || [])
      .filter((s) =>s.theater === th.code && s.channel !== "CH-02")
      .slice(0, 3);
    const sigHtml = thSignals.length
      ? thSignals
          .map((s) => {
            const href = typeof s.url === "string" && /^https?:\/\//i.test(s.url) ? s.url : "";
            const titleEl = href
              ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="tpeek-sig-link">${escapeHtml(s.title)} ↗</a>`
              : `<span class="tpeek-sig-link">${escapeHtml(s.title)}</span>`;
            return `
              <li class="tpeek-sig-item">
                <div class="tpeek-sig-meta">
                  <span class="impact-pill ${escapeHtml(s.impact || "MED")}">${escapeHtml(s.impact || "MED")}</span>
                  <span>${escapeHtml(s.source_name || "")}</span>
                  <span>·</span>
                  <span>${escapeHtml(formatRelativeTime(s.timestamp))}</span>
                </div>
                ${titleEl}
              </li>
            `;
          })
          .join("")
      : `<li class="tpeek-sig-empty">${isKo ? "현재 이 전선에 특이 속보가 없습니다." : "No urgent dispatches on this front right now."}</li>`;

    dlg.innerHTML = `
      <div class="tpeek-shell">
        <div class="tpeek-head">
          <div>
            <div class="tpeek-kicker">${escapeHtml(th.code || th.id)} · ${isKo ? "전선 퀵 브리프" : "FRONT QUICK BRIEF"}</div>
            <h2 class="tpeek-title">${escapeHtml(name)}</h2>
          </div>
          <button type="button" id="btn-close-tpeek" class="tpeek-close" aria-label="Close">✕</button>
        </div>

        <div class="tpeek-score-row">
          <div class="tpeek-score-num" style="color:${color}">${score.toFixed(1)}<span class="tpeek-score-den">/100</span></div>
          <div class="tpeek-score-meta">
            <span class="tpeek-status-pill" style="border-color:${color};color:${color}">${escapeHtml(statusText || (score >= 70 ? "HIGH" : score >= 50 ? "ELEVATED" : "GUARDED"))}</span>
            <span class="tpeek-delta">24H ${sign}${delta.toFixed(1)}p</span>
          </div>
        </div>
        <div class="tpeek-bar-track"><div class="tpeek-bar-fill" style="width:${clamp(score, 4, 100)}%;background:${color}"></div></div>

        <p class="tpeek-brief">${escapeHtml(isKo ? meta.briefKo : meta.briefEn)}</p>

        ${
          tickerHtml
            ? `<div class="tpeek-block">
                <div class="tpeek-block-label">${isKo ? "연관 전쟁 시장 · 반도체 지표" : "LINKED WAR MARKETS & SEMIS"}</div>
                <div class="tpeek-ticker-grid">${tickerHtml}</div>
              </div>`
            : ""
        }

        <div class="tpeek-block">
          <div class="tpeek-block-label">${isKo ? `최신 전선 시그널 (${thSignals.length})` : `LATEST FRONT SIGNALS (${thSignals.length})`}</div>
          <ul class="tpeek-sig-list">${sigHtml}</ul>
        </div>

        <div class="tpeek-foot">
          <button type="button" id="btn-tpeek-signals" class="btn-chip">${isKo ? "이 전선 시그널만 보기" : "Filter Signals"} →</button>
          <button type="button" id="btn-tpeek-map" class="btn-chip is-accent">${isKo ? "세계지도 · 전력 상세 보기" : "Open Map & Forces"} →</button>
        </div>
      </div>
    `;

    el("btn-close-tpeek")?.addEventListener("click", () =>dlg.close());
    el("btn-tpeek-map")?.addEventListener("click", () => {
      dlg.close();
      switchTab("map", true);
      WW3Loader.ensureMapModule().then(() => {
        window.WW3Map?.focusZone?.(th.id);
      }).catch(() => {});
    });
    el("btn-tpeek-signals")?.addEventListener("click", () => {
      dlg.close();
      state.theaterFilter = th.code || "ALL";
      document.querySelectorAll("#theater-filters .filter-btn").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.th === state.theaterFilter);
      });
      switchTab("signals", true);
      renderSignals();
    });

    if (!dlg.dataset.backdropBound) {
      dlg.dataset.backdropBound = "1";
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
    }

    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
  }

  function renderJ2Watchlist() {
    const grid = el("j2-iw-grid");
    const sumEl = el("j2-iw-summary");
    const titleEl = el("j2-iw-title");
    const toggleBtn = el("btn-toggle-j2-iw");
    if (!grid || !state.data || !window.WW3ScoreEngine?.computeJ2Indicators) return;
    const isKo = state.lang === "ko";
    if (titleEl) {
      titleEl.textContent = isKo
        ? "J2 조기경보 10대 전조 체크리스트 (I&W)"
        : "J2 PRE-WAR INDICATORS & WARNINGS (I&W)";
    }
    const j2 = window.WW3ScoreEngine.computeJ2Indicators({
      signals: state.data.signals || [],
      marketTape: state.data.market_tape || [],
      seismicEvents: state.data.seismic_events || [],
      physicalSensors: state.data.physical_sensors || null,
      lastAudit: state.lastScoreAudit,
    });
    if (sumEl) {
      sumEl.textContent = isKo
        ? `경보 ${j2.triggered} · 경계 ${j2.watch} · 정상 ${j2.normal}`
        : `ALERT ${j2.triggered} · WATCH ${j2.watch} · NOMINAL ${j2.normal}`;
      sumEl.className = `j2-iw-summary-pill ${j2.triggered >= 3 ? "is-critical" : j2.triggered >= 1 ? "is-warn" : "is-ok"}`;
    }
    if (toggleBtn) {
      const collapsed = grid.classList.contains("is-hidden");
      toggleBtn.textContent = collapsed ? (isKo ? "펼치기 ▾" : "Expand ▾") : (isKo ? "접기 ▴" : "Collapse ▴");
      toggleBtn.setAttribute("aria-expanded", String(!collapsed));
    }
    const badgeMap = isKo
      ? { TRIGGERED: "경보", WATCH: "경계", NORMAL: "정상" }
      : { TRIGGERED: "ALERT", WATCH: "WATCH", NORMAL: "OK" };
    grid.innerHTML = j2.items
      .map((item) => {
        const stCls = item.status === "TRIGGERED" ? "is-triggered" : item.status === "WATCH" ? "is-watch" : "is-normal";
        return `
          <div class="j2-iw-card ${stCls}">
            <div class="j2-iw-top">
              <span class="j2-iw-code">${escapeHtml(item.code)}</span>
              <span class="j2-iw-badge ${stCls}">${escapeHtml(badgeMap[item.status] || item.status)}</span>
            </div>
            <div class="j2-iw-name">${escapeHtml(isKo ? item.title_ko : item.title_en)}</div>
            <div class="j2-iw-ev">${escapeHtml(isKo ? item.evidence_ko : item.evidence_en)}</div>
          </div>
        `;
      })
      .join("");
  }

  const _dirtyTabs = new Set(["overview", "signals", "reports", "markets", "simulator", "prep", "map"]);

  function flushTabRender(tabName) {
    if (!state.data || !_dirtyTabs.has(tabName)) return;
    _dirtyTabs.delete(tabName);
    switch (tabName) {
      case "overview":
        renderDialBenchmarks();
        renderJ2Watchlist();
        renderOverviewWarRoom();
        renderMarkers();
        renderTrendSparkline();
        renderTheatersAndChannels();
        break;
      case "signals":
        renderSignals();
        break;
      case "reports":
        renderReports();
        break;
      case "markets":
        renderWarMarketsBoard();
        break;
      case "simulator":
        renderSimulator();
        break;
      case "prep":
        renderSurvivalPrep();
        break;
      case "map":
        renderTheatersAndChannels();
        break;
      default:
        break;
    }
  }

  function renderTodayDeltaStrip() {
    const bar = el("today-delta-strip");
    if (!bar || !state.data) return;
    const isKo = state.lang === "ko";
    const overall = state.data.overall || {};
    const delta = Number(overall.delta_24h || 0);
    const deltaCls = delta > 0.05 ? "is-up" : delta < -0.05 ? "is-down" : "is-flat";
    const deltaStr = `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p`;
    const sortedTh = [...(state.data.theaters || [])].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
    const hot = sortedTh[0];
    const hotLabel = hot ? `${isKo ? hot.name_ko || hot.name : hot.name} ${Number(hot.score || 0).toFixed(1)}` : "";
    const topDriver = (overall.top_drivers || [])[0];
    const driverTitle = topDriver?.title ? String(topDriver.title) : "";

    bar.innerHTML = `
      <span class="td-kicker">${isKo ? "24H 변화 요약" : "TODAY'S DELTA"}</span>
      <span class="td-pill ${deltaCls}">${escapeHtml(deltaStr)}</span>
      ${hotLabel ? `<span class="td-sep" aria-hidden="true">·</span><span class="td-front">${isKo ? "최고 전선" : "Lead Front"}: <strong>${escapeHtml(hotLabel)}</strong></span>` : ""}
      ${driverTitle ? `<span class="td-sep" aria-hidden="true">·</span><button type="button" class="td-driver-btn" id="btn-td-jump-drivers">${escapeHtml(driverTitle)}</button>` : ""}
    `;
    bar.classList.remove("is-hidden");
    el("btn-td-jump-drivers")?.addEventListener("click", () => {
      el("top-drivers-strip")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
  }

  function renderAll() {
    renderMarketTape();
    renderTrendingTopics();
    renderTodayDeltaStrip();
    renderHero();
    renderCivilianClarityBrief();
    renderWatchlistCheckinSection();
    renderReadinessQuickCheck();
    renderReturnToTodayBanner();
    ["overview", "signals", "reports", "markets", "simulator", "prep", "map"].forEach((t) => _dirtyTabs.add(t));
    flushTabRender(state.activeTab || "overview");
    renderCommHud();
    window.dispatchEvent(new CustomEvent("ww3:statechange"));
  }

  const tabScrollPos = new Map();

  function switchTab(tabName, updateUrl = true) {
    const scrollToFronts = tabName === "theaters";
    const normalized = scrollToFronts ? "map" : tabName;
    const allowed = new Set(["overview", "map", "markets", "arsenal", "prep", "warroom", "signals", "reports", "simulator"]);
    if (normalized === "reports" && !state.reportsLiveLoaded && !state.reportsLiveAttempted) {
      fetchLiveReports(false);
    }
    const resolved = allowed.has(normalized) ? normalized : "overview";
    const prevTab = state.activeTab;
    const tabChanged = resolved !== prevTab;
    if (tabChanged && prevTab) {
      tabScrollPos.set(prevTab, window.scrollY || 0);
    }
    if (updateUrl && tabChanged) {
      playTacSound("click");
    }
    state.activeTab = resolved;
    document.body.dataset.route = resolved;
    const tabsNav = document.querySelector(".tabs");
    const secondaryTabs = new Set(["markets", "arsenal", "simulator", "warroom"]);
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === resolved || (btn.dataset.intelHub === "1" && (resolved === "signals" || resolved === "reports"));
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      if (active && !btn.classList.contains("is-menu-item") && window.innerWidth <= 960 && tabsNav) {
        const navRect = tabsNav.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        if (btnRect.left < navRect.left + 2 || btnRect.right > navRect.right - 2) {
          btn.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
        }
      }
    });
    const moreMenu = el("tabs-more-menu");
    const moreTrigger = el("tabs-more-trigger");
    if (moreTrigger) moreTrigger.classList.toggle("is-active", secondaryTabs.has(resolved));
    if (moreMenu && moreMenu.open) moreMenu.open = false;
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.id !== `tab-${resolved}`);
    });
    const wantTrending = resolved === "overview" || resolved === "warroom";
    const hasTopics = Boolean(state.data?.trending_topics?.length);
    const showTrending = wantTrending && hasTopics;
    const subBar = el("subpage-status-bar");
    if (subBar) {
      subBar.classList.toggle("is-hidden", wantTrending);
    }
    const trendingBar = el("trending-topics-bar");
    if (trendingBar) {
      trendingBar.classList.toggle("is-hidden", !showTrending);
    }
    flushTabRender(resolved);
    if (resolved === "map") WW3Loader.ensureMapModule().catch(() => {});
    else if (resolved === "arsenal") WW3Loader.ensureArsenalModule().then(() => window.WW3Arsenal?.mount?.()).catch(() => {});
    else if (resolved === "prep") WW3Loader.ensureSheltersModule().catch(() => {});
    else if (resolved === "simulator") WW3Loader.ensureWargameModule().catch(() => {});
    else if (resolved === "warroom") {
      WW3Loader.ensureCommunityModule().catch(() => {});
      fetchLiveReports(false);
      renderCommHud();
    }
    if (updateUrl) {
      syncUrlState(tabChanged);
      if (scrollToFronts) {
        const frontsEl = el("fronts-telemetry-section");
        if (frontsEl) {
          frontsEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (!tabChanged) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        const headerEl = document.querySelector(".header");
        const stickyAnchorY = headerEl ? Math.max(0, headerEl.offsetTop + headerEl.offsetHeight) : 0;
        if ((window.scrollY || 0) > stickyAnchorY) {
          window.scrollTo(0, stickyAnchorY);
        }
      }
    }
    syncRouteSeoMeta(resolved);
    window.dispatchEvent(new CustomEvent("ww3:tabchange", { detail: { tab: resolved } }));
  }

  function syncRouteSeoMeta(tab) {
    const isKo = state.lang === "ko";
    const metaMap = {
      overview: {
        path: "/",
        titleKo: "WHERE IS WW3? — 글로벌 지정학 직시 & 민간 복합재난 대비 OS",
        titleEn: "WHERE IS WW3? — Global Geopolitical & All-Hazards Readiness OS",
        descKo: "공포 대신 차분한 대비. 실시간 글로벌 긴장 상태, 역사적 선례, 0원 기본 대비 체크리스트와 72시간~60일 가족 생존 설계를 제공합니다.",
        descEn: "Calm, data-driven global geopolitical awareness and civilian all-hazards readiness OS. Live tension signals, historical parallels, zero-cost checklists, and 72h–60d household planning.",
      },
      map: {
        path: "/map",
        titleKo: "글로벌 전선 지도 · 무기 사거리 레이더 | WHERE IS WW3?",
        titleEn: "Global Theater Map & Missile Range Radar | WHERE IS WW3?",
        descKo: "전 세계 5대 분쟁 전선, 해협 봉쇄, 실시간 군용기·해군·지진 센서 및 미사일 사거리 링을 지도에서 추적합니다.",
        descEn: "Interactive global conflict map with live ADS-B, naval, seismic sensors, chokepoints, and missile range rings.",
      },
      markets: {
        path: "/markets",
        titleKo: "전쟁 리스크 시장 · 방산주 · 원자재 도시에 | WHERE IS WW3?",
        titleEn: "War-Risk Markets, Defense Stocks & Commodities | WHERE IS WW3?",
        descKo: "국제유가, 금, 천연가스, 글로벌 방산주·반도체 핵심 종목의 지정학 민감도와 실시간 시세를 분석합니다.",
        descEn: "Real-time war-risk market telemetry covering oil, gold, defense primes, semiconductors, and geopolitical impact dossiers.",
      },
      arsenal: {
        path: "/arsenal",
        titleKo: "무기 체계 · 현대전 인텔 도감 (77종) | WHERE IS WW3?",
        titleEn: "Weapons Arsenal & Modern Warfare Intelligence (77 Systems) | WHERE IS WW3?",
        descKo: "글로벌 77종 핵심 미사일·드론·방공체계 제원, 창 vs 방패 요격 비용비, 5대 현대전 교리와 실전 전장 인텔을 제공합니다.",
        descEn: "77 global weapon systems, offense-vs-defense cost asymmetry, 5 modern warfare domains, and live battlefield intelligence.",
      },
      prep: {
        path: "/prep",
        titleKo: "민간 복합재난 대비 · 72h~60d 가족 계산기 & 대피소 | WHERE IS WW3?",
        titleEn: "All-Hazards Readiness, 72h–60d Family Planner & Shelters | WHERE IS WW3?",
        descKo: "비용 0원 기본 대비 체크리스트, 4대 재난(정전·공급망·자연재난·충돌) 가이드, 72시간~60일 가족 계산기와 100% 로컬 오프라인 비상 카드를 제공합니다.",
        descEn: "Zero-cost baseline checklists, All-Hazards readiness guides (FEMA/MSB/BBK aligned), 72h–60d household calculator, local-only offline emergency cards, and global shelter finder.",
      },
      warroom: {
        path: "/warroom",
        titleKo: "워룸 라운지 · 대비 공유 & 지정학 검증 | WHERE IS WW3?",
        titleEn: "War Room Lounge — Readiness Sharing & OSINT Verification | WHERE IS WW3?",
        descKo: "과장과 공포 없이 글로벌 정세를 교차 검증하고, 각자의 현실적인 대비 세팅과 현장 소식을 차분히 나누는 라운지입니다.",
        descEn: "Grounded global lounge to cross-check geopolitical signals and share practical household readiness setups without panic.",
      },
      signals: {
        path: "/signals",
        titleKo: "실시간 OSINT 속보 · 전장 시그널 피드 | WHERE IS WW3?",
        titleEn: "Live OSINT Wire & Escalation Signals | WHERE IS WW3?",
        descKo: "글로벌 국방·안보·외교 속보와 이상 징후 시그널을 실시간으로 교차 검증합니다.",
        descEn: "Live corroborated OSINT headlines, defense wire alerts, and escalation signal feed.",
      },
      reports: {
        path: "/reports",
        titleKo: "싱크탱크 분석 리포트 (CSIS·ISW·RAND·IISS) | WHERE IS WW3?",
        titleEn: "Think-Tank Intelligence Reports (CSIS, ISW, RAND, IISS) | WHERE IS WW3?",
        descKo: "주요 국제 안보 싱크탱크의 최신 지정학·군사 분석 리포트를 한눈에 확인합니다.",
        descEn: "Curated geopolitical and defense analysis reports from leading international think tanks.",
      },
      simulator: {
        path: "/simulator",
        titleKo: "What-If 확전 워게임 시뮬레이터 | WHERE IS WW3?",
        titleEn: "What-If Escalation Lab & Strategic Wargame | WHERE IS WW3?",
        descKo: "호르무즈 봉쇄·대만 해협·나토 충돌 등 4대 분쟁 시나리오의 확전 경로와 시장 충격을 시뮬레이션합니다.",
        descEn: "Interactive branching wargame and What-If shock calculator modeling global conflict escalation.",
      },
    };
    const m = metaMap[tab] || metaMap.overview;
    const titleText = isKo ? m.titleKo : m.titleEn;
    const descText = isKo ? m.descKo : m.descEn;
    if (tab !== "overview") {
      document.title = titleText;
    }
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", descText);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute("content", titleText);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute("content", descText);
    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute("content", titleText);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute("content", descText);
    const ogImgEl = document.querySelector('meta[property="og:image"]');
    if (ogImgEl) {
      const origin = window.location?.origin?.startsWith("http") ? window.location.origin : "https://where-is-ww3.vercel.app";
      ogImgEl.setAttribute("content", tab === "prep" ? `${origin}/api/og?mode=readiness` : `${origin}/api/og`);
    }
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl && window.location?.origin?.startsWith("http")) {
      canonEl.setAttribute("href", `${window.location.origin}${m.path}`);
    }
  }

  function resetSimulation() {
    state.selectedScenarios.clear();
    state.customScenarios.forEach((c) => {
      c.selected = false;
    });
    renderAll();
    syncUrlState();
  }

  function restoreUrlState() {
    const params = new URLSearchParams(window.location.search);
    const rawScenarios = params.get("s");
    if (rawScenarios && state.data) {
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) =>sc.id));
      for (const id of rawScenarios.split(",").map((x) =>x.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
    }
    const rawCustom = params.get("c");
    if (rawCustom) {
      const parsed = [];
      for (const chunk of rawCustom.split(";").slice(0, 5)) {
        const parts = chunk.split("|");
        if (parts.length >= 3) {
          const id = parts[0].trim() || `custom-${parsed.length + 1}`;
          const title = parts[1].trim().slice(0, 60);
          const delta = clamp(Number.parseFloat(parts[2]), -25, 25);
          const selected = parts[3] !== "0";
          const superpower = parts[4] === "1";
          const impactType = ["energy", "finance", "global", "deesc"].includes(parts[5]) ? parts[5] : (delta < 0 ? "deesc" : "global");
          if (title && !Number.isNaN(delta)) parsed.push({ id, title, delta, selected, superpower, impactType });
        }
      }
      state.customScenarios = parsed;
    }
    const requestedTab = resolveTabFromLocation();
    const qTh = params.get("th");
    const qOrg = params.get("org");
    const qSearch = params.get("q");
    if (requestedTab === "signals") {
      if (qTh) state.theaterFilter = qTh;
      if (qSearch) {
        state.searchQuery = qSearch.slice(0, 60);
        const sigInput = el("signal-search");
        if (sigInput) sigInput.value = state.searchQuery;
      }
    } else if (requestedTab === "reports") {
      if (qTh) state.reportsFilterTheater = qTh;
      if (qOrg) state.reportsFilterOrg = qOrg;
      if (qSearch) {
        state.reportsSearch = qSearch.slice(0, 60);
        const repInput = el("reports-search");
        if (repInput) repInput.value = state.reportsSearch;
      }
    }
    document.body.dataset.route = requestedTab;
    switchTab(requestedTab, false);
  }

  function bindEvents() {
    const backToTopBtn = el("btn-back-to-top");
    if (backToTopBtn) {
      let scrollTicking = false;
      window.addEventListener(
        "scroll",
        () => {
          if (scrollTicking) return;
          scrollTicking = true;
          requestAnimationFrame(() => {
            backToTopBtn.classList.toggle("is-hidden", window.scrollY <= 560);
            scrollTicking = false;
          });
        },
        { passive: true }
      );
      backToTopBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    window.addEventListener("popstate", () => {
      switchTab(resolveTabFromLocation(), false);
    });
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.addEventListener("click", () =>applyTheme(btn.dataset.themeVal));
    });
    el("btn-theme-quick")?.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      applyTheme(cur === "light" ? "dark" : "light");
    });
    el("zulu-clock")?.addEventListener("click", () => {
      clockMode = clockMode === "zulu" ? "local" : "zulu";
      try { localStorage.setItem("ww3_clock_mode", clockMode); } catch (_) {}
      updateZuluClock();
    });
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyLang(btn.dataset.lang);
        const langMenu = el("lang-menu");
        if (langMenu) langMenu.open = false;
      });
    });
    el("btn-crisis-mode")?.addEventListener("click", () => {
      openCrisisMode();
    });
    document.addEventListener("click", (e) => {
      const lm = el("lang-menu");
      if (lm && lm.open && !lm.contains(e.target)) lm.open = false;
      const sm = el("header-settings-menu");
      if (sm && sm.open && !sm.contains(e.target)) sm.open = false;
      const tm = el("tabs-more-menu");
      if (tm && tm.open && !tm.contains(e.target)) tm.open = false;
    });
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () =>switchTab(btn.dataset.jump));
    });

    document.querySelectorAll(".crowd-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.dataset.vote);
        state.userVote = val;
        localStorage.setItem(VOTE_KEY, String(val));
        if (state.data) renderCrowdMeter(state.data.overall.score);
        WW3Loader.ensureCommunityModule().then(() => {
          window.dispatchEvent(new CustomEvent("ww3:panicvote", { detail: { vote: val } }));
        }).catch(() => {});
      });
    });

    el("btn-reset-sim")?.addEventListener("click", resetSimulation);
    el("btn-hero-reset")?.addEventListener("click", resetSimulation);
    el("btn-main-sim-reset")?.addEventListener("click", resetSimulation);
    el("subbar-reset-sim")?.addEventListener("click", resetSimulation);

    el("btn-share-x")?.addEventListener("click", openShareOnX);
    el("btn-sim-share-x")?.addEventListener("click", openShareOnX);
    el("btn-hero-share-x")?.addEventListener("click", openShareOnX);

    el("btn-copy-sim-link")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-copy-sim-link"), buildShareUrl(true))
    );
    el("btn-hero-copy-link")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-hero-copy-link"), buildShareUrl(true))
    );
    el("btn-hero-copy")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-hero-copy"), buildShareUrl(false))
    );
    el("btn-copy-sim-text")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-copy-sim-text"), buildShareSummaryText())
    );
    el("btn-download-sim-img")?.addEventListener("click", downloadShareCardPng);
    el("btn-hero-png")?.addEventListener("click", downloadShareCardPng);

    el("channel-filters").querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("channel-filters").querySelectorAll(".filter-btn").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.channelFilter = btn.dataset.ch || "ALL";
        if (state.channelFilter === "CH-02") state.signalHideMarkets = false;
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("theater-filters").querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("theater-filters").querySelectorAll(".filter-btn").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.theaterFilter = btn.dataset.th || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-sort-btns")?.querySelectorAll("[data-sig-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalSort = btn.dataset.sigSort || "latest";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-platform-filters")?.querySelectorAll("[data-sig-pf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalPlatformFilter = btn.dataset.sigPf || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-verify-filters")?.querySelectorAll("[data-sig-vf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.signalVerifyFilter = btn.dataset.sigVf || "ALL";
        state.signalVisibleLimit = 25;
        renderSignals();
      });
    });

    el("signal-hide-markets")?.addEventListener("change", (e) => {
      state.signalHideMarkets = Boolean(e.target.checked);
      if (state.signalHideMarkets && state.channelFilter === "CH-02") {
        state.channelFilter = "ALL";
        el("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
      }
      state.signalVisibleLimit = 25;
      renderSignals();
    });

    el("btn-signals-reset")?.addEventListener("click", () => {
      state.channelFilter = "ALL";
      state.theaterFilter = "ALL";
      state.signalVerifyFilter = "ALL";
      state.searchQuery = "";
      state.activeTopic = null;
      state.signalVisibleLimit = 25;
      if (el("signal-search")) el("signal-search").value = "";
      el("channel-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.ch === "ALL"));
      el("theater-filters")?.querySelectorAll(".filter-btn").forEach((b) =>b.classList.toggle("is-active", b.dataset.th === "ALL"));
      renderTrendingTopics();
      renderSignals();
    });

    el("btn-signals-load-more")?.addEventListener("click", () => {
      state.signalVisibleLimit += 25;
      renderSignals();
    });

    let searchDebounceTimer = null;
    el("signal-search").addEventListener("input", (e) => {
      const val = e.target.value || "";
      window.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = window.setTimeout(() => {
        state.searchQuery = val;
        state.signalVisibleLimit = 25;
        if (state.activeTopic) {
          state.activeTopic = null;
          renderTrendingTopics();
        }
        renderSignals();
      }, 180);
    });

    el("btn-topic-clear")?.addEventListener("click", () => {
      state.activeTopic = null;
      state.searchQuery = "";
      if (el("signal-search")) el("signal-search").value = "";
      renderTrendingTopics();
      renderSignals();
    });

    el("btn-topic-map")?.addEventListener("click", () => {
      const zoneId = state.activeTopic ? THEATER_CODE_TO_ZONE[state.activeTopic.theater] || "global" : "global";
      WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusZone?.(zoneId)).catch(() => {});
    });

    el("btn-overview-open-shelter")?.addEventListener("click", () => {
      switchTab("prep", true);
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("shelter")).catch(() => {});
    });

    el("btn-topic-prep")?.addEventListener("click", () => {
      const alerts = detectActiveThreatAlerts(state.data, state.supplies);
      state.prepFilterStage = alerts.length >0 ? "threat" : "active";
      renderSurvivalPrep();
      switchTab("prep");
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("kit")).catch(() => {});
    });

    el("btn-overview-threat-prep")?.addEventListener("click", () => {
      state.prepFilterStage = "threat";
      renderSurvivalPrep();
      switchTab("prep");
      WW3Loader.ensureSheltersModule().then(() => window.setPrepSubtab?.("kit")).catch(() => {});
    });

    el("btn-alert-toggle")?.addEventListener("click", toggleBreakingAlerts);
    el("btn-sfx-toggle")?.addEventListener("click", toggleTacticalSfx);
    el("btn-toggle-j2-iw")?.addEventListener("click", () => {
      const grid = el("j2-iw-grid");
      if (!grid) return;
      grid.classList.toggle("is-hidden");
      playTacSound("click");
      renderJ2Watchlist();
    });

    el("market-cat-filters")?.querySelectorAll("[data-mkt-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("market-cat-filters").querySelectorAll("[data-mkt-cat]").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.marketCatFilter = btn.dataset.mktCat || "ALL";
        renderWarMarketsBoard();
      });
    });

    el("market-sort-btns")?.querySelectorAll("[data-mkt-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("market-sort-btns").querySelectorAll("[data-mkt-sort]").forEach((b) =>b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.marketSort = btn.dataset.mktSort || "shock";
        renderWarMarketsBoard();
      });
    });

    el("market-view-btns")?.querySelectorAll("[data-mkt-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mktView === "table" ? "table" : "cards";
        state.marketViewMode = mode;
        localStorage.setItem("ww3-mkt-view", mode);
        renderWarMarketsBoard();
      });
    });

    el("war-markets-grid")?.addEventListener("click", (e) => {
      const card = e.target.closest("[data-card-sym]");
      if (card?.dataset.cardSym) {
        const sym = card.dataset.cardSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });
    el("war-markets-grid")?.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest("[data-card-sym]");
      if (card?.dataset.cardSym) {
        e.preventDefault();
        const sym = card.dataset.cardSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });
    el("market-tape")?.addEventListener("click", (e) => {
      const item = e.target.closest("[data-ticker-sym]");
      if (item?.dataset.tickerSym) {
        const sym = item.dataset.tickerSym;
        WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {});
      }
    });

    el("btn-auth-open")?.addEventListener("click", () => {
      if (window.WW3Auth) return;
      WW3Loader.ensureCommunityModule().then(() => window.WW3Auth?.openAuthModal?.()).catch(() => {});
    });
    el("btn-open-feedback")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      WW3Loader.ensureCommunityModule().then(() => window.WW3Community?.openFeedbackModal?.()).catch(() => {});
    });
    el("btn-hero-discuss")?.addEventListener("click", () => {
      if (window.WW3Community) return;
      WW3Loader.ensureCommunityModule().then(() =>
        window.WW3Community?.openQuickDiscuss?.({ attachSim: true, defaultMode: "scenario" })
      ).catch(() => {});
    });

    el("custom-scenario-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = el("custom-scenario-title");
      const deltaInput = el("custom-scenario-delta");
      const impactInput = el("custom-scenario-impact");
      const spInput = el("custom-scenario-superpower");
      const title = titleInput.value.trim().slice(0, 60);
      const delta = clamp(Number.parseFloat(deltaInput.value), -25, 25);
      if (!title || Number.isNaN(delta)) return;
      if (state.customScenarios.length >= 5) state.customScenarios.shift();
      const impactType = impactInput?.value || (delta < 0 ? "deesc" : "global");
      const superpower = Boolean(spInput?.checked);
      state.customScenarios.push({
        id: `c${Date.now().toString(36)}`,
        title,
        delta: Math.round(delta * 10) / 10,
        selected: true,
        superpower,
        impactType,
      });
      titleInput.value = "";
      if (spInput) spInput.checked = false;
      renderAll();
      syncUrlState();
    });

    const dialog = el("methodology-dialog");
    el("btn-methodology").addEventListener("click", () =>dialog.showModal());
    el("btn-manifesto")?.addEventListener("click", () => openManifestoModal());
    el("btn-open-rubric-method")?.addEventListener("click", () =>dialog.showModal());
    el("btn-toggle-pillars")?.addEventListener("click", () => {
      state.pillarDetailsExpanded = !state.pillarDetailsExpanded;
      renderPillarBreakdown();
    });
    el("btn-toggle-prob-term")?.addEventListener("click", () => {
      state.probTermExpanded = !state.probTermExpanded;
      renderHero();
    });
    el("btn-close-modal").addEventListener("click", () =>dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });

    el("btn-refresh-now")?.addEventListener("click", () => {
      playTacSound("ping");
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true), pollLiveSensors(true)]);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - state.lastSyncAt >45000) {
        pollLiveMarketsAndData(false);
      }
    });
  }

  let tacAudioCtx = null;

  function getTacAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!tacAudioCtx) {
      tacAudioCtx = new Ctx();
    }
    if (tacAudioCtx.state === "suspended") {
      tacAudioCtx.resume().catch(() => {});
    }
    return tacAudioCtx;
  }

  function playTacSound(type = "click") {
    if (!state.sfxEnabled) return;
    try {
      const ctx = getTacAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const playTone = (freq, startOffset, duration, gainVal, wave = "sine", endFreq = null) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        if (endFreq !== null) {
          osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
        }
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(gainVal, now + startOffset + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      };

      if (type === "ping") {
        playTone(1180, 0, 0.14, 0.045, "sine", 980);
        playTone(1480, 0.12, 0.18, 0.032, "sine", 1320);
      } else if (type === "alert") {
        playTone(880, 0, 0.13, 0.055, "triangle");
        playTone(1174, 0.14, 0.19, 0.055, "triangle");
      } else if (type === "defcon") {
        playTone(540, 0, 0.12, 0.06, "sawtooth", 480);
        playTone(540, 0.16, 0.12, 0.06, "sawtooth", 480);
        playTone(720, 0.32, 0.22, 0.065, "sawtooth", 640);
      } else {
        playTone(760, 0, 0.035, 0.025, "triangle", 520);
      }
    } catch {
      // Ignore Web Audio autoplay or device restrictions
    }
  }

  function updateSfxToggleUi() {
    const btn = el("btn-sfx-toggle");
    const label = el("sfx-toggle-label");
    const iconWrap = el("sfx-toggle-icon");
    if (!btn || !label) return;
    btn.classList.toggle("is-enabled", state.sfxEnabled);
    btn.setAttribute("aria-pressed", String(state.sfxEnabled));
    if (iconWrap) {
      iconWrap.innerHTML = `<svg class="tac-ico"><use href="#${state.sfxEnabled ? "ico-volume" : "ico-mute"}"/></svg>`;
    }
    const isKo = state.lang === "ko";
    label.textContent = state.sfxEnabled
      ? isKo
        ? "전술 음향 ON"
        : "SFX ON"
      : isKo
        ? "전술 음향"
        : "SFX OFF";
  }

  function toggleTacticalSfx() {
    state.sfxEnabled = !state.sfxEnabled;
    localStorage.setItem(SFX_KEY, state.sfxEnabled ? "1" : "0");
    updateSfxToggleUi();
    if (state.sfxEnabled) {
      playTacSound("ping");
    }
  }

  function updateAlertToggleUi() {
    const btn = el("btn-alert-toggle");
    const label = el("alert-toggle-label");
    if (!btn || !label) return;
    btn.classList.toggle("is-enabled", state.alertsEnabled);
    btn.setAttribute("aria-pressed", String(state.alertsEnabled));
    const isKo = state.lang === "ko";
    label.textContent = state.alertsEnabled
      ? isKo
        ? "속보 알림 ON"
        : "ALERTS ON"
      : isKo
        ? "속보 알림"
        : "ALERTS OFF";
  }

  function fireBreakingAlert({
    id = "",
    title = "",
    body = "",
    ctaLabel = "",
    targetTab = "prep",
    autoDismissMs = 8500,
    force = false,
  } = {}) {
    if (!force && !state.alertsEnabled) return;
    if (!force && id && state.notifiedAlertKeys.has(id)) return;
    if (id) state.notifiedAlertKeys.add(id);
    if (!String(id).startsWith("toggle-off-")) {
      playTacSound("alert");
    }

    const stack = el("flash-toast-stack");
    if (stack) {
      while (stack.children.length >= 3) {
        stack.firstElementChild?.remove();
      }
      const toast = document.createElement("div");
      toast.className = "flash-alert-toast";
      const safeTitle = escapeHtml(title || "WHERE IS WW3?");
      const safeBody = escapeHtml(body || "");
      const hasCta = Boolean(ctaLabel);
      toast.innerHTML = `
        <div class="toast-head">
          <strong class="toast-title">${safeTitle}</strong>
          <button type="button" class="toast-close" aria-label="Close alert">×</button>
        </div>
        ${safeBody ? `<p class="toast-body">${safeBody}</p>` : ""}
        ${
          hasCta
            ? `<div class="toast-actions"><button type="button" class="btn-chip is-accent toast-cta">${escapeHtml(ctaLabel)}</button></div>`
            : ""
        }
      `;
      toast.querySelector(".toast-close")?.addEventListener("click", () =>toast.remove());
      toast.querySelector(".toast-cta")?.addEventListener("click", () => {
        if (targetTab === "prep") {
          const alerts = detectActiveThreatAlerts(state.data, state.supplies);
          if (alerts.length >0) state.prepFilterStage = "threat";
          renderSurvivalPrep();
        }
        switchTab(targetTab);
        toast.remove();
      });
      stack.appendChild(toast);
      if (autoDismissMs >0) {
        window.setTimeout(() => {
          toast.remove();
        }, autoDismissMs);
      }
    }

    if (state.alertsEnabled && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body, tag: id || "ww3-live-alert" });
      } catch {
        // Ignore browser Notification runtime restrictions
      }
    }
  }

  function toggleBreakingAlerts() {
    state.alertsEnabled = !state.alertsEnabled;
    localStorage.setItem(ALERT_KEY, state.alertsEnabled ? "1" : "0");
    updateAlertToggleUi();
    const isKo = state.lang === "ko";

    if (state.alertsEnabled) {
      if ("Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().catch(() => "denied");
      }
      const activeAlerts = detectActiveThreatAlerts(state.data, state.supplies);
      const countMsg =
        activeAlerts.length >0
          ? isKo
            ? `현재 실시간 위협 ${activeAlerts.length}건 감지 중 · 신규 HIGH 속보 및 DEFCON 단계 상승 시 즉시 알림이 표시됩니다.`
            : `${activeAlerts.length} active threat(s) detected · Instant alerts armed for new HIGH dispatches & DEFCON shifts.`
          : isKo
            ? "신규 HIGH 속보 및 위기 단계 상승 시 즉시 브라우저·화면 알림으로 알려드립니다."
            : "Instant alerts armed for new HIGH dispatches & DEFCON stage shifts.";
      fireBreakingAlert({
        id: `toggle-on-${Date.now()}`,
        title: isKo ? "실시간 위기·속보 알림 활성화" : "Live Breaking Alerts Enabled",
        body: countMsg,
        ctaLabel:
          activeAlerts.length >0
            ? isKo
              ? "위협 맞춤 대비 보기"
              : "Open Targeted Prep"
            : "",
        targetTab: "prep",
        autoDismissMs: 7000,
        force: true,
      });
    } else {
      fireBreakingAlert({
        id: `toggle-off-${Date.now()}`,
        title: isKo ? "실시간 속보 알림 해제" : "Live Breaking Alerts Paused",
        body: isKo ? "다시 켜려면 상단 [속보 알림] 버튼을 클릭하세요." : "Click ALERTS in the header anytime to re-enable.",
        ctaLabel: "",
        autoDismissMs: 3500,
        force: true,
      });
    }
  }

  function updateDocumentTitle(activeScore, hasSim) {
    if (!Number.isFinite(activeScore)) return;
    if (hasSim) {
      document.title = `[SIM ${activeScore.toFixed(1)}/100] WHERE IS WW3?`;
      return;
    }
    const d24 = Number(state.data?.overall?.delta_24h || 0);
    const arrow = d24 >0.05 ? "▲" : d24 < -0.05 ? "▼" : "•";
    document.title = `[IDX ${activeScore.toFixed(1)}/100 ${arrow}] WHERE IS WW3? — Global Readiness OS`;
  }

  function updateLiveStatusUi() {
    const dot = el("live-stream-dot");
    const txt = el("live-stream-text");
    const pill = el("live-stream-pill");
    if (!dot || !txt) return;
    const isKo = state.lang === "ko";
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      dot.classList.remove("is-ws");
      dot.classList.add("is-poll");
      if (pill) pill.classList.add("is-offline");
      txt.textContent = isKo ? "오프라인 · 대비 모드" : "OFFLINE · READY";
      return;
    }
    if (pill) pill.classList.remove("is-offline");
    const isLiveStream = state.wsConnected || state.sseConnected;
    dot.classList.toggle("is-ws", isLiveStream);
    dot.classList.toggle("is-poll", !isLiveStream);

    const secAgo = state.lastSyncAt ? Math.max(0, Math.floor((Date.now() - state.lastSyncAt) / 1000)) : 0;
    if (state.sseConnected && state.wsConnected) {
      txt.textContent = isKo ? `SSE+WS 24/7 · ${secAgo}초 전` : `SSE+WS 24/7 · ${secAgo}s ago`;
    } else if (state.sseConnected) {
      txt.textContent = isKo ? `SSE 푸시 · ${secAgo}초 전` : `SSE PUSH · ${secAgo}s ago`;
    } else if (state.wsConnected) {
      txt.textContent = isKo ? `24/7 실시간 · ${secAgo}초 전` : `LIVE 24/7 · ${secAgo}s ago`;
    } else {
      txt.textContent = isKo ? `실시간 동기화 · ${secAgo}초 전` : `LIVE SYNC · ${secAgo}s ago`;
    }
  }

  function triggerSymbolFlash(symbol, dir) {
    if (!dir) return;
    state.flashSymbols.set(symbol, dir);
    window.setTimeout(() => {
      if (state.flashSymbols.get(symbol) === dir) {
        state.flashSymbols.delete(symbol);
      }
      document.querySelectorAll(`[data-ticker-sym="${symbol}"], [data-card-sym="${symbol}"]`).forEach((node) => {
        node.classList.remove("tick-flash-up", "tick-flash-down");
      });
    }, 950);
  }

  function patchSingleQuoteInDom(q, dir) {
    const sign = q.pct_change >= 0 ? "+" : "";
    const isUp = q.pct_change >= 0;
    const priceStr = formatMarketPrice(q);
    const pctText = `${sign}${Number(q.pct_change).toFixed(2)}%`;

    document.querySelectorAll(`[data-ticker-sym="${q.symbol}"]`).forEach((node) => {
      const strongEl = node.querySelector("strong");
      const pctEl = node.querySelector(".ticker-pct");
      if (strongEl) strongEl.textContent = priceStr;
      if (pctEl) {
        pctEl.textContent = pctText;
        pctEl.className = `ticker-pct ${isUp ? "ticker-up" : "ticker-down"}`;
      }
      if (dir) {
        node.classList.remove("tick-flash-up", "tick-flash-down");
        void node.offsetWidth;
        node.classList.add(dir === "up" ? "tick-flash-up" : "tick-flash-down");
      }
    });

    document.querySelectorAll(`[data-card-sym="${q.symbol}"]`).forEach((card) => {
      const priceEl = card.querySelector(".market-card-price");
      const badgeEl = card.querySelector(".delta-badge");
      if (priceEl) priceEl.textContent = priceStr;
      if (badgeEl) {
        badgeEl.textContent = pctText;
        badgeEl.className = `delta-badge ${isUp ? "is-up" : "is-down"}`;
      }
      const sparkWrap = card.querySelector(".market-spark-wrap");
      if (sparkWrap && Array.isArray(q.sparkline) && q.sparkline.length >= 2) {
        sparkWrap.innerHTML = `<span class="mono-tag">14D</span>${buildMiniSparklineSvg(q.sparkline, isUp ? "var(--accent)" : "var(--green)", 88, 24)}`;
      }
      if (dir) {
        card.classList.remove("tick-flash-up", "tick-flash-down");
        void card.offsetWidth;
        card.classList.add(dir === "up" ? "tick-flash-up" : "tick-flash-down");
      }
    });

    if (q.symbol === "BZ=F" || q.symbol === "GC=F" || q.symbol === "PAXG-USD") {
      const tape = state.data?.market_tape || [];
      const brent = tape.find((x) =>x.symbol === "BZ=F");
      const gold = tape.find((x) =>x.symbol === "GC=F") || tape.find((x) =>x.symbol === "PAXG-USD");
      if (brent && gold && el("pulse-market-val") && el("pulse-market-sub")) {
        const isKo = state.lang === "ko";
        el("pulse-market-val").textContent = isKo
          ? `유가 $${brent.price.toFixed(1)} · 금 $${Math.round(gold.price)}`
          : `Oil $${brent.price.toFixed(1)} · Gold $${Math.round(gold.price)}`;
        el("pulse-market-sub").textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
      }
    }
  }

  const ALWAYS_24X7_SYMBOLS = new Set(["BTC-USD", "PAXG-USD"]);

  function isWeekendMarketClosed(dateObj = new Date()) {
    const utcDay = dateObj.getUTCDay();
    const utcHour = dateObj.getUTCHours();
    return utcDay === 6 || (utcDay === 5 && utcHour >= 22) || (utcDay === 0 && utcHour < 22);
  }

  function applyLiveQuotesPayload(liveQuotes, liveMarketRaw) {
    if (!state.data || !Array.isArray(liveQuotes) || !liveQuotes.length) return;
    const prevBySym = new Map((state.data.market_tape || []).map((q) => [q.symbol, q]));
    const weekendClosed = isWeekendMarketClosed();
    const isSeeded = Boolean(state.initialMarketsSeeded);
    let non247Changed = false;

    let anyMoved = false;

    const mergedQuotes = liveQuotes.map((q) => {
      const prev = prevBySym.get(q.symbol);
      const is247 = ALWAYS_24X7_SYMBOLS.has(q.symbol);
      // 1) When 24/7 Binance WS is live, never overwrite BTC/PAXG with stale Yahoo poll quotes
      if (is247 && state.wsConnected && prev && Number.isFinite(prev.price)) {
        return { ...q, price: prev.price, pct_change: prev.pct_change, sparkline: prev.sparkline };
      }
      // 2) On weekend market close (after initial close snapshot is seeded), freeze non-24/7 quotes
      if (weekendClosed && isSeeded && !is247 && prev && Number.isFinite(prev.price)) {
        return prev;
      }
      const moved = prev && Number.isFinite(prev.price) && Math.abs(Number(q.price) - Number(prev.price)) >1e-6;
      if (moved) {
        anyMoved = true;
        if (!is247) non247Changed = true;
        if (isSeeded && (is247 || !weekendClosed)) {
          triggerSymbolFlash(q.symbol, q.price >prev.price ? "up" : "down");
        }
      }
      return q;
    });

    state.data.market_tape = mergedQuotes;
    if (isSeeded && !anyMoved) {
      return;
    }

    const prevScore = Number(state.data.overall?.score || 0);
    const prevStage = getStageForScore(prevScore);

    recalculateLiveScore("markets");
    const nextScore = Number(state.data.overall?.score || prevScore);
    const scoreChanged = Math.abs(nextScore - prevScore) >= 0.05;

    renderMarketTape();
    if (!isSeeded || scoreChanged || state.activeTab === "overview") {
      renderHero();
    }
    ["overview", "markets", "prep", "map"].forEach((t) => _dirtyTabs.add(t));
    if (state.activeTab === "markets") {
      if (!weekendClosed || !isSeeded || non247Changed) {
        renderWarMarketsBoard();
      } else {
        for (const q of mergedQuotes) {
          if (ALWAYS_24X7_SYMBOLS.has(q.symbol)) {
            patchSingleQuoteInDom(q, state.flashSymbols.get(q.symbol) || null);
          }
        }
      }
      _dirtyTabs.delete("markets");
    } else if (state.activeTab === "overview") {
      renderMarkers();
      renderTheatersAndChannels();
      _dirtyTabs.delete("overview");
    } else if (state.activeTab === "prep" || state.activeTab === "map") {
      flushTabRender(state.activeTab);
    }
    window.dispatchEvent(new CustomEvent("ww3:tick", { detail: { quotes: mergedQuotes } }));

    const nextStage = getStageForScore(nextScore);
    if (state.initialMarketsSeeded && state.alertsEnabled) {
      const isKo = state.lang === "ko";
      if (nextStage >prevStage) {
        fireBreakingAlert({
          id: `stage-up-${nextStage}`,
          title: isKo
            ? `위기 지수 ${nextScore.toFixed(1)}% 돌파 (STAGE ${nextStage})`
            : `Outbreak Index Crossed ${nextScore.toFixed(1)}% (STAGE ${nextStage})`,
          body: isKo
            ? "생존 프로토콜 단계가 격상되었습니다. 맞춤 생존 물품과 대피 지침을 확인하세요."
            : "Civilian survival readiness stage elevated. Check newly unlocked priority supplies.",
          ctaLabel: isKo ? "생존 키트 확인" : "Check Survival Kit",
          targetTab: "prep",
        });
      } else if (state.sessionBaselineScore !== null && nextScore - state.sessionBaselineScore >= 1.5) {
        fireBreakingAlert({
          id: `surge-${Math.round(nextScore * 2)}`,
          title: isKo
            ? `실시간 지수 급등 (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`
            : `Live Index Surge (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`,
          body: isKo
            ? `현재 개전 지수 ${nextScore.toFixed(1)}% 도달. 주요 시장 및 첩보 변동 원인을 확인하세요.`
            : `Outbreak Index reached ${nextScore.toFixed(1)}%. Inspect Top Drivers & market stress.`,
          ctaLabel: isKo ? "현황 확인" : "View Status",
          targetTab: "overview",
        });
      }
    }
    state.initialMarketsSeeded = true;
  }

  function apply24x7Tick(symbol, spotPrice, openPrice24h) {
    if (!state.data?.market_tape || !Number.isFinite(spotPrice) || spotPrice <= 0) return;
    const item = state.data.market_tape.find((q) =>q.symbol === symbol);
    if (!item) return;
    const oldPrice = Number(item.price || 0);
    const roundedSpot = Math.round(spotPrice * 100) / 100;
    if (roundedSpot === oldPrice) return;

    const refClose = Number(item.prev_close || openPrice24h || roundedSpot);
    item.price = roundedSpot;
    if (refClose >0) {
      item.pct_change = Math.round(((roundedSpot - refClose) / refClose) * 10000) / 100;
    }
    if (Array.isArray(item.sparkline) && item.sparkline.length >0) {
      item.sparkline[item.sparkline.length - 1] = roundedSpot;
    }
    const nowMs = Date.now();
    state.lastSyncAt = nowMs;
    const dir = roundedSpot >oldPrice ? "up" : "down";
    triggerSymbolFlash(symbol, dir);
    patchSingleQuoteInDom(item, dir);
    window.dispatchEvent(new CustomEvent("ww3:tick", { detail: { symbol, quote: item, dir } }));
    // Decouple high-frequency 24/7 crypto/gold ticks from WW3 index jitter:
    // patch the ticker immediately, but only re-evaluate the index on a 60s cooldown
    // and re-render the Hero gauge only when the composite score actually changes.
    if (nowMs - (state.lastWsRecalcAt || 0) >= 60000) {
      state.lastWsRecalcAt = nowMs;
      const prevScore = Number(state.data.overall?.score ?? 0);
      const res = recalculateLiveScore("ws");
      if (res && Math.abs(res.score - prevScore) >= 0.1) {
        renderHero();
        renderMarkers();
      }
    }
    updateLiveStatusUi();
  }

  async function pollBinanceRestFallback() {
    if (state.wsConnected || document.visibilityState === "hidden") return;
    try {
      const res = await fetch(
        "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D",
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const rows = await res.json();
      const mapSym = { BTCUSDT: "BTC-USD", PAXGUSDT: "PAXG-USD" };
      for (const row of rows || []) {
        const mapped = mapSym[row.symbol];
        if (mapped) apply24x7Tick(mapped, Number(row.lastPrice), Number(row.openPrice));
      }
    } catch {
      // Ignore transient fallback failures
    }
  }

  function startWsFallbackPolling() {
    if (state.wsFallbackTimer) window.clearInterval(state.wsFallbackTimer);
    state.wsFallbackTimer = window.setInterval(pollBinanceRestFallback, 20000);
  }

  function stopWsFallbackPolling() {
    if (state.wsFallbackTimer) {
      window.clearInterval(state.wsFallbackTimer);
      state.wsFallbackTimer = null;
    }
  }

  function connect24x7BinanceStream() {
    if (state.wsReconnectTimer) {
      window.clearTimeout(state.wsReconnectTimer);
      state.wsReconnectTimer = null;
    }
    if (typeof window.WebSocket === "undefined") {
      startWsFallbackPolling();
      return;
    }
    try {
      if (state.wsInstance && state.wsInstance.readyState <= 1) {
        state.wsInstance.close();
      }
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/paxgusdt@miniTicker");
      state.wsInstance = ws;
      ws.onopen = () => {
        state.wsConnected = true;
        stopWsFallbackPolling();
        if (!state.lastSyncAt) state.lastSyncAt = Date.now();
        updateLiveStatusUi();
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const d = msg?.data;
          if (!d?.s || !d?.c) return;
          const mapped = d.s === "BTCUSDT" ? "BTC-USD" : d.s === "PAXGUSDT" ? "PAXG-USD" : null;
          if (!mapped) return;
          state.liveTickQueue.set(mapped, { price: Number(d.c), open: Number(d.o) });
        } catch {
          // Ignore malformed WS message
        }
      };
      ws.onclose = () => {
        state.wsConnected = false;
        updateLiveStatusUi();
        startWsFallbackPolling();
        if (!state.wsReconnectTimer) {
          state.wsReconnectTimer = window.setTimeout(connect24x7BinanceStream, 12000);
        }
      };
      ws.onerror = () => {
        ws.close();
      };
    } catch {
      state.wsConnected = false;
    }
  }

  function ingestFlashSignals(incoming, { triggerAlerts = true } = {}) {
    if (!state.data || !Array.isArray(incoming) || incoming.length === 0) return 0;
    const existing = Array.isArray(state.data.signals) ? state.data.signals : [];
    const existingKeys = new Set(
      existing.map((s) =>s.id || s.url || String(s.title || "").toLowerCase().slice(0, 80))
    );
    const added = [];
    for (const raw of incoming) {
      if (!raw || !raw.title) continue;
      const key = raw.id || raw.url || String(raw.title).toLowerCase().slice(0, 80);
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);
      added.push(raw);
      if (raw.id) {
        state.seenSignalIds.add(raw.id);
        if (triggerAlerts) state.newSignalIds.add(raw.id);
      }
    }
    if (added.length === 0) return 0;
    state.data.signals = [...added, ...existing].slice(0, 120);
    state.lastSyncAt = Date.now();
    recalculateLiveScore("flash");
    renderHero();
    renderPillarBreakdown();
    renderSignals();
    updateLiveStatusUi();

    if (triggerAlerts) {
      const isKo = state.lang === "ko";
      for (const sig of added.slice(0, 2)) {
        const sev = String(sig.impact || sig.severity || "").toUpperCase();
        const vSt = String(sig.verification_status || "").toUpperCase();
        if (vSt === "UNVERIFIED_RUMOR") continue;
        if (sev === "HIGH" || sig.transport === "air_raid") {
          fireBreakingAlert({
            id: `flash-${sig.id || sig.title.slice(0, 40)}`,
            title: isKo
              ? `플래시 속보 · ${sig.source || "OSINT"}`
              : `FLASH ALERT · ${sig.source || "OSINT"}`,
            body: sig.title,
            ctaLabel: isKo ? "첩보 피드 보기" : "View Intel Feed",
            targetTab: "intel",
          });
        }
      }
    }
    return added.length;
  }

  function getWorkerBaseUrl() {
    try {
      const qs = new URLSearchParams(window.location.search);
      const qWorker = qs.get("worker");
      if (qWorker === "off") {
        localStorage.removeItem("ww3_worker_url");
      } else if (qWorker && /^https?:\/\//i.test(qWorker)) {
        const clean = qWorker.replace(/\/+$/, "");
        localStorage.setItem("ww3_worker_url", clean);
        return clean;
      }
      if (typeof window.WW3_WORKER_URL === "string" && /^https?:\/\//i.test(window.WW3_WORKER_URL)) {
        return window.WW3_WORKER_URL.replace(/\/+$/, "");
      }
      const meta = document.querySelector('meta[name="ww3-worker-url"]')?.getAttribute("content")?.trim() || "";
      if (meta && /^https?:\/\//i.test(meta)) {
        return meta.replace(/\/+$/, "");
      }
      const saved = localStorage.getItem("ww3_worker_url") || "";
      if (saved && /^https?:\/\//i.test(saved)) {
        return saved.replace(/\/+$/, "");
      }
    } catch {
      // Ignore storage/URL parsing errors
    }
    return "";
  }

  function connectFlashEventStream() {
    const workerBase = getWorkerBaseUrl();
    if ((!state.liveApiSupported && !workerBase) || typeof window.EventSource === "undefined") return;
    if (state.sseInstance) {
      try { state.sseInstance.close(); } catch { /* ignore */ }
      state.sseInstance = null;
    }
    try {
      const streamUrl = workerBase ? `${workerBase}/api/stream` : "./api/stream";
      const es = new EventSource(streamUrl);
      state.sseInstance = es;
      es.onopen = () => {
        state.sseConnected = true;
        state.sseRetryDelayMs = 5000;
        state.lastSyncAt = Date.now();
        updateLiveStatusUi();
      };
      es.addEventListener("snapshot", (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.telemetry) state.flashTelemetry = payload.telemetry;
          state.lastSyncAt = Date.now();
          if (Array.isArray(payload?.recent_flash) && payload.recent_flash.length >0) {
            ingestFlashSignals(payload.recent_flash, { triggerAlerts: false });
          } else {
            renderPillarBreakdown();
          }
          updateLiveStatusUi();
          window.dispatchEvent(new CustomEvent("ww3:telemetry"));
        } catch {
          // Ignore malformed SSE snapshot
        }
      });
      es.addEventListener("telemetry", (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload) state.flashTelemetry = payload;
          state.lastSyncAt = Date.now();
          renderPillarBreakdown();
          updateLiveStatusUi();
          window.dispatchEvent(new CustomEvent("ww3:telemetry"));
        } catch {
          // Ignore malformed SSE telemetry
        }
      });
      es.addEventListener("flash", (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload?.signal) {
            ingestFlashSignals([payload.signal], { triggerAlerts: true });
          }
        } catch {
          // Ignore malformed SSE flash
        }
      });
      es.addEventListener("heartbeat", () => {
        state.lastSyncAt = Date.now();
      });
      es.onerror = () => {
        state.sseConnected = false;
        updateLiveStatusUi();
        try { es.close(); } catch { /* ignore */ }
        if (state.sseInstance === es) state.sseInstance = null;
        const delay = Math.min(60000, state.sseRetryDelayMs || 5000);
        state.sseRetryDelayMs = Math.min(60000, delay * 2);
        window.setTimeout(connectFlashEventStream, delay);
      };
    } catch {
      state.sseConnected = false;
    }
  }

  function matchSignalPrepTarget(sig) {
    if (!sig) return null;
    const hay = `${sig.title || ""} ${sig.title_ko || ""} ${sig.summary || ""} ${sig.summary_ko || ""} ${sig.theater || ""}`.toLowerCase();
    if (/(nuclear|cbrn|chemical|radiation|fallout|uranium|icbm|nuke|핵|방사능|화생방|낙진|우라늄)/i.test(hay)) {
      return { packId: "pack_cbrn", itemId: "respirator_mask", ko: "화생방 장비", en: "CBRN Gear" };
    }
    if (/(cyber|blackout|grid|power\s?outage|telecom|cable|subsea|gps|jamming|사이버|정전|전력망|통신|해저케이블|재밍)/i.test(hay)) {
      return { packId: "pack_edc", itemId: "crank_radio", ko: "비상 통신", en: "Comms Gear" };
    }
    if (/(hormuz|blockade|shipping|tanker|oil|supply\s?chain|sanction|port|호르무즈|봉쇄|유조선|해상|공급망|물류|원유)/i.test(hay)) {
      return { packId: "pack_family", itemId: "shelf_food", ko: "비축 식량", en: "Stockpile" };
    }
    if (/(missile|airstrike|drone|strike|evac|shelter|artillery|bomb|미사일|공습|드론|포격|대피|폭격|방공호)/i.test(hay)) {
      return { packId: "pack_cbrn", itemId: "gobag_pack", ko: "대피 장비", en: "Evac Gear" };
    }
    return { packId: "pack_edc", itemId: "gobag_pack", ko: "대응 장비", en: "Gear" };
  }

  function buildSignalPrepBtnHtml(sig, isKo) {
    const t = matchSignalPrepTarget(sig);
    if (!t) return "";
    return `<button class="discuss-sig-btn is-prep-link" type="button" data-sig-prep-pack="${escapeHtml(t.packId)}" data-sig-prep-item="${escapeHtml(t.itemId)}">${isKo ? `${t.ko} →` : `${t.en} →`}</button>`;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
    } finally {
      if (timer != null) window.clearTimeout(timer);
    }
  }

  async function pollLiveMarketsAndData(force = false) {
    if (!force && document.visibilityState === "hidden") return;
    if (state.isSyncing) return;
    state.isSyncing = true;
    const refreshBtn = el("btn-refresh-now");
    refreshBtn?.classList.add("is-spinning");

    try {
      const nowMs = Date.now();
      const needFullJson = force || nowMs - state.lastFullFetchAt >= 180000;
      if (needFullJson) {
        const res = await fetchWithTimeout(DATA_URL, { cache: "no-store" }, 8000);
        if (res.ok) {
          const nextData = await res.json();
          const prevData = state.data;
          const snapshotChanged =
            !prevData ||
            nextData?.updated_at !== prevData?.updated_at ||
            (nextData?.signals?.length || 0) !== (prevData?.signals?.length || 0) ||
            Number(nextData?.overall?.score || 0) !== Number(prevData?.overall?.score || 0);
          state.lastFullFetchAt = nowMs;
          state.lastSyncAt = nowMs;
          if (snapshotChanged) {
            state.data = nextData;
            state.initialDeltaBaseScore = null;
            recalculateLiveScore("snapshot");
            renderAll();
          }
        }
      }

      const skipWeekendPoll = state.initialMarketsSeeded && isWeekendMarketClosed() && !force;
      if (state.liveApiSupported && !skipWeekendPoll) {
        const mktUrl = force ? "./api/live-markets?fresh=1" : "./api/live-markets";
        const mktRes = await fetchWithTimeout(mktUrl, { cache: "no-store" }, 8000);
        if (mktRes.status === 404) {
          state.liveApiSupported = false;
        } else if (mktRes.ok) {
          const mktJson = await mktRes.json();
          if (mktJson?.ok && Array.isArray(mktJson.quotes)) {
            state.lastSyncAt = Date.now();
            applyLiveQuotesPayload(mktJson.quotes, Number(mktJson.market_raw));
          }
        }
      }
      updateLiveStatusUi();
    } catch {
      // Preserve last good snapshot cleanly on transient network drop
    } finally {
      state.isSyncing = false;
      window.setTimeout(() =>refreshBtn?.classList.remove("is-spinning"), 400);
    }
  }

  async function pollLiveIntel(force = false) {
    if (!force && document.visibilityState === "hidden") return;
    if (!state.liveIntelApiSupported || !state.data) return;
    try {
      const intelUrl = force ? "./api/live-intel?fresh=1" : "./api/live-intel";
      const res = await fetchWithTimeout(intelUrl, { cache: "no-store" }, 8000);
      if (res.status === 404) {
        state.liveIntelApiSupported = false;
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.ok) return;

      const fresh = Array.isArray(json.fresh_signals) ? json.fresh_signals : [];
      const merged = [];
      if (fresh.length >0) {
        const prev = state.data.signals || [];
        const seenKeys = new Set(
          prev.map((s) => (s.url && s.url !== "#" ? s.url : s.title || "").toLowerCase())
        );
        const seenPrefixes = new Set(prev.map((s) =>String(s.title || "").toLowerCase().slice(0, 60)));
        for (const item of fresh) {
          const k = (item.url && item.url !== "#" ? item.url : item.title || "").toLowerCase();
          const pref = String(item.title || "").toLowerCase().slice(0, 60);
          if (!seenKeys.has(k) && !seenPrefixes.has(pref)) {
            if (!state.seenSignalIds.has(item.id)) {
              state.newSignalIds.add(item.id);
              state.seenSignalIds.add(item.id);
            }
            seenKeys.add(k);
            seenPrefixes.add(pref);
            merged.push(item);
          }
        }
        state.data.signals = [...merged, ...prev].slice(0, 80);
      }
      let intelChanged = merged.length >0;
      if (Array.isArray(json.trending_topics) && json.trending_topics.length >0) {
        const prevSig = JSON.stringify((state.data.trending_topics || []).map((t) => `${t.id}:${t.mentions || 0}`));
        const nextSig = JSON.stringify(json.trending_topics.map((t) => `${t.id}:${t.mentions || 0}`));
        if (prevSig !== nextSig) {
          state.data.trending_topics = json.trending_topics;
          intelChanged = true;
        }
      }
      if (Array.isArray(json.prediction_markets) && json.prediction_markets.length >0) {
        const prevSig = JSON.stringify((state.data.prediction_markets || []).map((m) => `${m.id || m.slug || m.title}:${m.yes_pct ?? m.prob ?? ""}`));
        const nextSig = JSON.stringify(json.prediction_markets.map((m) => `${m.id || m.slug || m.title}:${m.yes_pct ?? m.prob ?? ""}`));
        if (prevSig !== nextSig) {
          state.data.prediction_markets = json.prediction_markets;
          intelChanged = true;
        }
      }
      if (Array.isArray(json.seismic_events) && json.seismic_events.length >0) {
        if ((state.data.seismic_events || []).length !== json.seismic_events.length) {
          intelChanged = true;
        }
        state.data.seismic_events = json.seismic_events;
      }
      if (Array.isArray(json.live_crises) && json.live_crises.length >0) {
        const prevLive = Array.isArray(state.data.live_crises) ? state.data.live_crises : [];
        const byKey = new Map();
        for (const ev of [...prevLive, ...json.live_crises]) {
          if (!ev?.date) continue;
          const k = ev.id || `${ev.date}|${ev.theater || "GLOBAL"}`;
          byKey.set(k, ev);
        }
        const nextLive = Array.from(byKey.values()).slice(-24);
        if (nextLive.length !== prevLive.length) intelChanged = true;
        state.data.live_crises = nextLive;
      }
      if (json.embassy_status && typeof json.embassy_status === "object") {
        if (JSON.stringify(state.embassyStatus || {}) !== JSON.stringify(json.embassy_status)) {
          state.embassyStatus = json.embassy_status;
          intelChanged = true;
        }
      }
      if (json.updated_at) state.data.updated_at = json.updated_at;
      state.lastSyncAt = Date.now();
      if (state.initialIntelSeeded && !intelChanged) {
        updateLiveStatusUi();
        return;
      }
      const prevScore = Number(state.data.overall?.score || 0);
      recalculateLiveScore("intel");
      const nextScore = Number(state.data.overall?.score || prevScore);
      const scoreChanged = Math.abs(nextScore - prevScore) >= 0.05;

      ["overview", "signals", "markets", "prep", "map"].forEach((t) => _dirtyTabs.add(t));
      renderTrendingTopics();
      if (!state.initialIntelSeeded || scoreChanged || state.activeTab === "overview") {
        renderHero();
      }
      if (state.activeTab === "overview") {
        renderMarkers();
        renderTheatersAndChannels();
        renderEmbassyMonitor();
        _dirtyTabs.delete("overview");
      } else {
        flushTabRender(state.activeTab);
      }
      updateLiveStatusUi();
      if (state.initialIntelSeeded && state.alertsEnabled) {
        const topHigh = merged.find((s) =>s.impact === "HIGH");
        if (topHigh) {
          const isKo = state.lang === "ko";
          fireBreakingAlert({
            id: `sig-${topHigh.id}`,
            title: isKo ? `신규 긴급 첩보 (${topHigh.source_name || "LIVE"})` : `New HIGH Dispatch (${topHigh.source_name || "LIVE"})`,
            body: topHigh.title || "",
            ctaLabel: isKo ? "실시간 징후 보기" : "Open Intel Feed",
            targetTab: "signals",
          });
        }
      }
      state.initialIntelSeeded = true;
      window.dispatchEvent(new CustomEvent("ww3:statechange"));
    } catch {
      // Ignore transient live-intel network issues
    }
  }

  async function pollLiveSensors(force = false) {
    if (!force && document.visibilityState === "hidden") return;
    if (!state.liveIntelApiSupported || !state.data) return;
    try {
      const url = force ? "./api/live-sensors?fresh=1" : "./api/live-sensors";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.ok || !json.physical_sensors) return;
      state.data.physical_sensors = json.physical_sensors;
      recalculateLiveScore("sensors");
      renderHero();
      renderMarkers();
      renderTheatersAndChannels();
    } catch {
      // Ignore transient physical sensor network issues
    }
  }

  window.WW3_I18N = {
    getLang: () => state.lang,
    setLang: (l) => applyLang(l),
    supported: SUPPORTED_LANGS,
    registerPack: registerLocalePack,
  };

  async function init() {
    const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    const savedLang = detectInitialLang();
    const savedVote = localStorage.getItem(VOTE_KEY);
    if (savedVote) state.userVote = Number(savedVote);
    const savedMarket = localStorage.getItem(PREP_MARKET_KEY);
    if (savedMarket && PREP_MARKETS[savedMarket]) state.prepMarket = savedMarket;
    const savedHousehold = Number(localStorage.getItem(PREP_HOUSEHOLD_KEY));
    const initPl = loadPlannerState();
    if (!localStorage.getItem(PREP_PLANNER_KEY) && Number.isFinite(savedHousehold) && savedHousehold >= 1 && savedHousehold <= 8) {
      initPl.people = savedHousehold;
      savePlannerState(initPl);
    } else {
      state.prepHouseholdSize = clamp(Number(initPl.people) || 2, 1, 8);
    }
    try {
      const savedOwned = JSON.parse(localStorage.getItem(PREP_OWNED_KEY) || "[]");
      if (Array.isArray(savedOwned)) state.ownedSupplies = new Set(savedOwned);
    } catch {
      state.ownedSupplies = new Set();
    }

    state.alertsEnabled = localStorage.getItem(ALERT_KEY) === "1";
    state.sfxEnabled = localStorage.getItem(SFX_KEY) === "1";

    applyTheme(savedTheme);
    applyLang(savedLang);
    bindEvents();

    try {
      const [res, supRes, supMediaRes, rubRes] = await Promise.all([
        fetchWithTimeout(DATA_URL, { cache: "no-store" }, 10000),
        fetch(SUPPLIES_URL).catch(() => null),
        fetch(SUPPLY_MEDIA_URL).catch(() => null),
        fetch(RUBRIC_URL).catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      state.lastFullFetchAt = Date.now();
      state.lastSyncAt = Date.now();
      if (supRes && supRes.ok) {
        state.supplies = await supRes.json();
      }
      if (supMediaRes && supMediaRes.ok) {
        state.supplyMedia = await supMediaRes.json();
      }
      if (rubRes && rubRes.ok) {
        state.rubric = await rubRes.json();
      }
      recalculateLiveScore("initial");
      state.sessionBaselineScore = Number(state.data?.overall?.score || 0);
      for (const s of state.data?.signals || []) {
        state.seenSignalIds.add(s.id);
      }
      restoreUrlState();
      renderAll();
      const initSearch = new URLSearchParams(window.location.search);
      const initHash = window.location.hash || "";
      if (
        initSearch.has("post") ||
        initHash.includes("access_token=") ||
        initHash.includes("error_description=")
      ) {
        WW3Loader.ensureCommunityModule().catch(() => {});
      } else if (localStorage.getItem("sb-bzavagqandxrwltaatme-auth-token")) {
        const loadAuthIdle = () => WW3Loader.ensureCommunityModule({ silent: true }).catch(() => {});
        if (typeof window.requestIdleCallback === "function") {
          window.requestIdleCallback(loadAuthIdle, { timeout: 2500 });
        } else {
          window.setTimeout(loadAuthIdle, 1500);
        }
      }
      updateLiveStatusUi();
      updateZuluClock();

      let lastVisiblePollAt = Date.now();
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        updateLiveStatusUi();
        updateZuluClock();
      }, 1000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible" || state.liveTickQueue.size === 0) return;
        for (const [sym, info] of state.liveTickQueue.entries()) {
          apply24x7Tick(sym, info.price, info.open);
        }
        state.liveTickQueue.clear();
      }, 1500);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        lastVisiblePollAt = Date.now();
        pollLiveMarketsAndData(false);
      }, 45000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        lastVisiblePollAt = Date.now();
        pollLiveIntel(false);
      }, 60000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible") return;
        pollLiveSensors(false);
      }, 900000);

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          updateLiveStatusUi();
          updateZuluClock();
          if (Date.now() - lastVisiblePollAt >45000) {
            lastVisiblePollAt = Date.now();
            pollLiveMarketsAndData(false);
            pollLiveIntel(false);
          }
        }
      });

      connect24x7BinanceStream();
      connectFlashEventStream();
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true), pollLiveSensors(false)]);
    } catch (err) {
      el("reality-headline").textContent = `Failed to load telemetry (${err.message})`;
    }
  }

  function getBriefingFeedData() {
    const rawSignals = Array.isArray(state.data?.signals) ? state.data.signals : [];
    const sevRank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    const verRank = { CONFIRMED: 3, CORROBORATED: 2, VERIFIED: 2, SINGLE: 1 };
    const signals = rawSignals
      .filter((s) => s && s.title && s.channel !== "CH-02")
      .sort((a, b) => {
        const sDiff = (sevRank[String(b.impact || "").toUpperCase()] || 0) - (sevRank[String(a.impact || "").toUpperCase()] || 0);
        if (sDiff !== 0) return sDiff;
        const vDiff = (verRank[String(b.verification || "").toUpperCase()] || 0) - (verRank[String(a.verification || "").toUpperCase()] || 0);
        if (vDiff !== 0) return vDiff;
        return String(b.timestamp || b.published_at || "").localeCompare(String(a.timestamp || a.published_at || ""));
      })
      .slice(0, 6)
      .map((s, idx) => ({
        id: s.id || `sig-${idx}`,
        title: String(s.title || "").trim(),
        summary: cleanSignalSummary(s.summary, s.title),
        url: safeHref(s.url),
        source: s.source_name || s.source || "OSINT",
        theater: s.theater || "GLOBAL",
        impact: String(s.impact || "MEDIUM").toUpperCase(),
        verification: String(s.verification || "SINGLE").toUpperCase(),
        timestamp: s.timestamp || s.published_at || new Date().toISOString(),
      }));

    const hasSnapshotReports = Array.isArray(state.data?.think_tank_reports) && state.data.think_tank_reports.length > 0;
    const rawReports = hasSnapshotReports ? state.data.think_tank_reports : (typeof FALLBACK_THINK_TANK_REPORTS !== "undefined" ? FALLBACK_THINK_TANK_REPORTS : []);
    const reports = rawReports
      .filter((r) => r && r.title && !r.is_portal_only)
      .slice(0, 4)
      .map((r, idx) => ({
        id: r.id || `rep-${idx}`,
        title: String(r.title || "").trim(),
        summary: cleanSignalSummary(r.summary || r.excerpt || "", r.title),
        url: safeHref(r.url),
        source: r.org_name || r.org || "Defense Report",
        theater: r.theater || "GLOBAL",
        timestamp: r.published_at || r.date || new Date().toISOString(),
      }));

    return { signals, reports };
  }

  function getComposerAttachables() {
    const isKo = state.lang === "ko";
    const rawSignals = Array.isArray(state.data?.signals) ? state.data.signals : [];
    const signals = rawSignals
      .filter((s) => s && s.title && s.channel !== "CH-02")
      .slice(0, 30)
      .map((s, idx) => ({
        id: s.id || `sig-${idx}`,
        title: String(s.title || "").trim(),
        source: s.source_name || s.source || "OSINT",
        theater: s.theater || "GLOBAL",
        impact: String(s.impact || "MEDIUM").toUpperCase(),
        url: safeHref(s.url),
        timestamp: s.timestamp || s.published_at || "",
      }));

    const hasSnapshotReports = Array.isArray(state.data?.think_tank_reports) && state.data.think_tank_reports.length > 0;
    const rawReports = hasSnapshotReports ? state.data.think_tank_reports : (typeof FALLBACK_THINK_TANK_REPORTS !== "undefined" ? FALLBACK_THINK_TANK_REPORTS : []);
    const reports = rawReports
      .filter((r) => r && r.title && !r.is_portal_only)
      .slice(0, 15)
      .map((r, idx) => ({
        id: r.id || `rep-${idx}`,
        title: String(r.title || "").trim(),
        source: r.org_name || r.org || "Defense Report",
        theater: r.theater || "GLOBAL",
        url: safeHref(r.url),
        timestamp: r.published_at || r.date || "",
      }));

    const rawMarkets = Array.isArray(state.data?.market_tape) ? state.data.market_tape : [];
    const markets = [...rawMarkets]
      .filter((q) => q && q.symbol && Number.isFinite(Number(q.price)))
      .sort((a, b) => Math.abs(Number(b.pct_change || 0)) - Math.abs(Number(a.pct_change || 0)))
      .map((q) => ({
        symbol: String(q.symbol),
        label: isKo && q.label_ko ? String(q.label_ko) : String(q.label || q.symbol),
        price: Number(q.price),
        pct_change: Number(q.pct_change || 0),
        category: String(q.category || "market"),
      }));

    return { signals, reports, markets };
  }

  function renderCommHud() {
    const hud = el("comm-hud-bar");
    if (!hud || !state.data) return;
    const isKo = state.lang === "ko";
    const snap = window.WW3App?.getSimulationSnapshot?.();
    const activeScore = Number(snap?.activeScore ?? state.data?.score ?? state.data?.current_score ?? 0);
    const delta24h = Number(state.data?.delta_24h ?? 0);
    const defcon = typeof getDefconLevel === "function" ? getDefconLevel(activeScore) : 4;
    const probText = (el("pulse-prob-val")?.textContent || "").trim();
    const deltaStr = `${delta24h >= 0 ? "+" : ""}${delta24h.toFixed(1)}p`;
    const deltaCls = delta24h > 0.2 ? "is-up" : delta24h < -0.2 ? "is-down" : "is-flat";
    const activeFilter = el("warroom-th-filter")?.value || "ALL";

    const theaters = [...(state.data?.theaters || [])]
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
      .slice(0, 5);

    const shortThNames = {
      "ME-HORMUZ": isKo ? "중동" : "ME",
      "EU-EAST": isKo ? "유럽" : "EU",
      "EA-STRAIT": isKo ? "대만" : "TW",
      "KR-DMZ": isKo ? "한반도" : "KR",
      "CYBER-GRID": isKo ? "사이버" : "CYBER",
    };

    const theaterChipsHtml = theaters
      .map((th) => {
        const sc = Number(th.score || 0);
        const sev = sc >= 65 ? "is-high" : sc >= 45 ? "is-mid" : "is-low";
        const lbl = shortThNames[th.id] || (typeof theaterLabel === "function" ? theaterLabel(th.id) : th.id);
        const isSelected = activeFilter === th.id;
        return `<button type="button" class="comm-hud-th-chip ${sev} ${isSelected ? "is-active" : ""}" data-hud-theater="${escapeHtml(th.id)}" title="${escapeHtml(isKo ? `${lbl} 전선 글 필터` : `Filter ${lbl} theater posts`)}"><span class="hud-th-name">${escapeHtml(lbl)}</span><strong class="hud-th-score">${sc.toFixed(0)}</strong></button>`;
      })
      .join("");

    hud.innerHTML = `
      <div class="comm-hud-metrics">
        <span class="comm-hud-live"><span class="live-dot" aria-hidden="true"></span>${isKo ? "전쟁 위기 지수" : "OUTBREAK INDEX"}</span>
        <strong class="comm-hud-score">${activeScore.toFixed(1)}<span class="comm-hud-unit">/100</span></strong>
        <span class="comm-hud-delta ${deltaCls}">24H ${escapeHtml(deltaStr)}</span>
        <span class="comm-hud-defcon is-defcon-${defcon}">DEFCON ${defcon}</span>
        ${probText && probText !== "--" ? `<span class="comm-hud-prob">12M ${escapeHtml(probText)}</span>` : ""}
      </div>
      <div class="comm-hud-theaters" role="group" aria-label="${escapeHtml(isKo ? "5대 전선 빠른 필터" : "5 regional fronts quick filter")}">
        ${theaterChipsHtml}
      </div>
      <div class="comm-hud-actions">
        <button type="button" class="btn-chip is-accent comm-hud-status-btn" data-hud-jump="overview">${isKo ? "상세 계기판 →" : "Full Status →"}</button>
      </div>
    `;

    hud.querySelectorAll("[data-hud-theater]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.hudTheater || "ALL";
        const cur = el("warroom-th-filter")?.value || "ALL";
        const next = cur === code ? "ALL" : code;
        window.dispatchEvent(new CustomEvent("ww3:commfiltertheater", { detail: { theater: next } }));
        renderCommHud();
      });
    });
    hud.querySelector("[data-hud-jump]")?.addEventListener("click", () => switchTab("overview"));
  }

  function openPrepGear({ itemId = null, packId = null } = {}) {
    switchTab("prep", true);
    if (typeof window.setPrepSubtab === "function") {
      window.setPrepSubtab("kit");
    } else {
      el("prep-pane-kit")?.classList.remove("is-hidden");
      el("prep-pane-shelter")?.classList.add("is-hidden");
    }
    if (packId) {
      state.prepLoadoutPack = packId;
      state.prepCategoryFilter = "ALL";
      renderSurvivalPrep();
    }
    if (itemId) {
      requestAnimationFrame(() => openPrepGearDossier(itemId));
    }
  }

  window.WW3App = {
    getBriefingFeedData,
    getComposerAttachables,
    getLang: () =>state.lang,
    getTheme: () =>document.documentElement.getAttribute("data-theme") || "dark",
    getData: () =>state.data,
    getFlashTelemetry: () =>state.flashTelemetry,
    formatMarketPrice,
    switchTab: (tab) =>switchTab(tab, true),
    openPrepGear,
    openMarketDossier: (sym) => WW3Loader.ensureMarketDossierModule().then(() => window.WW3MarketDossier?.open?.(sym)).catch(() => {}),
    focusWeaponOnMap: (wid, title = "") => {
      switchTab("map", true);
      return WW3Loader.ensureMapModule().then(() => window.WW3Map?.focusWeaponRange?.(wid, title)).catch(() => {});
    },
    ensureCommunity: () => WW3Loader.ensureCommunityModule(),
    showToast: showAppToast,
    openSignalsTheater: (theaterCode) => {
      state.theaterFilter = theaterCode ? normalizeReportTheater(theaterCode) : "ALL";
      state.channelFilter = "ALL";
      state.signalVisibleLimit = 40;
      switchTab("signals", true);
      renderSignals();
    },
    openReportsTheater: (theaterCode) => {
      const mapped = theaterCode === "EA-STRAIT" ? "EA-TAIWAN" : (theaterCode === "CYBER-GRID" ? "CYBER-SEA" : (theaterCode || "all"));
      state.reportsFilterTheater = mapped;
      state.reportsFilterOrg = "all";
      state.reportsFilterTopic = "all";
      state.reportsFilterRecent7d = false;
      state.reportsSavedOnly = false;
      switchTab("reports", true);
      renderReports();
    },
    askAiAnalyst: (promptText) => {
      const q = String(promptText || "").trim();
      if (!q) return;
      switchTab("overview", true);
      const input = el("ai-ask-input");
      if (input) input.value = q;
      const sec = document.querySelector(".ai-analyst-section");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "center" });
      submitAiQuestion(q);
    },
    triggerBreakingAlert: fireBreakingAlert,
    getThreatAlerts: () =>detectActiveThreatAlerts(state.data, state.supplies),
    getSimulationSnapshot: () => {
      if (!state.data) return { hasSim: false, baseScore: 40, activeScore: 40, scenarioIds: [], scenarioLabels: [] };
      const proj = computeSimulationProjection();
      const baseScore = proj.baseScore;
      const hasSim = proj.hasSim;
      const activeScore = hasSim ? proj.projScore : baseScore;
      const scenarioIds = Array.from(state.selectedScenarios);
      const scenarioLabels = (state.data.what_if_scenarios || [])
        .filter((sc) =>state.selectedScenarios.has(sc.id))
        .map((sc) =>sc.short_label || sc.title);
      return { hasSim, baseScore, activeScore, scenarioIds, scenarioLabels };
    },
    loadScenarioIds: (idsCsv) => {
      if (!state.data) return;
      state.selectedScenarios.clear();
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) =>sc.id));
      for (const id of String(idsCsv).split(",").map((s) =>s.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
      renderAll();
      syncUrlState();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  };

  window.addEventListener("ww3:weaponsready", () => {
    if (state.data) renderSignals();
  });

  function getDefconLevel(score) {
    const s = Number(score) || 0;
    if (s >= 85) return 1;
    if (s >= 65) return 2;
    if (s >= 45) return 3;
    if (s >= 25) return 4;
    return 5;
  }

  let clockMode = (() => {
    try { return localStorage.getItem("ww3_clock_mode") === "local" ? "local" : "zulu"; }
    catch (_) { return "zulu"; }
  })();

  function updateZuluClock() {
    const node = el("zulu-clock");
    if (!node) return;
    const now = new Date();
    if (clockMode === "local") {
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      const ss = String(now.getSeconds()).padStart(2, "0");
      const tzTag = now.getTimezoneOffset() === -540 ? "KST" : "LOC";
      node.textContent = `${tzTag} ${hh}:${mm}:${ss}`;
      node.classList.add("is-local");
    } else {
      const hh = String(now.getUTCHours()).padStart(2, "0");
      const mm = String(now.getUTCMinutes()).padStart(2, "0");
      const ss = String(now.getUTCSeconds()).padStart(2, "0");
      node.textContent = `ZULU ${hh}:${mm}:${ss}Z`;
      node.classList.remove("is-local");
    }
  }

  const aiState = {
    initialized: false,
    loadingBrief: false,
    loadingAsk: false,
    lastLang: null,
  };

  function renderAiStaticChrome() {
    const isKo = state.lang === "ko";
    const titleEl = el("ai-section-title");
    const refreshBtn = el("btn-ai-refresh");
    const askTitle = el("ai-ask-title");
    const askHint = el("ai-ask-hint");
    const askInput = el("ai-ask-input");
    const askSubmit = el("ai-ask-submit");
    const chipsWrap = el("ai-quick-chips");

    if (titleEl) {
      titleEl.textContent = isKo
        ? "GEMINI AI · J2 실시간 브리핑 & 안보 애널리스트"
        : "GEMINI AI · LIVE J2 BRIEFING & GEO-MARKET ANALYST";
    }
    if (refreshBtn) refreshBtn.textContent = isKo ? "브리핑 갱신 ↻" : "Refresh Brief ↻";
    if (askTitle) askTitle.textContent = isKo ? "실시간 데이터 기반 AI 질문" : "Ask Live-Grounded AI Analyst";
    if (askHint) {
      askHint.textContent = isKo
        ? "현재 지수·26종 시장·5대 전선·OSINT 시그널만 근거로 답변합니다"
        : "Grounded strictly in current index, 26 markets, 5 fronts & OSINT signals";
    }
    if (askInput) {
      askInput.placeholder = isKo
        ? "예: 오늘 TSMC 하락이 대만해협 때문인가요?"
        : "e.g., Is today's TSMC move driven by Taiwan Strait risk?";
    }
    if (askSubmit) askSubmit.textContent = isKo ? "질문 →" : "Ask →";
    if (chipsWrap) {
      const prompts = isKo
        ? [
            "오늘 WW3 지수가 움직인 핵심 이유는?",
            "국방부 공식 발표와 실제 시장·OSINT 사이에 괴리가 있나요?",
            "반도체 7종 흐름이 전쟁 리스크 신호인가요?",
            "지금 5대 전선 중 가장 위험한 곳은?",
          ]
        : [
            "Why did the WW3 index move today?",
            "Is there a gap between official MoD statements and market/OSINT reality?",
            "Are the 7 semiconductor tickers signaling war stress?",
            "Which of the 5 regional fronts is hottest right now?",
          ];
      chipsWrap.innerHTML = prompts
        .map((p) => `<button type="button" class="ai-quick-chip" data-ai-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
        .join("");
      chipsWrap.querySelectorAll("[data-ai-prompt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const q = btn.dataset.aiPrompt || "";
          if (askInput) askInput.value = q;
          submitAiQuestion(q);
        });
      });
    }
  }

  async function loadAiBriefing(force = false) {
    const card = el("ai-briefing-card");
    const badge = el("ai-mode-badge");
    const banner = el("ai-key-banner");
    if (!card || aiState.loadingBrief) return;
    aiState.loadingBrief = true;
    const isKo = state.lang === "ko";
    aiState.lastLang = state.lang;
    renderAiStaticChrome();
    if (force) {
      card.innerHTML = `<div class="ai-brief-loading">${isKo ? "Gemini AI 브리핑을 새로 생성하는 중..." : "Generating fresh Gemini AI J2 brief..."}</div>`;
    }
    try {
      const url = `./api/ai/briefing?lang=${encodeURIComponent(state.lang)}${force ? "&fresh=1" : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const b = data.briefing || {};

      if (badge) {
        if (data.mode === "gemini") {
          badge.textContent = `${String(data.model || "GEMINI").toUpperCase()} · LIVE${data.cached ? " (CACHE)" : ""}`;
          badge.className = "ai-mode-badge is-live";
        } else if (data.needs_api_key) {
          badge.textContent = isKo ? "로컬 요약 모드 · API 키 대기" : "LOCAL FALLBACK · NEEDS KEY";
          badge.className = "ai-mode-badge is-fallback";
        } else {
          badge.textContent = isKo ? "로컬 요약 모드 · API 오류" : "LOCAL FALLBACK · API ERROR";
          badge.className = "ai-mode-badge is-fallback";
        }
      }
      if (banner) {
        if (data.needs_api_key) {
          banner.classList.remove("is-hidden");
          banner.innerHTML = isKo
            ? `무료 <strong>Google AI Studio</strong>키를 프로젝트 루트 <code>.env</code>파일에 <code>GEMINI_API_KEY=발급받은키</code>형태로 저장하고 서버를 재시작하면 실시간 <strong>Gemini 3.8 Flash</strong>분석과 질의응답이 바로 활성화됩니다.`
            : `Add your free <strong>Google AI Studio</strong>key to <code>.env</code>as <code>GEMINI_API_KEY=your_key</code>and restart the server to activate live <strong>Gemini 3.8 Flash</strong>analysis.`;
        } else if (data.mode !== "gemini" && data.error_note) {
          banner.classList.remove("is-hidden");
          banner.innerHTML = isKo
            ? `<strong>Gemini API 호출 오류:</strong> <code>${escapeHtml(data.error_note)}</code>`
            : `<strong>Gemini API Error:</strong> <code>${escapeHtml(data.error_note)}</code>`;
        } else {
          banner.classList.add("is-hidden");
          banner.innerHTML = "";
        }
      }

      const pts = Array.isArray(b.key_points) ? b.key_points : [];
      const nd = b.narrative_divergence && typeof b.narrative_divergence === "object" ? b.narrative_divergence : null;
      const divLvl = String(nd?.level || "LOW").toUpperCase();
      const divCls = divLvl === "HIGH" ? "is-high" : divLvl === "MODERATE" ? "is-moderate" : "is-low";
      const divLbl =
        divLvl === "HIGH"
          ? isKo ? "괴리 경보 · HIGH" : "HIGH DIVERGENCE"
          : divLvl === "MODERATE"
            ? isKo ? "주의 대조 · MODERATE" : "MODERATE GAP"
            : isKo ? "대체로 일치 · LOW" : "ALIGNED · LOW";
      const divHtml = nd
        ? `
        <div class="ai-divergence-box">
          <div class="ai-div-head">
            <span class="ai-div-title">⚖️ ${isKo ? "공식 발표 vs 시장·OSINT 괴리 분석" : "Official Rhetoric vs. Market & OSINT Reality"}</span>
            <span class="ai-div-pill ${divCls}">${escapeHtml(divLbl)}</span>
          </div>
          <div class="ai-div-grid">
            <div class="ai-div-col">
              <span class="ai-div-kicker">${isKo ? "공식 국방·기구 (CH-05)" : "Official MoD / Int'l (CH-05)"}</span>
              <p>${escapeHtml(nd.official_claim || "--")}</p>
            </div>
            <div class="ai-div-col">
              <span class="ai-div-kicker">${isKo ? "현장 OSINT · 26종 시장" : "Ground OSINT & 26 Markets"}</span>
              <p>${escapeHtml(nd.ground_reality || "--")}</p>
            </div>
          </div>
          ${nd.verdict ? `<div class="ai-div-verdict"><strong>${isKo ? "J2 이면 해석:" : "J2 Verdict:"}</strong> ${escapeHtml(nd.verdict)}</div>` : ""}
        </div>`
        : "";
      card.innerHTML = `
        <h3 class="ai-brief-headline">${escapeHtml(b.headline || "--")}</h3>
        <p class="ai-brief-summary">${escapeHtml(b.summary || "")}</p>
        ${pts.length ? `<ul class="ai-brief-points">${pts.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
        ${divHtml}
        <div class="ai-brief-foot">
          ${b.market_read ? `<div><strong>${isKo ? "시장·반도체 교차 해석:" : "Market & Semis Read:"}</strong> ${escapeHtml(b.market_read)}</div>` : ""}
          ${b.watch_next ? `<div><strong>${isKo ? "다음 주시 포인트:" : "Watch Next:"}</strong> ${escapeHtml(b.watch_next)}</div>` : ""}
          ${b.civilian_action ? `<div class="ai-brief-calm-action"><strong>${isKo ? "오늘의 차분한 대비 1가지:" : "Today's Calm Action:"}</strong> ${escapeHtml(b.civilian_action)}</div>` : ""}
        </div>
      `;
    } catch {
      if (badge) {
        badge.textContent = isKo ? "오프라인" : "OFFLINE";
        badge.className = "ai-mode-badge is-fallback";
      }
      card.innerHTML = `<div class="ai-brief-loading">${isKo ? "로컬 서버(/api/ai/briefing) 연결 후 AI 브리핑이 표시됩니다." : "Start dev_server.py to enable /api/ai/briefing."}</div>`;
    } finally {
      aiState.loadingBrief = false;
    }
  }

  async function submitAiQuestion(questionText) {
    const box = el("ai-answer-box");
    const btn = el("ai-ask-submit");
    const isKo = state.lang === "ko";
    const q = String(questionText || "").trim();
    if (!box || !q || aiState.loadingAsk) return;

    aiState.loadingAsk = true;
    if (btn) btn.disabled = true;
    box.classList.remove("is-hidden");
    box.textContent = isKo ? "실시간 대시보드 데이터를 분석 중입니다..." : "Analyzing live telemetry...";

    try {
      const res = await fetch("./api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, lang: state.lang }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        box.textContent = data.error || (isKo ? "답변 생성에 실패했습니다." : "Failed to generate answer.");
        return;
      }
      const metaLabel = data.mode === "gemini"
        ? `${String(data.model || "gemini").toUpperCase()}${data.cached ? " · cached" : ""} · grounded in live dashboard`
        : isKo
          ? "GEMINI_API_KEY 설정 필요"
          : "GEMINI_API_KEY required";
      box.innerHTML = `${escapeHtml(data.answer || "")}<span class="ai-answer-meta">${escapeHtml(metaLabel)}</span>`;
    } catch {
      box.textContent = isKo
        ? "서버 연결에 실패했습니다. dev_server.py 실행 상태를 확인해 주세요."
        : "Could not reach /api/ai/ask. Ensure dev_server.py is running.";
    } finally {
      aiState.loadingAsk = false;
      if (btn) btn.disabled = false;
    }
  }

  function renderEmbassyMonitor() {
    const strip = el("embassy-monitor-strip");
    if (!strip) return;
    const emb = state.embassyStatus;
    if (!emb || typeof emb !== "object") {
      strip.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    const flagMap = { US: "", UK: "", KR: "", JP: "", AU: "" };
    const thMap = THEATER_LABELS[state.lang] || THEATER_LABELS.en;
    const maxLv = Number(emb.max_level || 0);
    const consensus = Array.isArray(emb.consensus_theaters) ? emb.consensus_theaters : [];
    const alerts = Array.isArray(emb.alerts) ? emb.alerts : [];

    const autoExpand = Boolean(emb.consensus_active) || maxLv >= 3 || state.overviewMode === "full";
    if (state.embassyExpanded == null) state.embassyExpanded = autoExpand;
    const isExpanded = Boolean(emb.consensus_active) || maxLv >= 3 || state.embassyExpanded;

    strip.classList.remove("is-hidden");
    strip.classList.toggle("is-consensus", Boolean(emb.consensus_active));
    strip.classList.toggle("is-compact-line", !isExpanded);

    const consensusBadge = consensus.length
      ? consensus
          .slice(0, 2)
          .map((c) => {
            const thLabel = thMap[c.theater] || c.theater;
            const govFlags = (c.governments || []).map((g) => `${flagMap[g] || ""}${g}`).join("·");
            return `<span class="emb-pill is-consensus">${isKo ? `다국적 동시 경보 · ${thLabel} (${govFlags})` : `MULTI-EMBASSY ALERT · ${thLabel} (${govFlags})`}</span>`;
          })
          .join("")
      : `<span class="emb-pill is-lv0">${isKo ? "다국적 동시 철수 없음" : "No Multi-Embassy Consensus"}</span>`;

    const maxBadge = `<span class="emb-pill is-lv${maxLv}">${escapeHtml(isKo ? emb.max_level_ko || "평시" : emb.max_level_en || "Normal")}</span>`;
    const toggleBtnHtml =
      alerts.length && !emb.consensus_active && maxLv < 3
        ? `<button type="button" id="btn-embassy-toggle" class="link-btn emb-toggle-btn">${isExpanded ? (isKo ? "접기 ▴" : "Hide ▴") : (isKo ? `상세 (${Math.min(4, alerts.length)}) ▾` : `Details (${Math.min(4, alerts.length)}) ▾`)}</button>`
        : "";

    const alertsHtml =
      isExpanded && alerts.length
        ? `<div class="emb-alerts-grid">${alerts
            .slice(0, 4)
            .map((a) => {
              const fl = flagMap[a.gov] || "";
              const thLabel = thMap[a.theater] || a.theater;
              const lvTag = isKo ? a.level_ko : a.level_en;
              const href = typeof a.url === "string" && /^https?:\/\//i.test(a.url) ? a.url : "#";
              return `
              <a class="emb-alert-item" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                <div class="emb-alert-meta">
                  <span class="emb-pill is-lv${Number(a.level || 1)}">${escapeHtml(lvTag || a.level_code)}</span>
                  <span>${fl} ${escapeHtml(a.gov)}</span>
                  <span>·</span>
                  <span>${escapeHtml(thLabel)}</span>
                </div>
                <div class="emb-alert-title">${escapeHtml(a.title || "")}</div>
              </a>
            `;
            })
            .join("")}</div>`
        : "";

    strip.innerHTML = `
      <div class="emb-head">
        <div class="emb-title-wrap">
          <span class="emb-title">${isKo ? "다국적 대사관 · 철수 경보" : "MULTINATIONAL EMBASSY MONITOR"}</span>
          <span class="emb-govs">····</span>
        </div>
        <div class="emb-badges">
          ${maxBadge}
          ${consensusBadge}
          ${toggleBtnHtml}
        </div>
      </div>
      ${alertsHtml}
    `;
    el("btn-embassy-toggle")?.addEventListener("click", () => {
      state.embassyExpanded = !isExpanded;
      renderEmbassyMonitor();
    });
  }

  function syncOverviewLayoutChrome() {
    const isKo = state.lang === "ko";
    const mode = state.overviewMode === "full" ? "full" : "brief";
    const ov = el("tab-overview");
    const drawer = el("overview-telemetry-drawer");
    if (ov) ov.classList.toggle("is-brief-mode", mode === "brief");
    if (drawer) drawer.open = mode === "full";

    document.querySelectorAll("[data-ov-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.ovMode === mode);
    });
    const bBrief = el("btn-ov-mode-brief");
    const bFull = el("btn-ov-mode-full");
    const hint = el("ov-mode-hint");
    const dTitle = el("ov-drawer-title");
    const dBadge = el("ov-drawer-badge");
    const tTrend = el("ov-chart-tab-trend");
    const tHist = el("ov-chart-tab-history");

    if (bBrief) bBrief.textContent = isKo ? "간편 브리핑" : "Executive Brief";
    if (bFull) bFull.textContent = isKo ? "전체 텔레메트리" : "Full Telemetry";
    if (hint) {
      hint.textContent =
        mode === "brief"
          ? isKo
            ? "핵심 지수 · 5대 전선 · 상승 원인 TOP 3 · AI 브리핑 요약 뷰"
            : "Focused view: Index · 5 Fronts · Top 3 Drivers · AI Brief"
          : isKo
            ? "14일/역사 차트 · 물리 센서 · J2 10대 지표 · 체감 투표 전체 펼침"
            : "14D/Historical charts, physical sensors, J2 I&W & crowd poll expanded";
    }
    if (dTitle) {
      dTitle.textContent = isKo
        ? "세부 텔레메트리 · 물리 센서 · J2 10대 지표 · 군중 체감 투표"
        : "Deep Telemetry · Physical Sensors · J2 10-Point I&W · Crowd Poll";
    }
    if (dBadge) dBadge.textContent = isKo ? "3개 세부 패널" : "3 Panels";
    if (tTrend) tTrend.textContent = isKo ? "14일 추이" : "14-Day Trajectory";
    if (tHist) tHist.textContent = isKo ? "역사적 위기 비교" : "Historical Comparison";
  }

  function initOverviewLayoutControls() {
    let savedMode = "brief";
    try {
      const raw = localStorage.getItem("ww3_overview_mode");
      if (raw === "full" || raw === "brief") savedMode = raw;
    } catch {}
    state.overviewMode = savedMode;
    syncOverviewLayoutChrome();

    document.querySelectorAll("[data-ov-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.ovMode === "full" ? "full" : "brief";
        state.overviewMode = next;
        state.embassyExpanded = next === "full";
        try {
          localStorage.setItem("ww3_overview_mode", next);
        } catch {}
        syncOverviewLayoutChrome();
        renderEmbassyMonitor();
      });
    });

    document.querySelectorAll("[data-ov-chart]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.ovChart === "history" ? "history" : "trend";
        document.querySelectorAll("[data-ov-chart]").forEach((t) => {
          const active = t.dataset.ovChart === key;
          t.classList.toggle("is-active", active);
          t.setAttribute("aria-selected", active ? "true" : "false");
        });
        el("ov-chart-pane-trend")?.classList.toggle("is-hidden", key !== "trend");
        el("ov-chart-pane-history")?.classList.toggle("is-hidden", key !== "history");
      });
    });
  }

  function initAiAnalyst() {
    if (aiState.initialized) return;
    aiState.initialized = true;
    renderAiStaticChrome();
    initOverviewLayoutControls();

    el("btn-ai-refresh")?.addEventListener("click", () =>loadAiBriefing(true));
    el("ai-ask-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = el("ai-ask-input");
      if (input && input.value.trim()) {
        submitAiQuestion(input.value.trim());
      }
    });
    document.querySelectorAll("[data-lang-btn], #btn-lang-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.setTimeout(() => {
          renderAiStaticChrome();
          syncOverviewLayoutChrome();
          renderEmbassyMonitor();
          if (aiState.lastLang !== state.lang) loadAiBriefing(false);
        }, 60);
      });
    });

    window.setTimeout(() => {
      syncOverviewLayoutChrome();
      loadAiBriefing(false);
    }, 350);
  }

  function openKbdShortcutsModal() {
    const isKo = state.lang === "ko";
    let dlg = el("kbd-shortcuts-dialog");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "kbd-shortcuts-dialog";
      dlg.className = "modal modal-kbd";
      dlg.setAttribute("aria-labelledby", "kbd-dialog-title");
      document.body.appendChild(dlg);
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
    }
    const rows = isKo
      ? [
          ["1 – 8", "상단 8개 전술 탭 즉시 전환"],
          ["/", "현재 탭(또는 실시간 징후) 검색창 포커스"],
          ["J / K", "실시간 징후 피드 다음 / 이전 항목 선택 및 도시에 동기화"],
          ["?", "전술 키보드 단축키 치트시트 열기 / 닫기"],
          ["Esc", "검색창 포커스 해제 또는 열린 대화상자 닫기"],
        ]
      : [
          ["1 – 8", "Jump directly across the 8 command tabs"],
          ["/", "Focus search bar (switches to Intel Feed if needed)"],
          ["J / K", "Select next / previous dispatch in Intel Feed & sync Dossier"],
          ["?", "Toggle tactical keyboard shortcuts cheatsheet"],
          ["Esc", "Blur active input or close open dialog"],
        ];
    dlg.innerHTML = `
      <div class="modal-head">
        <h3 id="kbd-dialog-title" class="modal-title">${isKo ? "전술 키보드 단축키" : "Tactical Keyboard Shortcuts"}</h3>
        <button type="button" class="btn-ghost" data-kbd-close="1">${isKo ? "닫기" : "Close"}</button>
      </div>
      <div class="kbd-grid">
        ${rows.map(([k, desc]) => `<div class="kbd-row"><kbd class="kbd-cap">${escapeHtml(k)}</kbd><span>${escapeHtml(desc)}</span></div>`).join("")}
      </div>
    `;
    dlg.querySelector("[data-kbd-close]")?.addEventListener("click", () => dlg.close());
    if (dlg.open) dlg.close();
    else dlg.showModal();
  }

  function initTacticalShortcuts() {
    document.querySelectorAll("[data-intel-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.intelSub === "reports" ? "reports" : "signals";
        switchTab(target, true);
      });
    });
    const TAB_ORDER = ["overview", "prep", "map", "signals", "arsenal", "markets", "simulator", "warroom"];
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      const isEditable = Boolean(
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)
      );
      if (e.key === "Escape") {
        if (isEditable && typeof target.blur === "function") target.blur();
        const kbdDlg = el("kbd-shortcuts-dialog");
        if (kbdDlg?.open) kbdDlg.close();
        return;
      }
      if (isEditable) return;

      if (e.key === "?") {
        e.preventDefault();
        openKbdShortcutsModal();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        if (state.activeTab === "reports" && el("reports-search")) {
          el("reports-search").focus();
          el("reports-search").select();
        } else if (state.activeTab === "warroom" && el("warroom-search")) {
          el("warroom-search").focus();
          el("warroom-search").select();
        } else {
          if (state.activeTab !== "signals") switchTab("signals");
          requestAnimationFrame(() => {
            const input = el("signal-search");
            if (input) { input.focus(); input.select(); }
          });
        }
        return;
      }
      if (e.key >= "1" && e.key <= "8") {
        const tab = TAB_ORDER[Number(e.key) - 1];
        if (tab) {
          e.preventDefault();
          switchTab(tab);
        }
        return;
      }
      if ((e.key === "j" || e.key === "k") && state.activeTab === "signals" && signalUiRef.visibleIds.length) {
        e.preventDefault();
        const ids = signalUiRef.visibleIds;
        const curIdx = ids.indexOf(String(state.selectedSignalId || ""));
        const nextIdx = e.key === "j"
          ? (curIdx < 0 ? 0 : Math.min(ids.length - 1, curIdx + 1))
          : (curIdx <= 0 ? 0 : curIdx - 1);
        selectSignalById(ids[nextIdx], true);
      } else if ((e.key === "j" || e.key === "k") && state.activeTab === "reports" && _visibleReportIds.length) {
        e.preventDefault();
        const ids = _visibleReportIds;
        const curIdx = ids.indexOf(String(state.selectedReportId || ""));
        const nextIdx = e.key === "j"
          ? (curIdx < 0 ? 0 : Math.min(ids.length - 1, curIdx + 1))
          : (curIdx <= 0 ? 0 : curIdx - 1);
        selectReportById(ids[nextIdx], true);
      }
    });
  }

  function initUnifiedModalBehavior() {
    const openerMap = new WeakMap();
    let lastTriggerEl = null;

    const recordTrigger = (e) => {
      const target = e.target;
      if (!target || !(target instanceof Element)) return;
      if (target.closest("dialog.modal[open]")) return;
      const interactive = target.closest("button, a, [role='button'], [tabindex], input, select, summary");
      lastTriggerEl = interactive || target;
    };
    document.addEventListener("pointerdown", recordTrigger, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") recordTrigger(e);
    }, true);

    const bindDialog = (dlg) => {
      if (!dlg || dlg.tagName !== "DIALOG" || !dlg.classList.contains("modal")) return;
      if (dlg.dataset.modalUnifiedBound === "1") return;
      dlg.dataset.modalUnifiedBound = "1";

      if (dlg.dataset.arsenalBound !== "1" && dlg.dataset.prepBound !== "1") {
        dlg.addEventListener("click", (e) => {
          if (e.target !== dlg) return;
          const rect = dlg.getBoundingClientRect();
          const inside =
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom;
          if (!inside) dlg.close();
        });
      }

      dlg.addEventListener("close", () => {
        if (dlg.id === "weapon-dossier-dialog" && dlg.dataset.owner === "arsenal") return;
        const opener = openerMap.get(dlg);
        openerMap.delete(dlg);
        if (opener && opener.isConnected && typeof opener.focus === "function") {
          requestAnimationFrame(() => {
            try {
              opener.focus({ preventScroll: true });
            } catch {
              opener.focus();
            }
          });
        }
      });
    };

    document.querySelectorAll("dialog.modal").forEach(bindDialog);

    if (typeof MutationObserver === "function") {
      const obs = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.type === "attributes" && m.attributeName === "open") {
            const dlg = m.target;
            if (dlg.tagName === "DIALOG" && dlg.classList.contains("modal")) {
              bindDialog(dlg);
              if (dlg.open && !openerMap.has(dlg)) {
                const active = document.activeElement;
                const candidate =
                  active && active !== document.body && !dlg.contains(active) ? active : lastTriggerEl;
                if (candidate) openerMap.set(dlg, candidate);
              }
            }
          } else if (m.type === "childList") {
            m.addedNodes.forEach((node) => {
              if (!(node instanceof Element)) return;
              if (node.matches("dialog.modal")) bindDialog(node);
              node.querySelectorAll?.("dialog.modal").forEach(bindDialog);
            });
          }
        }
      });
      obs.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["open"],
      });
    }
  }

  function renderCivilianClarityBrief() {
    const host = el("civilian-clarity-section");
    if (!host || !state.data) return;
    const isKo = state.lang === "ko";
    const score = Number(state.data?.overall?.score || 0);
    const theaters = state.data?.theaters || [];
    const cyberTh = theaters.find((t) => t.id === "CYBER-GRID");
    const meTh = theaters.find((t) => t.id === "ME-HORMUZ");
    const cyberScore = Number(cyberTh?.score || 0);
    const meScore = Number(meTh?.score || 0);

    const energyLine = meScore >= 60
      ? (isKo
          ? "호르무즈·해상 물류 긴장 고조 — 연료·생필품 가격 변동성에 대비해 14일 이상 가정 비축을 권장합니다."
          : "Elevated maritime & energy corridor pressure — build a calm 14-day household buffer against fuel and grocery swings.")
      : (isKo
          ? "글로벌 에너지·물류망은 정상 가동 중이나 변동성이 상존합니다 — 일상 식수·식량 순환 비축을 유지하세요."
          : "Global shipping and energy corridors remain functional with headline volatility — keep a steady pantry rotation.");

    const gridLine = cyberScore >= 55
      ? (isKo
          ? "사이버·전력·통신 교란 신호 감지 — 오프라인 지도·비상 연락망과 보조전력(배터리·라디오)을 점검하세요."
          : "Elevated grid and telecom disruption chatter — keep offline maps, backup power, and an analog radio ready.")
      : (isKo
          ? "전력·통신 인프라는 안정적입니다 — 정전 시 첫 10분 행동 요령과 가족 집결지만 미리 합의해 두세요."
          : "Power and telecom grids are stable — agree on a family rally point and 10-minute blackout routine while calm.");

    const horizonLine = score >= 65
      ? (isKo
          ? "권장 대비 범위: 14일~60일 장기 회복력 (식수·식량·전력·구급·오프라인 대피 카드 완성)"
          : "Recommended Horizon: 14-to-60-Day Household Resilience (FEMA / MSB All-Hazards standard)")
      : score >= 45
        ? (isKo
            ? "권장 대비 범위: 72시간 자립 Go-Bag + 14일 가정 비축 (전쟁·정전·자연재난 공통 대비)"
            : "Recommended Horizon: 72-Hour Go-Bag + 14-Day Home Buffer (covers blackouts, storms, and supply shocks)")
        : (isKo
            ? "권장 대비 범위: 비용 0원 기본 대비 (가족 연락망·주변 대피소 확인·72시간 기초 체크)"
            : "Recommended Horizon: Zero-Cost Baseline (family contact card, nearest shelter check, 72-hour essentials)");

    let echoYear = "1962";
    let echoTitle = isKo ? "1962년 쿠바 미사일 위기 · 벼랑 끝 억지" : "1962 Cuban Crisis — Deterrence & Signaling";
    let echoBody = isKo
      ? "강대국 간 직접 충돌은 억제되고 있으나, 오판과 우발 충돌 위험이 상시 존재하는 국면입니다."
      : "Direct great-power war remains deterred, yet tight crisis signaling leaves narrow margins for miscalculation.";
    let echoLesson = isKo
      ? "위기는 대부분 갑자기 선포되지 않고, 점진적 긴장 속에서 평범한 시민이 방심할 때 찾아왔습니다."
      : "Major shocks rarely arrive with polite notice — calm baseline readiness beats last-minute panic.";

    if (score >= 65) {
      echoYear = "1938–39";
      echoTitle = isKo ? "1938–39년 전야 · 동맹 균열과 다중 전선" : "1938–39 Pre-War Escalation — Multi-Front Strain";
      echoBody = isKo
        ? "여러 지역 전선과 공급망·군비 경쟁이 동시에 맞물리며 글로벌 안보 질서가 재편되는 시기와 유사합니다."
        : "Multiple regional theaters, rearmament, and supply-chain weaponization are converging across continents.";
      echoLesson = isKo
        ? "각국 정부가 민방위와 장기 비축을 언급하기 시작할 때, 개인도 차분히 14~60일 자립을 준비해야 합니다."
        : "When governments quietly update civil defense and stockpiles, households should build steady 14–60 day self-reliance.";
    } else if (score < 42) {
      echoYear = "1914";
      echoTitle = isKo ? "1914년 7월 이전 · 평화에 대한 과신" : "Pre-July 1914 — Fragile Peace & Complacency";
      echoBody = isKo
        ? "겉으로는 글로벌 무역과 일상이 평온해 보이지만, 수면 아래 동맹·군비 구조의 피로가 누적되는 구간입니다."
        : "Global trade and daily life appear calm on the surface while alliance friction and rearmament build underneath.";
      echoLesson = isKo
        ? "가장 평온해 보일 때가 비용 없이, 두려움 없이 가족 대비를 끝낼 수 있는 최고의 타이밍입니다."
        : "Calm periods are the best, lowest-stress window to finish basic family readiness once and forget about it.";
    }

    host.innerHTML = `
      <div class="clarity-grid">
        <article class="clarity-card">
          <div class="clarity-kicker-row">
            <span class="clarity-kicker">${isKo ? "PLAIN-ENGLISH BRIEF // 일반 시민 영향 요약" : "PLAIN-ENGLISH BRIEF // WHAT THIS MEANS FOR YOU"}</span>
            <button type="button" class="link-btn" data-open-manifesto>${isKo ? "왜 만들었나 →" : "Why We Built This →"}</button>
          </div>
          <h2 class="clarity-title">${isKo ? "전술 용어 없이 10초 만에 보는 오늘의 일상 영향" : "No military jargon — 3 everyday realities &amp; your calm next step"}</h2>
          <div class="clarity-rows">
            <div class="clarity-row">
              <span class="clarity-row-lbl">${isKo ? "물가 · 에너지" : "Energy &amp; Prices"}</span>
              <span class="clarity-row-val">${escapeHtml(energyLine)}</span>
            </div>
            <div class="clarity-row">
              <span class="clarity-row-lbl">${isKo ? "전력 · 통신" : "Grid &amp; Comms"}</span>
              <span class="clarity-row-val">${escapeHtml(gridLine)}</span>
            </div>
            <div class="clarity-row">
              <span class="clarity-row-lbl">${isKo ? "권장 대비" : "Your Horizon"}</span>
              <span class="clarity-row-val"><strong>${escapeHtml(horizonLine)}</strong></span>
            </div>
          </div>
          <div class="clarity-actions">
            <button type="button" class="btn-chip is-accent" data-jump-readiness>${isKo ? "내 개인 대비 시작하기 (0원부터) →" : "Open Personal Readiness (Start Free) →"}</button>
          </div>
        </article>

        <article class="clarity-card is-echo">
          <div class="clarity-kicker-row">
            <span class="clarity-kicker">${isKo ? "HISTORICAL ECHOES // 역사 속 평행선" : "HISTORICAL ECHOES // CONTEXT OVER PANIC"}</span>
            <span class="clarity-echo-badge">${escapeHtml(echoYear)}</span>
          </div>
          <h3 class="clarity-title">${escapeHtml(echoTitle)}</h3>
          <p class="clarity-echo-text">${escapeHtml(echoBody)}</p>
          <div class="clarity-echo-lesson"><strong>${isKo ? "오늘의 성찰:" : "Citizen Lesson:"}</strong> ${escapeHtml(echoLesson)}</div>
        </article>
      </div>
    `;

    host.querySelector("[data-jump-readiness]")?.addEventListener("click", () => switchTab("prep"));
    host.querySelector("[data-open-manifesto]")?.addEventListener("click", () => openManifestoModal());
  }

  const READINESS_QUICKCHECK_KEY = "ww3-readiness-quickcheck-v1";
  const READINESS_QUICKCHECK_ITEMS = [
    {
      id: "rally",
      pts: 20,
      zeroCost: true,
      labelEn: "Family Rally Point & Out-of-Area Contact",
      labelKo: "가족 비상 집결지 · 원거리 연락인 합의",
      hintEn: "If cell towers fail, everyone knows where to meet.",
      hintKo: "통신이 끊겨도 가족이 모일 1곳과 연락인을 정해둠",
      actionEn: "Write it in 1-minute Offline Card →",
      actionKo: "1분 오프라인 비상 카드에 적기 →",
      jump: "emg-card",
    },
    {
      id: "shelter",
      pts: 15,
      zeroCost: true,
      labelEn: "1 Nearby Shelter Checked",
      labelKo: "내 주변 대피소 1곳 이상 확인",
      hintEn: "Know the closest subway, basement, or public shelter within 10 min.",
      hintKo: "집·직장 반경 10분 내 대피소·지하공간 위치 파악",
      actionEn: "Find Nearby Shelters Now →",
      actionKo: "내 주변 대피소 지금 찾기 →",
      jump: "shelter",
    },
    {
      id: "meds_docs",
      pts: 15,
      zeroCost: true,
      labelEn: "7-Day Meds, ID Copies & Small Cash",
      labelKo: "상비약 · 신분증 사본 · 소액 현금 정리",
      hintEn: "Grouped in one spot so you never scramble during an evacuation or outage.",
      hintKo: "정전·대피 시 바로 챙길 수 있게 한 곳에 모아둠",
      actionEn: "Open $0 Baseline Checklist →",
      actionKo: "비용 0원 체크리스트 열기 →",
      jump: "zero-cost",
    },
    {
      id: "offline_map",
      pts: 15,
      zeroCost: true,
      labelEn: "Offline Map Downloaded / Analog Info",
      labelKo: "오프라인 지도 저장 · 재난 정보 수단",
      hintEn: "Download your city area offline in Maps so GPS still guides you without data.",
      hintKo: "스마트폰 오프라인 지도 저장 또는 비상 라디오 확보",
      actionEn: "Check Grid-Down Protocol →",
      actionKo: "정전·통신마비 대비 보기 →",
      jump: "grid-down",
    },
    {
      id: "water_72h",
      pts: 20,
      zeroCost: false,
      labelEn: "72-Hour Drinking Water at Home",
      labelKo: "72시간(3일) 가정용 식수 확보",
      hintEn: "3L (~0.8 gal) per person per day for 3 days.",
      hintKo: "1인당 하루 3L 기준, 최소 3일치 식수 비축",
      actionEn: "Calculate Exact Family Amount →",
      actionKo: "우리 집 필요량 계산하기 →",
      jump: "planner",
    },
    {
      id: "power_light",
      pts: 15,
      zeroCost: false,
      labelEn: "Charged Power Bank & Dedicated Light",
      labelKo: "보조배터리 충전 · 전용 손전등",
      hintEn: "Keep phone batteries for alerts—use a flashlight or lantern for light.",
      hintKo: "정전 시 스마트폰 배터리를 아끼기 위한 보조전력·조명",
      actionEn: "Review Grid-Down Essentials →",
      actionKo: "정전 대비 필수 항목 보기 →",
      jump: "grid-down",
    },
  ];

  function loadReadinessQuickCheck() {
    try {
      const raw = JSON.parse(localStorage.getItem(READINESS_QUICKCHECK_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function saveReadinessQuickCheck(map) {
    try {
      localStorage.setItem(READINESS_QUICKCHECK_KEY, JSON.stringify(map));
    } catch {}
  }

  function renderReadinessQuickCheck() {
    const host = el("overview-readiness-check");
    if (!host) return;
    const isKo = state.lang === "ko";
    const checks = loadReadinessQuickCheck();
    const score = READINESS_QUICKCHECK_ITEMS.reduce((sum, it) => sum + (checks[it.id] ? it.pts : 0), 0);
    const doneCount = READINESS_QUICKCHECK_ITEMS.filter((it) => checks[it.id]).length;
    const totalCount = READINESS_QUICKCHECK_ITEMS.length;

    const missing = READINESS_QUICKCHECK_ITEMS.filter((it) => !checks[it.id]);
    const nextStep = missing.find((it) => it.zeroCost) || missing[0] || null;

    let tierText = isKo ? "기본 점검 필요" : "BASELINE NEEDED";
    let tierTone = "is-low";
    let calmMsg = isKo
      ? "겁먹을 필요 없습니다. 오늘 돈 한 푼 안 드는 1가지만 체크하면 바로 시작됩니다."
      : "No need to feel overwhelmed. Start with one 2-minute zero-cost check today.";
    if (score >= 100) {
      tierText = isKo ? "준비된 평온 완료" : "PREPARED CALM";
      tierTone = "is-done";
      calmMsg = isKo
        ? "핵심 6가지 기본 대비를 모두 갖추었습니다. 이제 뉴스 피드를 닫고 오늘 하루를 감사히 보내세요."
        : "All 6 core pillars covered. Close the news feed and enjoy your ordinary day with gratitude.";
    } else if (score >= 70) {
      tierText = isKo ? "탄탄한 대비" : "STRONG FOUNDATION";
      tierTone = "is-high";
      calmMsg = isKo
        ? "대부분의 가정보다 훨씬 안정적으로 준비되어 있습니다. 남은 1~2가지만 차분히 마무리하세요."
        : "You are well ahead of most households. Close the last gap at your own pace.";
    } else if (score >= 35) {
      tierText = isKo ? "대비 진행 중" : "BUILDING RESILIENCE";
      tierTone = "is-mid";
      calmMsg = isKo
        ? "좋은 출발입니다. 아래 추천 행동 1가지만 완료해도 정전·재난 시 당황하지 않습니다."
        : "Good momentum. Completing the next step below builds real calm for blackouts or disruptions.";
    }

    host.innerHTML = `
      <div class="rc-card">
        <div class="rc-head">
          <div class="rc-head-copy">
            <span class="rc-kicker">${isKo ? "1-MINUTE READINESS CHECK // 나만의 대비 점수" : "1-MINUTE READINESS CHECK // PERSONAL SCORE"}</span>
            <h2 class="rc-title">${isKo ? "지금 정전이나 위기가 와도 당황하지 않을 수 있나요?" : "How ready is your household for a 72-hour disruption?"}</h2>
            <p class="rc-sub">${escapeHtml(calmMsg)}</p>
          </div>
          <div class="rc-score-box ${tierTone}">
            <div class="rc-score-num">${score}<span>/100</span></div>
            <div class="rc-score-tier">${escapeHtml(tierText)}</div>
            <div class="rc-score-count">${doneCount}/${totalCount} ${isKo ? "완료" : "checked"}</div>
          </div>
        </div>
        <div class="rc-progress-track" role="progressbar" aria-valuenow="${score}" aria-valuemin="0" aria-valuemax="100">
          <div class="rc-progress-fill ${tierTone}" style="width:${score}%"></div>
        </div>
        <div class="rc-grid">
          ${READINESS_QUICKCHECK_ITEMS.map((it) => {
            const checked = Boolean(checks[it.id]);
            return `
              <button type="button" class="rc-item ${checked ? "is-checked" : ""}" data-rc-id="${it.id}" aria-pressed="${checked ? "true" : "false"}">
                <span class="rc-box" aria-hidden="true">${checked ? "✓" : ""}</span>
                <span class="rc-item-body">
                  <span class="rc-item-top">
                    <strong class="rc-item-lbl">${escapeHtml(isKo ? it.labelKo : it.labelEn)}</strong>
                    ${it.zeroCost ? `<span class="rc-zero-pill">${isKo ? "0원" : "$0"}</span>` : `<span class="rc-pts-pill">+${it.pts}</span>`}
                  </span>
                  <span class="rc-item-hint">${escapeHtml(isKo ? it.hintKo : it.hintEn)}</span>
                </span>
              </button>
            `;
          }).join("")}
        </div>
        <div class="rc-prescription">
          ${nextStep
            ? `
              <div class="rc-rx-copy">
                <span class="rc-rx-tag">${nextStep.zeroCost ? (isKo ? "오늘의 0원 최우선 행동" : "TODAY'S #1 ZERO-COST ACTION") : (isKo ? "다음 추천 대비" : "NEXT RECOMMENDED STEP")}</span>
                <strong class="rc-rx-text">${escapeHtml(isKo ? nextStep.labelKo : nextStep.labelEn)}</strong>
              </div>
              <button type="button" class="btn-chip is-accent" id="btn-rc-next-action" data-rc-jump="${nextStep.jump}">${escapeHtml(isKo ? nextStep.actionKo : nextStep.actionEn)}</button>
            `
            : `
              <div class="rc-rx-copy">
                <span class="rc-rx-tag is-done">${isKo ? "준비 완료 · 일상 복귀" : "ALL CORE CHECKS COMPLETE"}</span>
                <strong class="rc-rx-text">${isKo ? "가족 비상 카드를 인쇄해 두면 100% 오프라인까지 완결됩니다." : "Print your 1-page offline emergency card to lock in full blackout readiness."}</strong>
              </div>
              <button type="button" class="btn-chip is-accent" id="btn-rc-next-action" data-rc-jump="emg-card">${isKo ? "오프라인 비상 카드 만들기 →" : "Open Offline Card →"}</button>
            `}
        </div>
      </div>
    `;

    host.querySelectorAll("[data-rc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.rcId;
        const next = { ...loadReadinessQuickCheck() };
        next[id] = !next[id];
        saveReadinessQuickCheck(next);
        renderReadinessQuickCheck();
      });
    });

    host.querySelector("#btn-rc-next-action")?.addEventListener("click", (e) => {
      const target = e.currentTarget.dataset.rcJump;
      if (target === "shelter") {
        const shelterBtn = el("btn-overview-open-shelter");
        if (shelterBtn) { shelterBtn.click(); return; }
      }
      switchTab("prep");
      window.setTimeout(() => {
        if (target === "grid-down") {
          const chip = document.querySelector('#prep-hazard-bar [data-hazard="grid_down"]');
          if (chip) chip.click();
        }
        const scrollId = target === "zero-cost" ? "prep-zero-cost-section" : target === "emg-card" || target === "planner" ? "prep-planner-section" : "prep-hazard-bar";
        const node = el(scrollId);
        if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    });
  }

  function renderReturnToTodayBanner() {
    const host = el("return-to-today-banner");
    if (!host) return;
    const isKo = state.lang === "ko";
    const totalItems = (state.supplies?.items || []).length || 16;
    const ownedCount = state.ownedSupplies ? state.ownedSupplies.size : 0;
    const pct = Math.min(100, Math.round((ownedCount / totalItems) * 100));

    host.innerHTML = `
      <div class="return-today-copy">
        <span class="return-today-kicker">${isKo ? "PREPARED CALM // 오늘의 브리핑 종료" : "PREPARED CALM // DAILY BRIEF COMPLETE"}</span>
        <p class="return-today-text">${
          isKo
            ? `오늘 확인해야 할 핵심은 여기까지입니다. 현재 개인 대비율은 <strong>${pct}%</strong>입니다. 대비는 불안에 머물기 위해서가 아니라, 이제 화면을 끄고 평범한 오늘을 감사히 살아가기 위해 존재합니다.`
            : `You have the essential facts for today. Your current readiness is <strong>${pct}%</strong>. Preparedness does not exist to keep you anxious — close this tab, breathe, and live an ordinary day with gratitude.`
        }</p>
      </div>
      <div class="return-today-actions">
        <button type="button" class="btn-chip is-accent" data-return-prep>${isKo ? `개인 대비 점검 (${pct}%) →` : `Check Readiness (${pct}%) →`}</button>
        <button type="button" class="btn-ghost" data-return-manifesto>${isKo ? "플랫폼 선언문" : "Read Manifesto"}</button>
      </div>
    `;

    host.querySelector("[data-return-prep]")?.addEventListener("click", () => switchTab("prep"));
    host.querySelector("[data-return-manifesto]")?.addEventListener("click", () => openManifestoModal());
  }

  function openManifestoModal() {
    const dlg = el("manifesto-dialog");
    if (!dlg) return;
    const isKo = state.lang === "ko";
    dlg.innerHTML = `
      <div class="manifesto-shell">
        <div class="manifesto-head">
          <div>
            <div class="manifesto-kicker">WHERE IS WW3? // GLOBAL MANIFESTO</div>
            <h2 class="manifesto-title">${isKo ? "긍정적 경고와 준비된 평온" : "Constructive Warning &amp; Prepared Calm"}</h2>
          </div>
          <button type="button" class="btn-ghost" data-close-manifesto aria-label="${isKo ? "닫기" : "Close"}">✕</button>
        </div>

        <blockquote class="manifesto-quote">${
          isKo
            ? "“역사는 경고하지만, 준비된 사람은 당황하지 않는다. 내일을 차분히 대비하고, 평범한 오늘을 더 감사히 살아가자.”"
            : "“History warns us, yet the prepared do not panic. Prepare calmly for tomorrow — so you can live an ordinary today with gratitude.”"
        }</blockquote>

        <div class="manifesto-pillars">
          <div class="manifesto-pillar">
            <strong>${isKo ? "1. 개인의 대비 시대" : "1. Personal Readiness"}</strong>
            <p>${
              isKo
                ? "평화의 시대는 영원하지 않습니다. 전쟁·정전·공급망 단절·자연재난은 국가만의 몫이 아니라 개인과 가족이 차분히 준비해야 할 현실입니다."
                : "Peace is never permanent. Conflict, grid blackouts, supply shocks, and natural disasters require calm household readiness — not just state plans."
            }</p>
          </div>
          <div class="manifesto-pillar">
            <strong>${isKo ? "2. 공포 대신 명료함" : "2. Clarity Over Panic"}</strong>
            <p>${
              isKo
                ? "자극적인 속보로 불안을 키우지 않습니다. 비전문가도 10초 만에 이해하는 사실과 비용 0원부터 시작하는 실전 대비를 제공합니다."
                : "We never monetize fear or doomscrolling. We translate complex global signals into plain language and zero-cost first steps anyone can take."
            }</p>
          </div>
          <div class="manifesto-pillar">
            <strong>${isKo ? "3. 오늘을 충실히" : "3. Return to Today"}</strong>
            <p>${
              isKo
                ? "대비를 끝낸 사람만이 불안에서 자유로워집니다. 확인이 끝났다면 화면을 닫고 사랑하는 사람들과 평범한 오늘을 온전히 살아가세요."
                : "Readiness buys peace of mind. Check the essentials, strengthen your baseline, then close the screen and appreciate an ordinary day."
            }</p>
          </div>
        </div>

        <div class="manifesto-foot">
          <span class="arsenal-source-txt">${isKo ? "전 세계 모든 시민을 위한 All-Hazards 민간 대비 OS" : "Built for everyday citizens worldwide · All-Hazards Readiness OS"}</span>
          <button type="button" class="btn-chip is-accent" data-manifesto-go-prep>${isKo ? "개인 대비 시작하기 →" : "Start Personal Readiness →"}</button>
        </div>
      </div>
    `;

    dlg.querySelector("[data-close-manifesto]")?.addEventListener("click", () => dlg.close());
    dlg.querySelector("[data-manifesto-go-prep]")?.addEventListener("click", () => {
      dlg.close();
      switchTab("prep");
    });
    if (!dlg.open) dlg.showModal();
  }

  const PREP_ZERO_COST_ACTIONS = [
    {
      id: "zc_rally",
      title_en: "Family Rally Point & Out-of-Area Contact",
      title_ko: "가족 집결지 & 원거리 비상연락망 합의",
      desc_en: "Pick 1 local meeting spot and 1 out-of-state/region contact in case local cell towers go down.",
      desc_ko: "로컬 통신망 마비 시 모일 1차·2차 집결지와 타 지역 비상 연락인 1명을 가족과 미리 합의하세요.",
    },
    {
      id: "zc_shelter",
      title_en: "Verify Your Nearest Underground Shelter",
      title_ko: "내 주변 가장 가까운 대피소 사전 확인",
      desc_en: "Know the 5-minute walking route to your nearest subway, basement, or designated civil shelter.",
      desc_ko: "자택·직장에서 도보 5~10분 내 지하철역·지하 대피소 위치를 미리 눈으로 확인해 두세요.",
      action: "shelter",
    },
    {
      id: "zc_offline_docs",
      title_en: "Offline City Map & Critical Document Scans",
      title_ko: "오프라인 지도 저장 & 중요 서류 사본 확보",
      desc_en: "Download your city offline in Google/Apple Maps and keep ID, passport, and medical copies.",
      desc_ko: "스마트폰 오프라인 지도를 내려받고 신분증·여권·처방전 사본을 암호화 보관 및 출력해 두세요.",
    },
    {
      id: "zc_blackout_10m",
      title_en: "10-Minute Grid Blackout Routine",
      title_ko: "정전·단수 첫 10분 행동 요령 숙지",
      desc_en: "Locate water/gas shutoff valves, unplug surge-sensitive electronics, and keep fridge doors closed.",
      desc_ko: "수도·가스 차단 밸브 위치를 확인하고, 정전 시 냉장고 개폐 최소화 및 배터리 절약 모드를 전환하세요.",
    },
    {
      id: "zc_meds_cash",
      title_en: "7-Day Medications & Modest Small Bills",
      title_ko: "상비약 7일분 정리 & 소액 현금 비치",
      desc_en: "Rotate essential prescriptions and keep small-denomination bills ready if card networks fail.",
      desc_ko: "복용 중인 처방약·상비약 유통기한을 점검하고 결제망 마비에 대비해 소액 현금을 따로 보관하세요.",
    },
  ];

  const PREP_HAZARD_SCENARIOS = [
    {
      id: "ALL",
      label_en: "ALL HAZARDS (16)",
      label_ko: "전체 위기 (16)",
      item_ids: [],
    },
    {
      id: "grid_down",
      label_en: "GRID DOWN · BLACKOUT",
      label_ko: "정전 · 통신 마비",
      item_ids: ["power_bank", "led_lantern", "crank_radio", "solar_panel", "offline_map_card", "emergency_cash"],
    },
    {
      id: "supply_shock",
      label_en: "SUPPLY SHOCK · 14–60D",
      label_ko: "물류 · 공급망 단절",
      item_ids: ["bottled_water", "shelf_food", "water_filter", "water_tabs", "camp_stove", "personal_meds_warmth"],
    },
    {
      id: "natural_disaster",
      label_en: "NATURAL DISASTER",
      label_ko: "지진 · 태풍 · 자연재난",
      item_ids: ["gobag_pack", "ifa_kit", "doc_pouch", "bottled_water", "led_lantern", "offline_map_card", "personal_meds_warmth"],
    },
    {
      id: "conflict_cbrn",
      label_en: "CONFLICT · CBRN",
      label_ko: "무력 충돌 · 화생방",
      item_ids: ["respirator_mask", "gobag_pack", "ifa_kit", "crank_radio", "water_filter", "doc_pouch", "emergency_cash"],
    },
  ];

  function getPrepHazardById(id) {
    return PREP_HAZARD_SCENARIOS.find((h) => h.id === id) || null;
  }

  function loadZeroCostDoneSet() {
    if (state.zeroCostDone instanceof Set) return state.zeroCostDone;
    try {
      const raw = JSON.parse(localStorage.getItem(PREP_ZERO_COST_KEY) || "[]");
      state.zeroCostDone = new Set(Array.isArray(raw) ? raw : []);
    } catch {
      state.zeroCostDone = new Set();
    }
    return state.zeroCostDone;
  }

  function saveZeroCostDoneSet() {
    try {
      localStorage.setItem(PREP_ZERO_COST_KEY, JSON.stringify(Array.from(loadZeroCostDoneSet())));
    } catch {}
  }

  function renderPrepZeroCostSection() {
    const host = el("prep-zero-cost-section");
    if (!host) return;
    const isKo = state.lang === "ko";
    const doneSet = loadZeroCostDoneSet();
    const doneCount = PREP_ZERO_COST_ACTIONS.filter((a) => doneSet.has(a.id)).length;
    const total = PREP_ZERO_COST_ACTIONS.length;

    host.innerHTML = `
      <div class="zero-cost-head">
        <div>
          <div class="zero-cost-kicker">${isKo ? "PHASE 01 // 비용 0원 기본 대비 (오늘 당장 시작)" : "PHASE 01 // ZERO-COST BASELINE (START TODAY FOR $0)"}</div>
          <h2 class="zero-cost-title">${isKo ? "물건을 사기 전에 먼저 끝내는 5가지 핵심 준비" : "5 essential steps before you spend a single dollar"}</h2>
          <p class="zero-cost-sub">${isKo ? "전쟁·정전·지진·태풍 어느 상황에서나 당황하지 않게 만드는 가장 효과적인 기본기입니다." : "The highest-impact habits that keep any household calm during blackouts, storms, supply shocks, or conflict."}</p>
        </div>
        <span class="zero-cost-progress">${doneCount} / ${total} ${isKo ? "완료" : "DONE"}</span>
      </div>
      <div class="zero-cost-grid">
        ${PREP_ZERO_COST_ACTIONS.map((act) => {
          const done = doneSet.has(act.id);
          return `
            <article class="zero-cost-card${done ? " is-done" : ""}">
              <label class="zero-cost-check">
                <input type="checkbox" data-zero-cost-id="${escapeHtml(act.id)}" ${done ? "checked" : ""} />
                <span>${escapeHtml(isKo ? act.title_ko : act.title_en)}</span>
              </label>
              <p class="zero-cost-desc">${escapeHtml(isKo ? act.desc_ko : act.desc_en)}</p>
              ${act.action === "shelter" ? `<button type="button" class="zero-cost-action-link" data-zc-open-shelter>${isKo ? "주변 대피소 지도 열기 →" : "Open Nearby Shelters Map →"}</button>` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `;

    host.querySelectorAll("[data-zero-cost-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.zeroCostId;
        if (!id) return;
        const set = loadZeroCostDoneSet();
        if (cb.checked) set.add(id);
        else set.delete(id);
        saveZeroCostDoneSet();
        renderPrepZeroCostSection();
      });
    });

    host.querySelector("[data-zc-open-shelter]")?.addEventListener("click", () => {
      document.querySelector('[data-prep-view="shelter"]')?.click();
    });
  }

  function renderPrepHazardBar() {
    const host = el("prep-hazard-bar");
    if (!host) return;
    const isKo = state.lang === "ko";
    const active = state.prepHazardFilter || "ALL";
    host.innerHTML = PREP_HAZARD_SCENARIOS.map((hz) => `
      <button type="button" class="prep-hazard-chip${active === hz.id ? " is-active" : ""}" data-prep-hazard="${escapeHtml(hz.id)}">
        ${escapeHtml(isKo ? hz.label_ko : hz.label_en)}
      </button>
    `).join("");

    host.querySelectorAll("[data-prep-hazard]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.prepHazard || "ALL";
        state.prepHazardFilter = next;
        if (next !== "ALL") state.prepLoadoutPack = null;
        renderSurvivalPrep();
      });
    });
  }

  function detectDefaultUnit() {
    try {
      const navLang = String(navigator.language || "").toLowerCase();
      if (navLang === "en-us" || navLang.endsWith("-us")) return "us";
    } catch {}
    return "metric";
  }

  function loadPlannerState() {
    if (state.prepPlanner) return state.prepPlanner;
    const fallbackUnit = detectDefaultUnit();
    try {
      const saved = JSON.parse(localStorage.getItem(PREP_PLANNER_KEY) || "null");
      state.prepPlanner = {
        people: Math.min(8, Math.max(1, Number(saved?.people) || 2)),
        horizon: [3, 14, 60].includes(Number(saved?.horizon)) ? Number(saved.horizon) : 3,
        housing: saved?.housing === "house" ? "house" : "apartment",
        unit: saved?.unit === "us" || saved?.unit === "metric" ? saved.unit : fallbackUnit,
      };
    } catch {
      state.prepPlanner = { people: 2, horizon: 3, housing: "apartment", unit: fallbackUnit };
    }
    return state.prepPlanner;
  }

  function savePlannerState(pl) {
    const normalized = {
      people: Math.min(8, Math.max(1, Number(pl?.people) || 2)),
      horizon: [3, 14, 60].includes(Number(pl?.horizon)) ? Number(pl.horizon) : 3,
      housing: pl?.housing === "house" ? "house" : "apartment",
      unit: pl?.unit === "us" ? "us" : "metric",
    };
    state.prepPlanner = normalized;
    state.prepHouseholdSize = normalized.people;
    try {
      localStorage.setItem(PREP_PLANNER_KEY, JSON.stringify(normalized));
      localStorage.setItem(PREP_HOUSEHOLD_KEY, String(normalized.people));
    } catch {}
    return normalized;
  }

  function syncHouseholdProfile(patch) {
    const cur = loadPlannerState();
    savePlannerState({ ...cur, ...(patch || {}) });
    renderUnifiedHouseholdBar();
    renderPrepPlannerSection();
    if (typeof renderSurvivalPrep === "function" && state.supplies) {
      renderSurvivalPrep();
    }
  }

  function renderUnifiedHouseholdBar() {
    const host = el("prep-profile-summary-bar");
    if (!host) return;
    const isKo = state.lang === "ko";
    const pl = loadPlannerState();
    const waterLiters = pl.people * pl.horizon * 3;
    const waterLabel = pl.unit === "us"
      ? `${Math.ceil(waterLiters / 3.785)} gal`
      : `${waterLiters}L`;
    const kcalTotal = (pl.people * pl.horizon * 2000).toLocaleString();
    const sheltersCount = loadSavedSheltersForCard().length;
    const peopleOpts = [1, 2, 4, 6];
    const horizonOpts = [
      { d: 3, label: "72h" },
      { d: 14, label: "14d" },
      { d: 60, label: "60d" },
    ];

    host.innerHTML = `
      <div class="prep-prof-top">
        <div class="prep-prof-title-wrap">
          <span class="prep-prof-kicker">${isKo ? "통합 가구 대비 프로필" : "UNIFIED HOUSEHOLD PROFILE"}</span>
          <span class="prep-prof-sync-pill">${isKo ? "플래너 · 키트 · 비상카드 자동 연동" : "Synced: Planner · Kit · Crisis Card"}</span>
        </div>
        <div class="prep-prof-metrics">
          <span class="prep-prof-metric">${isKo ? "식수" : "Water"}: <strong>${waterLabel}</strong></span>
          <span class="prep-prof-metric">${isKo ? "열량" : "Energy"}: <strong>${kcalTotal} kcal</strong></span>
          <span class="prep-prof-metric">${isKo ? "저장 대피소" : "Shelters"}: <strong>${sheltersCount}/3</strong></span>
          <button type="button" class="btn-crisis-mode" id="btn-prof-open-crisis">
            <svg class="tac-ico" aria-hidden="true"><use href="#ico-shield"/></svg>
            <span>${isKo ? "위기 모드" : "CRISIS MODE"}</span>
          </button>
        </div>
      </div>
      <div class="prep-prof-controls">
        <div class="prep-prof-group" role="group" aria-label="Household size">
          <span class="prep-prof-label">${isKo ? "가구 인원" : "Household"}</span>
          ${peopleOpts.map((n) => `<button type="button" class="prep-prof-btn ${pl.people === n ? "is-active" : ""}" data-uprof-people="${n}">${isKo ? `${n}인` : `${n}P`}</button>`).join("")}
        </div>
        <div class="prep-prof-group" role="group" aria-label="Target horizon">
          <span class="prep-prof-label">${isKo ? "목표 기간" : "Horizon"}</span>
          ${horizonOpts.map((h) => `<button type="button" class="prep-prof-btn ${pl.horizon === h.d ? "is-active" : ""}" data-uprof-horizon="${h.d}">${h.label}</button>`).join("")}
        </div>
        <div class="prep-prof-group" role="group" aria-label="Housing type">
          <span class="prep-prof-label">${isKo ? "주거 형태" : "Housing"}</span>
          <button type="button" class="prep-prof-btn ${pl.housing === "apartment" ? "is-active" : ""}" data-uprof-housing="apartment">${isKo ? "아파트/공동" : "Apt"}</button>
          <button type="button" class="prep-prof-btn ${pl.housing === "house" ? "is-active" : ""}" data-uprof-housing="house">${isKo ? "단독주택" : "House"}</button>
        </div>
      </div>
    `;

    host.querySelectorAll("[data-uprof-people]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ people: Number(btn.dataset.uprofPeople) || 2 }));
    });
    host.querySelectorAll("[data-uprof-horizon]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ horizon: Number(btn.dataset.uprofHorizon) || 3 }));
    });
    host.querySelectorAll("[data-uprof-housing]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ housing: btn.dataset.uprofHousing === "house" ? "house" : "apartment" }));
    });
    host.querySelector("#btn-prof-open-crisis")?.addEventListener("click", () => openCrisisMode());
  }

  function loadSavedSheltersForCard() {
    try {
      const raw = JSON.parse(localStorage.getItem("ww3_saved_shelters_v1") || "[]");
      return Array.isArray(raw) ? raw.slice(0, 3).filter((s) => s && s.name) : [];
    } catch {
      return [];
    }
  }

  function formatSavedSheltersLine(list) {
    return list
      .map((s) => {
        const loc = s.address ? s.address : Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)) ? `${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}` : "";
        return loc ? `${s.name} (${loc})` : s.name;
      })
      .join(" / ");
  }

  function loadEmergencyCardData() {
    const savedShelters = loadSavedSheltersForCard();
    const autoShelter = savedShelters.length ? formatSavedSheltersLine(savedShelters) : "";
    try {
      const raw = JSON.parse(localStorage.getItem(PREP_EMG_CARD_KEY) || "null");
      return {
        household: String(raw?.household || ""),
        rallyLocal: String(raw?.rallyLocal || ""),
        rallyFar: String(raw?.rallyFar || ""),
        outContact: String(raw?.outContact || ""),
        shelterNote: String(raw?.shelterNote || autoShelter),
        medicalNote: String(raw?.medicalNote || ""),
      };
    } catch {
      return { household: "", rallyLocal: "", rallyFar: "", outContact: "", shelterNote: autoShelter, medicalNote: "" };
    }
  }

  function saveEmergencyCardData(card) {
    try {
      localStorage.setItem(PREP_EMG_CARD_KEY, JSON.stringify(card));
    } catch {}
  }

  function printOfflineEmergencyCard(card, planner, isKo) {
    const win = window.open("", "_blank", "width=760,height=900");
    if (!win) {
      window.print();
      return;
    }
    const horizonLabel = planner.horizon === 3 ? (isKo ? "72시간 (3일)" : "72 Hours (3 Days)") : planner.horizon === 14 ? (isKo ? "14일 (2주)" : "14 Days") : (isKo ? "60일 (2개월)" : "60 Days");
    const waterL = planner.horizon === 60 ? planner.people * 14 * 3 : planner.people * planner.horizon * 3;
    const waterGal = (waterL * 0.264172).toFixed(1);
    const waterDisplay = planner.unit === "us" ? `${waterGal} gal (${waterL}L)` : `${waterL}L (${waterGal} gal)`;
    const foodKcal = (planner.people * planner.horizon * 2000).toLocaleString();
    const esc = escapeHtml;
    const html = `<!doctype html><html lang="${isKo ? "ko" : "en"}"><head><meta charset="utf-8"><title>${isKo ? "가족 오프라인 비상 카드" : "Family Offline Emergency Card"}</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;color:#111;background:#fff;padding:24px;max-width:680px;margin:0 auto;line-height:1.5}
      .card{border:2px solid #111;border-radius:10px;padding:20px}
      .kicker{font-family:monospace;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#444}
      h1{margin:4px 0 12px;font-size:20px;border-bottom:2px solid #111;padding-bottom:8px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
      .box{border:1px solid #bbb;border-radius:6px;padding:8px 10px}
      .lbl{font-size:10px;font-family:monospace;text-transform:uppercase;color:#555;display:block;margin-bottom:2px}
      .val{font-size:13px;font-weight:700}
      .steps{border-top:1px dashed #999;padding-top:12px;font-size:12px}
      .steps ol{margin:6px 0 0 18px;padding:0}
      .foot{margin-top:14px;font-size:11px;color:#555;display:flex;justify-content:space-between}
      @media print{body{padding:0}.no-print{display:none}}
    </style></head><body>
    <div class="card">
      <div class="kicker">WHERE IS WW3? // ALL-HAZARDS OFFLINE FAMILY CARD</div>
      <h1>${esc(card.household || (isKo ? "우리 가족 비상 프로토콜 카드" : "Household Emergency Protocol Card"))}</h1>
      <div class="grid">
        <div class="box"><span class="lbl">${isKo ? "1차 집결지 (도보권)" : "PRIMARY RALLY POINT (LOCAL)"}</span><span class="val">${esc(card.rallyLocal || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "2차 집결지 (광역)" : "SECONDARY RALLY POINT (OUT-OF-AREA)"}</span><span class="val">${esc(card.rallyFar || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "원거리 비상 연락인" : "OUT-OF-AREA EMERGENCY CONTACT"}</span><span class="val">${esc(card.outContact || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "가까운 대피소 / 지하공간" : "NEAREST SHELTER / BASEMENT"}</span><span class="val">${esc(card.shelterNote || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "목표 대비 기준" : "READINESS TARGET"}</span><span class="val">${planner.people}${isKo ? "인" : "P"} · ${esc(horizonLabel)} · ${esc(waterDisplay)} / ${foodKcal} kcal</span></div>
        <div class="box"><span class="lbl">${isKo ? "필수 의료 / 알레르기 메모" : "CRITICAL MEDICAL / ALLERGIES"}</span><span class="val">${esc(card.medicalNote || (isKo ? "특이사항 없음" : "None listed"))}</span></div>
      </div>
      ${(() => {
        const saved = loadSavedSheltersForCard();
        if (!saved.length) return "";
        return `<div class="box" style="margin-bottom:12px"><span class="lbl">${isKo ? "저장된 오프라인 대피소 (GPS 좌표)" : "SAVED OFFLINE SHELTERS (GPS COORDINATES)"}</span><div style="font-size:12px;margin-top:4px">${saved
          .map((s, idx) => `<div><strong>${idx + 1}. ${esc(s.name)}</strong>${s.address ? ` — ${esc(s.address)}` : ""} <span style="font-family:monospace;color:#444">(${Number(s.lat).toFixed(5)}, ${Number(s.lng).toFixed(5)})</span></div>`)
          .join("")}</div></div>`;
      })()}
      <div class="steps">
        <strong>${isKo ? "정전 · 통신 두절 시 첫 10분 프로토콜" : "FIRST 10 MINUTES — BLACKOUT / COMMS OUTAGE PROTOCOL"}</strong>
        <ol>
          <li>${isKo ? "당황하지 말고 가족 안전 확인 후, 휴대폰을 저전력·비행기 모드로 전환해 배터리를 보존합니다." : "Stay calm, check household safety, and switch phones to Low Power Mode to preserve battery."}</li>
          <li>${isKo ? "문자(SMS)는 음성 통화보다 복구율이 높습니다. 원거리 비상 연락인에게 위치와 상태만 짧게 보냅니다." : "Use SMS instead of voice calls — text your status and location to your out-of-area contact."}</li>
          <li>${isKo ? "가스·전기 차단 상태를 확인하고, FM 재난 라디오로 공식 안내를 청취합니다." : "Check gas/water shutoffs if shaking or leaks occur, and tune an analog FM/NOAA radio for official alerts."}</li>
          <li>${isKo ? "실내 대기가 안전하면 냉장고 문을 닫아두고(4~24시간 보냉), 대피 명령 시 Go-Bag과 서류 파우치만 들고 1차 집결지로 이동합니다." : "Keep fridge doors closed if sheltering in place; if evacuating, take Go-Bag and document pouch to Primary Rally Point."}</li>
        </ol>
      </div>
      <div class="foot">
        <span>${isKo ? "100% 로컬 생성 · 서버 미저장" : "100% Generated Locally · Zero Server Storage"}</span>
        <span>${isKo ? "준비된 사람은 당황하지 않습니다." : "Prepare calmly — live today with gratitude."}</span>
      </div>
    </div>
    <p class="no-print" style="margin-top:14px;text-align:center"><button onclick="window.print()" style="padding:8px 18px;font-weight:700;cursor:pointer">${isKo ? "인쇄 / PDF 저장" : "Print / Save as PDF"}</button></p>
    </body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function renderPrepPlannerSection() {
    renderUnifiedHouseholdBar();
    const host = el("prep-planner-section");
    if (!host) return;
    const isKo = state.lang === "ko";
    const pl = loadPlannerState();
    const card = loadEmergencyCardData();

    const isUsUnit = pl.unit === "us";
    const waterStoredDays = pl.horizon === 60 ? 14 : pl.horizon;
    const waterL = pl.people * waterStoredDays * 3;
    const waterGal = (waterL * 0.264172).toFixed(1);
    const waterPrimary = isUsUnit ? `${waterGal} gal (${waterL} L)` : `${waterL} L (${waterGal} gal)`;
    const totalKcal = pl.people * pl.horizon * 2000;
    const powerMah = pl.horizon === 3 ? pl.people * 10000 : pl.people * 20000;
    const waterNote = pl.horizon === 60
      ? (isKo ? "14일분 병입 저장 + 멤브레인 정수필터·정수알약 필수 병행" : "Store 14d bottled + pair with membrane filter & purification tabs")
      : isUsUnit
        ? (isKo ? "FEMA 권장 ~0.8–1 gal(3L)/인/일 기준 (음용 + 위생)" : "FEMA-aligned ~0.8–1 gal (3L)/person/day for drinking & hygiene")
        : (isKo ? "스웨덴 MSB·독일 BBK 기준 1인 1일 3L (음용 2L + 위생 1L)" : "MSB/BBK standard: 3L (~0.8 gal) per person/day");
    const foodNote = pl.horizon === 60
      ? (isKo ? "장기보관 건조식량 + 통조림·곡물 순환 비축(FIFO)" : "Rotating pantry staples + freeze-dried / canned reserves")
      : (isKo ? "1인 1일 2,000 kcal · 비조리/간편식 우선" : "2,000 kcal/person/day · prioritize no-cook calories");
    const powerVal = pl.horizon === 60
      ? (isKo ? `${(powerMah / 1000).toFixed(0)}k mAh + 40W 태양광` : `${(powerMah / 1000).toFixed(0)}k mAh + 40W Solar`)
      : `${(powerMah / 1000).toFixed(0)},000 mAh`;
    const powerNote = pl.horizon === 3
      ? (isKo ? "USB-C PD(100–240V 프리볼트) 보조배터리 + LED 랜턴 + FM/NOAA 라디오" : "100–240V USB-C PD power bank + LED lantern + FM/NOAA radio")
      : (isKo ? "자가발전 라디오 + 접이식 태양광 패널 (전압 무관 USB-C 출력 권장)" : "Crank radio + foldable USB-C solar panel (works on 110V US & 220–240V EU/KR)");
    const housingAdvice = pl.housing === "apartment"
      ? (isKo
          ? "아파트/도시 거주 포인트: 엘리베이터 정지 시 계단 대피용 72h Go-Bag을 현관 근처에 두고, 60일 물량은 좁은 공간에 맞는 정수 필터·압축 식량 위주로 구성하세요. (글로벌 전압 팁: 100–240V USB-C PD 충전기·AA/AAA 호환 장비 권장)"
          : "Apartment / Urban Focus: Keep a grab-and-go 72h pack near the exit for stairwell evacuation, and rely on compact water filtration + no-cook calories. (Global Power Tip: pick 100–240V USB-C PD gear + AA/AAA backup—works across 110V US/JP & 220–240V EU/KR.)")
      : (isKo
          ? "단독주택/교외 거주 포인트: 수도·가스 메인 밸브 차단 공구를 확보하고, 야외 태양광 패널 전개 및 다주간 순환 팬트리 비축 공간으로 활용하세요. (글로벌 전압 팁: 100–240V USB-C PD 충전기·파워뱅크 표준화 권장)"
          : "House / Suburban Focus: Keep main gas/water shutoff tools accessible, set up outdoor solar charging clearance, and build a rotating multi-week pantry. (Global Power Tip: standardize on 100–240V USB-C PD chargers across 110V & 220–240V regions.)");

    const horizonLabel = pl.horizon === 3 ? (isKo ? "72시간 (3일)" : "72 Hours (3d)") : pl.horizon === 14 ? (isKo ? "14일 (2주)" : "14 Days") : (isKo ? "60일 (2개월)" : "60 Days");

    host.innerHTML = `
      <div class="planner-split">
        <div class="planner-panel">
          <div>
            <div class="planner-kicker">${isKo ? "FAMILY READINESS CALCULATOR // 72H · 14D · 60D 생존 설계기" : "FAMILY READINESS CALCULATOR // 72H · 14D · 60D PLANNER"}</div>
            <h3 class="planner-title">${isKo ? "우리 집 조건에 맞는 정확한 생존 수량 계산" : "Exact household water, food &amp; power targets in 10 seconds"}</h3>
          </div>

          <div class="planner-controls">
            <div class="planner-ctrl-group">
              <span class="planner-ctrl-lbl">${isKo ? "가구 인원" : "HOUSEHOLD"}</span>
              <div class="planner-pill-row">
                ${[1, 2, 3, 4, 5, 6].map((n) => `<button type="button" class="planner-pill${pl.people === n ? " is-active" : ""}" data-pl-people="${n}">${n}${n === 6 ? "+" : ""}${isKo ? "인" : "P"}</button>`).join("")}
              </div>
            </div>
            <div class="planner-ctrl-group">
              <span class="planner-ctrl-lbl">${isKo ? "목표 기간" : "HORIZON"}</span>
              <div class="planner-pill-row">
                <button type="button" class="planner-pill${pl.horizon === 3 ? " is-active" : ""}" data-pl-horizon="3">${isKo ? "72시간 (기본)" : "72h Baseline"}</button>
                <button type="button" class="planner-pill${pl.horizon === 14 ? " is-active" : ""}" data-pl-horizon="14">${isKo ? "14일 (자택대기)" : "14d Buffer"}</button>
                <button type="button" class="planner-pill${pl.horizon === 60 ? " is-active" : ""}" data-pl-horizon="60">${isKo ? "60일 (장기자립)" : "60d Resilience"}</button>
              </div>
            </div>
            <div class="planner-ctrl-group">
              <span class="planner-ctrl-lbl">${isKo ? "주거 형태" : "HOUSING"}</span>
              <div class="planner-pill-row">
                <button type="button" class="planner-pill${pl.housing === "apartment" ? " is-active" : ""}" data-pl-housing="apartment">${isKo ? "아파트 · 도시" : "Apartment / Urban"}</button>
                <button type="button" class="planner-pill${pl.housing === "house" ? " is-active" : ""}" data-pl-housing="house">${isKo ? "단독주택 · 교외" : "House / Suburban"}</button>
              </div>
            </div>
            <div class="planner-ctrl-group">
              <span class="planner-ctrl-lbl">${isKo ? "단위 표준" : "UNITS"}</span>
              <div class="planner-pill-row">
                <button type="button" class="planner-pill${!isUsUnit ? " is-active" : ""}" data-pl-unit="metric">Metric (L · °C)</button>
                <button type="button" class="planner-pill${isUsUnit ? " is-active" : ""}" data-pl-unit="us">US (gal · °F)</button>
              </div>
            </div>
          </div>

          <div class="planner-metrics">
            <div class="planner-metric-box">
              <span class="planner-metric-lbl">${isKo ? "식수 · 위생수" : "WATER RESERVE"}</span>
              <strong class="planner-metric-val">${escapeHtml(waterPrimary)}</strong>
              <span class="planner-metric-note">${escapeHtml(waterNote)}</span>
            </div>
            <div class="planner-metric-box">
              <span class="planner-metric-lbl">${isKo ? "비상 식량 열량" : "FOOD ENERGY"}</span>
              <strong class="planner-metric-val">${totalKcal.toLocaleString()} kcal</strong>
              <span class="planner-metric-note">${escapeHtml(foodNote)}</span>
            </div>
            <div class="planner-metric-box">
              <span class="planner-metric-lbl">${isKo ? "비상 전력 · 통신" : "BACKUP POWER"}</span>
              <strong class="planner-metric-val">${escapeHtml(powerVal)}</strong>
              <span class="planner-metric-note">${escapeHtml(powerNote)}</span>
            </div>
            <div class="planner-metric-box">
              <span class="planner-metric-lbl">${isKo ? "표준 기준" : "STANDARD"}</span>
              <strong class="planner-metric-val">${escapeHtml(horizonLabel)}</strong>
              <span class="planner-metric-note">${isKo ? "FEMA · 스웨덴 MSB · 독일 BBK 복합위기 기준" : "Aligned with FEMA / Swedish MSB / German BBK"}</span>
            </div>
          </div>

          <div class="planner-advice">${escapeHtml(housingAdvice)}</div>

          <div class="planner-actions">
            <button type="button" class="btn-chip is-accent" id="btn-copy-family-plan">${isKo ? "우리 집 계획표 복사 (가족 공유용)" : "Copy Household Plan"}</button>
            <button type="button" class="btn-chip" id="btn-share-plan-warroom">${isKo ? "워룸 라운지에 공유 →" : "Share to War Room →"}</button>
            <button type="button" class="btn-chip" id="btn-share-readiness-card">${isKo ? "공유 카드 링크 복사" : "Copy Share Card Link"}</button>
            <a class="btn-ghost" id="btn-preview-readiness-card" target="_blank" rel="noopener noreferrer" href="/api/og?mode=readiness&amp;p=${pl.people}&amp;d=${pl.horizon}&amp;h=${pl.housing}">${isKo ? "카드 이미지 보기 ↗" : "View Card PNG ↗"}</a>
          </div>
        </div>

        <div class="planner-panel">
          <div>
            <div class="planner-kicker">${isKo ? "OFFLINE EMERGENCY CARD // 가족 비상 카드 생성기" : "OFFLINE EMERGENCY CARD // LOCAL-ONLY PRINTABLE"}</div>
            <h3 class="planner-title">${isKo ? "통신 두절 대비 1장짜리 비상 카드 (인쇄 · PDF)" : "1-page printable card for blackouts &amp; evacuations"}</h3>
            <span class="emg-privacy-note">${isKo ? "🔒 100% 브라우저 로컬 저장 · 서버로 절대 전송되지 않습니다" : "🔒 100% Local Browser Storage · Never sent to any server"}</span>
          </div>

          <div class="emg-form-grid">
            <div class="emg-field is-full">
              <label for="emg-household">${isKo ? "가족 / 가구 이름 (선택)" : "HOUSEHOLD NAME (OPTIONAL)"}</label>
              <input id="emg-household" type="text" value="${escapeHtml(card.household)}" placeholder="${isKo ? "예: 우리 가족 비상 카드" : "e.g., Smith Family Protocol"}" />
            </div>
            <div class="emg-field">
              <label for="emg-rally-local">${isKo ? "1차 집결지 (도보권)" : "PRIMARY RALLY (LOCAL)"}</label>
              <input id="emg-rally-local" type="text" value="${escapeHtml(card.rallyLocal)}" placeholder="${isKo ? "예: 동네 공원 정문" : "e.g., Central Park North Gate"}" />
            </div>
            <div class="emg-field">
              <label for="emg-rally-far">${isKo ? "2차 집결지 (광역)" : "SECONDARY RALLY (FAR)"}</label>
              <input id="emg-rally-far" type="text" value="${escapeHtml(card.rallyFar)}" placeholder="${isKo ? "예: 외곽 친척 자택" : "e.g., Out-of-city relative home"}" />
            </div>
            <div class="emg-field">
              <label for="emg-contact">${isKo ? "원거리 비상 연락인" : "OUT-OF-AREA CONTACT"}</label>
              <input id="emg-contact" type="text" value="${escapeHtml(card.outContact)}" placeholder="${isKo ? "이름 · 연락처" : "Name &amp; Phone"}" />
            </div>
            <div class="emg-field">
              <label for="emg-shelter">${isKo ? "가까운 대피소 메모" : "NEAREST SHELTER"}</label>
              <input id="emg-shelter" type="text" value="${escapeHtml(card.shelterNote)}" placeholder="${isKo ? "예: OO역 지하 2층" : "e.g., Metro Station B2"}" />
              ${(() => {
                const saved = loadSavedSheltersForCard();
                return saved.length
                  ? `<button type="button" class="link-btn" id="btn-sync-saved-shelters" style="margin-top:4px;font-size:11px">${isKo ? `저장된 내 대피소 ${saved.length}곳 자동 채우기 ↻` : `Sync ${saved.length} saved shelter(s) ↻`}</button>`
                  : `<button type="button" class="link-btn" id="btn-open-shelter-from-card" style="margin-top:4px;font-size:11px">${isKo ? "주변 대피소 지도에서 저장하기 →" : "Find & save nearby shelters →"}</button>`;
              })()}
            </div>
            <div class="emg-field is-full">
              <label for="emg-medical">${isKo ? "필수 복용약 / 알레르기" : "CRITICAL MEDS / ALLERGIES"}</label>
              <input id="emg-medical" type="text" value="${escapeHtml(card.medicalNote)}" placeholder="${isKo ? "예: 혈액형, 알레르기, 필수 처방약" : "e.g., Blood type, allergies, key meds"}" />
            </div>
          </div>

          <div class="planner-actions">
            <button type="button" class="btn-chip is-accent" id="btn-print-emg-card">${isKo ? "비상 카드 인쇄 / PDF 저장 →" : "Print / Save PDF Card →"}</button>
            <button type="button" class="btn-ghost" id="btn-clear-emg-card">${isKo ? "로컬 기록 지우기" : "Clear Local Data"}</button>
          </div>
        </div>
      </div>
    `;

    host.querySelectorAll("[data-pl-people]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ people: Number(btn.dataset.plPeople) || 2 }));
    });
    host.querySelectorAll("[data-pl-horizon]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ horizon: Number(btn.dataset.plHorizon) || 3 }));
    });
    host.querySelectorAll("[data-pl-housing]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ housing: btn.dataset.plHousing === "house" ? "house" : "apartment" }));
    });
    host.querySelectorAll("[data-pl-unit]").forEach((btn) => {
      btn.addEventListener("click", () => syncHouseholdProfile({ unit: btn.dataset.plUnit === "us" ? "us" : "metric" }));
    });

    const readFormCard = () => ({
      household: host.querySelector("#emg-household")?.value || "",
      rallyLocal: host.querySelector("#emg-rally-local")?.value || "",
      rallyFar: host.querySelector("#emg-rally-far")?.value || "",
      outContact: host.querySelector("#emg-contact")?.value || "",
      shelterNote: host.querySelector("#emg-shelter")?.value || "",
      medicalNote: host.querySelector("#emg-medical")?.value || "",
    });
    host.querySelectorAll(".emg-field input").forEach((inp) => {
      inp.addEventListener("input", () => saveEmergencyCardData(readFormCard()));
    });

    const zeroState = loadZeroCostState();
    const zeroDoneCount = ZERO_COST_BASELINE.filter((item) => zeroState[item.id]).length;
    const ogOrigin = window.location?.origin?.startsWith("http") ? window.location.origin : "https://where-is-ww3.vercel.app";
    const readinessCardUrl = `${ogOrigin}/api/og?mode=readiness&p=${pl.people}&d=${pl.horizon}&h=${pl.housing}&z=${zeroDoneCount}`;
    const previewCardLink = host.querySelector("#btn-preview-readiness-card");
    if (previewCardLink) previewCardLink.setAttribute("href", readinessCardUrl);

    const copyPlanBtn = host.querySelector("#btn-copy-family-plan");
    if (copyPlanBtn) {
      copyPlanBtn.addEventListener("click", () => {
        const txt = isKo
          ? `[WHERE IS WW3? 가족 생존 계획]\n- 조건: ${pl.people}인 · ${horizonLabel} · ${pl.housing === "apartment" ? "아파트/도시" : "단독주택/교외"}\n- 식수: ${waterL}L (${waterNote})\n- 식량: ${totalKcal.toLocaleString()} kcal (${foodNote})\n- 전력: ${powerVal} (${powerNote})\n- 포인트: ${housingAdvice}`
          : `[WHERE IS WW3? Household Readiness Plan]\n- Profile: ${pl.people} person(s) · ${horizonLabel} · ${pl.housing === "apartment" ? "Apartment/Urban" : "House/Suburban"}\n- Water: ${waterL}L (${waterGal} gal) — ${waterNote}\n- Food: ${totalKcal.toLocaleString()} kcal — ${foodNote}\n- Power: ${powerVal} — ${powerNote}\n- Focus: ${housingAdvice}`;
        copyWithFeedback(copyPlanBtn, txt, isKo ? "계획표 복사됨!" : "Plan Copied!");
      });
    }

    const shareCardBtn = host.querySelector("#btn-share-readiness-card");
    if (shareCardBtn) {
      shareCardBtn.addEventListener("click", () => {
        const shareTxt = isKo
          ? `차분히 대비하고 오늘을 감사히 — 우리 집 ${pl.people}인 ${horizonLabel} 생존 계획 카드 (${zeroDoneCount}/5 0원 기본 대비 완료)\n${readinessCardUrl}`
          : `Prepare calmly — live today with gratitude. My ${pl.people}-person ${horizonLabel} Readiness Card (${zeroDoneCount}/5 Zero-Cost Baseline done):\n${readinessCardUrl}`;
        copyWithFeedback(shareCardBtn, shareTxt, isKo ? "카드 링크 복사됨!" : "Card Link Copied!");
      });
    }

    const shareWarRoomBtn = host.querySelector("#btn-share-plan-warroom");
    if (shareWarRoomBtn) {
      shareWarRoomBtn.addEventListener("click", () => {
        const housingLbl = pl.housing === "apartment" ? (isKo ? "아파트/도시" : "Apartment / Urban") : (isKo ? "단독주택/교외" : "House / Suburban");
        const postTitle = isKo
          ? `[대비 세팅 공유] ${pl.people}인 가구 · ${horizonLabel} (${housingLbl}) 점검 피드백 구합니다`
          : `[Readiness Setup] ${pl.people}-Person · ${horizonLabel} (${housingLbl}) — Feedback Welcome`;
        const postBody = isKo
          ? `개인정보 없이 대비 기준량만 공유합니다.\n\n- 가구 구성: ${pl.people}인 · ${housingLbl}\n- 목표 기간: ${horizonLabel}\n- 식수 목표: ${waterPrimary}\n- 식량 열량: ${totalKcal.toLocaleString()} kcal\n- 비상 전력: ${powerVal}\n- 0원 기본 대비 진행: ${zeroDoneCount}/5 완료\n\n비슷한 환경에서 추가로 챙기면 좋은 현실적인 팁이나 빠진 항목이 있다면 알려주세요.`
          : `Sharing my privacy-safe household readiness setup (no personal info):\n\n- Household: ${pl.people} person(s) · ${housingLbl}\n- Horizon: ${horizonLabel}\n- Water Target: ${waterPrimary}\n- Food Reserve: ${totalKcal.toLocaleString()} kcal\n- Backup Power: ${powerVal}\n- $0 Baseline Progress: ${zeroDoneCount}/5 complete\n\nAny practical tips or blind spots for a similar setup?`;
        if (window.WW3Community?.openReadinessShare) {
          window.WW3Community.openReadinessShare({ title: postTitle, body: postBody });
        } else {
          switchTab("warroom");
        }
      });
    }

    host.querySelector("#btn-print-emg-card")?.addEventListener("click", () => {
      const latest = readFormCard();
      saveEmergencyCardData(latest);
      printOfflineEmergencyCard(latest, pl, isKo);
    });

    host.querySelector("#btn-sync-saved-shelters")?.addEventListener("click", () => {
      const saved = loadSavedSheltersForCard();
      if (!saved.length) return;
      const latest = readFormCard();
      latest.shelterNote = formatSavedSheltersLine(saved);
      saveEmergencyCardData(latest);
      renderPrepPlannerSection();
      showAppToast(isKo ? `저장된 대피소 ${saved.length}곳을 비상 카드에 반영했습니다.` : `Synced ${saved.length} saved shelter(s) into your card.`, "ok");
    });

    host.querySelector("#btn-open-shelter-from-card")?.addEventListener("click", () => {
      document.querySelector('[data-prep-view="shelter"]')?.click();
    });

    host.querySelector("#btn-clear-emg-card")?.addEventListener("click", () => {
      saveEmergencyCardData({ household: "", rallyLocal: "", rallyFar: "", outContact: "", shelterNote: "", medicalNote: "" });
      renderPrepPlannerSection();
    });
  }

  window.addEventListener("ww3:sheltersaved", () => {
    renderPrepPlannerSection();
  });

  const OFFLINE_FIRST10_PROTOCOLS = [
    {
      id: "grid_down",
      tagEn: "GRID DOWN · BLACKOUT",
      tagKo: "정전 · 통신 마비",
      titleEn: "First 10 Minutes: Power & Cell Outage",
      titleKo: "첫 10분 행동 수칙: 광역 정전 · 통신 두절",
      ruleEn: "Never run gas stoves, grills, or generators indoors (lethal carbon monoxide risk).",
      ruleKo: "핵심 안전 원칙: 실내에서 가스버너·발전기·숯불 난방 절대 금지 (일산화탄소 중독 위험).",
      stepsEn: [
        "Fill bathtub and clean containers immediately before high-rise water booster pumps stop.",
        "Switch phones to Low Power Mode; send 1 short SMS (higher delivery rate than voice calls) to confirm safety.",
        "Unplug sensitive appliances to avoid restoration surges, and keep fridge/freezer doors closed (holds cold 4–48h).",
        "Use dedicated flashlights or lanterns—save phone batteries strictly for emergency alerts and GPS.",
        "Tune an analog FM/NOAA radio for official grid restoration times and water-point updates."
      ],
      stepsKo: [
        "고층 아파트 단수에 대비해 정전 직후 욕조와 깨끗한 용기에 생활용수·식수를 먼저 받아둡니다.",
        "휴대폰을 저전력 모드로 전환하고, 통화 대신 짧은 문자(SMS) 1통으로 가족 안전과 집결지를 확인합니다.",
        "복구 시 과전류 방지를 위해 주요 가전 플러그를 뽑고, 냉장·냉동고 문은 최대한 닫아둡니다(4~48시간 보냉).",
        "실내 조명은 전용 손전등·랜턴을 사용해 스마트폰 배터리를 비상 연락용으로 아낍니다.",
        "아날로그 FM 재난방송 라디오로 공식 복구 일정과 급수소 위치를 확인합니다."
      ]
    },
    {
      id: "natural_disaster",
      tagEn: "NATURAL DISASTER",
      tagKo: "지진 · 태풍 · 산불",
      titleEn: "First 10 Minutes: Quake, Storm or Wildfire",
      titleKo: "첫 10분 행동 수칙: 지진 · 태풍 · 산불",
      ruleEn: "Protect head/neck first, wear sturdy shoes against broken glass, and never drive through floodwater.",
      ruleKo: "핵심 안전 원칙: 머리 보호 최우선 · 깨진 유리 대비 튼튼한 신발 착용 · 침수 도로 진입 금지.",
      stepsEn: [
        "Quake: Drop, Cover, and Hold On away from windows until shaking stops. Never use elevators.",
        "Check yourself and household for injuries; put on sturdy closed-toe shoes immediately.",
        "Shut off main gas valve ONLY if you smell gas, hear hissing, or see structural damage.",
        "Storm/Flood: Move to an interior room away from windows; move to higher ground if flooding rises.",
        "If ordered to evacuate, grab your Go-Bag, meds, and ID pouch and head to your Primary Rally Point."
      ],
      stepsKo: [
        "지진 시 흔들림이 멈출 때까지 탁자 아래로 숨어 머리를 보호하고, 엘리베이터는 절대 타지 않습니다.",
        "가족 부상 여부를 확인하고, 깨진 유리와 파편에 대비해 즉시 밑창이 단단한 신발을 신습니다.",
        "가스 냄새·배관 누출 소리·파손이 확인될 때만 가스 메인 밸브와 두꺼비집을 차단합니다.",
        "태풍·홍수 시 창문에서 떨어진 실내 안쪽으로 대피하고, 침수 위험 시 지체 없이 높은 곳으로 이동합니다.",
        "대피 명령 시 Go-Bag·상비약·신분증 파우치만 챙겨 사전에 합의한 1차 집결지로 이동합니다."
      ]
    },
    {
      id: "supply_shock",
      tagEn: "SUPPLY SHOCK",
      tagKo: "물류 · 공급망 단절",
      titleEn: "First 10 Minutes: Logistics & Shortage Alert",
      titleKo: "첫 10분 행동 수칙: 생필품 공급망 · 물류 마비",
      ruleEn: "Audit home supplies for 5 minutes before spending—never pay panic reseller markups.",
      ruleKo: "핵심 안전 원칙: 장보기 전 집 재고 5분 점검 · 공포 리셀 고가 사재기 금지.",
      stepsEn: [
        "Check critical prescriptions, infant/pet needs, and drinking water first—these tighten fastest.",
        "Inventory your pantry before going out so you top up only real gaps (foods your family actually eats).",
        "Keep vehicle fuel calmly above half a tank and consolidate errands to cut fuel burn.",
        "Hold a modest amount of small-denomination cash in case payment networks slow or drop.",
        "Mute alarmist rumor feeds and share verified local store/pharmacy updates with trusted neighbors."
      ],
      stepsKo: [
        "가장 먼저 부족해지는 처방약·영유아/반려동물 용품·식수 재고부터 5분 안에 점검합니다.",
        "마트에 가기 전 집 안 식재료를 확인해 평소 먹는 필수 품목의 빈틈만 합리적으로 보충합니다.",
        "차량 연료는 평소 반 탱크 이상 유지하고, 이동 동선을 묶어 불필요한 주행을 줄입니다.",
        "결제망 지연에 대비해 소액 지폐 위주의 비상 현금을 적정 수준으로 분산 보관합니다.",
        "자극적인 품절 루머 대신 검증된 지역 마트·약국 정보를 신뢰하는 이웃과 차분히 공유합니다."
      ]
    },
    {
      id: "conflict_cbrn",
      tagEn: "CONFLICT · CBRN",
      tagKo: "공습 · 화생방 대피",
      titleEn: "First 10 Minutes: Air Alert or Fallout / Smoke",
      titleKo: "첫 10분 행동 수칙: 공습 경보 · 화생방 · 화재 연기",
      ruleEn: "Get Inside, Stay Inside, Stay Tuned — dense concrete/underground walls are your strongest shield.",
      ruleKo: "핵심 안전 원칙: 실내 진입 → 창문 이탈 → 공식 안내 청취 (지하·콘크리트 내벽이 최선의 방호).",
      stepsEn: [
        "Move immediately to an underground shelter, subway, or interior windowless room/hallway (two-wall rule).",
        "Stay far away from glass windows and exterior walls; lie flat or crouch low if sirens or blasts sound.",
        "If smoke, chemical odor, or fallout is reported: close all windows/vents and shut off HVAC/fans immediately.",
        "Keep phones on Low Power Mode and follow official civil defense / FM radio channels—avoid unverified rumors.",
        "Remain sheltered until official authorities issue an All-Clear (for fallout, first 24 hours are most critical)."
      ],
      stepsKo: [
        "경보 발령 즉시 지하 대피소·지하철역 또는 창문이 없는 건물 안쪽 공간(두 겹 벽 원칙)으로 이동합니다.",
        "유리창과 외벽에서 최대한 떨어지고, 폭발음이나 사이렌이 울리면 자세를 낮춰 머리와 목을 보호합니다.",
        "연기·화학 냄새·낙진 경보 시 창문을 닫고 에어컨·환기장치·공조기를 즉시 꺼 외부 공기 유입을 막습니다.",
        "스마트폰은 절전 모드로 유지하며 공식 민방위·FM 재난방송 안내만 확인합니다.",
        "공식 해제 경보가 나올 때까지 실내 대피를 유지합니다(방사능 낙진 시 초기 24시간 실내 차폐가 가장 중요)."
      ]
    }
  ];

  function renderOfflineProtocolsSection() {
    const host = el("prep-offline-protocols");
    if (!host) return;
    const isKo = state.lang === "ko";
    const activeId = state.offlineProtoTab || "grid_down";
    const active = OFFLINE_FIRST10_PROTOCOLS.find((p) => p.id === activeId) || OFFLINE_FIRST10_PROTOCOLS[0];
    const steps = isKo ? active.stepsKo : active.stepsEn;

    host.innerHTML = `
      <div class="offline-proto-card">
        <div class="offline-proto-head">
          <div>
            <span class="offline-proto-kicker">${isKo ? "100% OFFLINE POCKET MANUAL // 인터넷 두절 시에도 즉시 열람" : "100% OFFLINE POCKET MANUAL // WORKS WITH ZERO SIGNAL"}</span>
            <h2 class="offline-proto-title">${isKo ? "4대 재난별 '첫 10분' 행동 프로토콜" : "All-Hazards 'First 10 Minutes' Action Protocols"}</h2>
          </div>
          <span class="offline-ready-pill">${isKo ? "✓ 오프라인 내장" : "✓ CACHED OFFLINE"}</span>
        </div>
        <div class="offline-proto-tabs" role="tablist">
          ${OFFLINE_FIRST10_PROTOCOLS.map((p) => `
            <button type="button" role="tab" aria-selected="${p.id === active.id ? "true" : "false"}" class="offline-proto-tab${p.id === active.id ? " is-active" : ""}" data-proto-id="${p.id}">${escapeHtml(isKo ? p.tagKo : p.tagEn)}</button>
          `).join("")}
        </div>
        <div class="offline-proto-body">
          <div class="offline-proto-subhead">
            <h3>${escapeHtml(isKo ? active.titleKo : active.titleEn)}</h3>
            <button type="button" class="btn-ghost" id="btn-copy-offline-proto">${isKo ? "이 수칙 복사" : "Copy Protocol"}</button>
          </div>
          <div class="offline-proto-rule">${escapeHtml(isKo ? active.ruleKo : active.ruleEn)}</div>
          <ol class="offline-proto-list">
            ${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
          </ol>
        </div>
      </div>
    `;

    host.querySelectorAll("[data-proto-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.offlineProtoTab = btn.dataset.protoId || "grid_down";
        renderOfflineProtocolsSection();
      });
    });

    const copyBtn = host.querySelector("#btn-copy-offline-proto");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const txt = `[WHERE IS WW3? — ${isKo ? active.titleKo : active.titleEn}]\n${isKo ? active.ruleKo : active.ruleEn}\n` + steps.map((s, i) => `${i + 1}. ${s}`).join("\n");
        copyWithFeedback(copyBtn, txt, isKo ? "복사됨!" : "Copied!");
      });
    }
  }

  function renderOfflineReadyBanner() {
    const bar = el("offline-ready-banner");
    if (!bar) return;
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    if (!isOffline) {
      bar.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    bar.classList.remove("is-hidden");
    bar.innerHTML = `
      <div class="orb-copy">
        <span class="orb-pill">${isKo ? "오프라인 · 대비 모드" : "OFFLINE · READY MODE"}</span>
        <span class="orb-text">${isKo ? "인터넷 연결이 끊겼습니다. 오프라인에서도 비상 카드·첫 10분 수칙·저장된 대피소·0원 체크리스트를 바로 사용할 수 있습니다." : "No internet connection. Your Offline Card, 10-Min Protocols, Saved Shelters, and $0 Checklist remain available."}</span>
      </div>
      <div class="orb-actions">
        <button type="button" class="btn-chip is-accent" data-orb-jump="protocols">${isKo ? "첫 10분 수칙 →" : "10-Min Manual →"}</button>
        <button type="button" class="btn-chip" data-orb-jump="card">${isKo ? "비상 카드 →" : "Offline Card →"}</button>
        <button type="button" class="btn-chip" data-orb-jump="shelter">${isKo ? "저장된 대피소 →" : "Saved Shelters →"}</button>
      </div>
    `;
    bar.querySelectorAll("[data-orb-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.orbJump;
        switchTab("prep");
        window.setTimeout(() => {
          if (target === "shelter") {
            document.querySelector('[data-prep-view="shelter"]')?.click();
            return;
          }
          document.querySelector('[data-prep-view="kit"]')?.click();
          const scrollId = target === "protocols" ? "prep-offline-protocols" : "prep-planner-section";
          el(scrollId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 100);
      });
    });
  }

  let deferredPwaPrompt = null;
  function renderPwaInstallBanner() {
    const bar = el("pwa-install-banner");
    if (!bar) return;
    const isStandalone =
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator?.standalone === true;
    const dismissed = (() => {
      try {
        return localStorage.getItem("ww3-pwa-install-dismissed") === "1";
      } catch {
        return false;
      }
    })();
    if (!deferredPwaPrompt || isStandalone || dismissed) {
      bar.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    bar.classList.remove("is-hidden");
    bar.innerHTML = `
      <div class="orb-copy">
        <span class="orb-pill is-pwa">${isKo ? "OFFLINE PWA" : "OFFLINE PWA"}</span>
        <span class="orb-text">${isKo ? "홈 화면에 설치해 두면 정전·통신 두절 시에도 오프라인 비상 카드와 첫 10분 행동 수칙을 바로 열 수 있습니다." : "Install on your home screen so your Offline Emergency Card, Saved Shelters & 10-Min Manual open even when the grid is down."}</span>
      </div>
      <div class="orb-actions">
        <button type="button" class="btn-chip is-accent" id="btn-pwa-install-now">${isKo ? "홈 화면에 설치" : "Install App"}</button>
        <button type="button" class="btn-ghost" id="btn-pwa-install-dismiss" aria-label="${isKo ? "닫기" : "Dismiss"}">×</button>
      </div>
    `;
    bar.querySelector("#btn-pwa-install-now")?.addEventListener("click", async () => {
      if (!deferredPwaPrompt) return;
      try {
        deferredPwaPrompt.prompt();
        await deferredPwaPrompt.userChoice;
      } catch {}
      deferredPwaPrompt = null;
      renderPwaInstallBanner();
    });
    bar.querySelector("#btn-pwa-install-dismiss")?.addEventListener("click", () => {
      try {
        localStorage.setItem("ww3-pwa-install-dismissed", "1");
      } catch {}
      renderPwaInstallBanner();
    });
  }

  function initOfflineReadinessStatus() {
    const syncOfflineState = () => {
      const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
      document.documentElement.dataset.offline = isOffline ? "1" : "0";
      updateLiveStatusUi();
      renderOfflineReadyBanner();
    };
    window.addEventListener("offline", syncOfflineState);
    window.addEventListener("online", syncOfflineState);
    window.addEventListener("ww3:langchange", () => {
      renderOfflineReadyBanner();
      renderPwaInstallBanner();
    });
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
      renderPwaInstallBanner();
    });
    window.addEventListener("appinstalled", () => {
      deferredPwaPrompt = null;
      renderPwaInstallBanner();
    });
    syncOfflineState();
  }

  /* Phase 2-1 & 3-1 Bridge -> tactical-ops.js (window.WW3TacticalOps) */
  function openCrisisMode(hazardId) {
    window.WW3TacticalOps?.openCrisisMode?.(hazardId);
  }
  function closeCrisisMode() {
    window.WW3TacticalOps?.closeCrisisMode?.();
  }
  function renderWatchlistCheckinSection() {
    window.WW3TacticalOps?.renderWatchlistCheckinSection?.();
  }
  if (window.WW3TacticalOps?.init) {
    window.WW3TacticalOps.init({
      escapeHtml,
      formatDualClockShort,
      getLang: () => state.lang,
      getStateData: () => state.data,
      getOfflineProtocols: () => OFFLINE_PROTOCOLS,
      loadSavedSheltersForCard,
      loadEmergencyCardData,
      loadPlannerState,
      printOfflineEmergencyCard,
      switchTab,
    });
  }

  initOfflineReadinessStatus();
  initUnifiedModalBehavior();
  initTacticalShortcuts();
  initAiAnalyst();
  init();
})();
