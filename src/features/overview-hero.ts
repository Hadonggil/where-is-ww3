/**
 * WHERE IS WW3? — Overview Executive Hero Dial, 5-Pillar Breakdown, Historical Markers & 14D Trend
 * Strict TypeScript migration (Step 4 Batch A).
 */
import type { MarketQuote, SignalItem, SupportedLang } from "../../types/contracts";

interface SimComboPreset {
  label: string;
  label_ko: string;
  sub: string;
  sub_ko: string;
  scenarioIds: string[];
  isDeesc?: boolean;
}

interface PillarItem {
  id: string;
  score?: number;
  max?: number;
  label?: string;
  label_ko?: string;
  basis?: string;
  basis_ko?: string;
}

interface HistoricalMarker {
  id: string;
  year: number | string;
  score: number;
  label: string;
  label_ko?: string;
  note: string;
  note_ko?: string;
  pillars?: Record<string, number>;
}

interface TopDriverItem {
  rank?: number;
  title: string;
  theater?: string;
  delta_effect?: string | number;
  url?: string;
  reason_tag?: string;
  reason_tag_ko?: string;
}

interface OverviewHeroState {
  lang: SupportedLang | string;
  pillarDetailsExpanded?: boolean;
  probTermExpanded?: boolean;
  lastDefconLevel: number | null;
  userVote: number | null;
  activeMarkerId?: string;
  selectedScenarios: Set<string>;
  lastScoreAudit?: {
    updated_at?: string | number;
    trigger_source?: string;
    cluster_count?: number;
    wire_count?: number;
    osint_count?: number;
    duplicates_collapsed?: number;
    sigma_shocks?: number;
    physical_firms_hotspots?: number;
    physical_net_outages?: number;
    physical_sensors_online?: number;
    market_count?: number;
    seismic_count?: number;
    rhetoric_dampened?: number;
  } | null;
  flashTelemetry?: {
    adsb_mil?: { ok?: boolean; total_military?: number; total_mil?: number; strategic_count?: number; isr_count?: number };
    air_raid?: { ukraine?: { active_count?: number }; israel?: { active_count?: number } };
  } | null;
  rubric?: {
    historical_markers?: HistoricalMarker[];
    scale_bands?: Array<{ min: number; max: number; label: string; label_ko?: string }>;
    pillars?: Array<{ id: string; max: number; label: string; label_ko?: string }>;
  } | null;
  data: {
    updated_at?: string;
    raw_scanned_count?: number;
    overall: {
      score: number;
      delta_24h?: number;
      delta_7d?: number;
      pillars?: PillarItem[];
      pillar_map?: Record<string, number>;
      cap_applied?: boolean;
      hard_cap?: number;
      layers?: Record<string, number>;
      top_drivers?: TopDriverItem[];
    };
    signals?: SignalItem[];
    pulse_metrics?: { multi_source_clusters?: number };
    market_tape?: MarketQuote[];
    theaters?: Array<{ id?: string; name?: string; name_ko?: string; score?: number }>;
    channels?: Array<{ id?: string; score?: number }>;
    prediction_markets?: unknown[];
    what_if_scenarios?: Array<{ id: string; delta?: number }>;
    historical_markers?: HistoricalMarker[];
    history?: Array<{ date: string; score: number }>;
  };
}

interface SimProjection {
  baseScore: number;
  projScore: number;
  effectiveDelta: number;
  hasSim: boolean;
}

interface OverviewHeroDeps {
  state?: OverviewHeroState;
  el?: (id: string) => HTMLElement | null;
  tacIcon?: (name: string) => string;
  escapeHtml?: (v: unknown) => string;
  clamp?: (v: number, min: number, max: number) => number;
  formatSigned?: (v: unknown, suffix?: string) => string;
  formatTimestamp?: (iso: string) => string;
  formatDistanceToOutbreak?: (score: number) => string;
  getVerdictForScore?: (score: number) => [string, string];
  getDefconLevel?: (score: number) => number;
  getActiveScenarioCount?: () => number;
  computeSimulationProjection?: () => SimProjection;
  dedupeTopDriverSignals?: <T>(sigs: T[], limit?: number) => T[];
  playTacSound?: (kind: string) => void;
  updateDocumentTitle?: (score: number, hasSim?: boolean) => void;
  renderOverviewWarRoom?: () => void;
  renderAll?: () => void;
  syncUrlState?: () => void;
}

(() => {
  const I18N = window.WW3I18nBase?.I18N || {};
  const THEATER_LABELS = window.WW3I18nBase?.THEATER_LABELS || {};
  const SIM_COMBO_PRESETS: SimComboPreset[] = (window.WW3DomainPresets?.SIM_COMBO_PRESETS as SimComboPreset[]) || [];

  let state: OverviewHeroState | null = null;
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let tacIcon: (name: string) => string = (name) => `<svg class="tac-ico" aria-hidden="true"><use href="#ico-${name}"/></svg>`;
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let clamp: (v: number, min: number, max: number) => number = (v, min, max) => Math.min(max, Math.max(min, v));
  let formatSigned: (v: unknown, suffix?: string) => string = (v, suffix = "") =>
    `${Number(v) > 0 ? "+" : ""}${Number(v || 0).toFixed(1)}${suffix}`;
  let formatTimestamp: (iso: string) => string = (iso) => String(iso ?? "");
  let formatDistanceToOutbreak: (score: number) => string = () => "";
  let getVerdictForScore: (score: number) => [string, string] = () => ["", ""];
  let getDefconLevel: (score: number) => number = () => 4;
  let getActiveScenarioCount: () => number = () => 0;
  let computeSimulationProjection: () => SimProjection = () => ({ baseScore: 0, projScore: 0, effectiveDelta: 0, hasSim: false });
  let dedupeTopDriverSignals: <T>(sigs: T[], limit?: number) => T[] = (sigs) => sigs || [];
  let playTacSound: (kind: string) => void = () => {};
  let updateDocumentTitle: (score: number, hasSim?: boolean) => void = () => {};
  let renderOverviewWarRoom: () => void = () => {};
  let renderAll: () => void = () => {};
  let syncUrlState: () => void = () => {};

  function renderPillarBreakdown(): void {
    const panel = el("pillar-breakdown-panel");
    const grid = el("pillar-bars-grid");
    const capBadge = el("pillar-cap-badge");
    const auditText = el("live-audit-text");
    const toggleBtn = el("btn-toggle-pillars");
    if (!grid || !state?.data) return;

    const isKo = state.lang === "ko";
    const expanded = Boolean(state.pillarDetailsExpanded);
    if (panel) panel.classList.toggle("is-compact", !expanded);
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", String(expanded));
      toggleBtn.textContent = expanded
        ? isKo ? "근거 접기 ▴" : "Hide Basis ▴"
        : isKo ? "근거 펼치기 ▾" : "Show Basis ▾";
    }
    const overall = state.data.overall || { score: 0 };
    const pillars = Array.isArray(overall.pillars) ? overall.pillars : [];
    const capApplied = Boolean(overall.cap_applied);
    const hardCap = Number(overall.hard_cap || 55);

    if (capBadge) {
      const spScore = Number(overall.pillar_map?.superpower || 0);
      const curScore = Number(overall.score || 0);
      if (capApplied) {
        capBadge.className = "pillar-cap-badge is-capped";
        capBadge.textContent = isKo
          ? `강대국 실전 미감지 · 최대 ${hardCap.toFixed(0)}p 상한 적용`
          : `NO SUPERPOWER TRIGGER · CAPPED AT ${hardCap.toFixed(0)}p`;
      } else if (spScore >= 10.0 || (spScore >= 4.0 && curScore >= hardCap)) {
        capBadge.className = "pillar-cap-badge is-unlocked";
        capBadge.textContent = isKo
          ? `강대국 트리거 감지 (${spScore.toFixed(1)}p) · 상한 해제`
          : `SUPERPOWER TRIGGER (${spScore.toFixed(1)}p) · CAP UNLOCKED`;
      } else if (spScore >= 4.0) {
        capBadge.className = "pillar-cap-badge";
        capBadge.textContent = isKo
          ? `강대국 경계 신호 ${spScore.toFixed(1)}p · 현재 ${hardCap.toFixed(0)}p 상한 미만`
          : `SUPERPOWER WATCH ${spScore.toFixed(1)}p · BELOW ${hardCap.toFixed(0)}p CAP`;
      } else {
        capBadge.className = "pillar-cap-badge";
        capBadge.textContent = isKo
          ? `절대 100p 루브릭 · 강대국 미충돌 시 상한 ${hardCap.toFixed(0)}p`
          : `ABSOLUTE 100p RUBRIC · ${hardCap.toFixed(0)}p CAP WITHOUT SUPERPOWER TRIGGER`;
      }
    }

    if (!pillars.length) {
      grid.innerHTML = `<span class="row-desc">${isKo ? "5대 항목 계산 중..." : "Computing 5-pillar breakdown..."}</span>`;
    } else {
      grid.innerHTML = pillars
        .map((p) => {
          const pct = clamp((Number(p.score || 0) / Math.max(1, Number(p.max || 1))) * 100, 0, 100);
          const label = isKo ? p.label_ko || p.label || p.id : p.label || p.id;
          const basis = isKo ? p.basis_ko || p.basis || "" : p.basis || "";
          const toneClass = pct >= 70 ? "is-high" : pct >= 40 ? "is-mid" : "is-low";
          return `
            <div class="pillar-card ${toneClass}" data-pillar="${escapeHtml(p.id)}">
              <div class="pillar-card-top">
                <span class="pillar-name">${escapeHtml(label)}</span>
                <span class="pillar-pts mono"><strong>${Number(p.score || 0).toFixed(1)}</strong><span class="pillar-max">/${Number(p.max || 0)}p</span></span>
              </div>
              <div class="pillar-bar-track">
                <div class="pillar-bar-fill" style="width:${pct.toFixed(1)}%"></div>
              </div>
              <div class="pillar-basis" title="${escapeHtml(basis)}">${escapeHtml(basis)}</div>
            </div>
          `;
        })
        .join("");
    }

    if (auditText) {
      const a = state.lastScoreAudit;
      if (a) {
        const t = new Date(a.updated_at || Date.now());
        const hhmmss = t.toLocaleTimeString(isKo ? "ko-KR" : "en-US", { hour12: false });
        const srcLabels: Record<string, string> = {
          initial: isKo ? "초기 스냅샷" : "Initial Snapshot",
          snapshot: isKo ? "전체 스냅샷" : "Snapshot Sync",
          markets: isKo ? "선물 시세 갱신" : "Live Markets",
          intel: isKo ? "외신·OSINT 갱신" : "Live Intel",
          sensors: isKo ? "위성·통신 센서 갱신" : "Physical Sensors",
          flash: isKo ? "실시간 플래시 푸시" : "Flash Push",
          ws: isKo ? "24/7 실시간 틱" : "24/7 WS Tick",
        };
        const srcLabel = (a.trigger_source && srcLabels[a.trigger_source]) || a.trigger_source || "LIVE";
        const clCount = a.cluster_count ?? (Number(a.wire_count || 0) + Number(a.osint_count || 0));
        const dupCollapsed = a.duplicates_collapsed ?? 0;
        const sigmaShocks = a.sigma_shocks ?? 0;
        const firmsCount = a.physical_firms_hotspots ?? 0;
        const netOutages = a.physical_net_outages ?? 0;
        const sensorOnline = a.physical_sensors_online ?? 0;
        const sensorPart =
          sensorOnline > 0
            ? isKo
              ? ` · 위성 열원 ${firmsCount}건 · 인터넷 단절 ${netOutages}건`
              : ` · FIRMS ${firmsCount} hotspots · IODA ${netOutages} outages`
            : "";
        const ft = state.flashTelemetry;
        let flashPart = "";
        if (ft) {
          const adsb = ft.adsb_mil;
          if (adsb?.ok) {
            const milTotal = Number(adsb.total_military ?? adsb.total_mil ?? 0);
            const special = Number(adsb.strategic_count || 0) + Number(adsb.isr_count || 0);
            flashPart += isKo
              ? ` · 군용기 ${milTotal}대${special > 0 ? `(전략·정찰 ${special})` : ""}`
              : ` · ${milTotal} mil-air${special > 0 ? ` (${special} strat/ISR)` : ""}`;
          }
          const uaActive = Number(ft.air_raid?.ukraine?.active_count || 0);
          const ilActive = Number(ft.air_raid?.israel?.active_count || 0);
          if (uaActive > 0 || ilActive > 0) {
            flashPart += isKo ? ` · 공습경보 UA ${uaActive}/IL ${ilActive}` : ` · Sirens UA ${uaActive}/IL ${ilActive}`;
          }
        }
        auditText.textContent = isKo
          ? `방금 재계산 (${hhmmss} · ${srcLabel}) · 고유 사건 ${clCount}개(중복 ${dupCollapsed}건 제거) · 선물 ${a.market_count ?? 0}종(2σ 이탈 ${sigmaShocks}종) · 지진 ${a.seismic_count ?? 0}건${sensorPart}${flashPart} · 수사 감쇠 ${a.rhetoric_dampened ?? 0}건`
          : `Recalculated ${hhmmss} (${srcLabel}) · ${clCount} unique events (${dupCollapsed} dupes collapsed) · ${a.market_count ?? 0} markets (${sigmaShocks} ≥2σ) · ${a.seismic_count ?? 0} seismic${sensorPart}${flashPart} · ${a.rhetoric_dampened ?? 0} rhetoric-dampened`;
        auditText.title = auditText.textContent;
      } else {
        auditText.textContent = isKo ? "실시간 데이터 동기화 대기 중..." : "Waiting for live telemetry sync...";
      }
    }
    renderOverviewWarRoom();
  }

  function renderHero(): void {
    if (!state?.data) return;
    const { overall, signals, pulse_metrics: pulse, market_tape: tape } = state.data;
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const simDelta = proj.effectiveDelta;
    const hasSim = proj.hasSim;
    const activeScore = hasSim ? proj.projScore : baseScore;

    const dataModeEl = el("data-mode");
    if (dataModeEl) dataModeEl.textContent = `${(signals || []).length} SIGNALS`;
    const updatedEl = el("updated-at");
    if (updatedEl) updatedEl.textContent = formatTimestamp(state.data.updated_at || "");
    const sigBadge = el("signal-count-badge");
    if (sigBadge) {
      const cnt = (signals || []).length;
      sigBadge.textContent = String(cnt);
      sigBadge.classList.toggle("is-hidden", cnt <= 0);
    }
    const viewAllBtn = el("btn-view-all-signals");
    if (viewAllBtn) {
      viewAllBtn.textContent =
        state.lang === "ko"
          ? `수집된 실시간 징후 ${(signals || []).length}건 전체 보기 →`
          : `Explore all ${(signals || []).length} live signals →`;
    }

    const activeDeg = -90 + (activeScore / 100) * 180;
    const baseDeg = -90 + (baseScore / 100) * 180;
    el("dial-needle")?.setAttribute("transform", `rotate(${activeDeg.toFixed(1)} 180 178)`);

    const ghost = el("dial-ghost-needle");
    if (ghost) {
      if (hasSim) {
        ghost.classList.remove("is-hidden");
        ghost.setAttribute("transform", `rotate(${baseDeg.toFixed(1)} 180 178)`);
      } else {
        ghost.classList.add("is-hidden");
      }
    }

    const scoreEl = el("display-score");
    if (scoreEl) {
      scoreEl.textContent = activeScore.toFixed(1);
      scoreEl.classList.toggle("is-sim", hasSim);
    }

    const d24 = el("delta-24h");
    if (d24) {
      if (hasSim) {
        d24.textContent = `${formatSigned(simDelta, "p")} SIM`;
        d24.className = `delta-badge ${simDelta >= 0 ? "is-up" : "is-down"}`;
      } else {
        const d24Val = Number(overall.delta_24h || 0);
        d24.textContent = `24H ${formatSigned(d24Val, "p")}`;
        d24.className = `delta-badge ${d24Val >= 0 ? "is-up" : "is-down"}`;
      }
    }

    const midText = el("midnight-text");
    if (midText) midText.textContent = formatDistanceToOutbreak(activeScore);
    el("midnight-clock")?.classList.toggle("is-critical", activeScore >= 65);

    const defconLevel = getDefconLevel(activeScore);
    document.body.dataset.defcon = String(defconLevel);
    const tickerDefcon = el("ticker-defcon-tag");
    if (tickerDefcon) tickerDefcon.textContent = `DEFCON ${defconLevel}`;
    if (state.lastDefconLevel !== null && defconLevel < state.lastDefconLevel) {
      playTacSound("defcon");
    }
    state.lastDefconLevel = defconLevel;

    const [tierText, realityText] = getVerdictForScore(activeScore);
    const tierEl = el("tier-pill");
    if (tierEl) {
      tierEl.textContent = tierText;
      tierEl.classList.toggle("is-critical", activeScore >= 65);
    }
    el("sim-indicator")?.classList.toggle("is-hidden", !hasSim);
    const headlineEl = el("reality-headline");
    if (headlineEl) headlineEl.textContent = realityText;

    const isKo = state.lang === "ko";
    const remainingPts = Math.max(0, 100 - clamp(activeScore, 0, 100));
    const sortedTheaters = [...(state.data.theaters || [])].sort((a, b) => Number(b.score || 0) - Number(a.score || 0));
    const hottest = sortedTheaters[0];
    const hotName = hottest ? (isKo ? hottest.name_ko || hottest.name || "" : hottest.name || "") : "";
    const deltaForBrief = hasSim ? simDelta : Number(overall.delta_24h || 0);
    const totalSigCount = (signals || []).length;
    const briefEl = el("overall-briefing");
    if (briefEl) {
      briefEl.textContent = isKo
        ? `현재 3차 세계대전 개전 지수는 ${activeScore.toFixed(1)}점(100p 선전포고 임계까지 ${remainingPts.toFixed(1)}p 여유 · 24H ${formatSigned(deltaForBrief, "p")})이며${hotName ? ` '${hotName}'이 가장 뜨겁습니다.` : "."} 외신·군사 전문지·OSINT·시장에서 검증된 ${totalSigCount}건의 징후를 실시간 추적 중입니다.`
        : `Current WW3 outbreak index sits at ${activeScore.toFixed(1)} / 100 (${remainingPts.toFixed(1)}p below the 100p declaration threshold · 24H ${formatSigned(deltaForBrief, "p")})${hotName ? `, led by ${hotName}.` : "."} Tracking ${totalSigCount} verified dispatches across defense wires, OSINT, and markets.`;
    }

    const mktChannelScore = Number(state.data?.channels?.[1]?.score ?? 50);
    const spPts = Number(overall?.layers?.superpower ?? 0);
    const predMarkets = Array.isArray(state.data?.prediction_markets) ? state.data.prediction_markets : [];
    const probInfo = window.WW3ScoreEngine?.computeImpliedProbability
      ? window.WW3ScoreEngine.computeImpliedProbability(activeScore, mktChannelScore, spPts, predMarkets)
      : null;
    const probSeverity = probInfo ? (probInfo.prob >= 35 ? " is-critical" : probInfo.prob >= 15 ? " is-elevated" : "") : "";
    const probEl = el("pulse-prob-val");
    const probSubEl = el("pulse-prob-sub");
    if (probInfo && probEl && probSubEl) {
      probEl.textContent = `~${probInfo.prob.toFixed(1)}%${hasSim ? " (SIM)" : ""}`;
      probEl.className = `pulse-val${probSeverity}`;
      probSubEl.textContent = String(isKo ? probInfo.note_ko || "" : probInfo.note_en || "");
    }

    const termNoteEl = el("prob-term-note");
    if (termNoteEl && probInfo) {
      if (probInfo.source === "polymarket_ensemble") {
        termNoteEl.textContent = isKo
          ? `Polymarket 실측 ${probInfo.polymarket_count}종 앙상블 · 3~5년 평균 회귀 반영`
          : `Polymarket ensemble (${probInfo.polymarket_count} live) · mean-reverting over 3–5Y`;
      } else {
        termNoteEl.textContent = I18N[String(state.lang)]?.probTermNote || I18N.en?.probTermNote || "";
      }
    }

    const termPanel = el("prob-term-panel");
    const termSummary = el("prob-term-summary");
    const termToggle = el("btn-toggle-prob-term");
    if (termPanel) {
      termPanel.classList.toggle("is-compact", !state.probTermExpanded);
    }
    if (termToggle) {
      termToggle.setAttribute("aria-expanded", String(Boolean(state.probTermExpanded)));
      termToggle.textContent = state.probTermExpanded
        ? isKo ? "곡선 접기 ▴" : "Hide Curve ▴"
        : isKo ? "곡선 펼치기 ▾" : "Show Curve ▾";
    }
    if (termSummary && probInfo && Array.isArray(probInfo.term_structure)) {
      const pick = probInfo.term_structure.filter((h) => ["24h", "30d", "12m"].includes(String(h.key || h.id || "").toLowerCase()));
      const list = pick.length >= 2 ? pick : probInfo.term_structure.slice(0, 3);
      termSummary.textContent = list.map((h) => `${isKo ? h.label_ko : h.label_en} ${h.formatted}`).join(" · ");
    }

    const termGrid = el("prob-term-grid");
    if (termGrid && probInfo && Array.isArray(probInfo.term_structure)) {
      termGrid.innerHTML = probInfo.term_structure
        .map((h) => {
          const sev = h.prob >= 35 ? " is-critical" : h.prob >= 15 ? " is-elevated" : "";
          const label = String(isKo ? h.label_ko : h.label_en);
          const barWidth = Math.max(2, Math.min(100, h.prob));
          return `
            <div class="prob-term-cell${h.isAnchor ? " is-anchor" : ""}">
              <div class="prob-term-top">
                <span class="prob-term-horizon">${escapeHtml(label)}</span>
                <strong class="prob-term-val${sev}">${escapeHtml(h.formatted)}</strong>
              </div>
              <div class="prob-term-track"><div class="prob-term-fill${sev}" style="width:${barWidth.toFixed(1)}%"></div></div>
            </div>
          `;
        })
        .join("");
    }

    const backingEl = el("prob-market-backing");
    if (backingEl) {
      const topMarkets = (probInfo?.top_markets as Array<{ title?: string; url?: string; yes_pct?: number }> | undefined) || [];
      if (topMarkets.length > 0) {
        const kicker = isKo ? "POLYMARKET 실측 근거" : "POLYMARKET LIVE BACKING";
        const pills = topMarkets
          .map((m) => {
            const shortTitle = String(m.title || "").length > 42 ? `${String(m.title).slice(0, 40)}…` : String(m.title || "");
            return `<a class="prob-market-pill" href="${escapeHtml(m.url || "https://polymarket.com/")}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(shortTitle)}</span><strong>${Number(m.yes_pct).toFixed(1)}%</strong><span>↗</span></a>`;
          })
          .join("");
        backingEl.innerHTML = `<span class="prob-backing-kicker">${kicker}</span>${pills}`;
        backingEl.classList.remove("is-hidden");
      } else {
        backingEl.innerHTML = "";
        backingEl.classList.add("is-hidden");
      }
    }

    const brent = (tape || []).find((q) => q.symbol === "BZ=F") || (tape || [])[0];
    const gold = (tape || []).find((q) => q.symbol === "GC=F");
    const mktValEl = el("pulse-market-val");
    const mktSubEl = el("pulse-market-sub");
    if (brent && gold && mktValEl && mktSubEl) {
      const goldFmt = Math.round(gold.price).toLocaleString("en-US");
      mktValEl.textContent = isKo
        ? `유가 $${brent.price.toFixed(1)} · 금 $${goldFmt}`
        : `Oil $${brent.price.toFixed(1)} · Gold $${goldFmt}`;
      mktSubEl.textContent = `Brent ${formatSigned(brent.pct_change, "%")} · Gold ${formatSigned(gold.pct_change, "%")}`;
    } else if (mktValEl) {
      mktValEl.textContent = `${state.data.channels?.[1]?.score ?? "--"} / 100`;
    }

    const totalSig = (signals || []).length;
    const corrob = pulse?.multi_source_clusters ?? 0;
    const rawScanned = state.data.raw_scanned_count || totalSig;
    const intelValEl = el("pulse-intel-val");
    const intelSubEl = el("pulse-intel-sub");
    if (intelValEl) intelValEl.textContent = isKo ? `${totalSig}건 수집 첩보` : `${totalSig} Active Dispatches`;
    if (intelSubEl) {
      intelSubEl.textContent = isKo
        ? `${rawScanned}건 스캔 · ${corrob}건 복수 외신 검증`
        : `${rawScanned} scanned · ${corrob} multi-outlet verified`;
    }

    renderCrowdMeter();
    renderPillarBreakdown();
    renderTopDrivers();
    renderHeroTriggers(baseScore, activeScore, simDelta, hasSim);
    updateDocumentTitle(activeScore, hasSim);

    const subScore = el("subbar-score");
    const subProb = el("subbar-prob");
    const subTier = el("subbar-tier");
    const subDist = el("subbar-dist");
    const subReset = el("subbar-reset-sim");
    if (subScore) subScore.textContent = `${activeScore.toFixed(1)} / 100${hasSim ? " (SIM)" : ""}`;
    if (subProb && probInfo) {
      subProb.textContent = isKo
        ? `12개월 전쟁확률 ~${probInfo.prob.toFixed(1)}%`
        : `12M PROB ~${probInfo.prob.toFixed(1)}%`;
      subProb.className = `subbar-prob-pill${probSeverity}`;
    }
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
            ? `가상 시나리오 시뮬레이션 적용 중 (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`
            : `What-If Simulation Active (${baseScore.toFixed(1)}% → ${activeScore.toFixed(1)}%, ${formatSigned(simDelta, "p")})`;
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
      const hottestTh = [...ths].sort((a, b) => Number(b.score || 0) - Number(a.score || 0))[0];
      const hotThName = hottestTh ? (state.lang === "ko" && hottestTh.name_ko ? hottestTh.name_ko : hottestTh.name || "--") : "--";
      const hotScore = hottestTh ? Number(hottestTh.score || 0).toFixed(1) : "--";
      hubFrontsMeta.textContent =
        state.lang === "ko"
          ? `최고 긴장: ${hotThName} (${hotScore}%) · ${(state.data.channels || []).length}대 수집 채널`
          : `Hottest: ${hotThName} (${hotScore}%) · ${(state.data.channels || []).length} telemetry channels`;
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

  const THEATER_CODE_TO_ZONE: Record<string, string> = {
    "ME-HORMUZ": "middle_east",
    "EU-EAST": "eastern_europe",
    "EA-STRAIT": "east_asia",
    "KR-DMZ": "korean_peninsula",
    "CYBER-GRID": "cyber_infra",
    GLOBAL: "global",
  };

  const ZONE_TO_THEATER_CODE: Record<string, string> = Object.fromEntries(
    Object.entries(THEATER_CODE_TO_ZONE).map(([code, zone]) => [zone, code])
  );

  function buildMiniSparklineSvg(values: number[] | undefined, strokeColor = "var(--accent)", width = 88, height = 24): string {
    const nums = (values || []).map(Number).filter((n) => Number.isFinite(n));
    if (nums.length < 2) return "";
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = Math.max(0.001, max - min);
    const padX = 3;
    const padY = 3;
    const pts: Array<[number, number]> = nums.map((val, idx) => {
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

  function renderTopDrivers(): void {
    const grid = el("top-drivers-grid");
    if (!grid || !state?.data) return;
    const isKo = state.lang === "ko";
    const thMap = THEATER_LABELS[String(state.lang)] || THEATER_LABELS.en || {};
    const rawDrivers = state.data.overall?.top_drivers;
    const drivers: TopDriverItem[] =
      Array.isArray(rawDrivers) && rawDrivers.length > 0
        ? dedupeTopDriverSignals(rawDrivers, 3)
        : dedupeTopDriverSignals(state.data.signals || [], 3).map((s, idx) => ({
            rank: idx + 1,
            title: s.title,
            theater: s.theater || "GLOBAL",
            delta_effect: s.delta_effect || "+0.5",
            url: s.url || "#",
            reason_tag: (s.corroboration || 0) > 1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name,
            reason_tag_ko: (s.corroboration || 0) > 1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name,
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
              <button class="link-btn" data-driver-zone="${escapeHtml(zoneId)}" type="button">${tacIcon("globe")} ${isKo ? "지도" : "Map"}</button>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll<HTMLButtonElement>("[data-driver-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.dataset.driverZone || "global";
        window.WW3Loader?.ensureMapModule()
          .then(() => {
            const mapApi = window.WW3Map as { focusZone?: (z: string) => void } | undefined;
            mapApi?.focusZone?.(zone);
          })
          .catch(() => {});
      });
    });
  }

  function renderCrowdMeter(): void {
    if (!state) return;
    const scoreEl = el("crowd-score-val");
    const metaEl = el("crowd-vote-meta");
    const isKo = state.lang === "ko";
    if (scoreEl && scoreEl.dataset.liveCrowd !== "1") {
      if (state.userVote !== null) {
        scoreEl.textContent = `${Number(state.userVote).toFixed(1)}%`;
        if (metaEl) {
          metaEl.textContent = isKo
            ? `내 투표 반영 (${state.userVote}%) · 실시간 집계 연동 중`
            : `Your vote (${state.userVote}%) · syncing live poll`;
        }
      } else {
        scoreEl.textContent = "--%";
        if (metaEl) {
          metaEl.textContent = isKo
            ? "투표에 참여하면 실시간 군중 체감 지수가 집계됩니다"
            : "Vote to join the live community sentiment poll";
        }
      }
    }
    document.querySelectorAll<HTMLElement>(".crowd-btn").forEach((btn) => {
      btn.classList.toggle("is-voted", Number(btn.dataset.vote) === state?.userVote);
    });
  }

  function renderHeroTriggers(baseScore: number, activeScore: number, simDelta: number, hasSim: boolean): void {
    const wrap = el("hero-trigger-pills");
    if (!wrap || !state?.data) return;
    wrap.innerHTML = "";
    const isKo = state.lang === "ko";
    const scMap = new Map((state.data.what_if_scenarios || []).map((sc) => [sc.id, sc]));

    for (const pack of SIM_COMBO_PRESETS) {
      const validIds = pack.scenarioIds.filter((id) => scMap.has(id));
      if (validIds.length === 0) continue;
      const allSelected = validIds.every((id) => state?.selectedScenarios.has(id));
      const sumDelta = validIds.reduce((acc, id) => acc + (Number(scMap.get(id)?.delta) || 0), 0);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sim-bundle-pill ${allSelected ? "is-active" : ""} ${pack.isDeesc ? "is-deesc" : ""}`;
      btn.innerHTML = `
        <div class="sim-bundle-top">
          <span>${allSelected ? "✓ " : ""}${escapeHtml(isKo ? pack.label_ko : pack.label)}</span>
          <span class="trigger-delta">${formatSigned(sumDelta, "p")}</span>
        </div>
        <div class="sim-bundle-sub">${escapeHtml(isKo ? pack.sub_ko : pack.sub)}</div>
      `;
      btn.addEventListener("click", () => {
        if (!state) return;
        if (allSelected) {
          for (const id of validIds) state.selectedScenarios.delete(id);
        } else {
          state.selectedScenarios.clear();
          for (const id of validIds) state.selectedScenarios.add(id);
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

  function renderMarkers(): void {
    if (!state?.data) return;
    const { overall } = state.data;
    const markers: HistoricalMarker[] =
      state.rubric?.historical_markers && state.rubric.historical_markers.length
        ? state.rubric.historical_markers
        : state.data.historical_markers || [];
    const isKo = state.lang === "ko";
    const proj = computeSimulationProjection();
    const baseScore = proj.baseScore;
    const hasSim = proj.hasSim;
    const simScore = proj.projScore;
    const compareScore = hasSim ? simScore : baseScore;

    const scaleFill = el("scale-fill");
    const needleCur = el("needle-current");
    const delta7d = el("delta-7d");
    if (scaleFill) scaleFill.style.width = `${baseScore}%`;
    if (needleCur) needleCur.style.left = `${baseScore}%`;
    if (delta7d) delta7d.textContent = `7D ${formatSigned(overall.delta_7d, "p")}`;

    const simFill = el("scale-sim-fill");
    const simNeedle = el("needle-sim");
    if (simFill && simNeedle) {
      if (hasSim) {
        simFill.classList.remove("is-hidden");
        simNeedle.classList.remove("is-hidden");
        simFill.style.width = `${simScore}%`;
        simNeedle.style.left = `${simScore}%`;
      } else {
        simFill.classList.add("is-hidden");
        simNeedle.classList.add("is-hidden");
      }
    }

    const bandsWrap = el("scale-bands");
    const bands = state.rubric?.scale_bands || [
      { min: 0, max: 25, label: "Peacetime", label_ko: "평시·저긴장" },
      { min: 25, max: 50, label: "Regional / Proxy", label_ko: "국지·대리전" },
      { min: 50, max: 70, label: "Pre-Outbreak", label_ko: "확전 경계" },
      { min: 70, max: 90, label: "Brink of WW3", label_ko: "개전 직전" },
      { min: 90, max: 100, label: "WW3 Outbreak", label_ko: "선전포고" },
    ];
    if (bandsWrap) {
      bandsWrap.innerHTML = bands
        .map((b) => {
          const width = Math.max(5, Number(b.max) - Number(b.min));
          const isHere = compareScore >= b.min && (compareScore < b.max || (b.max === 100 && compareScore <= 100));
          const lbl = isKo ? b.label_ko || b.label : b.label;
          return `<div class="scale-band-seg ${isHere ? "is-current" : ""}" style="flex:${width}"><span class="scale-band-range mono">${b.min}–${b.max}%</span><span class="scale-band-label">${escapeHtml(lbl)}</span></div>`;
        })
        .join("");
    }

    const pinWrap = el("scale-markers");
    const pillsWrap = el("marker-pills");
    if (!pinWrap || !pillsWrap) return;
    pinWrap.innerHTML = "";
    pillsWrap.innerHTML = "";

    for (const m of markers) {
      const isActive = m.id === state.activeMarkerId;
      const mLabel = isKo && m.label_ko ? m.label_ko : m.label;

      const pin = document.createElement("div");
      pin.className = `scale-pin ${isActive ? "is-active" : ""}`;
      pin.style.left = `${clamp(m.score, 0, 100)}%`;
      pin.dataset.year = String(m.year);
      pin.addEventListener("click", () => {
        if (!state) return;
        state.activeMarkerId = m.id;
        renderMarkers();
      });
      pinWrap.appendChild(pin);

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `marker-pill ${isActive ? "is-active" : ""}`;
      pill.textContent = `${m.year} ${mLabel} (${m.score}%)`;
      pill.addEventListener("click", () => {
        if (!state) return;
        state.activeMarkerId = m.id;
        renderMarkers();
      });
      pillsWrap.appendChild(pill);
    }

    const active = markers.find((m) => m.id === state?.activeMarkerId) || markers[0];
    if (active) {
      const gap = compareScore - active.score;
      const aLabel = isKo && active.label_ko ? active.label_ko : active.label;
      const aNote = isKo && active.note_ko ? active.note_ko : active.note;
      const titleEl = el("marker-detail-title");
      const gapEl = el("marker-detail-gap");
      const noteEl = el("marker-detail-note");
      if (titleEl) titleEl.textContent = `${active.year} · ${aLabel} (${active.score}%)`;
      if (gapEl) {
        gapEl.textContent =
          gap >= 0
            ? isKo ? `기준점보다 +${gap.toFixed(1)}p 높음` : `+${gap.toFixed(1)}p ABOVE BENCHMARK`
            : isKo ? `기준점보다 ${Math.abs(gap).toFixed(1)}p 낮음` : `${Math.abs(gap).toFixed(1)}p BELOW BENCHMARK`;
      }
      if (noteEl) noteEl.textContent = aNote;

      const cmpWrap = el("marker-pillar-compare");
      if (cmpWrap && active.pillars) {
        const todayMap = overall.pillar_map || {};
        const defs = state.rubric?.pillars || window.WW3ScoreEngine?.DEFAULT_PILLARS_META || [];
        const rowsHtml = defs
          .map((def) => {
            const maxPts = Number(def.max || 1);
            const todayPts = Number(todayMap[def.id] ?? 0);
            const histPts = Number(active.pillars?.[def.id] ?? 0);
            const diff = todayPts - histPts;
            const todayPct = clamp((todayPts / maxPts) * 100, 0, 100);
            const histPct = clamp((histPts / maxPts) * 100, 0, 100);
            const pName = isKo ? def.label_ko || def.label : def.label;
            const diffClass = diff > 0.4 ? "is-higher" : diff < -0.4 ? "is-lower" : "is-even";
            return `
              <div class="cmp-row">
                <div class="cmp-row-head">
                  <span class="cmp-pillar-label">${escapeHtml(pName)} <span class="mono-tag">/${maxPts}p</span></span>
                  <span class="cmp-nums mono">
                    <span class="cmp-today-val">${isKo ? "현재" : "NOW"} ${todayPts.toFixed(1)}</span>
                    <span class="cmp-sep">vs</span>
                    <span class="cmp-hist-val">${active.year} ${histPts.toFixed(1)}</span>
                    <span class="cmp-diff ${diffClass}">(${diff >= 0 ? "+" : ""}${diff.toFixed(1)}p)</span>
                  </span>
                </div>
                <div class="cmp-bars">
                  <div class="cmp-bar-track"><div class="cmp-bar-today" style="width:${todayPct.toFixed(1)}%"></div></div>
                  <div class="cmp-bar-track"><div class="cmp-bar-hist" style="width:${histPct.toFixed(1)}%"></div></div>
                </div>
              </div>
            `;
          })
          .join("");
        cmpWrap.innerHTML = `
          <div class="cmp-header">
            <span class="cmp-title">${isKo ? `동일 5대 루브릭 1:1 비교 (현재 ${baseScore.toFixed(1)}% vs ${active.year} ${active.score}%)` : `SAME-RUBRIC 5-PILLAR COMPARISON (TODAY ${baseScore.toFixed(1)}% vs ${active.year} ${active.score}%)`}</span>
            <span class="cmp-legend"><i class="cmp-dot-today"></i>${isKo ? "현재" : "Today"} <i class="cmp-dot-hist"></i>${active.year}</span>
          </div>
          <div class="cmp-grid">${rowsHtml}</div>
        `;
      }
    }
  }

  function renderTrendSparkline(): void {
    const svg = el("trend-svg");
    const history = state?.data?.history || [];
    if (!svg || history.length < 2) return;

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

  function init(deps: OverviewHeroDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.tacIcon) tacIcon = deps.tacIcon;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.clamp) clamp = deps.clamp;
    if (deps.formatSigned) formatSigned = deps.formatSigned;
    if (deps.formatTimestamp) formatTimestamp = deps.formatTimestamp;
    if (deps.formatDistanceToOutbreak) formatDistanceToOutbreak = deps.formatDistanceToOutbreak;
    if (deps.getVerdictForScore) getVerdictForScore = deps.getVerdictForScore;
    if (deps.getDefconLevel) getDefconLevel = deps.getDefconLevel;
    if (deps.getActiveScenarioCount) getActiveScenarioCount = deps.getActiveScenarioCount;
    if (deps.computeSimulationProjection) computeSimulationProjection = deps.computeSimulationProjection;
    if (deps.dedupeTopDriverSignals) dedupeTopDriverSignals = deps.dedupeTopDriverSignals;
    if (deps.playTacSound) playTacSound = deps.playTacSound;
    if (deps.updateDocumentTitle) updateDocumentTitle = deps.updateDocumentTitle;
    if (deps.renderOverviewWarRoom) renderOverviewWarRoom = deps.renderOverviewWarRoom;
    if (deps.renderAll) renderAll = deps.renderAll;
    if (deps.syncUrlState) syncUrlState = deps.syncUrlState;
  }

  window.WW3OverviewHero = {
    init,
    THEATER_CODE_TO_ZONE,
    ZONE_TO_THEATER_CODE,
    renderPillarBreakdown,
    renderHero,
    buildMiniSparklineSvg,
    renderTopDrivers,
    renderCrowdMeter,
    renderHeroTriggers,
    renderMarkers,
    renderTrendSparkline,
  };
})();

export {};
