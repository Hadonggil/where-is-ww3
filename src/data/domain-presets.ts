/**
 * WHERE IS WW3? — Scenario Presets, Market Meta, Reports Fallback & Theater Peek Catalog
 * Extracted from app.js (Phase 1 Step 2).
 */
(() => {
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

  window.WW3DomainPresets = {
    SIM_COMBO_PRESETS,
    CUSTOM_IMPACT_PROFILES,
    MARKET_GEOPOL_META,
    FALLBACK_THINK_TANK_REPORTS,
    REPORT_THEATER_LABELS,
    REPORT_THEATER_TO_ZONE,
    THEATER_PEEK_META,
  };
})();

export {};
