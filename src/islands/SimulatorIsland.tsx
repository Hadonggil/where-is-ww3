/**
 * WHERE IS WW3? — What-If Escalation Simulator Preact Island (Phase 3 Step 2)
 * Declarative Preact components for the Impact Dashboard, Tier/Theater Filters,
 * and Interactive Scenario / Custom Scenario List.
 */
import { render } from "preact";

export interface MarketShockMetric {
  current: number;
  projected: number;
  pct: number;
}

export interface VixShockMetric {
  current: number;
  projected: number;
  pts: number;
}

export interface SimulationProjection {
  baseScore: number;
  projScore: number;
  activeCount: number;
  effectiveDelta: number;
  hasSim: boolean;
  hardCap: number;
  capApplied: boolean;
  uncappedProj: number;
  capUnlockedBySim: boolean;
  cascadeBonus: number;
  linearDelta: number;
  rawDelta: number;
  cascadeReasonsKo: string[];
  cascadeReasonsEn: string[];
  pillarsBase: Record<string, number>;
  pillarsProjected: Record<string, number>;
  baseProb: number;
  projProb: number;
  baseStage: number;
  projStage: number;
  marketShocks: {
    brent: MarketShockMetric;
    krw: MarketShockMetric;
    gold: MarketShockMetric;
    vix: VixShockMetric;
  };
}

export interface WhatIfScenario {
  id: string;
  title: string;
  title_ko?: string;
  rationale?: string;
  rationale_ko?: string;
  delta: number;
  tier?: string;
  theater_id?: string;
  plausibility?: string;
  odds_hint?: string;
  odds_hint_ko?: string;
  unlocks_cap?: boolean;
}

export interface CustomScenario {
  id: string;
  title: string;
  delta: number;
  selected: boolean;
  impactType?: string;
  superpower?: boolean;
}

export interface TheaterBrief {
  id: string;
  name: string;
  name_ko?: string;
  score?: number | string;
}

export interface SimImpactDashboardProps {
  isKo: boolean;
  proj: SimulationProjection;
  clamp: (v: number, min: number, max: number) => number;
  formatSigned: (v: number, suffix?: string) => string;
  onJumpPrep: () => void;
  selectedScenarioIds?: string[];
  onCopyBrief?: (btn: HTMLElement | null, text: string, feedback: string) => void;
  onCopyUrl?: (btn: HTMLElement | null, text: string, feedback: string) => void;
}

export interface SimFilterOption {
  id: string;
  label: string;
}

export interface SimFilterBarProps {
  options: SimFilterOption[];
  activeId: string;
  onSelect: (id: string) => void;
}

export interface ScenarioListProps {
  isKo: boolean;
  scenarios: WhatIfScenario[];
  customScenarios: CustomScenario[];
  selectedIds: Set<string>;
  theaterMap: Map<string, TheaterBrief>;
  formatSigned: (v: number, suffix?: string) => string;
  onTogglePreset: (id: string, checked: boolean) => void;
  onToggleCustom: (id: string, checked: boolean) => void;
  onRemoveCustom: (id: string) => void;
}

export function SimImpactDashboard({
  isKo,
  proj,
  clamp,
  formatSigned,
  onJumpPrep,
  selectedScenarioIds = [],
  onCopyBrief,
  onCopyUrl,
}: SimImpactDashboardProps) {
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

  const probDiff = Math.round((proj.projProb - proj.baseProb) * 10) / 10;
  const probCls = probDiff > 0 ? "is-up" : probDiff < 0 ? "is-down" : "";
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
      cls: mk.brent.pct > 0 ? "is-up" : mk.brent.pct < 0 ? "is-down" : "is-flat",
    },
    {
      name: isKo ? "원·달러 (USD/KRW)" : "USD / KRW",
      val: `₩${Math.round(mk.krw.current).toLocaleString()} → ₩${Math.round(mk.krw.projected).toLocaleString()}`,
      delta: formatSigned(mk.krw.pct, "%"),
      cls: mk.krw.pct > 0 ? "is-up" : mk.krw.pct < 0 ? "is-down" : "is-flat",
    },
    {
      name: isKo ? "국제 금 (GC=F)" : "Gold Futures (GC=F)",
      val: `$${Math.round(mk.gold.current).toLocaleString()} → $${Math.round(mk.gold.projected).toLocaleString()}`,
      delta: formatSigned(mk.gold.pct, "%"),
      cls: mk.gold.pct > 0 ? "is-up" : mk.gold.pct < 0 ? "is-down" : "is-flat",
    },
    {
      name: isKo ? "공포지수 (VIX)" : "Volatility (VIX)",
      val: `${mk.vix.current.toFixed(1)} → ${mk.vix.projected.toFixed(1)}`,
      delta: formatSigned(mk.vix.pts, "pt"),
      cls: mk.vix.pts > 0 ? "is-up" : mk.vix.pts < 0 ? "is-down" : "is-flat",
    },
  ];

  const cascadeReasons = isKo ? proj.cascadeReasonsKo || [] : proj.cascadeReasonsEn || [];
  const ogOrigin =
    typeof window !== "undefined" && window.location?.origin?.startsWith("http")
      ? window.location.origin
      : "https://where-is-ww3.vercel.app";
  const shareUrl =
    typeof window !== "undefined" && window.location?.href
      ? window.location.href
      : `${ogOrigin}/simulator`;
  const simCardParams = new URLSearchParams({
    mode: "sim",
    base: proj.baseScore.toFixed(1),
    score: proj.projScore.toFixed(1),
    prob: proj.projProb.toFixed(1),
    stage: String(proj.projStage),
    brent: mk.brent.pct.toFixed(1),
    krw: mk.krw.pct.toFixed(1),
    gold: mk.gold.pct.toFixed(1),
    vix: mk.vix.pts.toFixed(1),
  });
  if (proj.hasSim && proj.capUnlockedBySim) simCardParams.set("cap", "1");
  if (selectedScenarioIds.length > 0) simCardParams.set("s", selectedScenarioIds.slice(0, 4).join(","));
  const simOgCardUrl = `${ogOrigin}/api/og?${simCardParams.toString()}`;

  const briefText = isKo
    ? `[WHERE IS WW3? What-If 시뮬레이션 브리프]\n- 개전 지수: ${proj.baseScore.toFixed(1)}% → ${proj.projScore.toFixed(1)}% (${formatSigned(proj.effectiveDelta, "p")}, 활성 ${proj.activeCount}개)\n- 12개월 확전 확률: ~${proj.projProb.toFixed(1)}% (${formatSigned(probDiff, "%p")}) · STAGE ${proj.projStage}\n- 예상 시장 충격: 브렌트유 ${formatSigned(mk.brent.pct, "%")} · 원/달러 ${formatSigned(mk.krw.pct, "%")} · 금 ${formatSigned(mk.gold.pct, "%")} · VIX ${formatSigned(mk.vix.pts, "pt")}\n- 시나리오 링크: ${shareUrl}`
    : `[WHERE IS WW3? What-If Simulation Brief]\n- Outbreak Index: ${proj.baseScore.toFixed(1)}% → ${proj.projScore.toFixed(1)}% (${formatSigned(proj.effectiveDelta, "p")}, ${proj.activeCount} active)\n- 12M Implied Prob: ~${proj.projProb.toFixed(1)}% (${formatSigned(probDiff, "%p")}) · STAGE ${proj.projStage}\n- Market Shocks: Brent ${formatSigned(mk.brent.pct, "%")} · USD/KRW ${formatSigned(mk.krw.pct, "%")} · Gold ${formatSigned(mk.gold.pct, "%")} · VIX ${formatSigned(mk.vix.pts, "pt")}\n- Scenario URL: ${shareUrl}`;

  return (
    <>
      <div class="sim-impact-head">
        <span class="sim-impact-title">
          {isKo
            ? "실시간 파급 효과 시뮬레이션 (이게 터지면 내 삶·시장은?)"
            : "LIVE IMPACT PREVIEW (MARKETS, PROBABILITY & PREPAREDNESS)"}
        </span>
        <div class="sim-impact-actions">
          <span class={`sim-cap-pill ${capClass}`.trim()}>{capText}</span>
          {onCopyBrief ? (
            <button
              type="button"
              class="btn-chip"
              id="btn-sim-copy-brief"
              onClick={(e) =>
                onCopyBrief(
                  e.currentTarget as HTMLElement,
                  briefText,
                  isKo ? "브리프 복사됨!" : "Brief Copied!"
                )
              }
            >
              {isKo ? "브리프 복사" : "Copy Brief"}
            </button>
          ) : null}
          {onCopyUrl ? (
            <button
              type="button"
              class="btn-ghost"
              id="btn-sim-copy-url"
              onClick={(e) =>
                onCopyUrl(
                  e.currentTarget as HTMLElement,
                  shareUrl,
                  isKo ? "링크 복사됨!" : "Link Copied!"
                )
              }
            >
              {isKo ? "링크 복사" : "Share URL"}
            </button>
          ) : null}
          <a
            class="btn-ghost"
            id="btn-sim-preview-card"
            target="_blank"
            rel="noopener noreferrer"
            href={simOgCardUrl}
          >
            {isKo ? "카드 PNG ↗" : "Card PNG ↗"}
          </a>
        </div>
      </div>

      {proj.cascadeBonus > 0 ? (
        <div class="sim-cascade-banner">
          <div class="sim-cascade-head">
            <span class="sim-cascade-tag">
              {isKo ? "비선형 연쇄 확전 시너지" : "NON-LINEAR CASCADING ESCALATION"}
            </span>
            <strong class="sim-cascade-math">
              {isKo
                ? `단순 합산 ${formatSigned(proj.linearDelta, "p")} + 연쇄 가중 +${proj.cascadeBonus.toFixed(1)}p = ${formatSigned(proj.rawDelta, "p")}`
                : `Linear ${formatSigned(proj.linearDelta, "p")} + Cascade +${proj.cascadeBonus.toFixed(1)}p = ${formatSigned(proj.rawDelta, "p")}`}
            </strong>
          </div>
          <div class="sim-cascade-reasons">
            {cascadeReasons.map((reason, idx) => (
              <span key={idx} class="sim-cascade-chip">
                {reason}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div class="sim-impact-grid">
        <div class="sim-impact-card">
          <div class="sim-impact-card-label">
            {isKo ? "5대 지표(Pillar) 예상 변화" : "5-PILLAR PROJECTED SHIFT"}
          </div>
          <div class="sim-pillar-list">
            {pillarDefs.map((p) => {
              const bVal = proj.pillarsBase[p.key] || 0;
              const pVal = proj.pillarsProjected[p.key] || 0;
              const diff = Math.round((pVal - bVal) * 10) / 10;
              const bPct = clamp((bVal / p.max) * 100, 0, 100);
              const pPct = clamp((pVal / p.max) * 100, 0, 100);
              const diffCls = diff > 0 ? "is-up" : diff < 0 ? "is-down" : "";
              return (
                <div key={p.key} class="sim-pillar-item">
                  <div class="sim-pillar-row">
                    <span>{p.label}</span>
                    <span class="sim-pillar-nums">
                      {bVal.toFixed(1)} → <strong class={diffCls}>{pVal.toFixed(1)}</strong>/{p.max}
                    </span>
                  </div>
                  <div class="sim-pillar-track">
                    <div class="sim-pillar-base" style={{ width: `${bPct}%` }} />
                    <div
                      class={`sim-pillar-proj ${diff < 0 ? "is-down" : ""}`.trim()}
                      style={{ width: `${pPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div class="sim-impact-card">
          <div class="sim-impact-card-label">
            {isKo ? "12개월 내재 확전 확률 & 민간 대비" : "12M IMPLIED PROBABILITY & STAGE"}
          </div>
          <div class="sim-kpi-shift">
            <span class="sim-kpi-base">~{proj.baseProb.toFixed(1)}%</span>
            <span class="sim-arrow">→</span>
            <span class={`sim-kpi-proj ${probCls}`.trim()}>~{proj.projProb.toFixed(1)}%</span>
            <span class={`delta-badge ${probCls}`.trim()}>{formatSigned(probDiff, "%p")}</span>
          </div>
          <div class="sim-kpi-note">
            {proj.hasSim
              ? isKo
                ? "선택된 시나리오의 지수·강대국·시장 스트레스를 5대 지표 모델에 실시간 반영한 추정치입니다."
                : "Recalculated live from your selected triggers across index, great-power, and market stress."
              : isKo
                ? "아래 시나리오나 상단 복합 팩을 클릭하면 확률·자산 충격·생존 단계가 즉시 갱신됩니다."
                : "Toggle any scenario or combo pack to stress-test war odds, market shocks, and survival stage."}
          </div>
          <div class="sim-stage-box">
            <span class="sim-stage-badge">{stageLabel}</span>
            <button type="button" class="btn-ghost" data-sim-jump-prep="1" onClick={onJumpPrep}>
              {isKo ? "생존 키트 확인 →" : "Open Survival Kit →"}
            </button>
          </div>
        </div>

        <div class="sim-impact-card">
          <div class="sim-impact-card-label">
            {isKo ? "실시간 시세 기준 예상 시장 충격" : "ESTIMATED MARKET SHOCK (LIVE ANCHOR)"}
          </div>
          <div class="sim-shock-grid">
            {shockItems.map((item) => (
              <div key={item.name} class="sim-shock-item">
                <span class="sim-shock-name">{item.name}</span>
                <span class="sim-shock-val">{item.val}</span>
                <span class={`sim-shock-delta ${item.cls}`}>{item.delta}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export function SimFilterBar({ options, activeId, onSelect }: SimFilterBarProps) {
  return (
    <>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          class={`sim-filter-btn ${activeId === opt.id ? "is-active" : ""}`.trim()}
          onClick={() => onSelect(opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </>
  );
}

export function ScenarioList({
  isKo,
  scenarios,
  customScenarios,
  selectedIds,
  theaterMap,
  formatSigned,
  onTogglePreset,
  onToggleCustom,
  onRemoveCustom,
}: ScenarioListProps) {
  const tierLabelMap: Record<string, string> = isKo
    ? {
        near_term: "높은 개연성",
        escalation: "단계적 확전",
        tail_risk: "테일 리스크",
        deescalation: "긴장 완화",
      }
    : {
        near_term: "Near-Term",
        escalation: "Escalation",
        tail_risk: "Tail Risk",
        deescalation: "De-Escalation",
      };

  const impactLabelMap: Record<string, string> = isKo
    ? {
        energy: "에너지·유가",
        finance: "환율·반도체",
        global: "글로벌 충격",
        deesc: "긴장 완화",
      }
    : {
        energy: "Energy/Oil",
        finance: "FX/Semis",
        global: "Global",
        deesc: "De-Esc",
      };

  return (
    <>
      {scenarios.map((sc) => {
        const checked = selectedIds.has(sc.id);
        const isNeg = sc.delta < 0;
        const tier = sc.tier || (isNeg ? "deescalation" : "escalation");
        const sTitle = isKo && sc.title_ko ? sc.title_ko : sc.title;
        const sRat = isKo && sc.rationale_ko ? sc.rationale_ko : sc.rationale || "";
        const oddsTxt = isKo && sc.odds_hint_ko ? sc.odds_hint_ko : sc.odds_hint || "";
        const thObj = sc.theater_id ? theaterMap.get(sc.theater_id) : undefined;
        const thName = thObj ? (isKo && thObj.name_ko ? thObj.name_ko : thObj.name) : "";
        const thScore =
          thObj && Number.isFinite(Number(thObj.score)) ? Number(thObj.score).toFixed(1) : null;
        const plausCls = isNeg
          ? "is-deesc"
          : sc.plausibility === "high"
            ? "is-high"
            : sc.plausibility === "low"
              ? "is-low"
              : "is-medium";

        return (
          <label key={sc.id} class={`scenario-row is-tier-${tier}`}>
            <input
              type="checkbox"
              class="scenario-check"
              checked={checked}
              onChange={(e) => onTogglePreset(sc.id, (e.currentTarget as HTMLInputElement).checked)}
            />
            <div class="scenario-body">
              <div class="row-top">
                <span class="row-title">{sTitle}</span>
                <span class={`scenario-delta ${isNeg ? "is-neg" : "is-pos"}`}>
                  {formatSigned(sc.delta, "p")}
                </span>
              </div>
              <div class="scenario-meta-strip">
                <span class={`sim-meta-pill ${plausCls}`}>
                  {tierLabelMap[tier] || tier}
                  {oddsTxt ? ` · ${oddsTxt}` : ""}
                </span>
                {thScore ? (
                  <span class="sim-meta-pill is-heat">
                    {thName} {thScore}%
                  </span>
                ) : null}
                {sc.unlocks_cap ? (
                  <span class="sim-meta-pill is-cap">
                    {isKo ? "55% 상한 해제" : "Unlocks 55% Cap"}
                  </span>
                ) : null}
              </div>
              <div class="row-desc">{sRat}</div>
            </div>
          </label>
        );
      })}

      {scenarios.length === 0 ? (
        <div class="row-desc" style={{ padding: "16px 4px" }}>
          {isKo
            ? "선택한 필터 조건에 해당하는 시나리오가 없습니다."
            : "No scenarios match the selected tier & theater filters."}
        </div>
      ) : null}

      {customScenarios.map((custom) => {
        const isNeg = custom.delta < 0;
        const impactText = impactLabelMap[custom.impactType || "global"] || "Global";
        return (
          <div
            key={custom.id}
            class={`scenario-row ${isNeg ? "is-tier-deescalation" : "is-tier-escalation"}`}
          >
            <input
              type="checkbox"
              class="scenario-check"
              checked={custom.selected}
              onChange={(e) =>
                onToggleCustom(custom.id, (e.currentTarget as HTMLInputElement).checked)
              }
            />
            <div class="scenario-body">
              <div class="row-top">
                <span class="row-title">
                  {custom.title}
                  <span class="custom-tag">CUSTOM</span>
                </span>
                <span class={`scenario-delta ${isNeg ? "is-neg" : "is-pos"}`}>
                  {formatSigned(custom.delta, "p")}
                </span>
              </div>
              <div class="scenario-meta-strip">
                <span class="sim-meta-pill">{impactText}</span>
                {custom.superpower ? (
                  <span class="sim-meta-pill is-cap">
                    {isKo ? "55% 상한 해제" : "Unlocks 55% Cap"}
                  </span>
                ) : null}
              </div>
              <div class="row-desc">
                {isKo ? "공유 URL에 자동 인코딩됨" : "Encoded directly in share URL"} ·{" "}
                <button
                  class="link-btn"
                  data-remove-custom={custom.id}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onRemoveCustom(custom.id);
                  }}
                >
                  {isKo ? "삭제" : "Remove"}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function mountSimImpactDashboard(host: HTMLElement, props: SimImpactDashboardProps): void {
  render(<SimImpactDashboard {...props} />, host);
}

export function mountSimFilterBar(host: HTMLElement, props: SimFilterBarProps): void {
  render(<SimFilterBar {...props} />, host);
}

export function mountScenarioList(host: HTMLElement, props: ScenarioListProps): void {
  render(<ScenarioList {...props} />, host);
}
