/**
 * WHERE IS WW3? — Civilian All-Hazards Readiness Catalog & Offline Protocols
 * Extracted from app.js (Phase 1 Step 2).
 */
(() => {
  const PREP_MARKETS = {
    us: { code: "us", label: "US ($)", symbol: "$", fxFromUsd: 1, roundTo: 1 },
    eu: { code: "eu", label: "EU (€)", symbol: "€", fxFromUsd: 0.92, roundTo: 1 },
    uk: { code: "uk", label: "UK (£)", symbol: "£", fxFromUsd: 0.79, roundTo: 1 },
    jp: { code: "jp", label: "JP (¥)", symbol: "¥", fxFromUsd: 152, roundTo: 100 },
    kr: { code: "kr", label: "KR (₩)", symbol: "₩", fxFromUsd: 1380, roundTo: 1000 },
    global: { code: "global", label: "WW ($)", symbol: "$", fxFromUsd: 1, roundTo: 1 },
  };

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

  window.WW3ReadinessCatalog = {
    PREP_MARKETS,
    PREP_LOADOUT_PACKS,
    PREP_CAT_ACCENT,
    READINESS_QUICKCHECK_ITEMS,
    PREP_ZERO_COST_ACTIONS,
    PREP_HAZARD_SCENARIOS,
    OFFLINE_FIRST10_PROTOCOLS,
  };
})();

export {};
