/**
 * WHERE IS WW3? — Gemini AI J2 Live Briefing, Security Analyst & Embassy Monitor
 * Strict TypeScript migration (Step 4).
 */
import type { SupportedLang } from "../../types/contracts";

interface EmbassyAlert {
  gov: string;
  theater: string;
  level?: number;
  level_code?: string;
  level_en?: string;
  level_ko?: string;
  title?: string;
  url?: string;
}

interface EmbassyConsensus {
  theater: string;
  governments?: string[];
}

interface EmbassyStatus {
  max_level?: number;
  max_level_en?: string;
  max_level_ko?: string;
  consensus_active?: boolean;
  consensus_theaters?: EmbassyConsensus[];
  alerts?: EmbassyAlert[];
}

interface AiAnalystState {
  lang: SupportedLang | string;
  overviewMode?: string;
  embassyStatus?: EmbassyStatus | null;
  embassyExpanded?: boolean | null;
}

interface AiAnalystDeps {
  state?: AiAnalystState;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (v: unknown) => string;
  syncOverviewLayoutChrome?: () => void;
  initOverviewLayoutControls?: () => void;
}

interface NarrativeDivergence {
  level?: string;
  official_claim?: string;
  ground_reality?: string;
  verdict?: string;
}

interface BriefingPayload {
  headline?: string;
  summary?: string;
  key_points?: string[];
  narrative_divergence?: NarrativeDivergence | null;
  market_read?: string;
  watch_next?: string;
  civilian_action?: string;
}

interface BriefingApiResponse {
  mode?: string;
  model?: string;
  cached?: boolean;
  needs_api_key?: boolean;
  error_note?: string;
  briefing?: BriefingPayload;
}

interface AskApiResponse {
  ok?: boolean;
  mode?: string;
  model?: string;
  cached?: boolean;
  answer?: string;
  error?: string;
}

(() => {
  let state: AiAnalystState | null = null;
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let syncOverviewLayoutChrome: () => void = () => {};
  let initOverviewLayoutControls: () => void = () => {};

  const aiState: {
    initialized: boolean;
    loadingBrief: boolean;
    loadingAsk: boolean;
    lastLang: string | null;
  } = {
    initialized: false,
    loadingBrief: false,
    loadingAsk: false,
    lastLang: null,
  };

  function renderAiStaticChrome(): void {
    if (!state) return;
    const isKo = state.lang === "ko";
    const titleEl = el("ai-section-title");
    const refreshBtn = el("btn-ai-refresh");
    const askTitle = el("ai-ask-title");
    const askHint = el("ai-ask-hint");
    const askInput = el("ai-ask-input") as HTMLInputElement | null;
    const askSubmit = el("ai-ask-submit");
    const chipsWrap = el("ai-quick-chips");

    if (titleEl) {
      titleEl.textContent = isKo
        ? "GEMINI AI · J2 실시간 브리핑 & 안보 애널리스트"
        : "GEMINI AI · LIVE J2 BRIEFING & GEO-MARKET ANALYST";
    }
    if (refreshBtn) refreshBtn.textContent = isKo ? "브리핑 갱신 ↻" : "Refresh Brief ↻";
    if (askTitle) askTitle.textContent = isKo ? "실시간 데이터 기반 AI 질문" : "Ask Live-Grounded AI Analyst";
    if (askHint) {
      askHint.textContent = isKo
        ? "현재 지수·26종 시장·5대 전선·OSINT 시그널만 근거로 답변합니다"
        : "Grounded strictly in current index, 26 markets, 5 fronts & OSINT signals";
    }
    if (askInput) {
      askInput.placeholder = isKo
        ? "예: 오늘 TSMC 하락이 대만해협 때문인가요?"
        : "e.g., Is today's TSMC move driven by Taiwan Strait risk?";
    }
    if (askSubmit) askSubmit.textContent = isKo ? "질문 →" : "Ask →";
    if (chipsWrap) {
      const prompts = isKo
        ? [
            "오늘 WW3 지수가 움직인 핵심 이유는?",
            "국방부 공식 발표와 실제 시장·OSINT 사이에 괴리가 있나요?",
            "반도체 7종 흐름이 전쟁 리스크 신호인가요?",
            "지금 5대 전선 중 가장 위험한 곳은?",
          ]
        : [
            "Why did the WW3 index move today?",
            "Is there a gap between official MoD statements and market/OSINT reality?",
            "Are the 7 semiconductor tickers signaling war stress?",
            "Which of the 5 regional fronts is hottest right now?",
          ];
      chipsWrap.innerHTML = prompts
        .map((p) => `<button type="button" class="ai-quick-chip" data-ai-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
        .join("");
      chipsWrap.querySelectorAll<HTMLButtonElement>("[data-ai-prompt]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const q = btn.dataset.aiPrompt || "";
          if (askInput) askInput.value = q;
          void submitAiQuestion(q);
        });
      });
    }
  }

  async function loadAiBriefing(force = false): Promise<void> {
    if (!state) return;
    const card = el("ai-briefing-card");
    const badge = el("ai-mode-badge");
    const banner = el("ai-key-banner");
    if (!card || aiState.loadingBrief) return;
    aiState.loadingBrief = true;
    const isKo = state.lang === "ko";
    aiState.lastLang = String(state.lang);
    renderAiStaticChrome();
    if (force) {
      card.innerHTML = `<div class="ai-brief-loading">${isKo ? "Gemini AI 브리핑을 새로 생성하는 중..." : "Generating fresh Gemini AI J2 brief..."}</div>`;
    }
    try {
      const url = `./api/ai/briefing?lang=${encodeURIComponent(String(state.lang))}${force ? "&fresh=1" : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as BriefingApiResponse;
      const b = data.briefing || {};

      if (badge) {
        if (data.mode === "gemini") {
          badge.textContent = `${String(data.model || "GEMINI").toUpperCase()} · LIVE${data.cached ? " (CACHE)" : ""}`;
          badge.className = "ai-mode-badge is-live";
        } else if (data.needs_api_key) {
          badge.textContent = isKo ? "로컬 요약 모드 · API 키 대기" : "LOCAL FALLBACK · NEEDS KEY";
          badge.className = "ai-mode-badge is-fallback";
        } else {
          badge.textContent = isKo ? "로컬 요약 모드 · API 오류" : "LOCAL FALLBACK · API ERROR";
          badge.className = "ai-mode-badge is-fallback";
        }
      }
      if (banner) {
        if (data.needs_api_key) {
          banner.classList.remove("is-hidden");
          banner.innerHTML = isKo
            ? `무료 <strong>Google AI Studio</strong>키를 프로젝트 루트 <code>.env</code>파일에 <code>GEMINI_API_KEY=발급받은키</code>형태로 저장하고 서버를 재시작하면 실시간 <strong>Gemini 3.8 Flash</strong>분석과 질의응답이 바로 활성화됩니다.`
            : `Add your free <strong>Google AI Studio</strong>key to <code>.env</code>as <code>GEMINI_API_KEY=your_key</code>and restart the server to activate live <strong>Gemini 3.8 Flash</strong>analysis.`;
        } else if (data.mode !== "gemini" && data.error_note) {
          banner.classList.remove("is-hidden");
          banner.innerHTML = isKo
            ? `<strong>Gemini API 호출 오류:</strong> <code>${escapeHtml(data.error_note)}</code>`
            : `<strong>Gemini API Error:</strong> <code>${escapeHtml(data.error_note)}</code>`;
        } else {
          banner.classList.add("is-hidden");
          banner.innerHTML = "";
        }
      }

      const pts = Array.isArray(b.key_points) ? b.key_points : [];
      const nd = b.narrative_divergence && typeof b.narrative_divergence === "object" ? b.narrative_divergence : null;
      const divLvl = String(nd?.level || "LOW").toUpperCase();
      const divCls = divLvl === "HIGH" ? "is-high" : divLvl === "MODERATE" ? "is-moderate" : "is-low";
      const divLbl =
        divLvl === "HIGH"
          ? isKo ? "괴리 경보 · HIGH" : "HIGH DIVERGENCE"
          : divLvl === "MODERATE"
            ? isKo ? "주의 대조 · MODERATE" : "MODERATE GAP"
            : isKo ? "대체로 일치 · LOW" : "ALIGNED · LOW";
      const divHtml = nd
        ? `
        <div class="ai-divergence-box">
          <div class="ai-div-head">
            <span class="ai-div-title">⚖️ ${isKo ? "공식 발표 vs 시장·OSINT 괴리 분석" : "Official Rhetoric vs. Market & OSINT Reality"}</span>
            <span class="ai-div-pill ${divCls}">${escapeHtml(divLbl)}</span>
          </div>
          <div class="ai-div-grid">
            <div class="ai-div-col">
              <span class="ai-div-kicker">${isKo ? "공식 국방·기구 (CH-05)" : "Official MoD / Int'l (CH-05)"}</span>
              <p>${escapeHtml(nd.official_claim || "--")}</p>
            </div>
            <div class="ai-div-col">
              <span class="ai-div-kicker">${isKo ? "현장 OSINT · 26종 시장" : "Ground OSINT & 26 Markets"}</span>
              <p>${escapeHtml(nd.ground_reality || "--")}</p>
            </div>
          </div>
          ${nd.verdict ? `<div class="ai-div-verdict"><strong>${isKo ? "J2 이면 해석:" : "J2 Verdict:"}</strong> ${escapeHtml(nd.verdict)}</div>` : ""}
        </div>`
        : "";
      card.innerHTML = `
        <h3 class="ai-brief-headline">${escapeHtml(b.headline || "--")}</h3>
        <p class="ai-brief-summary">${escapeHtml(b.summary || "")}</p>
        ${pts.length ? `<ul class="ai-brief-points">${pts.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
        ${divHtml}
        <div class="ai-brief-foot">
          ${b.market_read ? `<div><strong>${isKo ? "시장·반도체 교차 해석:" : "Market & Semis Read:"}</strong> ${escapeHtml(b.market_read)}</div>` : ""}
          ${b.watch_next ? `<div><strong>${isKo ? "다음 주시 포인트:" : "Watch Next:"}</strong> ${escapeHtml(b.watch_next)}</div>` : ""}
          ${b.civilian_action ? `<div class="ai-brief-calm-action"><strong>${isKo ? "오늘의 차분한 대비 1가지:" : "Today's Calm Action:"}</strong> ${escapeHtml(b.civilian_action)}</div>` : ""}
        </div>
      `;
    } catch {
      if (badge) {
        badge.textContent = isKo ? "오프라인" : "OFFLINE";
        badge.className = "ai-mode-badge is-fallback";
      }
      card.innerHTML = `<div class="ai-brief-loading">${isKo ? "로컬 서버(/api/ai/briefing) 연결 후 AI 브리핑이 표시됩니다." : "Start dev_server.py to enable /api/ai/briefing."}</div>`;
    } finally {
      aiState.loadingBrief = false;
    }
  }

  async function submitAiQuestion(questionText: string): Promise<void> {
    if (!state) return;
    const box = el("ai-answer-box");
    const btn = el("ai-ask-submit") as HTMLButtonElement | null;
    const isKo = state.lang === "ko";
    const q = String(questionText || "").trim();
    if (!box || !q || aiState.loadingAsk) return;

    aiState.loadingAsk = true;
    if (btn) btn.disabled = true;
    box.classList.remove("is-hidden");
    box.textContent = isKo ? "실시간 대시보드 데이터를 분석 중입니다..." : "Analyzing live telemetry...";

    try {
      const res = await fetch("./api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, lang: state.lang }),
      });
      const data = (await res.json()) as AskApiResponse;
      if (!res.ok || !data.ok) {
        box.textContent = data.error || (isKo ? "답변 생성에 실패했습니다." : "Failed to generate answer.");
        return;
      }
      const metaLabel =
        data.mode === "gemini"
          ? `${String(data.model || "gemini").toUpperCase()}${data.cached ? " · cached" : ""} · grounded in live dashboard`
          : isKo
            ? "GEMINI_API_KEY 설정 필요"
            : "GEMINI_API_KEY required";
      box.innerHTML = `${escapeHtml(data.answer || "")}<span class="ai-answer-meta">${escapeHtml(metaLabel)}</span>`;
    } catch {
      box.textContent = isKo
        ? "서버 연결에 실패했습니다. dev_server.py 실행 상태를 확인해 주세요."
        : "Could not reach /api/ai/ask. Ensure dev_server.py is running.";
    } finally {
      aiState.loadingAsk = false;
      if (btn) btn.disabled = false;
    }
  }

  function renderEmbassyMonitor(): void {
    if (!state) return;
    const strip = el("embassy-monitor-strip");
    if (!strip) return;
    const emb = state.embassyStatus;
    if (!emb || typeof emb !== "object") {
      strip.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    const flagMap: Record<string, string> = { US: "", UK: "", KR: "", JP: "", AU: "" };
    const thLabels = window.WW3I18nBase?.THEATER_LABELS;
    const thMap: Record<string, string> = thLabels?.[String(state.lang)] || thLabels?.en || {};
    const maxLv = Number(emb.max_level || 0);
    const consensus = Array.isArray(emb.consensus_theaters) ? emb.consensus_theaters : [];
    const alerts = Array.isArray(emb.alerts) ? emb.alerts : [];

    const autoExpand = Boolean(emb.consensus_active) || maxLv >= 3 || state.overviewMode === "full";
    if (state.embassyExpanded == null) state.embassyExpanded = autoExpand;
    const isExpanded = Boolean(emb.consensus_active) || maxLv >= 3 || Boolean(state.embassyExpanded);

    strip.classList.remove("is-hidden");
    strip.classList.toggle("is-consensus", Boolean(emb.consensus_active));
    strip.classList.toggle("is-compact-line", !isExpanded);

    const consensusBadge = consensus.length
      ? consensus
          .slice(0, 2)
          .map((c) => {
            const thLabel = thMap[c.theater] || c.theater;
            const govFlags = (c.governments || []).map((g) => `${flagMap[g] || ""}${g}`).join("·");
            return `<span class="emb-pill is-consensus">${isKo ? `다국적 동시 경보 · ${thLabel} (${govFlags})` : `MULTI-EMBASSY ALERT · ${thLabel} (${govFlags})`}</span>`;
          })
          .join("")
      : `<span class="emb-pill is-lv0">${isKo ? "다국적 동시 철수 없음" : "No Multi-Embassy Consensus"}</span>`;

    const maxBadge = `<span class="emb-pill is-lv${maxLv}">${escapeHtml(isKo ? emb.max_level_ko || "평시" : emb.max_level_en || "Normal")}</span>`;
    const toggleBtnHtml =
      alerts.length && !emb.consensus_active && maxLv < 3
        ? `<button type="button" id="btn-embassy-toggle" class="link-btn emb-toggle-btn">${isExpanded ? (isKo ? "접기 ▴" : "Hide ▴") : isKo ? `상세 (${Math.min(4, alerts.length)}) ▾` : `Details (${Math.min(4, alerts.length)}) ▾`}</button>`
        : "";

    const alertsHtml =
      isExpanded && alerts.length
        ? `<div class="emb-alerts-grid">${alerts
            .slice(0, 4)
            .map((a) => {
              const fl = flagMap[a.gov] || "";
              const thLabel = thMap[a.theater] || a.theater;
              const lvTag = isKo ? a.level_ko : a.level_en;
              const href = typeof a.url === "string" && /^https?:\/\//i.test(a.url) ? a.url : "#";
              return `
              <a class="emb-alert-item" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                <div class="emb-alert-meta">
                  <span class="emb-pill is-lv${Number(a.level || 1)}">${escapeHtml(lvTag || a.level_code)}</span>
                  <span>${fl} ${escapeHtml(a.gov)}</span>
                  <span>·</span>
                  <span>${escapeHtml(thLabel)}</span>
                </div>
                <div class="emb-alert-title">${escapeHtml(a.title || "")}</div>
              </a>
            `;
            })
            .join("")}</div>`
        : "";

    strip.innerHTML = `
      <div class="emb-head">
        <div class="emb-title-wrap">
          <span class="emb-title">${isKo ? "다국적 대사관 · 철수 경보" : "MULTINATIONAL EMBASSY MONITOR"}</span>
          <span class="emb-govs">····</span>
        </div>
        <div class="emb-badges">
          ${maxBadge}
          ${consensusBadge}
          ${toggleBtnHtml}
        </div>
      </div>
      ${alertsHtml}
    `;
    el("btn-embassy-toggle")?.addEventListener("click", () => {
      if (!state) return;
      state.embassyExpanded = !isExpanded;
      renderEmbassyMonitor();
    });
  }

  function initAiAnalyst(): void {
    if (aiState.initialized || !state) return;
    aiState.initialized = true;
    renderAiStaticChrome();
    initOverviewLayoutControls();

    el("btn-ai-refresh")?.addEventListener("click", () => void loadAiBriefing(true));
    el("ai-ask-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = el("ai-ask-input") as HTMLInputElement | null;
      if (input && input.value.trim()) {
        void submitAiQuestion(input.value.trim());
      }
    });
    document.querySelectorAll("[data-lang-btn], #btn-lang-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.setTimeout(() => {
          renderAiStaticChrome();
          syncOverviewLayoutChrome();
          renderEmbassyMonitor();
          if (state && aiState.lastLang !== String(state.lang)) void loadAiBriefing(false);
        }, 60);
      });
    });

    window.setTimeout(() => {
      syncOverviewLayoutChrome();
      void loadAiBriefing(false);
    }, 350);
  }

  function init(deps: AiAnalystDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.syncOverviewLayoutChrome) syncOverviewLayoutChrome = deps.syncOverviewLayoutChrome;
    if (deps.initOverviewLayoutControls) initOverviewLayoutControls = deps.initOverviewLayoutControls;
  }

  window.WW3AiAnalyst = {
    init,
    renderAiStaticChrome,
    loadAiBriefing,
    submitAiQuestion,
    renderEmbassyMonitor,
    initAiAnalyst,
  };
})();

export {};
