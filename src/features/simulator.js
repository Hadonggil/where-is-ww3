/**
 * WHERE IS WW3? — What-If Escalation Simulator & Impact Dashboard
 * Extracted from app.js (Phase 1 Step 5).
 */
(() => {
  let state = null;
  let el = (id) => document.getElementById(id);
  let escapeHtml = (v) => String(v ?? "");
  let clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  let formatSigned = (v, suffix = "") => `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let computeSimulationProjection = () => ({ projected: 0, base: 0, delta: 0 });
  let playTacSound = () => {};
  let renderAll = () => {};
  let switchTab = () => {};
  let syncUrlState = () => {};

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


  function init(deps = {}) {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.clamp) clamp = deps.clamp;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.computeSimulationProjection) computeSimulationProjection = deps.computeSimulationProjection;
    if (deps.playTacSound) playTacSound = deps.playTacSound;
    if (deps.renderAll) renderAll = deps.renderAll;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
  }

  window.WW3Simulator = {
    init,
    renderSimImpactDashboard,
    renderSimulator,
  };
})();
