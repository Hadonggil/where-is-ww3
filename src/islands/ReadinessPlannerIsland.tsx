/**
 * WHERE IS WW3? — Phase 3 Preact Island: Unified Household Bar & Readiness Planner
 * Zero-jank reactive UI (~4KB gzip Preact runtime) preserving 100% of existing CSS classes,
 * DOM IDs, local-only privacy, and offline emergency card printing.
 */
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { EmergencyCardData, HouseholdProfile, SavedShelter } from "../../types/contracts.d.ts";

export interface UnifiedHouseholdBarProps {
  isKo: boolean;
  profile: HouseholdProfile;
  sheltersCount: number;
  onSyncProfile: (patch: Partial<HouseholdProfile>) => void;
  onOpenCrisisMode: () => void;
}

export function UnifiedHouseholdBar({
  isKo,
  profile,
  sheltersCount,
  onSyncProfile,
  onOpenCrisisMode,
}: UnifiedHouseholdBarProps) {
  const waterLiters = profile.people * profile.horizon * 3;
  const waterLabel = profile.unit === "us" ? `${Math.ceil(waterLiters / 3.785)} gal` : `${waterLiters}L`;
  const kcalTotal = (profile.people * profile.horizon * 2000).toLocaleString();
  const peopleOpts = [1, 2, 4, 6];
  const horizonOpts: Array<{ d: 3 | 14 | 60; label: string }> = [
    { d: 3, label: "72h" },
    { d: 14, label: "14d" },
    { d: 60, label: "60d" },
  ];

  return (
    <>
      <div class="prep-prof-top">
        <div class="prep-prof-title-wrap">
          <span class="prep-prof-kicker">
            {isKo ? "통합 가구 대비 프로필" : "UNIFIED HOUSEHOLD PROFILE"}
          </span>
          <span class="prep-prof-sync-pill">
            {isKo ? "플래너 · 키트 · 비상카드 자동 연동" : "Synced: Planner · Kit · Crisis Card"}
          </span>
        </div>
        <div class="prep-prof-metrics">
          <span class="prep-prof-metric">
            {isKo ? "식수" : "Water"}: <strong>{waterLabel}</strong>
          </span>
          <span class="prep-prof-metric">
            {isKo ? "열량" : "Energy"}: <strong>{kcalTotal} kcal</strong>
          </span>
          <span class="prep-prof-metric">
            {isKo ? "저장 대피소" : "Shelters"}: <strong>{sheltersCount}/3</strong>
          </span>
          <button
            type="button"
            class="btn-crisis-mode"
            id="btn-prof-open-crisis"
            onClick={onOpenCrisisMode}
          >
            <svg class="tac-ico" aria-hidden="true">
              <use href="#ico-shield" />
            </svg>
            <span>{isKo ? "위기 모드" : "CRISIS MODE"}</span>
          </button>
        </div>
      </div>

      <div class="prep-prof-controls">
        <div class="prep-prof-group" role="group" aria-label="Household size">
          <span class="prep-prof-label">{isKo ? "가구 인원" : "Household"}</span>
          {peopleOpts.map((n) => (
            <button
              key={n}
              type="button"
              class={`prep-prof-btn${profile.people === n ? " is-active" : ""}`}
              data-uprof-people={n}
              onClick={() => onSyncProfile({ people: n })}
            >
              {isKo ? `${n}인` : `${n}P`}
            </button>
          ))}
        </div>

        <div class="prep-prof-group" role="group" aria-label="Target horizon">
          <span class="prep-prof-label">{isKo ? "목표 기간" : "Horizon"}</span>
          {horizonOpts.map((h) => (
            <button
              key={h.d}
              type="button"
              class={`prep-prof-btn${profile.horizon === h.d ? " is-active" : ""}`}
              data-uprof-horizon={h.d}
              onClick={() => onSyncProfile({ horizon: h.d })}
            >
              {h.label}
            </button>
          ))}
        </div>

        <div class="prep-prof-group" role="group" aria-label="Housing type">
          <span class="prep-prof-label">{isKo ? "주거 형태" : "Housing"}</span>
          <button
            type="button"
            class={`prep-prof-btn${profile.housing === "apartment" ? " is-active" : ""}`}
            data-uprof-housing="apartment"
            onClick={() => onSyncProfile({ housing: "apartment" })}
          >
            {isKo ? "아파트/공동" : "Apt"}
          </button>
          <button
            type="button"
            class={`prep-prof-btn${profile.housing === "house" ? " is-active" : ""}`}
            data-uprof-housing="house"
            onClick={() => onSyncProfile({ housing: "house" })}
          >
            {isKo ? "단독주택" : "House"}
          </button>
        </div>
      </div>
    </>
  );
}

export interface ReadinessPlannerIslandProps {
  isKo: boolean;
  profile: HouseholdProfile;
  initialCard: EmergencyCardData;
  savedShelters: SavedShelter[];
  zeroDoneCount: number;
  zeroTotalCount: number;
  onSyncProfile: (patch: Partial<HouseholdProfile>) => void;
  onSaveCard: (card: EmergencyCardData) => void;
  onPrintCard: (card: EmergencyCardData, profile: HouseholdProfile, isKo: boolean) => void;
  onSyncSavedShelters: (card: EmergencyCardData) => EmergencyCardData | null;
  onOpenShelterMap: () => void;
  onCopyText: (btn: HTMLElement | null, text: string, feedback: string) => void;
  onShareWarRoom: (payload: { title: string; body: string }) => void;
}

export function ReadinessPlannerIsland({
  isKo,
  profile,
  initialCard,
  savedShelters,
  zeroDoneCount,
  zeroTotalCount,
  onSyncProfile,
  onSaveCard,
  onPrintCard,
  onSyncSavedShelters,
  onOpenShelterMap,
  onCopyText,
  onShareWarRoom,
}: ReadinessPlannerIslandProps) {
  const [card, setCard] = useState<EmergencyCardData>(initialCard);

  useEffect(() => {
    setCard(initialCard);
  }, [
    initialCard.household,
    initialCard.rallyLocal,
    initialCard.rallyFar,
    initialCard.outContact,
    initialCard.shelterNote,
    initialCard.medicalNote,
  ]);

  const updateField = (field: keyof EmergencyCardData, value: string) => {
    const next: EmergencyCardData = { ...card, [field]: value };
    setCard(next);
    onSaveCard(next);
  };

  const isUsUnit = profile.unit === "us";
  const waterStoredDays = profile.horizon === 60 ? 14 : profile.horizon;
  const waterL = profile.people * waterStoredDays * 3;
  const waterGal = (waterL * 0.264172).toFixed(1);
  const waterPrimary = isUsUnit ? `${waterGal} gal (${waterL} L)` : `${waterL} L (${waterGal} gal)`;
  const totalKcal = profile.people * profile.horizon * 2000;
  const powerMah = profile.horizon === 3 ? profile.people * 10000 : profile.people * 20000;

  const waterNote =
    profile.horizon === 60
      ? isKo
        ? "14일분 병입 저장 + 멤브레인 정수필터·정수알약 필수 병행"
        : "Store 14d bottled + pair with membrane filter & purification tabs"
      : isUsUnit
        ? isKo
          ? "FEMA 권장 ~0.8–1 gal(3L)/인/일 기준 (음용 + 위생)"
          : "FEMA-aligned ~0.8–1 gal (3L)/person/day for drinking & hygiene"
        : isKo
          ? "스웨덴 MSB·독일 BBK 기준 1인 1일 3L (음용 2L + 위생 1L)"
          : "MSB/BBK standard: 3L (~0.8 gal) per person/day";

  const foodNote =
    profile.horizon === 60
      ? isKo
        ? "장기보관 건조식량 + 통조림·곡물 순환 비축(FIFO)"
        : "Rotating pantry staples + freeze-dried / canned reserves"
      : isKo
        ? "1인 1일 2,000 kcal · 비조리/간편식 우선"
        : "2,000 kcal/person/day · prioritize no-cook calories";

  const powerVal =
    profile.horizon === 60
      ? isKo
        ? `${(powerMah / 1000).toFixed(0)}k mAh + 40W 태양광`
        : `${(powerMah / 1000).toFixed(0)}k mAh + 40W Solar`
      : `${(powerMah / 1000).toFixed(0)},000 mAh`;

  const powerNote =
    profile.horizon === 3
      ? isKo
        ? "USB-C PD(100–240V 프리볼트) 보조배터리 + LED 랜턴 + FM/NOAA 라디오"
        : "100–240V USB-C PD power bank + LED lantern + FM/NOAA radio"
      : isKo
        ? "자가발전 라디오 + 접이식 태양광 패널 (전압 무관 USB-C 출력 권장)"
        : "Crank radio + foldable USB-C solar panel (works on 110V US & 220–240V EU/KR)";

  const housingAdvice =
    profile.housing === "apartment"
      ? isKo
        ? "아파트/도시 거주 포인트: 엘리베이터 정지 시 계단 대피용 72h Go-Bag을 현관 근처에 두고, 60일 물량은 좁은 공간에 맞는 정수 필터·압축 식량 위주로 구성하세요. (글로벌 전압 팁: 100–240V USB-C PD 충전기·AA/AAA 호환 장비 권장)"
        : "Apartment / Urban Focus: Keep a grab-and-go 72h pack near the exit for stairwell evacuation, and rely on compact water filtration + no-cook calories. (Global Power Tip: pick 100–240V USB-C PD gear + AA/AAA backup—works across 110V US/JP & 220–240V EU/KR.)"
      : isKo
        ? "단독주택/교외 거주 포인트: 수도·가스 메인 밸브 차단 공구를 확보하고, 야외 태양광 패널 전개 및 다주간 순환 팬트리 비축 공간으로 활용하세요. (글로벌 전압 팁: 100–240V USB-C PD 충전기·파워뱅크 표준화 권장)"
        : "House / Suburban Focus: Keep main gas/water shutoff tools accessible, set up outdoor solar charging clearance, and build a rotating multi-week pantry. (Global Power Tip: standardize on 100–240V USB-C PD chargers across 110V & 220–240V regions.)";

  const horizonLabel =
    profile.horizon === 3
      ? isKo
        ? "72시간 (3일)"
        : "72 Hours (3d)"
      : profile.horizon === 14
        ? isKo
          ? "14일 (2주)"
          : "14 Days"
        : isKo
          ? "60일 (2개월)"
          : "60 Days";

  const ogOrigin =
    typeof window !== "undefined" && window.location?.origin?.startsWith("http")
      ? window.location.origin
      : "https://where-is-ww3.vercel.app";
  const readinessCardUrl = `${ogOrigin}/api/og?mode=readiness&p=${profile.people}&d=${profile.horizon}&h=${profile.housing}&z=${zeroDoneCount}`;

  const handleCopyPlan = (e: MouseEvent) => {
    const txt = isKo
      ? `[WHERE IS WW3? 가족 생존 계획]\n- 조건: ${profile.people}인 · ${horizonLabel} · ${profile.housing === "apartment" ? "아파트/도시" : "단독주택/교외"}\n- 식수: ${waterL}L (${waterNote})\n- 식량: ${totalKcal.toLocaleString()} kcal (${foodNote})\n- 전력: ${powerVal} (${powerNote})\n- 포인트: ${housingAdvice}`
      : `[WHERE IS WW3? Household Readiness Plan]\n- Profile: ${profile.people} person(s) · ${horizonLabel} · ${profile.housing === "apartment" ? "Apartment/Urban" : "House/Suburban"}\n- Water: ${waterL}L (${waterGal} gal) — ${waterNote}\n- Food: ${totalKcal.toLocaleString()} kcal — ${foodNote}\n- Power: ${powerVal} — ${powerNote}\n- Focus: ${housingAdvice}`;
    onCopyText(e.currentTarget as HTMLElement, txt, isKo ? "계획표 복사됨!" : "Plan Copied!");
  };

  const handleShareCard = (e: MouseEvent) => {
    const shareTxt = isKo
      ? `차분히 대비하고 오늘을 감사히 — 우리 집 ${profile.people}인 ${horizonLabel} 생존 계획 카드 (${zeroDoneCount}/${zeroTotalCount} 0원 기본 대비 완료)\n${readinessCardUrl}`
      : `Prepare calmly — live today with gratitude. My ${profile.people}-person ${horizonLabel} Readiness Card (${zeroDoneCount}/${zeroTotalCount} Zero-Cost Baseline done):\n${readinessCardUrl}`;
    onCopyText(e.currentTarget as HTMLElement, shareTxt, isKo ? "카드 링크 복사됨!" : "Card Link Copied!");
  };

  const handleShareWarRoom = () => {
    const housingLbl =
      profile.housing === "apartment"
        ? isKo
          ? "아파트/도시"
          : "Apartment / Urban"
        : isKo
          ? "단독주택/교외"
          : "House / Suburban";
    const postTitle = isKo
      ? `[대비 세팅 공유] ${profile.people}인 가구 · ${horizonLabel} (${housingLbl}) 점검 피드백 구합니다`
      : `[Readiness Setup] ${profile.people}-Person · ${horizonLabel} (${housingLbl}) — Feedback Welcome`;
    const postBody = isKo
      ? `개인정보 없이 대비 기준량만 공유합니다.\n\n- 가구 구성: ${profile.people}인 · ${housingLbl}\n- 목표 기간: ${horizonLabel}\n- 식수 목표: ${waterPrimary}\n- 식량 열량: ${totalKcal.toLocaleString()} kcal\n- 비상 전력: ${powerVal}\n- 0원 기본 대비 진행: ${zeroDoneCount}/${zeroTotalCount} 완료\n\n비슷한 환경에서 추가로 챙기면 좋은 현실적인 팁이나 빠진 항목이 있다면 알려주세요.`
      : `Sharing my privacy-safe household readiness setup (no personal info):\n\n- Household: ${profile.people} person(s) · ${housingLbl}\n- Horizon: ${horizonLabel}\n- Water Target: ${waterPrimary}\n- Food Reserve: ${totalKcal.toLocaleString()} kcal\n- Backup Power: ${powerVal}\n- $0 Baseline Progress: ${zeroDoneCount}/${zeroTotalCount} complete\n\nAny practical tips or blind spots for a similar setup?`;
    onShareWarRoom({ title: postTitle, body: postBody });
  };

  // Endowed Progress (15% baseline) + Zeigarnik Effect single-next-step nudge
  const zeroPct = zeroTotalCount > 0 ? Math.round((zeroDoneCount / zeroTotalCount) * 40) : 0;
  const cardFields: Array<{ key: keyof EmergencyCardData; labelKo: string; labelEn: string }> = [
    { key: "rallyLocal", labelKo: "1차 집결지", labelEn: "Primary Rally Point" },
    { key: "rallyFar", labelKo: "2차 집결지", labelEn: "Secondary Rally Point" },
    { key: "outContact", labelKo: "원거리 비상 연락인", labelEn: "Out-of-Area Contact" },
    { key: "shelterNote", labelKo: "가까운 대피소 메모", labelEn: "Nearest Shelter Note" },
  ];
  const filledCardCount = cardFields.filter((f) => String(card[f.key] || "").trim().length > 0).length;
  const cardPct = Math.round((filledCardCount / cardFields.length) * 30);
  const shelterPct = savedShelters.length > 0 ? 15 : 0;
  const readinessPct = Math.min(100, 15 + zeroPct + cardPct + shelterPct);

  const missingCardField = cardFields.find((f) => String(card[f.key] || "").trim().length === 0);
  let nextNudge = "";
  if (zeroDoneCount < zeroTotalCount) {
    const left = zeroTotalCount - zeroDoneCount;
    const gain = Math.max(1, Math.round(40 / Math.max(1, zeroTotalCount)));
    nextNudge = isKo
      ? `다음 한 걸음: 0원 기본 대비 ${left}개 남음 (체크당 +${gain}%)`
      : `Next step: ${left} zero-cost baseline item(s) left (+${gain}% each)`;
  } else if (missingCardField) {
    nextNudge = isKo
      ? `다음 한 걸음: 비상 카드 '${missingCardField.labelKo}' 입력 (+8%)`
      : `Next step: Add '${missingCardField.labelEn}' to card (+8%)`;
  } else if (savedShelters.length === 0) {
    nextNudge = isKo
      ? "다음 한 걸음: 주변 대피소 1곳 저장 (+15%)"
      : "Next step: Save 1 nearby shelter (+15%)";
  } else {
    nextNudge = isKo
      ? "100% 준비 완료 — 비상 카드 PDF 저장으로 오프라인 백업"
      : "100% Ready — Save Offline Card PDF for blackout backup";
  }

  return (
    <>
      <div class="readiness-meter-bar" role="region" aria-label={isKo ? "가구 대비 완성도" : "Household Readiness Progress"}>
        <div class="readiness-meter-head">
          <div class="readiness-meter-title-wrap">
            <span class="readiness-meter-kicker">
              {isKo ? "우리 집 대비 완성도" : "HOUSEHOLD READINESS"}
            </span>
            <strong class={`readiness-meter-pct${readinessPct >= 85 ? " is-complete" : ""}`}>
              {readinessPct}%
            </strong>
          </div>
          <span class="readiness-meter-nudge">{nextNudge}</span>
        </div>
        <div class="readiness-meter-track" aria-hidden="true">
          <div
            class={`readiness-meter-fill${readinessPct >= 85 ? " is-complete" : ""}`}
            style={{ width: `${readinessPct}%` }}
          />
        </div>
      </div>

      <div class="planner-split">
      <div class="planner-panel">
        <div>
          <div class="planner-kicker">
            {isKo
              ? "FAMILY READINESS CALCULATOR // 72H · 14D · 60D 생존 설계기"
              : "FAMILY READINESS CALCULATOR // 72H · 14D · 60D PLANNER"}
          </div>
          <h3 class="planner-title">
            {isKo
              ? "우리 집 조건에 맞는 정확한 생존 수량 계산"
              : "Exact household water, food & power targets in 10 seconds"}
          </h3>
        </div>

        <div class="planner-controls">
          <div class="planner-ctrl-group">
            <span class="planner-ctrl-lbl">{isKo ? "가구 인원" : "HOUSEHOLD"}</span>
            <div class="planner-pill-row">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  class={`planner-pill${profile.people === n ? " is-active" : ""}`}
                  data-pl-people={n}
                  onClick={() => onSyncProfile({ people: n })}
                >
                  {`${n}${n === 6 ? "+" : ""}${isKo ? "인" : "P"}`}
                </button>
              ))}
            </div>
          </div>

          <div class="planner-ctrl-group">
            <span class="planner-ctrl-lbl">{isKo ? "목표 기간" : "HORIZON"}</span>
            <div class="planner-pill-row">
              <button
                type="button"
                class={`planner-pill${profile.horizon === 3 ? " is-active" : ""}`}
                data-pl-horizon={3}
                onClick={() => onSyncProfile({ horizon: 3 })}
              >
                {isKo ? "72시간 (기본)" : "72h Baseline"}
              </button>
              <button
                type="button"
                class={`planner-pill${profile.horizon === 14 ? " is-active" : ""}`}
                data-pl-horizon={14}
                onClick={() => onSyncProfile({ horizon: 14 })}
              >
                {isKo ? "14일 (자택대기)" : "14d Buffer"}
              </button>
              <button
                type="button"
                class={`planner-pill${profile.horizon === 60 ? " is-active" : ""}`}
                data-pl-horizon={60}
                onClick={() => onSyncProfile({ horizon: 60 })}
              >
                {isKo ? "60일 (장기자립)" : "60d Resilience"}
              </button>
            </div>
          </div>

          <div class="planner-ctrl-group">
            <span class="planner-ctrl-lbl">{isKo ? "주거 형태" : "HOUSING"}</span>
            <div class="planner-pill-row">
              <button
                type="button"
                class={`planner-pill${profile.housing === "apartment" ? " is-active" : ""}`}
                data-pl-housing="apartment"
                onClick={() => onSyncProfile({ housing: "apartment" })}
              >
                {isKo ? "아파트 · 도시" : "Apartment / Urban"}
              </button>
              <button
                type="button"
                class={`planner-pill${profile.housing === "house" ? " is-active" : ""}`}
                data-pl-housing="house"
                onClick={() => onSyncProfile({ housing: "house" })}
              >
                {isKo ? "단독주택 · 교외" : "House / Suburban"}
              </button>
            </div>
          </div>

          <div class="planner-ctrl-group">
            <span class="planner-ctrl-lbl">{isKo ? "단위 표준" : "UNITS"}</span>
            <div class="planner-pill-row">
              <button
                type="button"
                class={`planner-pill${!isUsUnit ? " is-active" : ""}`}
                data-pl-unit="metric"
                onClick={() => onSyncProfile({ unit: "metric" })}
              >
                Metric (L · °C)
              </button>
              <button
                type="button"
                class={`planner-pill${isUsUnit ? " is-active" : ""}`}
                data-pl-unit="us"
                onClick={() => onSyncProfile({ unit: "us" })}
              >
                US (gal · °F)
              </button>
            </div>
          </div>
        </div>

        <div class="planner-metrics">
          <div class="planner-metric-box">
            <span class="planner-metric-lbl">{isKo ? "식수 · 위생수" : "WATER RESERVE"}</span>
            <strong class="planner-metric-val">{waterPrimary}</strong>
            <span class="planner-metric-note">{waterNote}</span>
          </div>
          <div class="planner-metric-box">
            <span class="planner-metric-lbl">{isKo ? "비상 식량 열량" : "FOOD ENERGY"}</span>
            <strong class="planner-metric-val">{`${totalKcal.toLocaleString()} kcal`}</strong>
            <span class="planner-metric-note">{foodNote}</span>
          </div>
          <div class="planner-metric-box">
            <span class="planner-metric-lbl">{isKo ? "비상 전력 · 통신" : "BACKUP POWER"}</span>
            <strong class="planner-metric-val">{powerVal}</strong>
            <span class="planner-metric-note">{powerNote}</span>
          </div>
          <div class="planner-metric-box">
            <span class="planner-metric-lbl">{isKo ? "표준 기준" : "STANDARD"}</span>
            <strong class="planner-metric-val">{horizonLabel}</strong>
            <span class="planner-metric-note">
              {isKo
                ? "FEMA · 스웨덴 MSB · 독일 BBK 복합위기 기준"
                : "Aligned with FEMA / Swedish MSB / German BBK"}
            </span>
          </div>
        </div>

        <div class="planner-advice">{housingAdvice}</div>

        <div class="planner-actions">
          <button
            type="button"
            class="btn-chip is-accent"
            id="btn-copy-family-plan"
            onClick={handleCopyPlan}
          >
            {isKo ? "우리 집 계획표 복사 (가족 공유용)" : "Copy Household Plan"}
          </button>
          <button
            type="button"
            class="btn-chip"
            id="btn-share-plan-warroom"
            onClick={handleShareWarRoom}
          >
            {isKo ? "워룸 라운지에 공유 →" : "Share to War Room →"}
          </button>
          <button
            type="button"
            class="btn-chip"
            id="btn-share-readiness-card"
            onClick={handleShareCard}
          >
            {isKo ? "공유 카드 링크 복사" : "Copy Share Card Link"}
          </button>
          <a
            class="btn-ghost"
            id="btn-preview-readiness-card"
            target="_blank"
            rel="noopener noreferrer"
            href={readinessCardUrl}
          >
            {isKo ? "카드 이미지 보기 ↗" : "View Card PNG ↗"}
          </a>
        </div>
      </div>

      <div class="planner-panel">
        <div>
          <div class="planner-kicker">
            {isKo
              ? "OFFLINE EMERGENCY CARD // 가족 비상 카드 생성기"
              : "OFFLINE EMERGENCY CARD // LOCAL-ONLY PRINTABLE"}
          </div>
          <h3 class="planner-title">
            {isKo
              ? "통신 두절 대비 1장짜리 비상 카드 (인쇄 · PDF)"
              : "1-page printable card for blackouts & evacuations"}
          </h3>
          <span class="emg-privacy-note">
            {isKo
              ? "🔒 100% 브라우저 로컬 저장 · 서버로 절대 전송되지 않습니다"
              : "🔒 100% Local Browser Storage · Never sent to any server"}
          </span>
        </div>

        <div class="emg-form-grid">
          <div class="emg-field is-full">
            <label for="emg-household">
              {isKo ? "가족 / 가구 이름 (선택)" : "HOUSEHOLD NAME (OPTIONAL)"}
            </label>
            <input
              id="emg-household"
              type="text"
              value={card.household}
              placeholder={isKo ? "예: 우리 가족 비상 카드" : "e.g., Smith Family Protocol"}
              onInput={(e) => updateField("household", (e.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="emg-field">
            <label for="emg-rally-local">
              {isKo ? "1차 집결지 (도보권)" : "PRIMARY RALLY (LOCAL)"}
            </label>
            <input
              id="emg-rally-local"
              type="text"
              value={card.rallyLocal}
              placeholder={isKo ? "예: 동네 공원 정문" : "e.g., Central Park North Gate"}
              onInput={(e) => updateField("rallyLocal", (e.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="emg-field">
            <label for="emg-rally-far">
              {isKo ? "2차 집결지 (광역)" : "SECONDARY RALLY (FAR)"}
            </label>
            <input
              id="emg-rally-far"
              type="text"
              value={card.rallyFar}
              placeholder={isKo ? "예: 외곽 친척 자택" : "e.g., Out-of-city relative home"}
              onInput={(e) => updateField("rallyFar", (e.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="emg-field">
            <label for="emg-contact">
              {isKo ? "원거리 비상 연락인" : "OUT-OF-AREA CONTACT"}
            </label>
            <input
              id="emg-contact"
              type="text"
              value={card.outContact}
              placeholder={isKo ? "이름 · 연락처" : "Name & Phone"}
              onInput={(e) => updateField("outContact", (e.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="emg-field">
            <label for="emg-shelter">{isKo ? "가까운 대피소 메모" : "NEAREST SHELTER"}</label>
            <input
              id="emg-shelter"
              type="text"
              value={card.shelterNote}
              placeholder={isKo ? "예: OO역 지하 2층" : "e.g., Metro Station B2"}
              onInput={(e) => updateField("shelterNote", (e.currentTarget as HTMLInputElement).value)}
            />
            {savedShelters.length > 0 ? (
              <button
                type="button"
                class="link-btn"
                id="btn-sync-saved-shelters"
                style={{ marginTop: "4px", fontSize: "11px" }}
                onClick={() => {
                  const synced = onSyncSavedShelters(card);
                  if (synced) setCard(synced);
                }}
              >
                {isKo
                  ? `저장된 내 대피소 ${savedShelters.length}곳 자동 채우기 ↻`
                  : `Sync ${savedShelters.length} saved shelter(s) ↻`}
              </button>
            ) : (
              <button
                type="button"
                class="link-btn"
                id="btn-open-shelter-from-card"
                style={{ marginTop: "4px", fontSize: "11px" }}
                onClick={onOpenShelterMap}
              >
                {isKo ? "주변 대피소 지도에서 저장하기 →" : "Find & save nearby shelters →"}
              </button>
            )}
          </div>

          <div class="emg-field is-full">
            <label for="emg-medical">
              {isKo ? "필수 복용약 / 알레르기" : "CRITICAL MEDS / ALLERGIES"}
            </label>
            <input
              id="emg-medical"
              type="text"
              value={card.medicalNote}
              placeholder={isKo ? "예: 혈액형, 알레르기, 필수 처방약" : "e.g., Blood type, allergies, key meds"}
              onInput={(e) => updateField("medicalNote", (e.currentTarget as HTMLInputElement).value)}
            />
          </div>
        </div>

        <div class="planner-actions">
          <button
            type="button"
            class="btn-chip is-accent"
            id="btn-print-emg-card"
            onClick={() => {
              onSaveCard(card);
              onPrintCard(card, profile, isKo);
            }}
          >
            {isKo ? "비상 카드 인쇄 / PDF 저장 →" : "Print / Save PDF Card →"}
          </button>
          <button
            type="button"
            class="btn-ghost"
            id="btn-clear-emg-card"
            onClick={() => {
              const empty: EmergencyCardData = {
                household: "",
                rallyLocal: "",
                rallyFar: "",
                outContact: "",
                shelterNote: "",
                medicalNote: "",
              };
              setCard(empty);
              onSaveCard(empty);
            }}
          >
            {isKo ? "로컬 기록 지우기" : "Clear Local Data"}
          </button>
        </div>
      </div>
    </div>
    </>
  );
}

export function mountUnifiedHouseholdBar(host: HTMLElement, props: UnifiedHouseholdBarProps): void {
  render(<UnifiedHouseholdBar {...props} />, host);
}

export function mountReadinessPlannerIsland(
  host: HTMLElement,
  props: ReadinessPlannerIslandProps
): void {
  render(<ReadinessPlannerIsland {...props} />, host);
}
