/**
 * WHERE IS WW3? — What-If Escalation Simulator & Impact Dashboard
 * Phase 3 Step 2: Strict TypeScript bridge mounting Preact SimulatorIsland components.
 */
import {
  mountScenarioList,
  mountSimFilterBar,
  mountSimImpactDashboard,
  type CustomScenario,
  type SimulationProjection,
  type TheaterBrief,
  type WhatIfScenario,
} from "../islands/SimulatorIsland";

interface SimulatorState {
  lang?: string;
  data?: {
    what_if_scenarios?: WhatIfScenario[];
    theaters?: TheaterBrief[];
  };
  simTierFilter?: string;
  simTheaterFilter?: string;
  selectedScenarios?: Set<string>;
  customScenarios?: CustomScenario[];
}

interface SimulatorDeps {
  state?: SimulatorState;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (v: unknown) => string;
  clamp?: (v: number, min: number, max: number) => number;
  formatSigned?: (v: number, suffix?: string) => string;
  computeSimulationProjection?: () => SimulationProjection;
  playTacSound?: (kind: string) => void;
  renderAll?: () => void;
  switchTab?: (tab: string) => void;
  syncUrlState?: () => void;
  copyWithFeedback?: (btn: HTMLElement | null, text: string, feedback?: string) => void;
}

(() => {
  let state: SimulatorState = {
    lang: "en",
    data: { what_if_scenarios: [], theaters: [] },
    simTierFilter: "ALL",
    simTheaterFilter: "ALL",
    selectedScenarios: new Set(),
    customScenarios: [],
  };
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let clamp: (v: number, min: number, max: number) => number = (v, min, max) =>
    Math.min(max, Math.max(min, v));
  let formatSigned: (v: number, suffix?: string) => string = (v, suffix = "") =>
    `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let computeSimulationProjection: () => SimulationProjection = () => ({
    baseScore: 0,
    projScore: 0,
    activeCount: 0,
    effectiveDelta: 0,
    hasSim: false,
    hardCap: 55,
    capApplied: false,
    uncappedProj: 0,
    capUnlockedBySim: false,
    cascadeBonus: 0,
    linearDelta: 0,
    rawDelta: 0,
    cascadeReasonsKo: [],
    cascadeReasonsEn: [],
    pillarsBase: {},
    pillarsProjected: {},
    baseProb: 0,
    projProb: 0,
    baseStage: 1,
    projStage: 1,
    marketShocks: {
      brent: { current: 0, projected: 0, pct: 0 },
      krw: { current: 0, projected: 0, pct: 0 },
      gold: { current: 0, projected: 0, pct: 0 },
      vix: { current: 0, projected: 0, pts: 0 },
    },
  });
  let playTacSound: (kind: string) => void = () => {};
  let renderAll: () => void = () => {};
  let switchTab: (tab: string) => void = () => {};
  let syncUrlState: () => void = () => {};
  let copyWithFeedback: (btn: HTMLElement | null, text: string, feedback?: string) => void = (
    btn,
    text,
    feedback = "Copied!"
  ) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = feedback;
      setTimeout(() => {
        btn.textContent = orig;
      }, 1500);
    }
  };

  function renderSimImpactDashboard(proj: SimulationProjection): void {
    const dash = el("sim-impact-dashboard");
    if (!dash) return;
    mountSimImpactDashboard(dash, {
      isKo: state.lang === "ko",
      proj,
      clamp,
      formatSigned,
      selectedScenarioIds: Array.from(state.selectedScenarios || []),
      onJumpPrep: () => switchTab("prep"),
      onCopyBrief: (btn, text, feedback) => copyWithFeedback(btn, text, feedback),
      onCopyUrl: (btn, text, feedback) => copyWithFeedback(btn, text, feedback),
    });
  }

  function renderSimulator(): void {
    const isKo = state.lang === "ko";
    const proj = computeSimulationProjection();

    const baseValEl = el("sim-base-val");
    if (baseValEl) baseValEl.textContent = `${proj.baseScore.toFixed(1)}%`;

    const projValEl = el("sim-proj-val");
    if (projValEl) projValEl.textContent = `${proj.projScore.toFixed(1)}%`;

    const activeCountEl = el("sim-active-count");
    if (activeCountEl) {
      activeCountEl.textContent = isKo ? `${proj.activeCount}개 활성화` : `${proj.activeCount} active`;
    }

    const diffBadge = el("sim-diff-badge");
    if (diffBadge) {
      diffBadge.textContent = formatSigned(proj.effectiveDelta, "p");
      diffBadge.className = `delta-badge ${proj.effectiveDelta > 0 ? "is-up" : proj.effectiveDelta < 0 ? "is-down" : ""}`;
    }

    renderSimImpactDashboard(proj);

    const impactSel = el("custom-scenario-impact") as HTMLSelectElement | null;
    if (impactSel && impactSel.options) {
      const optLabels: Record<string, string> = isKo
        ? {
            energy: "에너지·유가 충격",
            finance: "환율·반도체 충격",
            global: "전반적 글로벌 충격",
            deesc: "긴장 완화·외교",
          }
        : {
            energy: "Energy / Oil",
            finance: "FX / Semis",
            global: "Global Shock",
            deesc: "De-Escalation",
          };
      Array.from(impactSel.options).forEach((opt) => {
        if (optLabels[opt.value]) opt.textContent = optLabels[opt.value];
      });
    }

    const scenarios = state.data?.what_if_scenarios || [];
    const tierDefs = [
      { id: "ALL", label: isKo ? `전체 (${scenarios.length})` : `All (${scenarios.length})` },
      { id: "near_term", label: isKo ? "현실 시나리오 (30–90일)" : "Near-Term (30–90d)" },
      { id: "escalation", label: isKo ? "단계적 확전" : "Escalation" },
      { id: "tail_risk", label: isKo ? "테일 리스크" : "Tail Risk" },
      { id: "deescalation", label: isKo ? "긴장 완화·외교" : "De-Escalation" },
    ];
    const tierWrap = el("sim-tier-filters");
    if (tierWrap) {
      mountSimFilterBar(tierWrap, {
        options: tierDefs,
        activeId: state.simTierFilter || "ALL",
        onSelect: (id) => {
          state.simTierFilter = id;
          renderSimulator();
        },
      });
    }

    const theaterMap = new Map<string, TheaterBrief>(
      (state.data?.theaters || []).map((th) => [th.id, th])
    );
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
      mountSimFilterBar(thWrap, {
        options: theaterDefs,
        activeId: state.simTheaterFilter || "ALL",
        onSelect: (id) => {
          state.simTheaterFilter = id;
          renderSimulator();
        },
      });
    }

    const listEl = el("scenario-list");
    if (!listEl) return;

    const activeTier = state.simTierFilter || "ALL";
    const activeTheater = state.simTheaterFilter || "ALL";
    const filteredScenarios = scenarios.filter((sc) => {
      if (activeTier !== "ALL" && (sc.tier || "escalation") !== activeTier) return false;
      if (activeTheater !== "ALL" && sc.theater_id !== activeTheater) return false;
      return true;
    });

    if (!(state.selectedScenarios instanceof Set)) {
      state.selectedScenarios = new Set();
    }
    if (!Array.isArray(state.customScenarios)) {
      state.customScenarios = [];
    }

    mountScenarioList(listEl, {
      isKo,
      scenarios: filteredScenarios,
      customScenarios: state.customScenarios,
      selectedIds: state.selectedScenarios,
      theaterMap,
      formatSigned,
      onTogglePreset: (id, checked) => {
        if (!state.selectedScenarios) state.selectedScenarios = new Set();
        if (checked) state.selectedScenarios.add(id);
        else state.selectedScenarios.delete(id);
        playTacSound("click");
        renderAll();
        syncUrlState();
      },
      onToggleCustom: (id, checked) => {
        const target = (state.customScenarios || []).find((c) => c.id === id);
        if (target) target.selected = checked;
        renderAll();
        syncUrlState();
      },
      onRemoveCustom: (id) => {
        state.customScenarios = (state.customScenarios || []).filter((c) => c.id !== id);
        renderAll();
        syncUrlState();
      },
    });
  }

  function init(deps: SimulatorDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.clamp) clamp = deps.clamp;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.computeSimulationProjection) {
      computeSimulationProjection = deps.computeSimulationProjection;
    }
    if (deps.playTacSound) playTacSound = deps.playTacSound;
    if (deps.renderAll) renderAll = deps.renderAll;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
  }

  (window as unknown as Record<string, unknown>).WW3Simulator = {
    init,
    renderSimImpactDashboard,
    renderSimulator,
  };
})();
