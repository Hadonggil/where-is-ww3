/**
 * WHERE IS WW3? — Civilian Readiness Planner, Zero-Cost Baseline, Offline Card & PWA Banner
 * Extracted from app.js (Phase 1 Step 4).
 */
(() => {
  const PREP_ZERO_COST_KEY = "ww3-prep-zero-cost";
  const PREP_PLANNER_KEY = "ww3-prep-planner";
  const PREP_EMG_CARD_KEY = "ww3-offline-emg-card";
  const PREP_HOUSEHOLD_KEY = "ww3-prep-household";

  let state = null;
  let el = (id) => document.getElementById(id);
  let escapeHtml = (v) => String(v ?? "");
  let detectDefaultUnit = () => window.WW3Formatters?.detectDefaultUnit?.() || "metric";
  let normalizeHouseholdProfile = (raw, fb) => window.WW3Formatters?.normalizeHouseholdProfile?.(raw, fb) || { people: 2, horizon: 3, housing: "apartment", unit: "metric" };
  let showAppToast = () => {};
  let copyWithFeedback = () => {};
  let switchTab = () => {};
  let renderSurvivalPrep = () => {};
  let updateLiveStatusUi = () => {};

  const PREP_ZERO_COST_ACTIONS = window.WW3ReadinessCatalog.PREP_ZERO_COST_ACTIONS;

  const PREP_HAZARD_SCENARIOS = window.WW3ReadinessCatalog.PREP_HAZARD_SCENARIOS;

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

  function loadPlannerState() {
    if (state.prepPlanner) return state.prepPlanner;
    const fallbackUnit = detectDefaultUnit();
    try {
      const saved = JSON.parse(localStorage.getItem(PREP_PLANNER_KEY) || "null");
      state.prepPlanner = normalizeHouseholdProfile(saved, fallbackUnit);
    } catch {
      state.prepPlanner = normalizeHouseholdProfile(null, fallbackUnit);
    }
    return state.prepPlanner;
  }

  function savePlannerState(pl) {
    const normalized = normalizeHouseholdProfile(pl, detectDefaultUnit());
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

  const OFFLINE_FIRST10_PROTOCOLS = window.WW3ReadinessCatalog.OFFLINE_FIRST10_PROTOCOLS;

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


  function init(deps = {}) {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.detectDefaultUnit) detectDefaultUnit = deps.detectDefaultUnit;
    if (deps.normalizeHouseholdProfile) normalizeHouseholdProfile = deps.normalizeHouseholdProfile;
    if (deps.showAppToast) showAppToast = deps.showAppToast;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.renderSurvivalPrep) renderSurvivalPrep = deps.renderSurvivalPrep;
    if (deps.updateLiveStatusUi) updateLiveStatusUi = deps.updateLiveStatusUi;
  }

  window.WW3ReadinessPlanner = {
    init,
    getPrepHazardById,
    loadZeroCostDoneSet,
    saveZeroCostDoneSet,
    renderPrepZeroCostSection,
    renderPrepHazardBar,
    loadPlannerState,
    savePlannerState,
    syncHouseholdProfile,
    renderUnifiedHouseholdBar,
    loadSavedSheltersForCard,
    loadEmergencyCardData,
    saveEmergencyCardData,
    printOfflineEmergencyCard,
    renderPrepPlannerSection,
    renderOfflineProtocolsSection,
    renderOfflineReadyBanner,
    renderPwaInstallBanner,
    initOfflineReadinessStatus,
  };
})();
