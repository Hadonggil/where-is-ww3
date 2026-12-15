export const config = {
  runtime: "edge",
};

const MARKET_CONFIG = [
  {
    symbol: "BZ=F",
    label: "Brent Crude Oil",
    label_ko: "브렌트유 선물",
    category: "energy",
    unit: "usd",
    war_signal: "Pricing Strait of Hormuz & Red Sea maritime oil transit risk.",
    war_signal_ko: "호르무즈·홍해 해상 원유 봉쇄 및 중동 전선 확전 프리미엄 반영.",
  },
  {
    symbol: "CL=F",
    label: "WTI Crude Oil",
    label_ko: "WTI 서부텍사스유",
    category: "energy",
    unit: "usd",
    war_signal: "Acute physical crude supply tightness & refinery war premium.",
    war_signal_ko: "실물 원유 수급 타이트 및 단기 공급 충격 압력 반영.",
  },
  {
    symbol: "NG=F",
    label: "Natural Gas Futures",
    label_ko: "천연가스 선물",
    category: "energy",
    unit: "usd",
    war_signal: "European pipeline, LNG chokepoint & power-grid winter weaponization.",
    war_signal_ko: "유럽 파이프라인·해저 인프라 및 LNG 에너지 무기화 위험 반영.",
  },
  {
    symbol: "ZW=F",
    label: "Wheat Futures (CBOT)",
    label_ko: "소맥(밀) 선물",
    category: "food",
    unit: "cents",
    war_signal: "Black Sea grain corridor disruption & wartime staple food inflation.",
    war_signal_ko: "흑해 곡물 항로 봉쇄·전쟁 식량 안보 및 글로벌 식량 인플레이션 선행 지표.",
  },
  {
    symbol: "ZC=F",
    label: "Corn Futures (CBOT)",
    label_ko: "옥수수 선물",
    category: "food",
    unit: "cents",
    war_signal: "Grain supply-chain squeeze & global food reserve stress.",
    war_signal_ko: "곡물·사료 공급망 경색 및 글로벌 식량 비축 수요 확대 지표.",
  },
  {
    symbol: "DBA",
    label: "Agri Food Futures ETF",
    label_ko: "글로벌 농산물 지수 ETF",
    category: "food",
    unit: "usd",
    war_signal: "Broad agricultural commodity hoarding & shipping insurance inflation.",
    war_signal_ko: "밀·대두·설탕 등 종합 농산물 선물 및 해상 식량 조달 물가 지표.",
  },
  {
    symbol: "GC=F",
    label: "Gold Futures",
    label_ko: "금(Gold) 선물",
    category: "safe_haven",
    unit: "usd",
    war_signal: "Sovereign reserve flight & kinetic escalation safe-haven demand.",
    war_signal_ko: "각국 중앙은행 및 자본의 대표적 지정학 안전자산 피신 지표.",
  },
  {
    symbol: "PAXG-USD",
    label: "Weekend War Gold (PAXG 24/7)",
    label_ko: "주말 24/7 전쟁 금 (PAXG)",
    category: "safe_haven",
    unit: "usd",
    war_signal: "24/7 physical-gold token pricing weekend & overnight war shocks while NYMEX is closed.",
    war_signal_ko: "뉴욕 선물 휴장(주말·심야) 중 기습 공습 발생 시 실시간 전쟁 금 프리미엄을 반영하는 24시간 지표.",
  },
  {
    symbol: "DX-Y.NYB",
    label: "US Dollar Index (DXY)",
    label_ko: "미국 달러 지수 (DXY)",
    category: "currency",
    unit: "index",
    war_signal: "Global USD funding squeeze & flight from regional EM currencies.",
    war_signal_ko: "위기 시 글로벌 자금이 신흥국 통화에서 기축통화(달러)로 도피하는 강도 측정.",
  },
  {
    symbol: "KRW=X",
    label: "USD/KRW Exchange Rate",
    label_ko: "원/달러 환율",
    category: "currency",
    unit: "krw",
    war_signal: "Korean Peninsula & East Asia geopolitical capital outflow gauge.",
    war_signal_ko: "한반도·동북아 안보 리스크 및 한국 시장 외환 경계 심리를 즉각 반영.",
  },
  {
    symbol: "EURUSD=X",
    label: "EUR/USD Exchange Rate",
    label_ko: "유로/달러 환율",
    category: "currency",
    unit: "eurusd",
    war_signal: "European energy shock, NATO eastern flank tension & EUR capital flight gauge.",
    war_signal_ko: "유럽 에너지 쇼크·나토 동부 전선 긴장 시 유로화 약세 압력을 반영.",
  },
  {
    symbol: "JPY=X",
    label: "USD/JPY Exchange Rate",
    label_ko: "엔/달러 환율",
    category: "currency",
    unit: "jpy",
    war_signal: "Safe-haven yen repatriation & global carry-trade unwind barometer.",
    war_signal_ko: "지정학 충격 시 안전자산 엔화 강세 및 글로벌 엔캐리 청산 신호 측정.",
  },
  {
    symbol: "CNY=X",
    label: "USD/CNY Exchange Rate",
    label_ko: "위안/달러 환율",
    category: "currency",
    unit: "cny",
    war_signal: "US-China sanctions friction, Taiwan Strait tension & capital outflow proxy.",
    war_signal_ko: "미·중 제재 갈등·대만 해협 긴장 및 중국 자본 유출 압력 반영.",
  },
  {
    symbol: "GBPUSD=X",
    label: "GBP/USD Exchange Rate",
    label_ko: "파운드/달러 환율",
    category: "currency",
    unit: "gbpusd",
    war_signal: "UK/North Atlantic defense posture & European macro-energy risk gauge.",
    war_signal_ko: "영국·북대서양 안보 및 유럽 에너지·금융 충격에 따른 파운드 변동성 반영.",
  },
  {
    symbol: "CHF=X",
    label: "USD/CHF Exchange Rate",
    label_ko: "스위스프랑/달러 환율",
    category: "currency",
    unit: "chf",
    war_signal: "Ultimate European neutrality safe-haven capital inflow gauge (lower = CHF surge).",
    war_signal_ko: "유럽 중립국 최후 안전통화 피신 지표 (하락 시 프랑 강세·위기 경보).",
  },
  {
    symbol: "TWD=X",
    label: "USD/TWD Exchange Rate",
    label_ko: "대만달러/달러 환율",
    category: "currency",
    unit: "twd",
    war_signal: "Taiwan Strait military pressure & semiconductor supply-chain risk barometer.",
    war_signal_ko: "대만 해협 군사 긴장 및 글로벌 반도체 공급망 자본 이탈 선행 지표.",
  },
  {
    symbol: "ITA",
    label: "US Aerospace & Defense ETF",
    label_ko: "미국 방산·항공우주 ETF",
    category: "defense",
    unit: "usd",
    war_signal: "Rearmament order backlog & NATO/Indo-Pacific weapons spending.",
    war_signal_ko: "전 세계 재무장·탄약 발주 및 방위산업 수주 기대감 반영.",
  },
  {
    symbol: "LMT",
    label: "Lockheed Martin (US)",
    label_ko: "록히드 마틴 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "F-35 stealth fighter, HIMARS MLRS, PAC-3 & THAAD missile-defense prime.",
    war_signal_ko: "F-35 스텔스기·HIMARS 다연장·PAC-3·THAAD 요격미사일 핵심 공급사.",
  },
  {
    symbol: "RTX",
    label: "RTX Corp / Raytheon (US)",
    label_ko: "RTX · 레이시온 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "Patriot radar, Tomahawk cruise missiles, NASAMS & AMRAAM air-defense replenishment.",
    war_signal_ko: "패트리엇 레이더·토마호크 순항미사일·NASAMS·AMRAAM 방공망 재고 보충 수혜.",
  },
  {
    symbol: "NOC",
    label: "Northrop Grumman (US)",
    label_ko: "노스롭 그루먼 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "B-21 Raider stealth bomber, RQ-4 Global Hawk ISR & nuclear triad deterrence.",
    war_signal_ko: "B-21 스텔스 폭격기·글로벌호크 정찰기 및 미국 핵 3축 전략억제력 핵심.",
  },
  {
    symbol: "GD",
    label: "General Dynamics (US)",
    label_ko: "제너럴 다이내믹스 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "M1 Abrams tanks, Virginia-class nuclear submarines & 155mm artillery shell surge.",
    war_signal_ko: "M1 에이브럼스 전차·버지니아급 핵잠수함 및 155mm 포탄 증산 핵심.",
  },
  {
    symbol: "PLTR",
    label: "Palantir Technologies (US)",
    label_ko: "팔란티어 테크놀로지스 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "Battlefield AI targeting (Maven/Gotham/AIP) for US, NATO & allied kill-chains.",
    war_signal_ko: "미군·나토 전장 AI 표적식별(Maven·Gotham) 및 지휘통제 소프트웨어 핵심.",
  },
  {
    symbol: "AVAV",
    label: "AeroVironment (US)",
    label_ko: "에어로바이런먼트 (미국)",
    category: "defense",
    unit: "usd",
    war_signal: "Switchblade loitering munitions & tactical reconnaissance drones for asymmetric warfare.",
    war_signal_ko: "스위치블레이드 자폭드론 및 전술 정찰무인기 현대전 소모전 핵심.",
  },
  {
    symbol: "012450.KS",
    label: "Hanwha Aerospace (KR)",
    label_ko: "한화에어로스페이스 (한국)",
    category: "defense",
    unit: "krw_stock",
    war_signal: "K9 Thunder howitzers, Chunmoo MLRS & Redback IFV exported across Poland, NATO & Middle East.",
    war_signal_ko: "K9 자주포·천무 다연장로켓·레드백 장갑차 폴란드·나토·중동 수출 주도.",
  },
  {
    symbol: "079550.KS",
    label: "LIG Nex1 (KR)",
    label_ko: "LIG넥스원 (한국)",
    category: "defense",
    unit: "krw_stock",
    war_signal: "Cheongung-II (KM-SAM) air defense, L-SAM & precision guided missiles for Middle East/ROK.",
    war_signal_ko: "천궁-II 중거리 지대공미사일(UAE·사우디·이라크)·L-SAM 및 정밀유도무기 핵심.",
  },
  {
    symbol: "047810.KS",
    label: "KAI / Korea Aerospace (KR)",
    label_ko: "한국항공우주 · KAI (한국)",
    category: "defense",
    unit: "krw_stock",
    war_signal: "FA-50 light combat aircraft (Poland/SE Asia) & KF-21 Boramae 4.5-gen fighter program.",
    war_signal_ko: "FA-50 경공격기(폴란드·동남아 수출) 및 KF-21 보라매 전투기 개발·양산.",
  },
  {
    symbol: "064350.KS",
    label: "Hyundai Rotem (KR)",
    label_ko: "현대로템 (한국)",
    category: "defense",
    unit: "krw_stock",
    war_signal: "K2 Black Panther main battle tank rapid deployment to Poland & NATO eastern flank.",
    war_signal_ko: "K2 흑표 전차 폴란드 대규모 납품 및 동유럽 기갑 전력 재건 핵심.",
  },
  {
    symbol: "RHM.DE",
    label: "Rheinmetall AG (DE)",
    label_ko: "라인메탈 (독일)",
    category: "defense",
    unit: "eur",
    war_signal: "Europe's #1 155mm shell manufacturer, Leopard 2 cannon, Lynx IFV & Skyranger anti-drone.",
    war_signal_ko: "유럽 최대 155mm 포탄·레오파르트2 주포·링스 장갑차·대드론 방공망 주도.",
  },
  {
    symbol: "BA.L",
    label: "BAE Systems (UK)",
    label_ko: "BAE 시스템즈 (영국)",
    category: "defense",
    unit: "gbp_p",
    war_signal: "AUKUS nuclear submarines, Eurofighter Typhoon, M777 howitzer, CV90 & Bradley armor.",
    war_signal_ko: "AUKUS 핵잠수함·유로파이터·M777 곡사포·CV90·브래들리 장갑차 핵심 공급.",
  },
  {
    symbol: "HO.PA",
    label: "Thales Group (FR)",
    label_ko: "탈레스 (프랑스)",
    category: "defense",
    unit: "eur",
    war_signal: "SAMP/T Aster air-defense radars, GM400 long-range surveillance & Rafale EW avionics.",
    war_signal_ko: "유럽 SAMP/T 방공 레이더·GM400 장거리 감시망 및 라팔 전자전 체계 핵심.",
  },
  {
    symbol: "LDO.MI",
    label: "Leonardo S.p.A. (IT)",
    label_ko: "레오나르도 (이탈리아)",
    category: "defense",
    unit: "eur",
    war_signal: "GCAP 6th-gen fighter partner, Eurofighter electronics, naval guns & military helicopters.",
    war_signal_ko: "영·일·이 차세대 전투기(GCAP)·해군 함포·군용 헬기 및 방공 전자장비 주도.",
  },
  {
    symbol: "SAAB-B.ST",
    label: "Saab AB (SE)",
    label_ko: "사브 (스웨덴)",
    category: "defense",
    unit: "sek",
    war_signal: "JAS 39 Gripen fighter, GlobalEye AEW&C radar & NLAW/Carl-Gustaf anti-tank weapons.",
    war_signal_ko: "그리펜 전투기·글로벌아이 조기경보기·NLAW·칼구스타프 대전차무기 북유럽 방산 핵심.",
  },
  {
    symbol: "ESLT",
    label: "Elbit Systems (IL)",
    label_ko: "엘빗 시스템즈 (이스라엘)",
    category: "defense",
    unit: "usd",
    war_signal: "Hermes 900 drones, PULS rocket artillery, Iron Beam laser defense & combat EW suites.",
    war_signal_ko: "헤르메스 900 드론·PULS 다연장·아이언빔 레이저 방공 및 실전 전자전 체계.",
  },
  {
    symbol: "7011.T",
    label: "Mitsubishi Heavy Ind. (JP)",
    label_ko: "미쓰비시중공업 (일본)",
    category: "defense",
    unit: "jpy_int",
    war_signal: "Japan's counterstrike Type 12 missiles, Mogami frigates, PAC-3 & GCAP 6th-gen fighter.",
    war_signal_ko: "일본 반격능력 12식 지대함미사일·모가미급 호위함·PAC-3·GCAP 차세대 전투기 주계약사.",
  },
  {
    symbol: "^SOX",
    label: "PHLX Semiconductor Index",
    label_ko: "필라델피아 반도체 지수 (SOX)",
    category: "semiconductor",
    unit: "index",
    war_signal: "Global chip supply-chain shock & Taiwan Strait blockade systemic risk gauge.",
    war_signal_ko: "대만 해협 봉쇄·미중 수출통제 등 글로벌 반도체 안보 위기 종합 선행 지표.",
  },
  {
    symbol: "TSM",
    label: "TSMC (Taiwan Foundry)",
    label_ko: "TSMC (대만 파운드리)",
    category: "semiconductor",
    unit: "usd",
    war_signal: "90%+ of world's leading-edge AI & military silicon — Silicon Shield epicenter.",
    war_signal_ko: "전 세계 최첨단 AI·군사용 칩 90% 이상 독점 생산 — 대만 '실리콘 쉴드'의 심장.",
  },
  {
    symbol: "005930.KS",
    label: "Samsung Electronics (KR)",
    label_ko: "삼성전자 (한국)",
    category: "semiconductor",
    unit: "krw_stock",
    war_signal: "Global memory & alternative leading-edge foundry hedge against Taiwan contingency.",
    war_signal_ko: "글로벌 메모리·파운드리 핵심 거점이자 대만 유사시 대체 공급망·한반도 안보 지표.",
  },
  {
    symbol: "000660.KS",
    label: "SK hynix (KR)",
    label_ko: "SK하이닉스 (한국)",
    category: "semiconductor",
    unit: "krw_stock",
    war_signal: "Dominant HBM AI-memory supplier powering defense AI & data-center compute clusters.",
    war_signal_ko: "군사·AI 데이터센터 핵심 HBM 메모리 독점 공급망 및 동북아 지정학 리스크 지표.",
  },
  {
    symbol: "ASML",
    label: "ASML Holding (NL)",
    label_ko: "ASML 홀딩 (네덜란드)",
    category: "semiconductor",
    unit: "usd",
    war_signal: "Sole global monopoly on EUV lithography machines — focal point of US-China chip war.",
    war_signal_ko: "전 세계 유일 EUV 노광장비 독점 — 미·중 첨단 반도체 기술 봉쇄전의 핵심 병목.",
  },
  {
    symbol: "8035.T",
    label: "Tokyo Electron (JP)",
    label_ko: "도쿄일렉트론 (일본)",
    category: "semiconductor",
    unit: "jpy_int",
    war_signal: "Critical wafer fabrication equipment choke-point under allied export controls.",
    war_signal_ko: "미·일·네덜란드 대(對)중국 반도체 장비 수출통제 핵심 병목 기업.",
  },
  {
    symbol: "NVDA",
    label: "NVIDIA (US AI Compute)",
    label_ko: "엔비디아 (미국 AI 연산)",
    category: "semiconductor",
    unit: "usd",
    war_signal: "Military AI compute, autonomous drone swarms & sovereign AI export-control barometer.",
    war_signal_ko: "군사 AI·자율드론·정보분석 연산 인프라 및 대만 TSMC 의존도·대중 제재 핵심 지표.",
  },
  {
    symbol: "BTC-USD",
    label: "Bitcoin (24/7 Liquidity)",
    label_ko: "비트코인 (24/7 유동성)",
    category: "crypto",
    unit: "usd",
    war_signal: "24/7 weekend/after-hours crisis liquidation or cross-border flight.",
    war_signal_ko: "정규 시장 휴장(주말·야간) 중 지정학 충격 시 즉각 반응하는 24시간 유동성·자본도피 지표.",
  },
  {
    symbol: "^VIX",
    label: "CBOE Volatility Index",
    label_ko: "CBOE 공포지수 (VIX)",
    category: "volatility",
    unit: "index",
    war_signal: "Institutional tail-risk hedging & equity crash protection demand.",
    war_signal_ko: "기관 투자자들의 테일 리스크(전면전·금융쇼크) 헤지 비용 측정.",
  },
];

const CATEGORY_WEIGHTS = {
  energy: 1.5,
  safe_haven: 1.0,
  defense: 1.1,
  semiconductor: 0.9,
  food: 1.1,
  currency: 1.1,
  crypto: 1.0,
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

const FX_4DEC_SYMBOLS = new Set(["EURUSD=X", "GBPUSD=X", "CHF=X", "CNY=X"]);
const FX_ALL_SYMBOLS = new Set(["DX-Y.NYB", "KRW=X", "EURUSD=X", "JPY=X", "CNY=X", "GBPUSD=X", "CHF=X", "TWD=X"]);
const FX_INVERTED_SYMBOLS = new Set(["EURUSD=X", "GBPUSD=X", "CHF=X", "JPY=X"]);

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function roundBySymbol(symbol, n) {
  const mult = FX_4DEC_SYMBOLS.has(symbol) ? 10000 : 100;
  return Math.round(Number(n) * mult) / mult;
}

async function fetchJsonWithTimeout(url, timeoutMs, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 WhereIsWW3-Edge/1.0",
        Accept: "application/json",
        ...extraHeaders,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooQuote(cfg) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(cfg.symbol)}?range=14d&interval=1d`;
  const data = await fetchJsonWithTimeout(url, 6500);
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error(`Empty result for ${cfg.symbol}`);
  const meta = result.meta || {};
  const rawCloses = result.indicators?.quote?.[0]?.close || [];
  const closes = rawCloses.filter((c) => Number.isFinite(c)).map((c) => roundBySymbol(cfg.symbol, c));
  const priceRaw = meta.regularMarketPrice ?? closes[closes.length - 1];
  const prevRaw =
    closes.length >= 2 && closes[closes.length - 2] > 0
      ? closes[closes.length - 2]
      : meta.previousClose ?? meta.chartPreviousClose;
  if (!Number.isFinite(priceRaw) || !Number.isFinite(prevRaw) || prevRaw === 0) {
    throw new Error(`Invalid price/prev for ${cfg.symbol}`);
  }
  const price = roundBySymbol(cfg.symbol, priceRaw);
  const prev_close = roundBySymbol(cfg.symbol, prevRaw);
  const pct_change = round2(((price - prev_close) / prev_close) * 100);
  const sparkline = closes.length >= 2 ? closes.slice(-12) : [prev_close, price];
  sparkline[sparkline.length - 1] = price;
  return { ...cfg, price, prev_close, pct_change, sparkline };
}

function computeMarketRawStress(quotes) {
  const rawStress = 48.0;
  let vixOnlyExcess = 0.0;
  let vixStressed = false;
  const catDeltas = {};
  const stressedCats = new Set();

  for (const q of quotes) {
    const pct = Number(q.pct_change || 0);
    if (q.symbol === "^VIX") {
      vixOnlyExcess = Math.max(0, (q.price - 15.0) * 1.1) + Math.max(0, pct * 0.7);
      if (pct >= 4.0 || q.price >= 21.0) vixStressed = true;
    } else if (q.category === "defense") {
      (catDeltas.defense ??= []).push(clamp(pct * 1.35, -2.5, 4.0));
      if (pct >= 1.5) stressedCats.add("defense");
    } else if (q.category === "semiconductor") {
      (catDeltas.semiconductor ??= []).push(clamp(-pct * 0.9, -2.0, 3.5));
      if (pct <= -2.2) stressedCats.add("semiconductor");
    } else if (q.symbol === "NG=F") {
      (catDeltas.energy ??= []).push(clamp(pct * 0.65, -2.0, 3.5));
      if (pct >= 2.5) stressedCats.add("energy");
    } else if (q.symbol === "ZW=F" || q.symbol === "ZC=F" || q.symbol === "DBA") {
      const scale = q.symbol === "DBA" ? 0.9 : 0.55;
      (catDeltas.food ??= []).push(clamp(pct * scale, -2.0, 3.5));
      if (pct >= 1.8) stressedCats.add("food");
    } else if (FX_ALL_SYMBOLS.has(q.symbol)) {
      const stressPct = FX_INVERTED_SYMBOLS.has(q.symbol) ? -pct : pct;
      (catDeltas.currency ??= []).push(clamp(stressPct * 1.5, -1.8, 3.5));
      if (stressPct >= 0.7) stressedCats.add("currency");
    } else if (q.symbol === "BTC-USD") {
      if (Math.abs(pct) >= 3.5) {
        (catDeltas.crypto ??= []).push(clamp((Math.abs(pct) - 3.0) * 0.75, 0.0, 3.5));
        if (Math.abs(pct) >= 4.5) stressedCats.add("crypto");
      }
    } else {
      const isCrude = q.symbol === "BZ=F" || q.symbol === "CL=F";
      const catKey = isCrude ? "energy" : "safe_haven";
      const scale = isCrude ? 0.65 : 1.0;
      (catDeltas[catKey] ??= []).push(Math.max(-4.0, pct * 2.4 * scale));
      if (pct >= 1.2) stressedCats.add(catKey);
    }
  }

  let commodityExcess = 0.0;
  for (const [cat, vals] of Object.entries(catDeltas)) {
    if (!vals.length) continue;
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    commodityExcess += mean * (CATEGORY_WEIGHTS[cat] ?? 1.0);
  }

  const stressDrivers = stressedCats.size + (vixStressed ? 1 : 0);
  if (stressDrivers === 1 && commodityExcess <= 1.0 && vixOnlyExcess > 0) {
    vixOnlyExcess *= 0.6;
  }
  return {
    market_raw: round2(clamp(rawStress + vixOnlyExcess + commodityExcess, 15.0, 95.0)),
    stress_drivers: stressDrivers,
  };
}

export default async function handler(req) {
  if (req?.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }
  if (req?.method && req.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }

  try {
    const [yahooResults, binanceResult] = await Promise.all([
      Promise.allSettled(MARKET_CONFIG.map((cfg) => fetchYahooQuote(cfg))),
      fetchJsonWithTimeout(
        "https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22PAXGUSDT%22%5D",
        3500
      ).catch(() => null),
    ]);

    const quoteMap = new Map();
    for (const res of yahooResults) {
      if (res.status === "fulfilled" && res.value) {
        quoteMap.set(res.value.symbol, res.value);
      }
    }

    if (Array.isArray(binanceResult)) {
      const symAlias = { BTCUSDT: "BTC-USD", PAXGUSDT: "PAXG-USD" };
      for (const item of binanceResult) {
        const mapped = symAlias[item.symbol];
        const spot = round2(Number(item.lastPrice));
        const binOpen = round2(Number(item.openPrice || item.prevClosePrice));
        if (!mapped || !Number.isFinite(spot) || spot <= 0) continue;
        const cfg = MARKET_CONFIG.find((c) => c.symbol === mapped);
        const existing = quoteMap.get(mapped);
        if (existing) {
          const pct = round2(((spot - existing.prev_close) / existing.prev_close) * 100);
          const nextSpark = [...existing.sparkline];
          nextSpark[nextSpark.length - 1] = spot;
          quoteMap.set(mapped, { ...existing, price: spot, pct_change: pct, sparkline: nextSpark });
        } else if (cfg && Number.isFinite(binOpen) && binOpen > 0) {
          const pct = round2(((spot - binOpen) / binOpen) * 100);
          quoteMap.set(mapped, {
            ...cfg,
            price: spot,
            prev_close: binOpen,
            pct_change: pct,
            sparkline: [binOpen, spot],
          });
        }
      }
    }

    const quotes = MARKET_CONFIG.map((c) => quoteMap.get(c.symbol)).filter(Boolean);
    if (!quotes.length) {
      return new Response(JSON.stringify({ ok: false, error: "No live quotes available" }), {
        status: 503,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    const { market_raw, stress_drivers } = computeMarketRawStress(quotes);
    return new Response(
      JSON.stringify({
        ok: true,
        updated_at: new Date().toISOString(),
        source: "edge-live",
        market_raw,
        stress_drivers,
        quotes,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, s-maxage=45, stale-while-revalidate=30",
        },
      }
    );
  } catch (err) {
    console.error("[api/live-markets] Internal error:", err instanceof Error ? err.message : String(err));
    return new Response(JSON.stringify({ ok: false, error: "Failed to load live markets" }), {
      status: 500,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}
