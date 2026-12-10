(() => {
  const DATA_URL = "./data/tension.json";
  const SUPPLIES_URL = "./data/supplies.json";
  const THEME_KEY = "ww3-theme";
  const LANG_KEY = "ww3-lang";
  const VOTE_KEY = "ww3-crowd-vote";
  const PREP_OWNED_KEY = "ww3-prep-owned";
  const PREP_MARKET_KEY = "ww3-prep-market";
  const ALERT_KEY = "ww3-alerts-enabled";

  const I18N = {
    en: {
      subtitle: "0% Peace → 100% WW3 Outbreak (War Declaration) · Real-Time OSINT, Defense Wire & Market Risk",
      howItWorks: "METHOD",
      pulseMarketLabel: "WAR-RISK PREMIUM",
      pulseOsintLabel: "LIVE INTEL VOLUME",
      pulseCrowdLabel: "CROWD PANIC METER",
      pushFlashpoint: "⚡ TEST A FLASHPOINT (CLICK TO SWING THE DIAL):",
      copyLink: "Copy Link",
      copySummary: "Copy Text",
      saveCard: "Save PNG",
      reset: "Reset",
      discussWarRoom: "Discuss in Community →",
      tabOverview: "Status",
      tabMap: "World Map",
      tabPrep: "Survival Kit",
      tabWarRoom: "Community",
      tabSignals: "Intel Feed",
      tabMarkets: "War Markets",
      tabTheaters: "5 Fronts",
      tabSimulator: "What-If Lab",
      hubMapTitle: "🗺️ World Map & Military Power",
      hubMapDesc: "Click global hotspots for live military intel & compare 18 nations' armed forces (1:1 VS)",
      hubMarketsTitle: "📈 War Futures, Food, FX & BTC",
      hubMarketsDesc: "Live Oil, NatGas, Wheat, Corn, USD/KRW, Gold, PAXG & 24/7 Bitcoin war-risk tape",
      hubFrontsTitle: "🔥 5 Regional Fronts & Telemetry",
      hubFrontsDesc: "Compare Middle East, Europe/NATO, Taiwan, Korea & Cyber front temperatures and 4-channel weights",
      jumpToFrontsBtn: "🔥 5 Regional Fronts →",
      jumpToMarketsBtn: "📈 War Markets →",
      jumpToWorldMapBtn: "🗺️ Open World Map →",
      mapLayerZones: "Flashpoints",
      mapLayerIntel: "Live News Pins",
      mapLayerMil: "18 Militaries",
      legendZone: "Flashpoint Zone",
      legendIntel: "Live OSINT Pin",
      legendMil: "Military HQ & Forces",
      dossierTabIntel: "📍 Live Regional Intel",
      dossierTabMil: "🛡️ Military Power & VS",
      marketsBoardTitle: "War-Risk Futures, Food, FX & Bitcoin",
      marketsBoardHint: "Live market stress barometer across oil, wheat, food ETF, USD/KRW, gold, VIX & 24/7 BTC",
      subbarKicker: "OUTBREAK INDEX",
      backToMainGauge: "← Main Gauge",
      editInLab: "Edit in What-If Lab →",
      hubTitle: "Explore Dedicated Channels",
      hubHint: "Open focused sub-pages for community threads, survival kits, What-If testing, or raw OSINT feeds",
      hubCommTitle: "💬 WW3 Forum & Polls",
      hubCommDesc: "Discuss WW3 scenarios, share theories, upvote posts & vote on forecasts",
      hubPrepTitle: "🎒 Survival Kit & Lowest Prices",
      hubPrepDesc: "5-stage readiness checklist, hoarding radar & live Global/Korea price search",
      hubSimTitle: "⚡ What-If Escalation Lab",
      hubSimDesc: "Test Hormuz blockade, NATO clash & nuclear alerts on the 0–100% dial",
      hubIntelTitle: "📡 Live OSINT & 5 Fronts",
      hubIntelDesc: "Inspect verified wire, Telegram OSINT, YouTube & 5 regional front temperatures",
      commTitle: "r/WhereIsWW3 · Open Discussion Forum",
      commSub: "Start standalone discussions on WW3 odds, scenarios, geopolitics & preparedness — or debate live polls",
      createPostBtn: "+ Create Post",
      commPromptText: "Share your WW3 thoughts, scenario analysis, survival tip, or question...",
      flairLabel: "TOPIC FLAIR",
      cancelBtn: "Cancel",
      aboutForumLabel: "FORUM IDENTITY",
      forumRulesDesc: "No login required. Open discussions on WW3 risks, geopolitics, scenarios & survival prep. Back claims with links or What-If models when possible.",
      forumModNote: "🛡️ Auto-Moderation Active: 45s post / 12s comment cooldown · 3-report auto-quarantine · cryptographic tag lock.",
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
      channelsHint: "3-layer Outbreak Index (capped at 62% without superpower triggers)",
      simProjection: "SCENARIO PROJECTION",
      simPresetsTitle: "Escalation & De-Escalation Triggers",
      addCustom: "+ Add & Encode in URL",
      disclaimer: "For situational awareness only — composite outbreak distance index, not a deterministic war prediction.",
      dialLeft: "0% PEACE",
      dialRight: "100% WW3 OUTBREAK",
      scaleLeft: "0% PEACETIME",
      scaleRight: "100% WW3 DECLARATION",
      outbreakReached: "100% REACHED — WW3 OUTBREAK",
      crowdFar: "🟢 Far",
      crowdRising: "🟡 Rising",
      crowdCritical: "🔴 Critical",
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
      flairDiscussion: "💬 Discussion",
      flairAnalysis: "🧠 Analysis",
      flairScenario: "⚡ WW3 Scenario",
      flairSurvival: "🎒 Survival & Prep",
      flairOsint: "🛰️ OSINT Intel",
      flairQuestion: "❓ Question",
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
      stanceChill: "🟢 Contained",
      stanceSpicy: "🟡 Escalating",
      stanceCooked: "🔴 Critical",
      addLinkBtn: "+ Add Reference Link",
      sortHot: "🔥 Hot",
      sortNew: "🆕 New",
      sortTop: "▲ Top",
      sortDiscussed: "💬 Most Discussed",
      launchPollBtn: "Launch",
      simBaseLabel: "Base",
      simProjLabel: "Projected",
      shareOnX: "Share on X",
      chAll: "All Sources",
      chWire: "Wire & News",
      chOsint: "OSINT & Defense",
      chYt: "YouTube & Trends",
      chMarkets: "Markets",
      thAll: "All Theaters",
      mktAll: "All (13)",
      mktEnergy: "Energy",
      mktFood: "Food / Wheat",
      mktCurrency: "FX / USD",
      mktCrypto: "Bitcoin",
      mktSafeHaven: "Gold / Def",
      methodTitle: "How the Index Works",
      closeBtn: "Close",
      topDriversLabel: "WHY THE DIAL MOVED · TOP 3 DRIVERS",
      viewAllSignalsBtn: "All Live Intel →",
      mapLayerNaval: "Naval / CSG",
      mapLayerSeismic: "Seismic / Nuclear",
      legendNaval: "Carrier / Strategic Fleet",
      legendSeismic: "USGS Seismic Watch",
      trendingKicker: "🔥 LIVE SURGE",
      topicViewMap: "🗺️ View on World Map",
      topicViewPrep: "🎒 Survival Prep",
      topicClearFilter: "✕ Clear Filter",
      threatBridgeKicker: "⚡ LIVE THREAT → PREP",
      openTargetedPrep: "🎒 Targeted Prep →",
      postTitlePh: "Post title — e.g. Why simultaneous strait closures matter more than single strikes...",
      postBodyPh: "Write your full thoughts, thesis, scenario breakdown, or question (up to 3,000 chars)...",
      linkUrlPh: "Optional reference URL (news, map, X/YouTube link)...",
      linkTitlePh: "Optional link label...",
      searchPostsPh: "Search posts...",
      proposePollPh: "Propose YES/NO poll...",
      customScenarioPh: "Build your own scenario (e.g. Arctic Submarine Collision)...",
      signalSearchPh: "Filter by keyword (e.g. Hormuz, NATO, carrier, drone)...",
      methodBodyHtml: `
        <p><strong>1. What 0–100% Means:</strong> A directional escalation thermometer anchored from <strong>0% (Global Peacetime)</strong> to <strong>100% (Formal World War III Outbreak / Great-Power War Declaration)</strong>. Historical anchors: 1991 Cold War End (12%), 2014 Crimea (28%), today's proxy-war reality (~38–42%), 2022 Full-Scale Ukraine Invasion (56%), 1962 Cuban Missile Crisis (82%), and 1939 War Declarations (96%).</p>
        <p><strong>2. Three-Layer Outbreak Model:</strong> Structural Proxy Friction (8–28 pts), Multi-Channel Velocity across Wire, Category-Normalized Markets (12 assets), 5 OSINT Telegrams, Defense Press, YouTube &amp; Search Surges (2–34 pts — capped at 62% total without superpower triggers), and Superpower Outbreak Triggers (0–38 pts reserved for direct great-power clashes, Article 5, nuclear posture shifts, or formal declarations).</p>
        <p><strong>3. Anti-Hype Safeguards:</strong> Cross-outlet event clustering prevents duplicate headlines from inflating the dial. Single-source Telegram posts are capped, market stress is averaged within each asset class before weighting, and equity-only VIX spikes are dampened unless commodities confirm.</p>
      `,
    },
    ko: {
      subtitle: "0% 평화 → 100% 3차 세계대전 개전(선전포고) 지수 · 실시간 OSINT · 군사 전문지 · 시장 리스크",
      howItWorks: "산출 기준",
      pulseMarketLabel: "전쟁 리스크 프리미엄",
      pulseOsintLabel: "실시간 수집 첩보량",
      pulseCrowdLabel: "네티즌 체감 개전 위험",
      pushFlashpoint: "⚡ 원클릭 개전 스위치 (누르면 0→100% 바늘이 즉시 움직입니다):",
      copyLink: "링크 복사",
      copySummary: "요약 복사",
      saveCard: "PNG 카드 저장",
      reset: "초기화",
      discussWarRoom: "커뮤니티에서 이 시나리오 토론 →",
      tabOverview: "현재 현황",
      tabMap: "세계 지도 · 군사력",
      tabPrep: "생존 키트",
      tabWarRoom: "커뮤니티",
      tabSignals: "실시간 징후",
      tabMarkets: "전쟁 선물",
      tabTheaters: "5대 전선",
      tabSimulator: "What-If",
      hubMapTitle: "🗺️ 세계 지도 · 실시간 분쟁 · 국방력 비교",
      hubMapDesc: "세계 지도의 분쟁 거점 클릭 한 번으로 실시간 군사 첩보 확인 및 18개국 군사력 1:1 VS 비교",
      hubMarketsTitle: "📈 전쟁 선물지수 · 식량 · 환율 · BTC",
      hubMarketsDesc: "브렌트유·천연가스·소맥(밀)·옥수수·원/달러·금·PAXG·비트코인 13종 실시간 추적",
      hubFrontsTitle: "🔥 5대 전선 긴장도 · 수집 채널",
      hubFrontsDesc: "중동·동유럽/나토·대만해협·한반도·사이버 5대 전선 온도와 4대 채널 가중치 분석",
      jumpToFrontsBtn: "🔥 5대 전선 페이지 →",
      jumpToMarketsBtn: "📈 전쟁 선물 페이지 →",
      jumpToWorldMapBtn: "🗺️ 세계 지도 열기 →",
      mapLayerZones: "5대 분쟁 해협",
      mapLayerIntel: "실시간 뉴스 핀",
      mapLayerMil: "18개국 군사력",
      legendZone: "화약고 권역",
      legendIntel: "실시간 첩보 핀",
      legendMil: "주요국 군사 거점",
      dossierTabIntel: "📍 거점 실시간 첩보",
      dossierTabMil: "🛡️ 국방력 · 1:1 비교",
      marketsBoardTitle: "전쟁 징후 선물 · 식량 · 환율 · 비트코인 대시보드",
      marketsBoardHint: "에너지·밀/곡물 식량·달러/원화·금·방산·VIX 및 24시간 비트코인 유동성 반응 실시간 추적",
      subbarKicker: "개전 지수",
      backToMainGauge: "← 메인 계기판",
      editInLab: "What-If 실험실로 이동 →",
      hubTitle: "세부 섹션 바로가기",
      hubHint: "커뮤니티 토론, 생존 키트, 가상 시뮬레이션, 실시간 첩보는 아래 전용 페이지에서 자세히 볼 수 있습니다",
      hubCommTitle: "💬 WW3 자유 커뮤니티 & 예측 폴",
      hubCommDesc: "3차 대전 가능성, 정세 분석, 시나리오, 생존 팁을 레딧형 스레드로 자유롭게 토론하세요",
      hubPrepTitle: "🎒 단계별 생존 지침 · 최저가 찾기",
      hubPrepDesc: "현재 지수 맞춤 생존 준비 체크리스트, 사재기 레이더 & 글로벌·한국 최저가 검색",
      hubSimTitle: "⚡ What-If 개전 시뮬레이터",
      hubSimDesc: "호르무즈 봉쇄, 나토 교전, 전략핵 경보 스위치를 눌러 지수 변동을 실험해 보세요",
      hubIntelTitle: "📡 실시간 OSINT 첩보 · 5대 전선",
      hubIntelDesc: "검증된 외신·텔레그램 OSINT·유튜브 속보 80건과 5대 전선별 긴장도를 확인하세요",
      commTitle: "r/WhereIsWW3 · 글로벌 전쟁·위기 자유 커뮤니티",
      commSub: "기사 댓글뿐 아니라 3차 세계대전 가능성, 가상 시나리오, 생존 준비에 대한 게시물을 자유롭게 올리고 다단계 댓글로 토론하세요",
      createPostBtn: "+ 새 글 쓰기",
      commPromptText: "3차 대전 전망, 정세 분석, What-If 시나리오, 생존 팁을 자유롭게 올려보세요...",
      flairLabel: "말머리 (FLAIR)",
      cancelBtn: "취소",
      aboutForumLabel: "커뮤니티 프로필",
      forumRulesDesc: "로그인 없이 바로 글을 쓰고 대댓글로 토론할 수 있습니다. 시나리오·뉴스 링크를 함께 첨부하면 설득력이 높아집니다.",
      forumModNote: "🛡️ 자동 방어 활성: 글 45초·댓글 12초 쿨다운 · 3회 신고 시 자동 격리 · 기기 해시 사칭 방지.",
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
      flashpointsHint: "0~100% 개전 기여도 및 24시간 변화",
      channelsTitle: "다중 채널 수집 가중치",
      channelsHint: "3계층 개전 지수 (강대국 직접 충돌·선전포고 없으면 최대 62%)",
      simProjection: "가상 시나리오 예측",
      simPresetsTitle: "확전 · 완화 시나리오 스위치",
      addCustom: "+ 추가 및 URL 공유 반영",
      disclaimer: "공개 뉴스·OSINT·시장 변동성을 결합한 개전 거리 지표이며 확정적 전쟁 예언이 아닙니다.",
      dialLeft: "0% 평화",
      dialRight: "100% 3차 대전 개전",
      scaleLeft: "0% 평시 기준",
      scaleRight: "100% 선전포고 임계",
      outbreakReached: "100% 임계 도달 — 3차 세계대전 개전",
      crowdFar: "🟢 멀었음",
      crowdRising: "🟡 고조 중",
      crowdCritical: "🔴 임박 위험",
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
      flairDiscussion: "💬 자유 토론",
      flairAnalysis: "🧠 정세 분석",
      flairScenario: "⚡ WW3 시나리오",
      flairSurvival: "🎒 생존 · 대비",
      flairOsint: "🛰️ OSINT 첩보",
      flairQuestion: "❓ 질문 · 의견",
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
      stanceChill: "🟢 국지전 · 여유",
      stanceSpicy: "🟡 긴장 고조",
      stanceCooked: "🔴 개전 임박",
      addLinkBtn: "+ 참고 링크 첨부 (선택)",
      sortHot: "🔥 인기",
      sortNew: "🆕 최신",
      sortTop: "▲ 추천순",
      sortDiscussed: "💬 댓글순",
      launchPollBtn: "폴 등록",
      simBaseLabel: "현재 기본",
      simProjLabel: "가상 예측",
      shareOnX: "X(트위터) 공유",
      chAll: "전체 출처",
      chWire: "외신 · 통신사",
      chOsint: "OSINT · 군사",
      chYt: "유튜브 · 트렌드",
      chMarkets: "선물 · 시장",
      thAll: "모든 전선",
      mktAll: "전체 (13종)",
      mktEnergy: "에너지",
      mktFood: "식량 · 곡물",
      mktCurrency: "환율 · 달러",
      mktCrypto: "비트코인",
      mktSafeHaven: "금 · 방산",
      topDriversLabel: "오늘 지수를 움직인 핵심 원인 TOP 3",
      viewAllSignalsBtn: "전체 실시간 징후 →",
      mapLayerNaval: "항모 · 전략전단",
      mapLayerSeismic: "지진 · 핵감시",
      legendNaval: "항모 전단 · 전략자산",
      legendSeismic: "USGS 지진 · 핵실험 감시",
      trendingKicker: "🔥 실시간 급상승",
      topicViewMap: "🗺️ 이 전선 지도 보기",
      topicViewPrep: "🎒 관련 대비 품목",
      topicClearFilter: "✕ 필터 해제",
      threatBridgeKicker: "⚡ 실시간 위협 → 맞춤 대비",
      openTargetedPrep: "🎒 맞춤 대비 품목 보기 →",
      methodTitle: "지수 산출 기준 & 모델 설명",
      closeBtn: "닫기",
      postTitlePh: "글 제목 — 예: 단일 공습보다 해협 동시 봉쇄가 더 위험한 이유...",
      postBodyPh: "정세 분석, 가상 시나리오, 생존 팁이나 질문을 자유롭게 작성하세요 (최대 3,000자)...",
      linkUrlPh: "참고 링크 URL (뉴스, 지도, X/유튜브 등 선택)...",
      linkTitlePh: "링크 설명 (선택)...",
      searchPostsPh: "게시물 검색...",
      proposePollPh: "새 YES/NO 예측 폴 질문 입력 (10자 이상)...",
      customScenarioPh: "직접 가상 시나리오 만들기 (예: 북극해 잠수함 충돌)...",
      signalSearchPh: "키워드 필터 (예: Hormuz, NATO, nuclear, Taiwan)...",
      methodBodyHtml: `
        <p><strong>1. 0~100% 개전 지수의 의미:</strong> <strong>0%(완전한 글로벌 평화)</strong>부터 <strong>100%(강대국 간 선전포고 · 제3차 세계대전 공식 개전)</strong>까지 거리를 나타내는 방향성 계기판입니다. 역사적 기준점은 1991년 냉전 종식(12%), 2014년 크림반도(28%), 현재 대리전 현실(38~42%), 2022년 우크라이나 전면 침공(56%), 1962년 쿠바 미사일 위기(82%), 1939년 선전포고 전야(96%)입니다.</p>
        <p><strong>2. 3계층 개전 모델:</strong> ① 구조적 대리전 기본 마찰(8~28p), ② 외신·12개 자산군 정규화 선물시장·OSINT 텔레그램 5곳·군사전문지·유튜브/검색 급등을 합산한 실시간 속도(2~34p — 강대국 직접 충돌 없이는 최대 62% 상한), ③ 나토 5조 발동·핵탄두 실전 배치·선전포고 등 강대국 직격 트리거(0~38p)로 구성됩니다.</p>
        <p><strong>3. 과장·중복 방지 장치:</strong> 동일 사건 복수 언론 보도는 클러스터로 묶어 1건으로 집계하고, 단일 텔레그램 루머는 가중치를 제한합니다. 시장 지표도 원유·식량·환율 자산군별 평균을 먼저 계산해 종목 수 증가로 지수가 왜곡되지 않도록 설계했습니다.</p>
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
    en: { "CH-01": "WIRE", "CH-02": "MARKET", "CH-03": "OSINT / DEF", "CH-04": "YT / TRENDS" },
    ko: { "CH-01": "외신", "CH-02": "시장", "CH-03": "OSINT·군사", "CH-04": "유튜브·트렌드" },
  };

  const state = {
    data: null,
    supplies: null,
    lang: "en",
    activeTab: "overview",
    selectedScenarios: new Set(),
    customScenarios: [],
    activeMarkerId: "ukraine_2022",
    channelFilter: "ALL",
    theaterFilter: "ALL",
    searchQuery: "",
    userVote: null,
    ownedSupplies: new Set(),
    prepMarket: null,
    prepFilterStage: "active",
    marketCatFilter: "ALL",
    flashSymbols: new Map(),
    wsConnected: false,
    wsInstance: null,
    wsFallbackTimer: null,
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
    notifiedAlertKeys: new Set(),
    initialIntelSeeded: false,
    initialMarketsSeeded: false,
    sessionBaselineScore: null,
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function formatSigned(val, suffix = "") {
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(1)}${suffix}`;
  }

  function getEffectiveMarket() {
    if (state.prepMarket === "kr" || state.prepMarket === "global") {
      return state.prepMarket;
    }
    return state.lang === "ko" ? "kr" : "global";
  }

  function getStageForScore(score) {
    if (score >= 85) return 5;
    if (score >= 65) return 4;
    if (score >= 45) return 3;
    if (score >= 25) return 2;
    return 1;
  }

  function formatSupplyPrice(item, market) {
    if (market === "kr") {
      const krw = Number(item.live_krw || item.ref_krw || 0);
      return `~₩${krw.toLocaleString("en-US")}`;
    }
    const usd = Number(item.ref_usd || 0);
    return `~$${usd.toLocaleString("en-US")}`;
  }

  function formatBudgetTotal(amount, market) {
    if (market === "kr") return `₩${Math.round(amount).toLocaleString("en-US")}`;
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }

  function buildSupplyMarketLinks(item, market, affiliate) {
    if (market === "kr") {
      const q = encodeURIComponent(item.query_ko || item.name_ko || item.name);
      const naverDirect = item.live_url_ko || `https://search.shopping.naver.com/search/all?query=${q}&sort=price_asc`;
      return {
        primary: {
          label: state.lang === "ko" ? "🔍 네이버 최저가 ↗" : "🔍 Naver Lowest ↗",
          url: naverDirect,
        },
        secondary: [
          {
            label: state.lang === "ko" ? "쿠팡" : "Coupang",
            url: `https://www.coupang.com/np/search?q=${q}&sorter=priceAsc`,
          },
          {
            label: state.lang === "ko" ? "다나와" : "Danawa",
            url: `https://search.danawa.com/dsearch.php?query=${q}&sort=priceASC`,
          },
        ],
      };
    }

    const qEn = encodeURIComponent(item.query_en || item.name);
    const amazonTag = affiliate?.amazon_tag ? `&tag=${encodeURIComponent(affiliate.amazon_tag)}` : "";
    return {
      primary: {
        label: state.lang === "ko" ? "🔍 구글쇼핑 최저가 ↗" : "🔍 Google Lowest ↗",
        url: `https://www.google.com/search?tbm=shop&tbs=p_ord:p&q=${qEn}`,
      },
      secondary: [
        {
          label: "Amazon",
          url: `https://www.amazon.com/s?k=${qEn}&s=price-asc-rank${amazonTag}`,
        },
        {
          label: "eBay",
          url: `https://www.ebay.com/sch/i.html?_nkw=${qEn}&LH_BIN=1&_sop=15`,
        },
      ],
    };
  }

  function toggleOwnedSupply(itemId) {
    if (!itemId) return;
    if (state.ownedSupplies.has(itemId)) {
      state.ownedSupplies.delete(itemId);
    } else {
      state.ownedSupplies.add(itemId);
    }
    localStorage.setItem(PREP_OWNED_KEY, JSON.stringify(Array.from(state.ownedSupplies)));
    renderSurvivalPrep();
  }

  function simulateStageOnGauge(targetStage) {
    if (!state.data) return;
    const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
    state.selectedScenarios.clear();
    const picksByStage = {
      3: ["hormuz_blockade"],
      4: ["hormuz_blockade", "direct_clash"],
      5: ["hormuz_blockade", "direct_clash", "nuclear_readiness"],
    };
    for (const id of picksByStage[targetStage] || []) {
      if (validIds.has(id)) state.selectedScenarios.add(id);
    }
    state.prepFilterStage = "active";
    renderAll();
    syncUrlState();
  }

  function buildSupplyCardHtml(item, activeStage, market, affiliate, isCompact = false, threatPriorityInfo = null) {
    const isKo = state.lang === "ko";
    const isOwned = state.ownedSupplies.has(item.id);
    const isThreatPriority = Boolean(threatPriorityInfo);
    const isOutOfStage = item.stage > activeStage;
    const isLocked = !isThreatPriority && isOutOfStage;
    const itemName = isKo && item.name_ko ? item.name_ko : item.name;
    const itemSpec = isKo && item.spec_ko ? item.spec_ko : item.spec;
    const itemWhy = isKo && item.why_ko ? item.why_ko : item.why;
    const priceLabel = formatSupplyPrice(item, market);
    const links = buildSupplyMarketLinks(item, market, affiliate);
    let stageBadge = `STAGE ${item.stage}`;
    if (isLocked) {
      stageBadge = isKo ? `STAGE ${item.stage} 잠금` : `UNLOCKS AT S${item.stage}`;
    } else if (isThreatPriority && isOutOfStage) {
      stageBadge = isKo ? `STAGE ${item.stage} · ⚡ 조기 해제` : `S${item.stage} · ⚡ UNLOCKED`;
    }
    const liveTag =
      market === "kr" && item.live_krw
        ? `<span class="prep-live-badge">${escapeHtml(item.live_mall_ko || "LIVE")}</span>`
        : "";
    const threatTitle = threatPriorityInfo
      ? isKo
        ? threatPriorityInfo.alert.title_ko || threatPriorityInfo.alert.title
        : threatPriorityInfo.alert.title
      : "";
    const threatBadgeHtml =
      isThreatPriority && !isCompact
        ? `<div class="prep-threat-badge">⚡ ${escapeHtml(isKo ? `실시간 위협 우선 · ${threatTitle}` : `LIVE THREAT · ${threatTitle}`)}</div>`
        : "";

    const secondaryHtml = isCompact
      ? ""
      : links.secondary
          .map(
            (s) =>
              `<a class="market-sub-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.label)} ↗</a>`
          )
          .join("");

    return `
      <article class="prep-item-card ${isOwned ? "is-owned" : ""} ${isLocked ? "is-locked" : ""} ${isThreatPriority ? "is-threat-priority" : ""}">
        <div class="prep-item-top">
          <label class="prep-check-label">
            <input type="checkbox" class="prep-check-input" data-prep-own="${escapeHtml(item.id)}" ${isOwned ? "checked" : ""} />
            <span class="prep-item-name">${escapeHtml(itemName)}</span>
          </label>
          <span class="prep-price-tag">${escapeHtml(priceLabel)}${liveTag}</span>
        </div>
        <div class="prep-item-meta">
          <span class="mono-tag ${isLocked ? "is-dim" : ""}">${escapeHtml(stageBadge)}</span>
          <span>${escapeHtml(itemSpec)}</span>
        </div>
        ${threatBadgeHtml}
        ${isCompact ? "" : `<p class="prep-item-why">${escapeHtml(itemWhy)}</p>`}
        <div class="market-links-row">
          <a class="btn-lowest-price" href="${escapeHtml(links.primary.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(links.primary.label)}</a>
          ${secondaryHtml}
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
      (ev) => ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && Number(ev.mag || 0) >= 3.8))
    );
    const nucActive = Boolean(nucTopic && (nucTopic.heat === "hot" || Number(nucTopic.mentions || 0) >= 3));
    const evacActive = Boolean(evacTopic && (evacTopic.heat === "hot" || Number(evacTopic.mentions || 0) >= 2));
    if (superpowerPts > 0 || nucSeismic.length > 0 || nucActive || evacActive) {
      const reasonsEn = [];
      const reasonsKo = [];
      if (superpowerPts > 0) {
        reasonsEn.push(`Superpower trigger +${superpowerPts.toFixed(1)}p`);
        reasonsKo.push(`강대국 확전 트리거 +${superpowerPts.toFixed(1)}p`);
      }
      if (nucSeismic.length > 0) {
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
      const isHigh = superpowerPts > 0 || nucSeismic.length > 0 || (nucTopic && nucTopic.heat === "hot");
      alerts.push({
        id: "nuclear",
        severity: isHigh ? "high" : "elevated",
        icon: "☢️",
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
    const energyQuotes = ["BZ=F", "CL=F", "NG=F"].map((s) => quoteMap.get(s)).filter(Boolean);
    const hotEnergy = energyQuotes.filter((q) => Number(q.pct_change || 0) >= 3.0);
    const hormuzTopic = topicMap.get("hormuz");
    const hormuzActive = Boolean(hormuzTopic && (hormuzTopic.heat === "hot" || Number(hormuzTopic.mentions || 0) >= 3));
    if (hotEnergy.length > 0 || hormuzActive) {
      const maxEnergy = hotEnergy.reduce((mx, q) => Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn = [];
      const reasonsKo = [];
      for (const q of [...hotEnergy].sort((a, b) => Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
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
        icon: "🛢️",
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
    const foodQuotes = ["ZW=F", "ZC=F", "DBA"].map((s) => quoteMap.get(s)).filter(Boolean);
    const hotFood = foodQuotes.filter((q) => Number(q.pct_change || 0) >= 2.5);
    const grainTopic = topicMap.get("grain_food");
    const grainActive = Boolean(grainTopic && Number(grainTopic.mentions || 0) >= 2);
    const hoardingActive = Boolean(supplies?.hoarding_signal && supplies.hoarding_signal.status !== "CALM");
    if (hotFood.length > 0 || grainActive || hoardingActive) {
      const maxFood = hotFood.reduce((mx, q) => Math.max(mx, Number(q.pct_change || 0)), 0);
      const reasonsEn = [];
      const reasonsKo = [];
      for (const q of [...hotFood].sort((a, b) => Number(b.pct_change) - Number(a.pct_change)).slice(0, 2)) {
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
        icon: "🌾",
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
        icon: "🇰🇷",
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
    const cyberHighSigs = signals.filter((s) => s.theater === "CYBER-GRID" && s.impact === "HIGH");
    if (cyberTopicActive || cyberHighSigs.length > 0) {
      const reasonsEn = [];
      const reasonsKo = [];
      if (cyberTopicActive) {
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
        icon: "⚡",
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
      extraCount > 0
        ? isKo
          ? `${top.icon} ${title} (${reason}) 외 ${extraCount}건`
          : `${top.icon} ${title} (${reason}) +${extraCount} more`
        : `${top.icon} ${title} (${reason})`;

    const itemById = new Map((state.supplies.items || []).map((it) => [it.id, it]));
    const previewItems = Array.from(priorityMap.keys())
      .map((id) => itemById.get(id))
      .filter(Boolean)
      .slice(0, 3);
    chipsEl.innerHTML = previewItems
      .map((it) => {
        const label = isKo && it.name_ko ? it.name_ko : it.name;
        return `<span class="threat-item-mini-tag">${escapeHtml(label)}</span>`;
      })
      .join("");

    ctaBtn.textContent = isKo
      ? `🎒 맞춤 대비 (${priorityMap.size}종) →`
      : `🎒 Targeted Prep (${priorityMap.size}) →`;
    bridge.classList.remove("is-hidden");
  }

  function buildStage5PanelHtml(actions, isEmergency) {
    const isKo = state.lang === "ko";
    const heading = isKo
      ? isEmergency
        ? "🚨 5단계 개전 임계 경보 — 온라인 쇼핑 중단 · 민방위 대피 최우선"
        : "🛡️ 5단계(85%+) 비상 프로토콜 미리보기 — 개전 임계 시 쇼핑 대신 실행할 행동"
      : isEmergency
        ? "🚨 STAGE 5 WAR THRESHOLD — HALT SHOPPING · SHELTER PROTOCOL ACTIVE"
        : "🛡️ Stage 5 (85%+) Emergency Protocol Preview — Non-Commercial Civil Defense";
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
        <div class="prep-stage5-head">${escapeHtml(heading)}</div>
        <div class="prep-s5-grid">${cardsHtml}</div>
      </div>
    `;
  }

  function bindPrepInteractiveHandlers(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("[data-prep-own]").forEach((box) => {
      box.addEventListener("change", () => toggleOwnedSupply(box.dataset.prepOwn));
    });
    rootEl.querySelectorAll("[data-prep-market]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.prepMarket = btn.dataset.prepMarket;
        localStorage.setItem(PREP_MARKET_KEY, state.prepMarket);
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.prepFilter;
        state.prepFilterStage = val === "active" || val === "all" || val === "threat" ? val : Number(val);
        renderSurvivalPrep();
      });
    });
    rootEl.querySelectorAll("[data-prep-sim-stage]").forEach((btn) => {
      btn.addEventListener("click", () => simulateStageOnGauge(Number(btn.dataset.prepSimStage)));
    });
  }

  function renderSurvivalPrep() {
    if (!state.data || !state.supplies) return;
    const supplies = state.supplies;
    const isKo = state.lang === "ko";
    const market = getEffectiveMarket();

    const baseScore = clamp(state.data.overall.score, 0, 100);
    const hasSim = getActiveScenarioCount() > 0;
    const activeScore = hasSim ? clamp(baseScore + getSimulatedDelta(), 0, 100) : baseScore;
    const activeStage = getStageForScore(activeScore);
    const stageMeta =
      (supplies.stages || []).find((st) => st.stage === activeStage) || (supplies.stages || [])[1];

    const activeAlerts = detectActiveThreatAlerts(state.data, supplies);
    const priorityMap = getThreatPriorityMap(activeAlerts);
    if (state.prepFilterStage === "threat" && priorityMap.size === 0) {
      state.prepFilterStage = "active";
    }
    renderOverviewThreatBridge(activeAlerts, priorityMap);

    const stageBadge = el("prep-stage-badge");
    if (stageBadge && stageMeta) {
      stageBadge.textContent = activeAlerts.length > 0 ? `${stageMeta.code}·⚡${activeAlerts.length}` : stageMeta.code;
      stageBadge.className = `tab-count ${activeStage >= 4 ? "is-danger" : activeStage === 3 || activeAlerts.length > 0 ? "is-amber" : ""}`;
    }

    const items = supplies.items || [];
    const requiredItems = items.filter((it) => it.stage <= Math.min(4, activeStage === 5 ? 4 : activeStage));
    const ownedRequired = requiredItems.filter((it) => state.ownedSupplies.has(it.id));
    const missingRequired = requiredItems.filter((it) => !state.ownedSupplies.has(it.id));
    const readinessPct =
      requiredItems.length > 0 ? Math.round((ownedRequired.length / requiredItems.length) * 100) : 100;
    const gapBudget = missingRequired.reduce(
      (sum, it) => sum + Number(market === "kr" ? it.live_krw || it.ref_krw || 0 : it.ref_usd || 0),
      0
    );

    const stageTitle = isKo ? stageMeta.title_ko : stageMeta.title;
    const stageStance = isKo ? stageMeta.stance_ko : stageMeta.stance;
    const stageDirective = isKo ? stageMeta.directive_ko : stageMeta.directive;

    const hubPrepMeta = el("hub-prep-meta");
    if (hubPrepMeta) {
      const threatSuffixKo = activeAlerts.length > 0 ? ` · ⚡위협경보 ${activeAlerts.length}건` : "";
      const threatSuffixEn = activeAlerts.length > 0 ? ` · ⚡${activeAlerts.length} live alert(s)` : "";
      hubPrepMeta.textContent = isKo
        ? `현재 ${stageMeta.code} (${stageStance}) · 준비율 ${readinessPct}%${threatSuffixKo}`
        : `${stageMeta.code} active (${stageStance}) · ${readinessPct}% ready${threatSuffixEn}`;
    }

    // 1. Overview compact Survival Protocol card (when present)
    const overviewCard = el("overview-prep-card");
    if (overviewCard) {
      const topMissingOrStage = items.filter((it) => it.stage === Math.min(4, activeStage)).slice(0, 3);
      const previewContent =
        activeStage === 5
          ? buildStage5PanelHtml(supplies.stage5_actions, true)
          : `<div class="prep-items-grid is-compact">${topMissingOrStage
              .map((it) => buildSupplyCardHtml(it, activeStage, market, supplies.affiliate, true))
              .join("")}</div>`;

      overviewCard.innerHTML = `
        <div class="prep-ov-head">
          <div class="prep-ov-title-wrap">
            <div class="prep-ov-badges">
              <span class="prep-stance-pill is-${escapeHtml(stageMeta.severity)}">${escapeHtml(stageStance)}</span>
              ${
                hasSim
                  ? `<span class="mono-tag">${isKo ? `가상 시뮬 ${activeScore.toFixed(1)}% 기준` : `SIMULATED AT ${activeScore.toFixed(1)}%`}</span>`
                  : `<span class="mono-tag">${isKo ? `현재 지수 ${activeScore.toFixed(1)}% 연동` : `LIVE INDEX ${activeScore.toFixed(1)}%`}</span>`
              }
            </div>
            <h3 class="prep-ov-title">${escapeHtml(stageTitle)}</h3>
            <p class="prep-ov-desc">${escapeHtml(stageDirective)}</p>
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
            <div class="prep-mini-actions">
              <button class="seg-btn ${market === "global" ? "is-active" : ""}" data-prep-market="global" type="button">🌐 Global ($)</button>
              <button class="seg-btn ${market === "kr" ? "is-active" : ""}" data-prep-market="kr" type="button">🇰🇷 한국 (₩)</button>
              ${
                activeStage < 3
                  ? `<button class="btn-chip" data-prep-sim-stage="3" type="button">${isKo ? "⚡ 3단계(56%) 미리보기" : "⚡ Preview Stage 3 (56%)"}</button>`
                  : ""
              }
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
        ? `사재기 레이더: ${hs.status} (${hs.hit_count}건)`
        : `HOARDING RADAR: ${hs.status} (${hs.hit_count})`;
    }

    const stageStrip = el("prep-stage-strip");
    if (stageStrip) {
      stageStrip.innerHTML = (supplies.stages || [])
        .map((st) => {
          const isCurrent = st.stage === activeStage;
          const isSelected = state.prepFilterStage === st.stage;
          const label = isKo ? st.title_ko : st.title;
          return `
            <button type="button" class="prep-stage-pill ${isCurrent ? "is-current" : ""} ${isSelected ? "is-selected" : ""}" data-prep-filter="${st.stage}">
              <span class="prep-stage-range">${st.min}–${st.max}%</span>
              <strong>${escapeHtml(label)}</strong>
              <span class="prep-stage-state">${isCurrent ? (isKo ? "● 현재 활성" : "● ACTIVE") : st.stage > activeStage ? (isKo ? "잠금" : "LOCKED") : (isKo ? "포함됨" : "INCLUDED")}</span>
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
              .filter(Boolean)
              .map((it) => (isKo && it.name_ko ? it.name_ko : it.name))
              .slice(0, 4);
            const actionLinks = (al.action_ids || [])
              .map((id) => actionById.get(id))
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
            <span class="prep-threat-head-title">${isKo ? `⚡ 실시간 급등 위협 기반 우선 점검 (${activeAlerts.length}건 감지 — 상위 단계 품목 자동 해제됨)` : `⚡ Live Threat-Driven Priority Check (${activeAlerts.length} Active — Priority Gear Early-Unlocked)`}</span>
            <button type="button" class="btn-chip" data-prep-filter="threat">${isKo ? `맞춤 ${priorityMap.size}종만 보기` : `Show ${priorityMap.size} Priority Items`}</button>
          </div>
          <div class="prep-threat-grid">${cardsHtml}</div>
        `;
        bindPrepInteractiveHandlers(threatAlertsBox);
      }
    }

    const summaryBar = el("prep-summary-bar");
    if (summaryBar) {
      const hoardingNote = supplies.hoarding_signal
        ? isKo
          ? supplies.hoarding_signal.note_ko
          : supplies.hoarding_signal.note_en
        : "";
      summaryBar.innerHTML = `
        <div class="prep-sum-left">
          <div class="prep-ov-badges">
            <span class="prep-stance-pill is-${escapeHtml(stageMeta.severity)}">${escapeHtml(stageStance)}</span>
            <span class="mono-tag">${escapeHtml(stageTitle)} · ${activeScore.toFixed(1)}%</span>
          </div>
          <p class="prep-ov-desc">${escapeHtml(stageDirective)}</p>
          <p class="prep-hoarding-note">${escapeHtml(hoardingNote)}</p>
          <div class="prep-filter-row">
            ${
              priorityMap.size > 0
                ? `<button type="button" class="filter-btn is-threat-filter ${state.prepFilterStage === "threat" ? "is-active" : ""}" data-prep-filter="threat">${isKo ? `⚡ 위협 맞춤 (${priorityMap.size}종)` : `⚡ Live Threat (${priorityMap.size})`}</button>`
                : ""
            }
            <button type="button" class="filter-btn ${state.prepFilterStage === "active" ? "is-active" : ""}" data-prep-filter="active">${isKo ? `현재 필요 (${requiredItems.length}종)` : `Required Now (${requiredItems.length})`}</button>
            <button type="button" class="filter-btn ${state.prepFilterStage === "all" ? "is-active" : ""}" data-prep-filter="all">${isKo ? `전체 12종 보기` : `All 12 Supplies`}</button>
            ${activeStage < 3 ? `<button type="button" class="btn-chip" data-prep-sim-stage="3">${isKo ? "⚡ 3단계(호르무즈 봉쇄) 체험" : "⚡ Sim Stage 3 (56%)"}</button>` : ""}
            ${activeStage < 4 ? `<button type="button" class="btn-chip" data-prep-sim-stage="4">${isKo ? "⚡ 4단계(나토·러 충돌) 체험" : "⚡ Sim Stage 4 (80%)"}</button>` : ""}
          </div>
        </div>
        <div class="prep-sum-right">
          <div class="prep-readiness-row">
            <span>${isKo ? "생존 준비율" : "READINESS SCORE"}</span>
            <strong class="prep-readiness-pct">${readinessPct}%</strong>
          </div>
          <div class="prep-progress-track"><div class="prep-progress-fill" style="width:${readinessPct}%"></div></div>
          <div class="prep-gap-line">${
            missingRequired.length === 0
              ? isKo
                ? "✓ 현재 단계 필수 생존물품 100% 확보"
                : "✓ 100% stocked for current outbreak level"
              : isKo
                ? `미보유 ${missingRequired.length}종 추가 최저가 예상: ${formatBudgetTotal(gapBudget, market)}`
                : `${missingRequired.length} unowned item(s) · Est. lowest budget: ${formatBudgetTotal(gapBudget, market)}`
          }</div>
          <div class="prep-controls-row">
            <div class="seg-switch" role="group" aria-label="Market selector">
              <button class="seg-btn ${market === "global" ? "is-active" : ""}" data-prep-market="global" type="button">🌐 Global ($)</button>
              <button class="seg-btn ${market === "kr" ? "is-active" : ""}" data-prep-market="kr" type="button">🇰🇷 한국 (₩)</button>
            </div>
            <button id="btn-copy-prep" class="btn-chip" type="button">${isKo ? "준비율 복사" : "Copy Readiness"}</button>
          </div>
        </div>
      `;
      bindPrepInteractiveHandlers(summaryBar);
      const copyPrepBtn = el("btn-copy-prep");
      if (copyPrepBtn) {
        copyPrepBtn.addEventListener("click", () => {
          const summaryTxt = isKo
            ? `WHERE IS WW3? (${activeScore.toFixed(1)}% · ${stageTitle}) 내 생존 준비율 ${readinessPct}% (부족분 예상 최저가 ${formatBudgetTotal(gapBudget, market)})\n${buildShareUrl(hasSim)}`
            : `WHERE IS WW3? (${activeScore.toFixed(1)}% · ${stageTitle}) My Readiness: ${readinessPct}% (Est. missing gear: ${formatBudgetTotal(gapBudget, market)})\n${buildShareUrl(hasSim)}`;
          copyWithFeedback(copyPrepBtn, summaryTxt);
        });
      }
    }

    const stage5Top = el("prep-stage5-top");
    const stage5Bottom = el("prep-stage5-bottom");
    if (stage5Top && stage5Bottom) {
      if (activeStage === 5) {
        stage5Top.innerHTML = buildStage5PanelHtml(supplies.stage5_actions, true);
        stage5Bottom.innerHTML = "";
      } else {
        stage5Top.innerHTML = "";
        stage5Bottom.innerHTML = buildStage5PanelHtml(supplies.stage5_actions, false);
      }
    }

    const grid = el("prep-items-grid");
    if (grid) {
      let visibleItems = items;
      if (state.prepFilterStage === "threat" && priorityMap.size > 0) {
        visibleItems = items
          .filter((it) => priorityMap.has(it.id))
          .sort((a, b) => Number(state.ownedSupplies.has(a.id)) - Number(state.ownedSupplies.has(b.id)) || a.stage - b.stage);
      } else if (state.prepFilterStage === "active") {
        visibleItems = requiredItems;
      } else if (typeof state.prepFilterStage === "number") {
        visibleItems = state.prepFilterStage === 5 ? items : items.filter((it) => it.stage === state.prepFilterStage);
      }
      grid.innerHTML = visibleItems
        .map((it) => buildSupplyCardHtml(it, activeStage, market, supplies.affiliate, false, priorityMap.get(it.id) || null))
        .join("");
      bindPrepInteractiveHandlers(grid);
    }

    const disc = el("prep-disclosure");
    if (disc) {
      const priceNote =
        supplies.price_source === "naver_openapi"
          ? isKo
            ? "한국 최저가는 네이버 쇼핑 공식 API 기준 실시간 반영, 글로벌은 기준가 및 최저가순 정렬 링크입니다."
            : "Live KR prices synced via official Naver Shopping API; Global links sort live merchants lowest-price first."
          : isKo
            ? "예상가는 참고용 기준 범위이며 각 마켓 버튼은 최저가순(price_asc / tbs=p_ord:p) 실시간 검색 결과로 직접 연결됩니다. 추천 품목 외 과도한 사재기는 지양하세요."
            : "Reference estimates only; market links open live lowest-price sorted merchant search (tbs=p_ord:p / price-asc-rank / sort=price_asc). Zero markup added.";
      disc.textContent = priceNote;
    }
  }

  function formatDistanceToOutbreak(score) {
    const remaining = Math.max(0, 100 - clamp(score, 0, 100));
    if (remaining <= 0.05) {
      return I18N[state.lang].outbreakReached;
    }
    return state.lang === "ko"
      ? `선전포고(100%)까지 ${remaining.toFixed(1)}p 남음`
      : `${remaining.toFixed(1)} PTS TO WW3 DECLARATION`;
  }

  function getVerdictForScore(score) {
    if (state.lang === "ko") {
      if (score >= 98)
        return ["3차 세계대전 개전 · 선전포고 임계 도달", "전면전 임계선(100%) 도달. 강대국 간 선전포고 및 직접 충돌이 현실화된 상태입니다."];
      if (score >= 85)
        return ["DEFCON 1 · 개전 직전 (총동원 단계)", "1939년 개전 전야 수준입니다. 비상 물자, 대피 경로 및 가족 연락망을 즉시 점검하세요."];
      if (score >= 65)
        return ["DEFCON 2 · 강대국 직접 대치 국면", "쿠바 미사일 위기급 대치 국면입니다. 연료·현금·비상식량 점검이 필요한 경고 구간입니다."];
      if (score >= 45)
        return ["DEFCON 3 · 대규모 지역전 격화", "2022년 우크라이나 침공 당시 수준의 충격파입니다. 에너지·해협 봉쇄 여부를 예의주시하세요."];
      if (score >= 25)
        return ["DEFCON 4 · 국지전 지속 (전면전 여유 구간)", "다중 전선에서 국지전과 군비 경쟁이 진행 중이나, 3차 대전(100%)까지는 아직 상당한 여력이 있습니다."];
      return ["DEFCON 5 · 글로벌 평화 상태", "강대국 간 직접 충돌 징후가 거의 없는 평시 상태입니다. 안심하고 일상을 유지하세요."];
    }
    if (score >= 98)
      return ["WW3 OUTBREAK · FORMAL DECLARATION", "100% threshold reached. Great-power war declarations & direct strategic clash active."];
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
    return `${mm}-${dd} ${hh}:${min} UTC`;
  }

  function applyTheme(theme) {
    const resolved = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeVal === resolved);
    });
    if (state.data) renderTrendSparkline();
    window.dispatchEvent(new CustomEvent("ww3:themechange", { detail: { theme: resolved } }));
  }

  function applyLang(lang) {
    const resolved = lang === "ko" ? "ko" : "en";
    state.lang = resolved;
    document.documentElement.setAttribute("lang", resolved);
    localStorage.setItem(LANG_KEY, resolved);
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.lang === resolved);
    });

    const dict = I18N[resolved];
    el("site-subtitle").textContent = dict.subtitle;
    if (el("dial-label-left")) el("dial-label-left").textContent = dict.dialLeft;
    if (el("dial-label-right")) el("dial-label-right").textContent = dict.dialRight;
    if (el("scale-label-left")) el("scale-label-left").textContent = dict.scaleLeft;
    if (el("scale-label-right")) el("scale-label-right").textContent = dict.scaleRight;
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
    if (state.data) renderAll();
  }

  function getSimulatedDelta() {
    if (!state.data) return 0;
    let delta = 0;
    for (const sc of state.data.what_if_scenarios) {
      if (state.selectedScenarios.has(sc.id)) delta += sc.delta;
    }
    for (const c of state.customScenarios) {
      if (c.selected) delta += c.delta;
    }
    return delta;
  }

  function getActiveScenarioCount() {
    return state.selectedScenarios.size + state.customScenarios.filter((c) => c.selected).length;
  }

  function getTheaterScenarioBoost(theaterId) {
    if (!state.data) return 0;
    let boost = 0;
    for (const sc of state.data.what_if_scenarios) {
      if (state.selectedScenarios.has(sc.id) && sc.theater_id === theaterId) boost += sc.delta;
    }
    return boost;
  }

  function syncUrlState() {
    const existingPost = new URLSearchParams(window.location.search).get("post");
    const params = new URLSearchParams();
    if (state.activeTab && state.activeTab !== "overview") params.set("tab", state.activeTab);
    if (state.activeTab === "warroom" && existingPost) params.set("post", existingPost);
    if (state.selectedScenarios.size > 0) params.set("s", Array.from(state.selectedScenarios).join(","));
    if (state.customScenarios.length > 0) {
      params.set(
        "c",
        state.customScenarios.map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}`).join(";")
      );
    }
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  }

  function buildShareUrl(forceSimulatorTab = false) {
    const params = new URLSearchParams();
    if (forceSimulatorTab) params.set("tab", "simulator");
    if (state.selectedScenarios.size > 0) params.set("s", Array.from(state.selectedScenarios).join(","));
    if (state.customScenarios.length > 0) {
      params.set(
        "c",
        state.customScenarios.map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}`).join(";")
      );
    }
    const qs = params.toString();
    return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ""}`;
  }

  function buildShareSummaryText() {
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const projScore = clamp(baseScore + simDelta, 0, 100);
    const distLabel = formatDistanceToOutbreak(projScore);
    const titles = [
      ...state.data.what_if_scenarios
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => (state.lang === "ko" && sc.short_label_ko ? sc.short_label_ko : sc.short_label || sc.title)),
      ...state.customScenarios.filter((c) => c.selected).map((c) => c.title),
    ];
    if (titles.length === 0) {
      return `WHERE IS WW3? Global Outbreak Gauge is at ${baseScore.toFixed(1)}% (${distLabel} · 100% = WW3).\n${buildShareUrl(false)}`;
    }
    return `WHERE IS WW3? If [${titles.join(" + ")}] hits, the Outbreak Gauge jumps ${baseScore.toFixed(1)}% → ${projScore.toFixed(1)}% (${formatSigned(simDelta, "p")} · ${distLabel}).\nSimulate it: ${buildShareUrl(true)}`;
  }

  function openShareOnX() {
    const text = buildShareSummaryText();
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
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
    window.setTimeout(() => {
      buttonEl.textContent = original;
      buttonEl.classList.remove("is-copied");
    }, 1700);
  }

  function downloadShareCardPng() {
    if (!state.data) return;
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const hasSim = getActiveScenarioCount() > 0;
    const activeScore = hasSim ? clamp(baseScore + simDelta, 0, 100) : baseScore;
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
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => `${sc.short_label || sc.title} (${formatSigned(sc.delta, "p")})`),
      ...state.customScenarios.filter((c) => c.selected).map((c) => `${c.title} (${formatSigned(c.delta, "p")})`),
    ];
    if (activeTitles.length > 0) {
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
    if (q.unit === "krw") return `₩${Math.round(p).toLocaleString("en-US")}`;
    if (q.unit === "index" || q.symbol === "^VIX" || q.symbol === "DX-Y.NYB") return p.toFixed(2);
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
          .replace("US Dollar Index ", "")
          .replace("CBOE Volatility Index", "VIX")
          .replace("US Aerospace & Defense ETF", "Defense ETF");
        return `<span class="ticker-item ${flashClass}" data-ticker-sym="${escapeHtml(q.symbol)}"><span class="ticker-sym">${escapeHtml(shortName)}</span> <strong>${priceStr}</strong> <span class="ticker-pct ${dirClass}">${sign}${Number(q.pct_change).toFixed(2)}%</span></span>`;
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

  function renderHero() {
    const { overall, signals, pulse_metrics: pulse, market_tape: tape } = state.data;
    const baseScore = clamp(overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const hasSim = getActiveScenarioCount() > 0;
    const activeScore = hasSim ? clamp(baseScore + simDelta, 0, 100) : baseScore;

    el("data-mode").textContent = `${(signals || []).length} SIGNALS`;
    el("updated-at").textContent = formatTimestamp(state.data.updated_at);
    el("signal-count-badge").textContent = String((signals || []).length);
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

    const [tierText, realityText] = getVerdictForScore(activeScore);
    const tierEl = el("tier-pill");
    tierEl.textContent = tierText;
    tierEl.classList.toggle("is-critical", activeScore >= 65);
    el("sim-indicator").classList.toggle("is-hidden", !hasSim);
    el("reality-headline").textContent = realityText;
    el("overall-briefing").textContent =
      state.lang === "ko" && overall.briefing_ko ? overall.briefing_ko : overall.briefing;

    // 3 Pulse Cards
    const isKo = state.lang === "ko";
    const brent = (tape || []).find((q) => q.symbol === "BZ=F") || (tape || [])[0];
    const gold = (tape || []).find((q) => q.symbol === "GC=F");
    if (brent && gold) {
      el("pulse-market-val").textContent = isKo
        ? `유가 $${brent.price.toFixed(1)} · 금 $${Math.round(gold.price)}`
        : `Oil $${brent.price.toFixed(1)} · Gold $${Math.round(gold.price)}`;
      el("pulse-market-sub").textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
    } else {
      el("pulse-market-val").textContent = `${state.data.channels?.[1]?.score ?? "--"}%`;
    }

    const totalSig = (signals || []).length;
    const corrob = pulse?.multi_source_clusters ?? 0;
    const rawScanned = state.data.raw_scanned_count || totalSig;
    el("pulse-intel-val").textContent = isKo ? `${totalSig}건 수집 첩보` : `${totalSig} Active Dispatches`;
    el("pulse-intel-sub").textContent = isKo
      ? `${rawScanned}건 스캔 · ${corrob}건 복수 외신 검증`
      : `${rawScanned} scanned · ${corrob} multi-outlet verified`;

    renderCrowdMeter(baseScore);
    renderTopDrivers();
    renderHeroTriggers(baseScore, activeScore, simDelta, hasSim);
    updateDocumentTitle(activeScore, hasSim);

    // Compact Sub-Page Status Bar & Main Sim Banner
    const subScore = el("subbar-score");
    const subTier = el("subbar-tier");
    const subDist = el("subbar-dist");
    const subReset = el("subbar-reset-sim");
    if (subScore) subScore.textContent = `${activeScore.toFixed(1)}%${hasSim ? " (SIM)" : ""}`;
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
            ? `⚡ 가상 시나리오 시뮬레이션 적용 중 (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`
            : `⚡ What-If Simulation Active (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`;
      }
    }

    const hubMarketsMeta = el("hub-markets-meta");
    if (hubMarketsMeta) {
      const mktCount = (tape || []).length;
      const chMarket = (state.data.channels || []).find((c) => c.id === "market_stress");
      const mktScore = chMarket ? Number(chMarket.score || 0).toFixed(1) : "--";
      hubMarketsMeta.textContent =
        state.lang === "ko"
          ? `${mktCount}개 전쟁 자산 실시간 · 시장 스트레스 ${mktScore}%`
          : `${mktCount} live war assets · Market stress ${mktScore}%`;
    }
    const hubFrontsMeta = el("hub-fronts-meta");
    if (hubFrontsMeta) {
      const ths = state.data.theaters || [];
      const hottest = [...ths].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0];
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
          ? cnt > 0
            ? `현재 ${cnt}개 가상 시나리오 활성화 (${formatSigned(simDelta, "p")})`
            : `${(state.data.what_if_scenarios || []).length}개 개전·완화 시나리오 스위치`
          : cnt > 0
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
    const nums = (values || []).map(Number).filter((n) => Number.isFinite(n));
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
      Array.isArray(rawDrivers) && rawDrivers.length > 0
        ? rawDrivers.slice(0, 3)
        : (state.data.signals || []).slice(0, 3).map((s, idx) => ({
            rank: idx + 1,
            title: s.title,
            theater: s.theater || "GLOBAL",
            delta_effect: s.delta_effect || "+0.5",
            url: s.url || "#",
            reason_tag: s.corroboration > 1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name,
            reason_tag_ko: s.corroboration > 1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name,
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
              <button class="link-btn" data-driver-zone="${escapeHtml(zoneId)}" type="button">${isKo ? "🗺️ 지도" : "🗺️ Map"}</button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-driver-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.WW3Map?.focusZone?.(btn.dataset.driverZone || "global");
      });
    });
  }

  function renderCrowdMeter(baseScore) {
    // Deterministic seeded crowd baseline slightly warmer than algo + user vote blend
    const seedCrowd = clamp(baseScore + 4.5, 12, 96);
    const displayCrowd = state.userVote !== null ? seedCrowd * 0.82 + state.userVote * 0.18 : seedCrowd;
    el("crowd-score-val").textContent = `${displayCrowd.toFixed(1)}%`;
    document.querySelectorAll(".crowd-btn").forEach((btn) => {
      btn.classList.toggle("is-voted", Number(btn.dataset.vote) === state.userVote);
    });
  }

  function renderHeroTriggers(baseScore, activeScore, simDelta, hasSim) {
    const wrap = el("hero-trigger-pills");
    wrap.innerHTML = "";
    for (const sc of state.data.what_if_scenarios || []) {
      const active = state.selectedScenarios.has(sc.id);
      const isNeg = sc.delta < 0;
      const shortName =
        state.lang === "ko" && sc.short_label_ko
          ? sc.short_label_ko
          : sc.short_label || sc.title;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `trigger-pill ${active ? "is-active" : ""} ${isNeg ? "is-deesc" : ""}`;
      btn.innerHTML = `
        <span>${active ? "✓" : isNeg ? "–" : "+"} ${escapeHtml(shortName)}</span>
        <span class="trigger-delta">${formatSigned(sc.delta, "%")}</span>
      `;
      btn.addEventListener("click", () => {
        if (state.selectedScenarios.has(sc.id)) {
          state.selectedScenarios.delete(sc.id);
        } else {
          state.selectedScenarios.add(sc.id);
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
    const { overall, historical_markers: markers = [] } = state.data;
    const baseScore = clamp(overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const hasSim = getActiveScenarioCount() > 0;
    const simScore = clamp(baseScore + simDelta, 0, 100);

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

    const pinWrap = el("scale-markers");
    const pillsWrap = el("marker-pills");
    pinWrap.innerHTML = "";
    pillsWrap.innerHTML = "";

    for (const m of markers) {
      const isActive = m.id === state.activeMarkerId;
      const mLabel = state.lang === "ko" && m.label_ko ? m.label_ko : m.label;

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

    const active = markers.find((m) => m.id === state.activeMarkerId) || markers[0];
    if (active) {
      const compareScore = hasSim ? simScore : baseScore;
      const gap = compareScore - active.score;
      const aLabel = state.lang === "ko" && active.label_ko ? active.label_ko : active.label;
      const aNote = state.lang === "ko" && active.note_ko ? active.note_ko : active.note;
      el("marker-detail-title").textContent = `${active.year} · ${aLabel} (${active.score}%)`;
      el("marker-detail-gap").textContent =
        gap >= 0 ? `+${gap.toFixed(1)}p ABOVE BENCHMARK` : `${Math.abs(gap).toFixed(1)}p BELOW BENCHMARK`;
      el("marker-detail-note").textContent = aNote;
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
    const scores = history.map((d) => d.score);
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

  function buildSignalCardHtml(sig) {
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
    const newBadgeHtml = state.newSignalIds.has(sig.id)
      ? `<span class="new-sig-pill">${isKo ? "속보 NEW" : "LIVE NEW"}</span>`
      : "";
    const corrobHtml =
      corrob > 1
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

    const discussLabel = state.lang === "ko" ? "💬 워룸 인용 토론" : "💬 Discuss in War Room";

    return `
      <article class="signal-card">
        <div class="signal-head">
          <span class="signal-tags">
            ${newBadgeHtml}
            <span class="impact-pill ${escapeHtml(sig.impact)}">${escapeHtml(sig.impact)}</span>
            <span class="channel-pill">${escapeHtml(channelName)}</span>
            ${corrobHtml}
            <span>${escapeHtml(theaterName)}</span>
            <span>·</span>
            <span>${escapeHtml(sig.source_name)}</span>
          </span>
          <span>${escapeHtml(formatTimestamp(sig.timestamp))} (${escapeHtml(sig.delta_effect)}p)</span>
        </div>
        <div class="signal-headline">${headlineHtml}</div>
        <div class="signal-summary">${escapeHtml(sig.summary)}</div>
        <div class="signal-foot-row">
          <div>${relatedHtml}</div>
          <button
            class="discuss-sig-btn"
            type="button"
            data-cite-title="${escapeHtml(sig.title)}"
            data-cite-url="${escapeHtml(sig.url || "")}"
            data-cite-source="${escapeHtml(sig.source_name)}"
            data-cite-theater="${escapeHtml(sig.theater)}"
          >${discussLabel}</button>
        </div>
      </article>
    `;
  }

  function bindCiteButtons(container) {
    if (!container) return;
    container.querySelectorAll("[data-cite-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.dispatchEvent(
          new CustomEvent("ww3:citesignal", {
            detail: {
              title: btn.dataset.citeTitle || "",
              url: btn.dataset.citeUrl || "",
              source: btn.dataset.citeSource || "",
              theater: btn.dataset.citeTheater || "GLOBAL",
            },
          })
        );
        switchTab("warroom");
      });
    });
  }

  function renderTrendingTopics() {
    const bar = el("trending-topics-bar");
    const list = el("trending-topics-list");
    if (!bar || !list || !state.data) return;
    const topics = state.data.trending_topics || [];
    if (!topics.length) {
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
        const chosen = topics.find((item) => item.id === btn.dataset.topicId);
        if (!chosen) return;
        if (state.activeTopic?.id === chosen.id) {
          state.activeTopic = null;
          state.searchQuery = "";
          if (el("signal-search")) el("signal-search").value = "";
          renderTrendingTopics();
          renderSignals();
          return;
        }
        state.activeTopic = chosen;
        state.channelFilter = "ALL";
        state.theaterFilter = "ALL";
        state.searchQuery = chosen.query || "";
        if (el("signal-search")) el("signal-search").value = state.searchQuery;
        el("channel-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.th === "ALL"));
        switchTab("signals");
        renderTrendingTopics();
        renderSignals();
      });
    });
  }

  function renderSignals() {
    const allSignals = state.data.signals || [];

    // Overview Top 5 Preview (only if element exists)
    const topEl = el("overview-top-signals");
    if (topEl) {
      topEl.innerHTML = allSignals
        .slice(0, 5)
        .map(buildSignalCardHtml)
        .join("");
      bindCiteButtons(topEl);
    }

    // Filtered Full Feed
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = allSignals.filter((sig) => {
      if (state.channelFilter !== "ALL" && sig.channel !== state.channelFilter) return false;
      if (state.theaterFilter !== "ALL" && sig.theater !== state.theaterFilter) return false;
      if (q) {
        const hay = `${sig.title} ${sig.summary} ${sig.source_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const isKo = state.lang === "ko";
    const topicBanner = el("active-topic-banner");
    const topicLabel = el("active-topic-label");
    if (topicBanner && topicLabel) {
      if (state.activeTopic) {
        topicBanner.classList.remove("is-hidden");
        const tag = isKo && state.activeTopic.tag_ko ? state.activeTopic.tag_ko : state.activeTopic.tag;
        topicLabel.textContent = isKo
          ? `🔥 ${tag} 관련 실시간 급상승 징후 (${filtered.length}건)`
          : `🔥 ${tag} Surge Filter (${filtered.length} matching dispatches)`;
      } else {
        topicBanner.classList.add("is-hidden");
      }
    }

    el("feed-showing-count").textContent = isKo
      ? `전체 ${allSignals.length}건 중 ${filtered.length}건 표시`
      : `Showing ${filtered.length} of ${allSignals.length} signals`;
    const listEl = el("signal-list");
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="signal-card"><span class="row-desc">${isKo ? "선택한 필터 조건에 해당하는 징후가 없습니다." : "No signals match the selected filter."}</span></div>`;
      return;
    }
    listEl.innerHTML = filtered.map(buildSignalCardHtml).join("");
    bindCiteButtons(listEl);
  }

  function renderWarMarketsBoard() {
    const tape = state.data.market_tape || [];
    const badge = el("market-count-badge");
    if (badge) badge.textContent = String(tape.length);
    const isKo = state.lang === "ko";
    const allMktBtn = document.querySelector('#market-cat-filters [data-mkt-cat="ALL"]');
    if (allMktBtn) {
      allMktBtn.textContent = isKo ? `전체 (${tape.length}종)` : `All (${tape.length})`;
    }

    const stressBar = el("markets-stress-summary");
    if (stressBar) {
      const chMkt = (state.data.channels || []).find((c) => c.id === "market_stress");
      const topMover = [...tape].sort((a, b) => Number(b.pct_change || 0) - Number(a.pct_change || 0))[0];
      const mktScoreStr = chMkt ? `${Number(chMkt.score || 0).toFixed(1)}% (${formatSigned(Number(chMkt.delta_24h || 0), "p")})` : "--";
      const mktStatus = chMkt?.status || "ACTIVE";
      const topName = topMover ? (isKo && topMover.label_ko ? topMover.label_ko : topMover.label) : "--";
      const topPct = topMover ? `${topMover.pct_change >= 0 ? "+" : ""}${Number(topMover.pct_change).toFixed(2)}%` : "--";
      const wsLabel = state.wsConnected
        ? isKo
          ? "BTC · PAXG(금) 24/7 실시간 연결됨"
          : "BTC & PAXG 24/7 Live WebSocket"
        : isKo
          ? "45초 주기 시장 스냅샷 동기화"
          : "45s Live Market Sync";
      stressBar.innerHTML = `
        <span class="stress-pill-item"><strong>${isKo ? "CH-02 시장 스트레스" : "CH-02 MARKET STRESS"}</strong> ${escapeHtml(mktScoreStr)} · <span class="mono-tag">${escapeHtml(mktStatus)}</span></span>
        <span class="stress-pill-item"><strong>${isKo ? "24H 최대 급등" : "TOP 24H SURGE"}</strong> ${escapeHtml(topName)} <span class="delta-badge ${topMover && topMover.pct_change >= 0 ? "is-up" : "is-down"}">${escapeHtml(topPct)}</span></span>
        <span class="stress-pill-item"><strong>24/7 STREAM</strong> ${escapeHtml(wsLabel)}</span>
      `;
    }

    const grid = el("war-markets-grid");
    if (!grid) return;
    const catLabels = {
      energy: isKo ? "에너지" : "ENERGY",
      food: isKo ? "식량·곡물" : "FOOD / GRAIN",
      currency: isKo ? "외환·달러" : "FX / CURRENCY",
      crypto: isKo ? "24/7 크립토" : "CRYPTO 24/7",
      safe_haven: isKo ? "안전자산" : "SAFE HAVEN",
      defense: isKo ? "방산" : "DEFENSE",
      volatility: isKo ? "변동성" : "VOLATILITY",
      macro: isKo ? "매크로" : "MACRO",
    };

    const filtered = tape.filter((q) => {
      const cat = q.category || "macro";
      if (state.marketCatFilter === "ALL") return true;
      if (state.marketCatFilter === "safe_haven") {
        return cat === "safe_haven" || cat === "defense" || cat === "volatility";
      }
      return cat === state.marketCatFilter;
    });

    grid.innerHTML = filtered
      .map((q) => {
        const sign = q.pct_change >= 0 ? "+" : "";
        const isUp = q.pct_change >= 0;
        const cat = q.category || "macro";
        const name = isKo && q.label_ko ? q.label_ko : q.label;
        const note = isKo && q.war_signal_ko ? q.war_signal_ko : q.war_signal || "";
        const sparkSvg = buildMiniSparklineSvg(q.sparkline, isUp ? "var(--accent)" : "var(--green)", 88, 24);
        const flashDir = state.flashSymbols.get(q.symbol);
        const flashClass = flashDir === "up" ? "tick-flash-up" : flashDir === "down" ? "tick-flash-down" : "";
        const is247 = q.symbol === "BTC-USD" || q.symbol === "PAXG-USD";
        const liveBadge = is247 ? `<span class="live-247-pill">24/7 WS</span>` : "";
        return `
          <article class="market-card ${Math.abs(q.pct_change) >= 2.5 ? "is-hot" : ""} ${flashClass}" data-card-sym="${escapeHtml(q.symbol)}">
            <div class="market-card-top">
              <span class="channel-pill">${escapeHtml(catLabels[cat] || cat.toUpperCase())}</span>
              <span class="signal-tags">${liveBadge}<span class="mono-tag">${escapeHtml(q.symbol)}</span></span>
            </div>
            <div class="market-card-title">${escapeHtml(name)}</div>
            <div class="market-card-price-row">
              <strong class="market-card-price">${escapeHtml(formatMarketPrice(q))}</strong>
              <span class="delta-badge ${isUp ? "is-up" : "is-down"}">${sign}${Number(q.pct_change).toFixed(2)}%</span>
            </div>
            ${
              sparkSvg
                ? `<div class="market-spark-wrap"><span class="mono-tag">14D</span>${sparkSvg}</div>`
                : ""
            }
            <p class="market-card-note">${escapeHtml(note)}</p>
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
      const mapBtnLabel = isKo ? "🗺️ 지도 보기" : "🗺️ View on Map";
      const sigBtnLabel = isKo ? "📡 전선 징후" : "📡 Front Intel";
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
        window.WW3Map?.focusZone?.(btn.dataset.focusZone);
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
          .forEach((b) => b.classList.toggle("is-active", b.dataset.ch === "ALL"));
        el("theater-filters")
          ?.querySelectorAll(".filter-btn")
          .forEach((b) => b.classList.toggle("is-active", b.dataset.th === thId));
        renderTrendingTopics();
        renderSignals();
        switchTab("signals");
      });
    });

    const layersStrip = el("layers-breakdown-strip");
    if (layersStrip && state.data.overall?.layers) {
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

  function renderSimulator() {
    const isKo = state.lang === "ko";
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const projScore = clamp(baseScore + simDelta, 0, 100);
    const activeCount = getActiveScenarioCount();

    el("sim-base-val").textContent = `${baseScore.toFixed(1)}%`;
    el("sim-proj-val").textContent = `${projScore.toFixed(1)}%`;
    el("sim-active-count").textContent = isKo ? `${activeCount}개 활성화` : `${activeCount} active`;

    const diffBadge = el("sim-diff-badge");
    diffBadge.textContent = formatSigned(simDelta, "p");
    diffBadge.className = `delta-badge ${simDelta > 0 ? "is-up" : simDelta < 0 ? "is-down" : ""}`;

    const listEl = el("scenario-list");
    listEl.innerHTML = "";

    for (const sc of state.data.what_if_scenarios || []) {
      const checked = state.selectedScenarios.has(sc.id);
      const isNeg = sc.delta < 0;
      const sTitle = state.lang === "ko" && sc.title_ko ? sc.title_ko : sc.title;
      const sRat = state.lang === "ko" && sc.rationale_ko ? sc.rationale_ko : sc.rationale;

      const label = document.createElement("label");
      label.className = "scenario-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "scenario-check";
      checkbox.checked = checked;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) state.selectedScenarios.add(sc.id);
        else state.selectedScenarios.delete(sc.id);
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
        <div class="row-desc">${escapeHtml(sRat)}</div>
      `;
      label.appendChild(checkbox);
      label.appendChild(body);
      listEl.appendChild(label);
    }

    for (const custom of state.customScenarios) {
      const isNeg = custom.delta < 0;
      const row = document.createElement("div");
      row.className = "scenario-row";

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
        <div class="row-desc">Encoded directly in share URL · <button class="link-btn" data-remove-custom="${escapeHtml(custom.id)}" type="button">Remove</button></div>
      `;
      row.appendChild(checkbox);
      row.appendChild(body);
      listEl.appendChild(row);
    }

    listEl.querySelectorAll("[data-remove-custom]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        state.customScenarios = state.customScenarios.filter((c) => c.id !== btn.dataset.removeCustom);
        renderAll();
        syncUrlState();
      });
    });
  }

  function renderAll() {
    renderMarketTape();
    renderTrendingTopics();
    renderDialBenchmarks();
    renderHero();
    renderMarkers();
    renderTrendSparkline();
    renderSignals();
    renderWarMarketsBoard();
    renderTheatersAndChannels();
    renderSimulator();
    renderSurvivalPrep();
    window.dispatchEvent(new CustomEvent("ww3:statechange"));
  }

  function switchTab(tabName, updateUrl = true) {
    const allowed = new Set(["overview", "map", "markets", "theaters", "prep", "warroom", "signals", "simulator"]);
    const resolved = allowed.has(tabName) ? tabName : "overview";
    state.activeTab = resolved;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === resolved;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.id !== `tab-${resolved}`);
    });
    const subBar = el("subpage-status-bar");
    if (subBar) {
      subBar.classList.toggle("is-hidden", resolved === "overview");
    }
    if (updateUrl) {
      syncUrlState();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    window.dispatchEvent(new CustomEvent("ww3:tabchange", { detail: { tab: resolved } }));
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
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
      for (const id of rawScenarios.split(",").map((x) => x.trim()).filter(Boolean)) {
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
          if (title && !Number.isNaN(delta)) parsed.push({ id, title, delta, selected });
        }
      }
      state.customScenarios = parsed;
    }
    const requestedTab = params.get("tab");
    if (requestedTab) switchTab(requestedTab, false);
  }

  function bindEvents() {
    document.querySelectorAll("[data-theme-val]").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.themeVal));
    });
    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.addEventListener("click", () => applyLang(btn.dataset.lang));
    });
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.jump));
    });

    document.querySelectorAll(".crowd-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.dataset.vote);
        state.userVote = val;
        localStorage.setItem(VOTE_KEY, String(val));
        if (state.data) renderCrowdMeter(state.data.overall.score);
        window.dispatchEvent(new CustomEvent("ww3:panicvote", { detail: { vote: val } }));
      });
    });

    el("btn-reset-sim")?.addEventListener("click", resetSimulation);
    el("btn-hero-reset")?.addEventListener("click", resetSimulation);
    el("btn-main-sim-reset")?.addEventListener("click", resetSimulation);
    el("subbar-reset-sim")?.addEventListener("click", resetSimulation);

    el("btn-share-x")?.addEventListener("click", openShareOnX);
    el("btn-sim-share-x")?.addEventListener("click", openShareOnX);

    el("btn-copy-sim-link")?.addEventListener("click", () =>
      copyWithFeedback(el("btn-copy-sim-link"), buildShareUrl(true))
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
        el("channel-filters").querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.channelFilter = btn.dataset.ch || "ALL";
        renderSignals();
      });
    });

    el("theater-filters").querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("theater-filters").querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.theaterFilter = btn.dataset.th || "ALL";
        renderSignals();
      });
    });

    el("signal-search").addEventListener("input", (e) => {
      state.searchQuery = e.target.value || "";
      if (state.activeTopic) {
        state.activeTopic = null;
        renderTrendingTopics();
      }
      renderSignals();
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
      window.WW3Map?.focusZone?.(zoneId);
    });

    el("btn-topic-prep")?.addEventListener("click", () => {
      const alerts = detectActiveThreatAlerts(state.data, state.supplies);
      state.prepFilterStage = alerts.length > 0 ? "threat" : "active";
      renderSurvivalPrep();
      switchTab("prep");
    });

    el("btn-overview-threat-prep")?.addEventListener("click", () => {
      state.prepFilterStage = "threat";
      renderSurvivalPrep();
      switchTab("prep");
    });

    el("btn-alert-toggle")?.addEventListener("click", toggleBreakingAlerts);

    el("market-cat-filters")?.querySelectorAll("[data-mkt-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        el("market-cat-filters").querySelectorAll("[data-mkt-cat]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.marketCatFilter = btn.dataset.mktCat || "ALL";
        renderWarMarketsBoard();
      });
    });

    el("custom-scenario-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = el("custom-scenario-title");
      const deltaInput = el("custom-scenario-delta");
      const title = titleInput.value.trim().slice(0, 60);
      const delta = clamp(Number.parseFloat(deltaInput.value), -25, 25);
      if (!title || Number.isNaN(delta)) return;
      if (state.customScenarios.length >= 5) state.customScenarios.shift();
      state.customScenarios.push({
        id: `c${Date.now().toString(36)}`,
        title,
        delta: Math.round(delta * 10) / 10,
        selected: true,
      });
      titleInput.value = "";
      renderAll();
      syncUrlState();
    });

    const dialog = el("methodology-dialog");
    el("btn-methodology").addEventListener("click", () => dialog.showModal());
    el("btn-close-modal").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });

    el("btn-refresh-now")?.addEventListener("click", () => {
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true)]);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && Date.now() - state.lastSyncAt > 45000) {
        pollLiveMarketsAndData(false);
      }
    });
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
      toast.querySelector(".toast-close")?.addEventListener("click", () => toast.remove());
      toast.querySelector(".toast-cta")?.addEventListener("click", () => {
        if (targetTab === "prep") {
          const alerts = detectActiveThreatAlerts(state.data, state.supplies);
          if (alerts.length > 0) state.prepFilterStage = "threat";
          renderSurvivalPrep();
        }
        switchTab(targetTab);
        toast.remove();
      });
      stack.appendChild(toast);
      if (autoDismissMs > 0) {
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
        activeAlerts.length > 0
          ? isKo
            ? `현재 실시간 위협 ${activeAlerts.length}건 감지 중 · 신규 HIGH 속보 및 DEFCON 단계 상승 시 즉시 알림이 표시됩니다.`
            : `${activeAlerts.length} active threat(s) detected · Instant alerts armed for new HIGH dispatches & DEFCON shifts.`
          : isKo
            ? "신규 HIGH 속보 및 위기 단계 상승 시 즉시 브라우저·화면 알림으로 알려드립니다."
            : "Instant alerts armed for new HIGH dispatches & DEFCON stage shifts.";
      fireBreakingAlert({
        id: `toggle-on-${Date.now()}`,
        title: isKo ? "🔔 실시간 위기·속보 알림 활성화" : "🔔 Live Breaking Alerts Enabled",
        body: countMsg,
        ctaLabel:
          activeAlerts.length > 0
            ? isKo
              ? "🎒 위협 맞춤 대비 보기"
              : "🎒 Open Targeted Prep"
            : "",
        targetTab: "prep",
        autoDismissMs: 7000,
        force: true,
      });
    } else {
      fireBreakingAlert({
        id: `toggle-off-${Date.now()}`,
        title: isKo ? "🔕 실시간 속보 알림 해제" : "🔕 Live Breaking Alerts Paused",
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
      document.title = `[SIM ${activeScore.toFixed(1)}%] WHERE IS WW3?`;
      return;
    }
    const d24 = Number(state.data?.overall?.delta_24h || 0);
    const arrow = d24 > 0.05 ? "▲" : d24 < -0.05 ? "▼" : "•";
    document.title = `[${activeScore.toFixed(1)}% ${arrow}] WHERE IS WW3? — Live Outbreak Gauge`;
  }

  function updateLiveStatusUi() {
    const dot = el("live-stream-dot");
    const txt = el("live-stream-text");
    if (!dot || !txt) return;
    dot.classList.toggle("is-ws", state.wsConnected);
    dot.classList.toggle("is-poll", !state.wsConnected);

    const isKo = state.lang === "ko";
    const secAgo = state.lastSyncAt ? Math.max(0, Math.floor((Date.now() - state.lastSyncAt) / 1000)) : 0;
    if (state.wsConnected) {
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
      const brent = tape.find((x) => x.symbol === "BZ=F");
      const gold = tape.find((x) => x.symbol === "GC=F") || tape.find((x) => x.symbol === "PAXG-USD");
      if (brent && gold && el("pulse-market-val") && el("pulse-market-sub")) {
        const isKo = state.lang === "ko";
        el("pulse-market-val").textContent = isKo
          ? `유가 $${brent.price.toFixed(1)} · 금 $${Math.round(gold.price)}`
          : `Oil $${brent.price.toFixed(1)} · Gold $${Math.round(gold.price)}`;
        el("pulse-market-sub").textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
      }
    }
  }

  function applyLiveQuotesPayload(liveQuotes, liveMarketRaw) {
    if (!state.data || !Array.isArray(liveQuotes) || !liveQuotes.length) return;
    const prevBySym = new Map((state.data.market_tape || []).map((q) => [q.symbol, q]));
    for (const q of liveQuotes) {
      const prev = prevBySym.get(q.symbol);
      if (prev && Number.isFinite(prev.price) && q.price !== prev.price) {
        triggerSymbolFlash(q.symbol, q.price > prev.price ? "up" : "down");
      }
    }
    state.data.market_tape = liveQuotes;
    const prevScore = Number(state.data.overall?.score || 0);
    const prevStage = getStageForScore(prevScore);

    if (Number.isFinite(liveMarketRaw) && Array.isArray(state.data.channels) && state.data.channels.length >= 4) {
      const chMap = new Map(state.data.channels.map((c) => [c.id, c]));
      const ch1 = Number(chMap.get("news_gdelt")?.score ?? 44.0);
      const ch3 = Number(chMap.get("osint_maritime")?.score ?? 45.0);
      const ch4 = Number(chMap.get("public_attention")?.score ?? 20.0);
      const nextCh2 = Math.round(clamp(38.0 + ((liveMarketRaw - 55.8) / 5.0) * 12.0, 5.0, 98.0) * 10) / 10;
      const mktCh = chMap.get("market_stress");
      if (mktCh) {
        mktCh.score = nextCh2;
        mktCh.status = nextCh2 >= 75.0 ? "SPIKE" : "ACTIVE";
      }

      const structuralDriver = ch1 * 0.45 + ch3 * 0.35 + nextCh2 * 0.20;
      const velocityDriver = ch1 * 0.35 + nextCh2 * 0.25 + ch3 * 0.20 + ch4 * 0.20;
      const superpowerPts = Number(state.data.overall?.layers?.superpower || 0);
      const structuralPts = Math.round(clamp(8.0 + (structuralDriver / 100.0) * 20.0 + superpowerPts * 0.22, 8.0, 28.0) * 10) / 10;
      const velocityPts = Math.round(clamp(2.0 + (velocityDriver / 60.0) * 32.0 + superpowerPts * 0.26, 2.0, 34.0) * 10) / 10;
      const composite = Math.round(clamp(structuralPts + velocityPts + superpowerPts, 0.0, 100.0) * 10) / 10;

      if (state.initialDeltaBaseScore === null) {
        state.initialDeltaBaseScore = Number(state.data.overall.score) - Number(state.data.overall.delta_24h || 0);
      }
      state.data.overall.layers = { structural: structuralPts, velocity: velocityPts, superpower: superpowerPts };
      state.data.overall.score = composite;
      state.data.overall.points_to_ww3 = Math.round(Math.max(0, 100 - composite) * 10) / 10;
      state.data.overall.delta_24h = Math.round((composite - state.initialDeltaBaseScore) * 10) / 10;
    }

    renderMarketTape();
    renderHero();
    renderWarMarketsBoard();
    renderTheatersAndChannels();
    renderSurvivalPrep();

    const nextScore = Number(state.data.overall?.score || prevScore);
    const nextStage = getStageForScore(nextScore);
    if (state.initialMarketsSeeded && state.alertsEnabled) {
      const isKo = state.lang === "ko";
      if (nextStage > prevStage) {
        fireBreakingAlert({
          id: `stage-up-${nextStage}`,
          title: isKo
            ? `🚨 위기 지수 ${nextScore.toFixed(1)}% 돌파 (STAGE ${nextStage})`
            : `🚨 Outbreak Index Crossed ${nextScore.toFixed(1)}% (STAGE ${nextStage})`,
          body: isKo
            ? "생존 프로토콜 단계가 격상되었습니다. 맞춤 생존 물품과 대피 지침을 확인하세요."
            : "Civilian survival readiness stage elevated. Check newly unlocked priority supplies.",
          ctaLabel: isKo ? "🎒 생존 키트 확인" : "🎒 Check Survival Kit",
          targetTab: "prep",
        });
      } else if (state.sessionBaselineScore !== null && nextScore - state.sessionBaselineScore >= 1.5) {
        fireBreakingAlert({
          id: `surge-${Math.round(nextScore * 2)}`,
          title: isKo
            ? `⚡ 실시간 지수 급등 (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`
            : `⚡ Live Index Surge (+${(nextScore - state.sessionBaselineScore).toFixed(1)}p)`,
          body: isKo
            ? `현재 개전 지수 ${nextScore.toFixed(1)}% 도달. 주요 시장 및 첩보 변동 원인을 확인하세요.`
            : `Outbreak Index reached ${nextScore.toFixed(1)}%. Inspect Top Drivers & market stress.`,
          ctaLabel: isKo ? "📊 현황 확인" : "📊 View Status",
          targetTab: "overview",
        });
      }
    }
    state.initialMarketsSeeded = true;
  }

  function apply24x7Tick(symbol, spotPrice, openPrice24h) {
    if (!state.data?.market_tape || !Number.isFinite(spotPrice) || spotPrice <= 0) return;
    const item = state.data.market_tape.find((q) => q.symbol === symbol);
    if (!item) return;
    const oldPrice = Number(item.price || 0);
    const roundedSpot = Math.round(spotPrice * 100) / 100;
    if (roundedSpot === oldPrice) return;

    const refClose = Number(item.prev_close || openPrice24h || roundedSpot);
    item.price = roundedSpot;
    if (refClose > 0) {
      item.pct_change = Math.round(((roundedSpot - refClose) / refClose) * 10000) / 100;
    }
    if (Array.isArray(item.sparkline) && item.sparkline.length > 0) {
      item.sparkline[item.sparkline.length - 1] = roundedSpot;
    }
    state.lastSyncAt = Date.now();
    const dir = roundedSpot > oldPrice ? "up" : "down";
    triggerSymbolFlash(symbol, dir);
    patchSingleQuoteInDom(item, dir);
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

  function connect24x7BinanceStream() {
    if (typeof window.WebSocket === "undefined") {
      if (!state.wsFallbackTimer) {
        state.wsFallbackTimer = window.setInterval(pollBinanceRestFallback, 20000);
      }
      return;
    }
    try {
      const ws = new WebSocket("wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/paxgusdt@miniTicker");
      state.wsInstance = ws;
      ws.onopen = () => {
        state.wsConnected = true;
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
        if (!state.wsFallbackTimer) {
          state.wsFallbackTimer = window.setInterval(pollBinanceRestFallback, 20000);
        }
        window.setTimeout(connect24x7BinanceStream, 12000);
      };
      ws.onerror = () => {
        ws.close();
      };
    } catch {
      state.wsConnected = false;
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
      const needFullJson = !state.liveApiSupported || nowMs - state.lastFullFetchAt >= 180000;
      if (needFullJson) {
        const res = await fetch(DATA_URL, { cache: "no-store" });
        if (res.ok) {
          state.data = await res.json();
          state.lastFullFetchAt = nowMs;
          state.lastSyncAt = nowMs;
          state.initialDeltaBaseScore = null;
          renderAll();
        }
      }

      if (state.liveApiSupported) {
        const mktRes = await fetch("./api/live-markets", { cache: "no-store" });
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
      window.setTimeout(() => refreshBtn?.classList.remove("is-spinning"), 400);
    }
  }

  async function pollLiveIntel(force = false) {
    if (!force && document.visibilityState === "hidden") return;
    if (!state.liveIntelApiSupported || !state.data) return;
    try {
      const res = await fetch("./api/live-intel", { cache: "no-store" });
      if (res.status === 404) {
        state.liveIntelApiSupported = false;
        return;
      }
      if (!res.ok) return;
      const json = await res.json();
      if (!json?.ok) return;

      const fresh = Array.isArray(json.fresh_signals) ? json.fresh_signals : [];
      const merged = [];
      if (fresh.length > 0) {
        const prev = state.data.signals || [];
        const seenKeys = new Set(
          prev.map((s) => (s.url && s.url !== "#" ? s.url : s.title || "").toLowerCase())
        );
        const seenPrefixes = new Set(prev.map((s) => String(s.title || "").toLowerCase().slice(0, 60)));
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
      if (Array.isArray(json.trending_topics) && json.trending_topics.length > 0) {
        state.data.trending_topics = json.trending_topics;
      }
      if (Array.isArray(json.seismic_events) && json.seismic_events.length > 0) {
        state.data.seismic_events = json.seismic_events;
      }
      if (json.updated_at) state.data.updated_at = json.updated_at;
      state.lastSyncAt = Date.now();
      renderTrendingTopics();
      renderHero();
      renderSignals();
      renderSurvivalPrep();
      updateLiveStatusUi();
      if (state.initialIntelSeeded && state.alertsEnabled) {
        const topHigh = merged.find((s) => s.impact === "HIGH");
        if (topHigh) {
          const isKo = state.lang === "ko";
          fireBreakingAlert({
            id: `sig-${topHigh.id}`,
            title: isKo ? `🚨 신규 긴급 첩보 (${topHigh.source_name || "LIVE"})` : `🚨 New HIGH Dispatch (${topHigh.source_name || "LIVE"})`,
            body: topHigh.title || "",
            ctaLabel: isKo ? "📡 실시간 징후 보기" : "📡 Open Intel Feed",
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

  async function init() {
    const savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    const savedLang = localStorage.getItem(LANG_KEY) || "en";
    const savedVote = localStorage.getItem(VOTE_KEY);
    if (savedVote) state.userVote = Number(savedVote);
    const savedMarket = localStorage.getItem(PREP_MARKET_KEY);
    if (savedMarket === "kr" || savedMarket === "global") state.prepMarket = savedMarket;
    try {
      const savedOwned = JSON.parse(localStorage.getItem(PREP_OWNED_KEY) || "[]");
      if (Array.isArray(savedOwned)) state.ownedSupplies = new Set(savedOwned);
    } catch {
      state.ownedSupplies = new Set();
    }

    state.alertsEnabled = localStorage.getItem(ALERT_KEY) === "1";

    applyTheme(savedTheme);
    applyLang(savedLang);
    bindEvents();

    try {
      const [res, supRes] = await Promise.all([
        fetch(DATA_URL, { cache: "no-store" }),
        fetch(SUPPLIES_URL, { cache: "no-store" }).catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      state.lastFullFetchAt = Date.now();
      state.lastSyncAt = Date.now();
      state.sessionBaselineScore = Number(state.data?.overall?.score || 0);
      for (const s of state.data?.signals || []) {
        state.seenSignalIds.add(s.id);
      }
      if (supRes && supRes.ok) {
        state.supplies = await supRes.json();
      }
      restoreUrlState();
      renderAll();
      updateLiveStatusUi();

      window.setInterval(updateLiveStatusUi, 1000);
      window.setInterval(() => {
        if (document.visibilityState !== "visible" || state.liveTickQueue.size === 0) return;
        for (const [sym, info] of state.liveTickQueue.entries()) {
          apply24x7Tick(sym, info.price, info.open);
        }
        state.liveTickQueue.clear();
      }, 1500);
      window.setInterval(() => pollLiveMarketsAndData(false), 45000);
      window.setInterval(() => pollLiveIntel(false), 120000);

      connect24x7BinanceStream();
      Promise.all([pollLiveMarketsAndData(true), pollLiveIntel(true)]);
    } catch (err) {
      el("reality-headline").textContent = `Failed to load telemetry (${err.message})`;
    }
  }

  window.WW3App = {
    getLang: () => state.lang,
    getTheme: () => document.documentElement.getAttribute("data-theme") || "dark",
    getData: () => state.data,
    formatMarketPrice,
    switchTab: (tab) => switchTab(tab, true),
    triggerBreakingAlert: fireBreakingAlert,
    getThreatAlerts: () => detectActiveThreatAlerts(state.data, state.supplies),
    getSimulationSnapshot: () => {
      if (!state.data) return { hasSim: false, baseScore: 40, activeScore: 40, scenarioIds: [], scenarioLabels: [] };
      const baseScore = clamp(state.data.overall.score, 0, 100);
      const simDelta = getSimulatedDelta();
      const hasSim = getActiveScenarioCount() > 0;
      const activeScore = hasSim ? clamp(baseScore + simDelta, 0, 100) : baseScore;
      const scenarioIds = Array.from(state.selectedScenarios);
      const scenarioLabels = (state.data.what_if_scenarios || [])
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => sc.short_label || sc.title);
      return { hasSim, baseScore, activeScore, scenarioIds, scenarioLabels };
    },
    loadScenarioIds: (idsCsv) => {
      if (!state.data) return;
      state.selectedScenarios.clear();
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
      for (const id of String(idsCsv).split(",").map((s) => s.trim()).filter(Boolean)) {
        if (validIds.has(id)) state.selectedScenarios.add(id);
      }
      renderAll();
      syncUrlState();
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  };

  init();
})();
