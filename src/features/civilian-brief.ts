/**
 * WHERE IS WW3? — Civilian Clarity Brief, 1-Minute Readiness Check, Calm Banner & Manifesto
 * Strict TypeScript migration (Step 4).
 */
import type { SupportedLang, TensionData } from "../../types/contracts";

interface ReadinessQuickCheckItem {
  id: string;
  pts: number;
  zeroCost?: boolean;
  jump: string;
  labelEn: string;
  labelKo: string;
  hintEn: string;
  hintKo: string;
  actionEn: string;
  actionKo: string;
}

interface CivilianBriefState {
  lang: SupportedLang | string;
  data: TensionData | null;
  supplies?: { items?: unknown[] } | null;
  ownedSupplies?: Set<string> | null;
}

interface CivilianBriefDeps {
  state?: CivilianBriefState;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (v: unknown) => string;
  switchTab?: (tabName: string) => void;
}

(() => {
  let state: CivilianBriefState | null = null;
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let switchTab: (tabName: string) => void = () => {};

  function renderCivilianClarityBrief(): void {
    const host = el("civilian-clarity-section");
    if (!host || !state?.data) return;
    const isKo = state.lang === "ko";
    const score = Number(state.data?.overall?.score || 0);
    const theaters = state.data?.theaters || [];
    const cyberTh = theaters.find((t) => t.id === "CYBER-GRID");
    const meTh = theaters.find((t) => t.id === "ME-HORMUZ");
    const cyberScore = Number(cyberTh?.score || 0);
    const meScore = Number(meTh?.score || 0);

    const energyLine =
      meScore >= 60
        ? isKo
          ? "호르무즈·해상 물류 긴장 고조 — 연료·생필품 가격 변동성에 대비해 14일 이상 가정 비축을 권장합니다."
          : "Elevated maritime & energy corridor pressure — build a calm 14-day household buffer against fuel and grocery swings."
        : isKo
          ? "글로벌 에너지·물류망은 정상 가동 중이나 변동성이 상존합니다 — 일상 식수·식량 순환 비축을 유지하세요."
          : "Global shipping and energy corridors remain functional with headline volatility — keep a steady pantry rotation.";

    const gridLine =
      cyberScore >= 55
        ? isKo
          ? "사이버·전력·통신 교란 신호 감지 — 오프라인 지도·비상 연락망과 보조전력(배터리·라디오)을 점검하세요."
          : "Elevated grid and telecom disruption chatter — keep offline maps, backup power, and an analog radio ready."
        : isKo
          ? "전력·통신 인프라는 안정적입니다 — 정전 시 첫 10분 행동 요령과 가족 집결지만 미리 합의해 두세요."
          : "Power and telecom grids are stable — agree on a family rally point and 10-minute blackout routine while calm.";

    const horizonLine =
      score >= 65
        ? isKo
          ? "권장 대비 범위: 14일~60일 장기 회복력 (식수·식량·전력·구급·오프라인 대피 카드 완성)"
          : "Recommended Horizon: 14-to-60-Day Household Resilience (FEMA / MSB All-Hazards standard)"
        : score >= 45
          ? isKo
            ? "권장 대비 범위: 72시간 자립 Go-Bag + 14일 가정 비축 (전쟁·정전·자연재난 공통 대비)"
            : "Recommended Horizon: 72-Hour Go-Bag + 14-Day Home Buffer (covers blackouts, storms, and supply shocks)"
          : isKo
            ? "권장 대비 범위: 비용 0원 기본 대비 (가족 연락망·주변 대피소 확인·72시간 기초 체크)"
            : "Recommended Horizon: Zero-Cost Baseline (family contact card, nearest shelter check, 72-hour essentials)";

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
  const READINESS_QUICKCHECK_ITEMS: ReadinessQuickCheckItem[] =
    (window.WW3ReadinessCatalog?.READINESS_QUICKCHECK_ITEMS as ReadinessQuickCheckItem[]) || [];

  function loadReadinessQuickCheck(): Record<string, boolean> {
    try {
      const raw = JSON.parse(localStorage.getItem(READINESS_QUICKCHECK_KEY) || "{}") as Record<string, boolean>;
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function saveReadinessQuickCheck(map: Record<string, boolean>): void {
    try {
      localStorage.setItem(READINESS_QUICKCHECK_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
  }

  function renderReadinessQuickCheck(): void {
    const host = el("overview-readiness-check");
    if (!host || !state) return;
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
          ${
            nextStep
              ? `
              <div class="rc-rx-copy">
                <span class="rc-rx-tag">${nextStep.zeroCost ? (isKo ? "오늘의 0원 최우선 행동" : "TODAY'S #1 ZERO-COST ACTION") : isKo ? "다음 추천 대비" : "NEXT RECOMMENDED STEP"}</span>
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
            `
          }
        </div>
      </div>
    `;

    host.querySelectorAll<HTMLButtonElement>("[data-rc-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.rcId;
        if (!id) return;
        const next = { ...loadReadinessQuickCheck() };
        next[id] = !next[id];
        saveReadinessQuickCheck(next);
        const nextScore = READINESS_QUICKCHECK_ITEMS.reduce((sum, it) => sum + (next[it.id] ? it.pts : 0), 0);
        window.WW3Funnel?.track("readiness_milestone", {
          action: next[id] ? "quickcheck_done" : "quickcheck_undo",
          bucket: nextScore >= 100 ? "100" : nextScore >= 70 ? "70_99" : nextScore >= 35 ? "35_69" : "0_34",
        });
        renderReadinessQuickCheck();
      });
    });

    host.querySelector<HTMLButtonElement>("#btn-rc-next-action")?.addEventListener("click", (e) => {
      const target = (e.currentTarget as HTMLButtonElement | null)?.dataset.rcJump;
      if (target === "shelter") {
        const shelterBtn = el("btn-overview-open-shelter");
        if (shelterBtn) {
          shelterBtn.click();
          return;
        }
      }
      switchTab("prep");
      window.setTimeout(() => {
        if (target === "grid-down") {
          const chip = document.querySelector<HTMLElement>('#prep-hazard-bar [data-hazard="grid_down"]');
          if (chip) chip.click();
        }
        const scrollId =
          target === "zero-cost"
            ? "prep-zero-cost-section"
            : target === "emg-card" || target === "planner"
              ? "prep-planner-section"
              : "prep-hazard-bar";
        const node = el(scrollId);
        if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    });
  }

  function renderReturnToTodayBanner(): void {
    const host = el("return-to-today-banner");
    if (!host || !state) return;
    const isKo = state.lang === "ko";
    const totalItems = (state.supplies?.items || []).length || 16;
    const ownedCount = state.ownedSupplies ? state.ownedSupplies.size : 0;
    const pct = Math.min(100, Math.round((ownedCount / totalItems) * 100));

    host.innerHTML = `
      <div class="return-today-copy">
        <span class="return-today-kicker">${isKo ? "PREPARED CALM // 오늘의 브리핑 종료" : "PREPARED CALM // DAILY BRIEF COMPLETE"}</span>
        <p class="return-today-text">${
          isKo
            ? `오늘 확인해야 할 핵심은 여기까지입니다. 현재 개인 대비율은 <strong>${pct}%</strong>입니다. 대비는 불안에 머물기 위해서가 아니라, 이제 화면을 닫고 평범한 오늘을 감사히 살아가기 위해 존재합니다.`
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

  function openManifestoModal(): void {
    const dlg = el("manifesto-dialog") as HTMLDialogElement | null;
    if (!dlg || !state) return;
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

  function init(deps: CivilianBriefDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.switchTab) switchTab = deps.switchTab;
  }

  window.WW3CivilianBrief = {
    init,
    renderCivilianClarityBrief,
    renderReadinessQuickCheck,
    renderReturnToTodayBanner,
    openManifestoModal,
  };
})();

export {};
