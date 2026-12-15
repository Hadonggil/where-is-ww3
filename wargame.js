(() => {
  const SCENARIOS_URL = "./data/wargame_scenarios.json";
  const MODE_STORAGE_KEY = "ww3-sim-mode";
  const SESSION_STORAGE_KEY = "ww3-wargame-session";

  const wgState = {
    mode: localStorage.getItem(MODE_STORAGE_KEY) || "wargame", // "wargame" | "calculator"
    loaded: false,
    loading: false,
    loadError: null,
    payload: null,
    activeScenarioId: null,
    turnIndex: 0, // 0..3
    history: [], // [{ turnIndex, turnCode, choice }]
    pendingChoice: null, // selected on current turn before clicking "Next"
    completed: false,
    aarStatus: { state: "idle", result: null, error: null, payload: null },
  };

  function saveSession() {
    if (!wgState.activeScenarioId) return;
    try {
      localStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({
          scenarioId: wgState.activeScenarioId,
          turnIndex: wgState.turnIndex,
          choiceIds: wgState.history.map((h) => h.choice?.id || ""),
          completed: Boolean(wgState.completed),
          updatedAt: Date.now(),
        })
      );
    } catch {}
  }

  function loadSavedSession() {
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || "null");
      if (!raw || typeof raw !== "object" || !raw.scenarioId) return null;
      return raw;
    } catch {
      return null;
    }
  }

  function clearSavedSession() {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
  }

  function resumeSavedSession() {
    const saved = loadSavedSession();
    const scenario = (wgState.payload?.scenarios || []).find((s) => s.id === saved?.scenarioId);
    if (!saved || !scenario) {
      clearSavedSession();
      return false;
    }
    const turns = scenario.turns || [];
    const restoredHistory = [];
    const ids = Array.isArray(saved.choiceIds) ? saved.choiceIds : [];
    for (let i = 0; i < ids.length && i < turns.length; i += 1) {
      const choice = (turns[i].choices || []).find((c) => c.id === ids[i]);
      if (!choice) break;
      restoredHistory.push({ turnIndex: i, turnCode: turns[i].code, choice });
    }
    wgState.activeScenarioId = scenario.id;
    wgState.history = restoredHistory;
    wgState.pendingChoice = null;
    wgState.completed = Boolean(saved.completed && restoredHistory.length >= turns.length);
    wgState.turnIndex = wgState.completed ? Math.max(0, turns.length - 1) : Math.min(restoredHistory.length, Math.max(0, turns.length - 1));
    resetAarStatus();
    render();
    el("wargame-root")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.WW3App?.showToast?.(getLang() === "ko" ? "이전 워게임 세션을 이어갑니다" : "Resumed saved wargame session", "ok");
    return true;
  }

  const el = (id) => document.getElementById(id);

  function getLang() {
    return window.WW3App?.getLang?.() === "ko" ? "ko" : "en";
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function formatSigned(v, suffix = "") {
    const n = Number(v) || 0;
    const sign = n > 0 ? "+" : "";
    return `${sign}${Number.isInteger(n) ? n : n.toFixed(1)}${suffix}`;
  }

  function formatRange(pair, suffix = "%") {
    const lo = Math.round(Number(pair?.[0] ?? 0));
    const hi = Math.round(Number(pair?.[1] ?? 0));
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    const fmt = (n) => `${n > 0 ? "+" : ""}${n}`;
    if (a === b) return `${fmt(a)}${suffix}`;
    return `${fmt(a)} ~ ${fmt(b)}${suffix}`;
  }

  function getLiveBaseScore() {
    const score = Number(window.WW3App?.getData?.()?.overall?.score);
    return Number.isFinite(score) ? clamp(score, 0, 100) : 42.0;
  }

  function getLiveQuote(symbol, fallback) {
    const tape = window.WW3App?.getData?.()?.market_tape || [];
    const found = tape.find((q) => q.symbol === symbol);
    const p = Number(found?.price);
    return Number.isFinite(p) && p > 0 ? p : fallback;
  }

  function getDefcon(score) {
    if (score >= 85) return 1;
    if (score >= 65) return 2;
    if (score >= 45) return 3;
    if (score >= 25) return 4;
    return 5;
  }

  function getNuclearTier(risk, isKo) {
    if (risk >= 70) return { cls: "is-critical", label: isKo ? "임계 (CRITICAL)" : "CRITICAL" };
    if (risk >= 48) return { cls: "is-high", label: isKo ? "고위험 (HIGH)" : "HIGH" };
    if (risk >= 28) return { cls: "is-elevated", label: isKo ? "경계 (ELEVATED)" : "ELEVATED" };
    return { cls: "is-low", label: isKo ? "통제 (LOW)" : "LOW" };
  }

  function getEmbassyLabel(lv, isKo) {
    const lvl = clamp(Math.round(Number(lv) || 1), 1, 4);
    const map = isKo
      ? { 1: "Lv.1 일반 주의", 2: "Lv.2 여행 자제", 3: "Lv.3 비필수 철수", 4: "Lv.4 전면 대피령" }
      : { 1: "Lv.1 Normal", 2: "Lv.2 Caution", 3: "Lv.3 Ordered Departure", 4: "Lv.4 Full Evacuation" };
    return { lv: lvl, text: map[lvl] || map[1] };
  }

  function getStanceMeta(stance, isKo) {
    if (stance === "restrained") {
      return { cls: "is-restrained", label: isKo ? "🛡️ 신중 · 억지" : "🛡️ Restrained" };
    }
    if (stance === "escalatory") {
      return { cls: "is-escalatory", label: isKo ? "🔥 강경 · 확전" : "🔥 Escalatory" };
    }
    return { cls: "is-balanced", label: isKo ? "⚖️ 균형 · 합동" : "⚖️ Balanced" };
  }

  function getActiveScenario() {
    if (!wgState.payload?.scenarios || !wgState.activeScenarioId) return null;
    return wgState.payload.scenarios.find((s) => s.id === wgState.activeScenarioId) || null;
  }

  function computeCurrentMetrics(scenario) {
    const baseScore = getLiveBaseScore();
    const b = scenario.baseline || {};
    let ww3Delta = Number(b.ww3_delta || 0);
    let frontControl = Number(b.front_control ?? 55);
    let nuclearRisk = Number(b.nuclear_risk ?? 20);
    let embassyLevel = Number(b.embassy_level ?? 2);
    let attritionPct = Number(b.attrition_pct ?? 5);

    const markets = {
      brent_pct: [0, 0],
      semis_pct: [0, 0],
      krw_pct: [0, 0],
      gold_pct: [0, 0],
      vix_pts: [0, 0],
    };

    const applied = [...wgState.history.map((h) => h.choice)];
    if (wgState.pendingChoice) applied.push(wgState.pendingChoice);

    for (const ch of applied) {
      const eff = ch?.effects || {};
      ww3Delta += Number(eff.ww3_delta || 0);
      frontControl += Number(eff.front_control_delta || 0);
      nuclearRisk += Number(eff.nuclear_risk_delta || 0);
      if (Number.isFinite(Number(eff.embassy_level))) {
        embassyLevel = Number(eff.embassy_level);
      }
      attritionPct += Number(eff.attrition_pct || 0);
      const m = eff.markets || {};
      for (const k of Object.keys(markets)) {
        if (Array.isArray(m[k]) && m[k].length === 2) {
          markets[k][0] += Number(m[k][0]) || 0;
          markets[k][1] += Number(m[k][1]) || 0;
        }
      }
    }

    // Realistic clamping for multi-turn cumulative ranges
    markets.brent_pct = [clamp(markets.brent_pct[0], -25, 110), clamp(markets.brent_pct[1], -20, 140)];
    markets.semis_pct = [clamp(markets.semis_pct[0], -65, 25), clamp(markets.semis_pct[1], -55, 35)];
    markets.krw_pct = [clamp(markets.krw_pct[0], -12, 35), clamp(markets.krw_pct[1], -8, 45)];
    markets.gold_pct = [clamp(markets.gold_pct[0], -15, 45), clamp(markets.gold_pct[1], -10, 60)];
    markets.vix_pts = [clamp(markets.vix_pts[0], -12, 55), clamp(markets.vix_pts[1], -8, 68)];

    const stockpiles = (scenario.stockpiles || []).map((sp) => {
      const initialPct = clamp(Math.round(Number(sp.initial_pct ?? 95)), 0, 100);
      let pct = initialPct;
      for (const ch of applied) {
        const d = Number(ch?.effects?.stockpile_deltas?.[sp.id] || 0);
        pct += d;
      }
      pct = clamp(Math.round(pct), 0, 100);
      const baselineDays = Math.max(1, Number(sp.baseline_days || 14));
      const daysLeft = Math.max(0, Math.round((pct / 100) * baselineDays));
      return {
        ...sp,
        initialPct,
        pct,
        delta: pct - initialPct,
        daysLeft,
        critical: pct <= 25,
        warning: pct > 25 && pct <= 45,
      };
    });

    const ww3Score = clamp(Math.round((baseScore + ww3Delta) * 10) / 10, 0, 100);
    return {
      baseScore,
      ww3Delta: Math.round(ww3Delta * 10) / 10,
      ww3Score,
      defcon: getDefcon(ww3Score),
      frontControl: clamp(Math.round(frontControl), 0, 100),
      nuclearRisk: clamp(Math.round(nuclearRisk), 0, 100),
      embassyLevel: clamp(Math.round(embassyLevel), 1, 4),
      attritionPct: clamp(Math.round(attritionPct), 0, 95),
      markets,
      stockpiles,
    };
  }

  function resolveEnding(scenario, metrics) {
    const endings = scenario.endings || [];
    const byId = (id) => endings.find((e) => e.id === id) || endings[0];
    if (metrics.nuclearRisk >= 68 || metrics.ww3Score >= 90) return byId("nuclear_brink");
    if (metrics.frontControl < 42) return byId("front_collapse");
    if (metrics.frontControl >= 68 && metrics.nuclearRisk < 46) return byId("deterrence_held");
    return byId("protracted_stalemate");
  }

  async function ensureLoaded() {
    if (wgState.loaded) return true;
    if (wgState.loading) return false;
    wgState.loading = true;
    wgState.loadError = null;
    try {
      const res = await fetch(SCENARIOS_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      wgState.payload = await res.json();
      wgState.loaded = true;
      return true;
    } catch (err) {
      wgState.loadError = String(err?.message || err || "Load error");
      return false;
    } finally {
      wgState.loading = false;
      render();
    }
  }

  function setMode(mode) {
    const next = mode === "calculator" ? "calculator" : "wargame";
    wgState.mode = next;
    localStorage.setItem(MODE_STORAGE_KEY, next);
    applyModeVisibility();
    if (next === "wargame") {
      ensureLoaded();
      render();
    }
  }

  function applyModeVisibility() {
    const wgRoot = el("wargame-root");
    const calcPane = el("sim-calculator-pane");
    const isWg = wgState.mode === "wargame";
    if (wgRoot) wgRoot.classList.toggle("is-hidden", !isWg);
    if (calcPane) calcPane.classList.toggle("is-hidden", isWg);
    document.querySelectorAll("[data-sim-mode]").forEach((btn) => {
      const active = btn.dataset.simMode === wgState.mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    const isKo = getLang() === "ko";
    const wgBtn = document.querySelector('[data-sim-mode="wargame"]');
    const calcBtn = document.querySelector('[data-sim-mode="calculator"]');
    const hint = el("sim-mode-hint");
    if (wgBtn) wgBtn.textContent = isKo ? "🎲 전략 워게임 (4대 시나리오)" : "🎲 Strategic Wargame (4 Scenarios)";
    if (calcBtn) calcBtn.textContent = isKo ? "⚡ 단일 충격 계산기 (What-If)" : "⚡ Single-Shock Calculator";
    if (hint) {
      hint.textContent = isWg
        ? isKo
          ? "CSIS · RAND · IISS · ISW · EIA 공개 연구 기반 4턴 분기 워게임 (D-7 → D+30)"
          : "4-turn branching wargame grounded in CSIS, RAND, IISS, ISW & EIA public studies"
        : isKo
          ? "개별 지정학 트리거 조합으로 0–100% 개전 지수·시장 충격 즉시 산출"
          : "Combine individual triggers to project 0–100% outbreak index & market shocks";
    }
  }

  function resetAarStatus() {
    wgState.aarStatus = { state: "idle", result: null, error: null, payload: null };
  }

  function mapOutcomeType(endingId) {
    if (endingId === "deterrence_held") return "deterrence_held";
    if (endingId === "protracted_stalemate") return "limited_escalation";
    if (endingId === "nuclear_brink") return "nuclear_brink";
    if (endingId === "front_collapse") return "supply_collapse";
    return "other";
  }

  async function submitWargameAar(scenario, metrics, ending, overridePayload = null) {
    const payload = overridePayload || {
      scenarioId: scenario.id,
      outcomeType: mapOutcomeType(ending?.id),
      finalTension: Math.round((metrics?.ww3Score || 0) * 10) / 10,
      turnsSurvived: wgState.history.length || 4,
      aarSummary: {
        endingId: ending?.id || "",
        defcon: metrics?.defcon ?? 3,
        frontControl: metrics?.frontControl ?? 50,
        nuclearRisk: metrics?.nuclearRisk ?? 20,
      },
    };

    const authApi = window.WW3Auth;
    const isAuthed = Boolean(authApi?.getState?.()?.user);
    if (!isAuthed || typeof authApi?.recordWargameRun !== "function") {
      wgState.aarStatus = { state: "guest", result: null, error: null, payload };
      render();
      return;
    }

    wgState.aarStatus = { state: "saving", result: null, error: null, payload };
    render();

    try {
      const res = await authApi.recordWargameRun(payload);
      if (res?.ok) {
        wgState.aarStatus = { state: "saved", result: res, error: null, payload };
      } else {
        wgState.aarStatus = {
          state: "error",
          result: res || null,
          error: res?.error || res?.reason || "Failed to record run",
          payload,
        };
      }
    } catch (err) {
      wgState.aarStatus = {
        state: "error",
        result: null,
        error: String(err?.message || err || "Network error"),
        payload,
      };
    }
    render();
  }

  function renderAarXpCard(scenario, metrics, ending, isKo) {
    const st = wgState.aarStatus;
    if (!st || st.state === "idle") return "";

    if (st.state === "saving") {
      return `
        <div class="wg-aar-xp-card is-saving">
          <div class="wg-aar-xp-main">
            <strong>🎖 ${isKo ? "전적 및 계급 XP 기록 중..." : "Recording AAR & Rank XP..."}</strong>
          </div>
        </div>
      `;
    }

    if (st.state === "guest") {
      const estXp = mapOutcomeType(ending?.id) === "deterrence_held" ? 25 : mapOutcomeType(ending?.id) === "limited_escalation" ? 15 : 8;
      return `
        <div class="wg-aar-xp-card is-guest">
          <div class="wg-aar-xp-main">
            <div>
              <strong>🎖 ${isKo ? `로그인하면 이 작전 전적(+${estXp} XP · 훈장)을 계급장에 기록할 수 있습니다` : `Sign in to save this AAR (+${estXp} XP & medals) to your service record`}</strong>
              <p class="wg-aar-xp-sub">${isKo ? "비로그인 상태에서도 모든 워게임은 정상 이용 가능하며, 지금 로그인하면 방금 완료한 전적이 즉시 반영됩니다." : "All scenarios remain open without login. Signing in now will credit this completed run immediately."}</p>
            </div>
            <button type="button" class="btn-chip is-accent" id="btn-wg-aar-login">🔑 ${isKo ? "로그인하고 XP 받기" : "Sign in to Claim XP"}</button>
          </div>
        </div>
      `;
    }

    if (st.state === "error") {
      return `
        <div class="wg-aar-xp-card is-error">
          <div class="wg-aar-xp-main">
            <div>
              <strong>⚠ ${isKo ? "전적 XP 저장 중 오류가 발생했습니다" : "Failed to save AAR XP"}</strong>
              <p class="wg-aar-xp-sub">${escapeHtml(st.error || "")}</p>
            </div>
            <button type="button" class="btn-chip" id="btn-wg-aar-retry">↻ ${isKo ? "다시 시도" : "Retry"}</button>
          </div>
        </div>
      `;
    }

    const res = st.result || {};
    const xpAwarded = Number(res.xp_awarded || 0);
    const dailyCap = Boolean(res.daily_cap_reached);
    const promoted = Boolean(res.promoted);
    const authApi = window.WW3Auth;
    const rankMeta = authApi?.getRankMetaByCode?.(res.next_rank_code || res.profile?.rank_code) || null;
    const rankLabel = rankMeta ? `${rankMeta.insignia} ${isKo ? rankMeta.ko : rankMeta.en}` : (res.next_rank_code || "");
    const totalXp = Number(res.profile?.xp ?? 0);
    const newMedals = Array.isArray(res.new_medals) ? res.new_medals : [];

    return `
      <div class="wg-aar-xp-card is-saved ${promoted ? "is-promoted" : ""}">
        <div class="wg-aar-xp-main">
          <div>
            <div class="wg-aar-xp-badges">
              <span class="wg-xp-pill mono">${dailyCap ? (isKo ? "일일 상한 도달 (+0 XP)" : "Daily Cap (+0 XP)") : `+${xpAwarded} XP`}</span>
              ${promoted ? `<span class="wg-promo-pill">🎉 ${isKo ? "진급!" : "PROMOTED!"} ${escapeHtml(rankLabel)}</span>` : `<span class="wg-rank-pill">${escapeHtml(rankLabel)} · ${totalXp} XP</span>`}
            </div>
            <p class="wg-aar-xp-sub">
              ${dailyCap
                ? (isKo ? "오늘 워게임 XP 지급 한도(1일 5회)에 도달해 전적 횟수만 기록되었습니다." : "Daily XP cap (5 runs/UTC day) reached; run count was still recorded.")
                : (isKo ? "작전 사후 보고서(AAR)가 계급장에 반영되었습니다." : "After-Action Report recorded to your service profile.")}
            </p>
            ${newMedals.length > 0 ? `<div class="wg-aar-medals">${newMedals.map((m) => `<span class="wg-aar-medal-chip">🏅 ${escapeHtml(m)}</span>`).join("")}</div>` : ""}
          </div>
        </div>
      </div>
    `;
  }

  function startScenario(scenarioId) {
    wgState.activeScenarioId = scenarioId;
    wgState.turnIndex = 0;
    wgState.history = [];
    wgState.pendingChoice = null;
    wgState.completed = false;
    resetAarStatus();
    saveSession();
    render();
    el("wargame-root")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function exitToLobby() {
    if (wgState.activeScenarioId && (wgState.history.length > 0 || wgState.completed)) {
      saveSession();
    }
    wgState.activeScenarioId = null;
    wgState.turnIndex = 0;
    wgState.history = [];
    wgState.pendingChoice = null;
    wgState.completed = false;
    resetAarStatus();
    render();
  }

  function stepBackTurn() {
    if (wgState.completed) {
      const last = wgState.history.pop();
      wgState.completed = false;
      resetAarStatus();
      wgState.turnIndex = last ? last.turnIndex : Math.max(0, wgState.turnIndex);
      wgState.pendingChoice = null;
      saveSession();
      render();
      return;
    }
    if (wgState.pendingChoice) {
      wgState.pendingChoice = null;
      render();
      return;
    }
    if (wgState.history.length > 0) {
      const prev = wgState.history.pop();
      wgState.turnIndex = prev.turnIndex;
      wgState.pendingChoice = null;
      saveSession();
      render();
    }
  }

  function buildMarketHudHtml(metrics, isKo, detailed = false) {
    const brentNow = getLiveQuote("BZ=F", 82.0);
    const krwNow = getLiveQuote("KRW=X", 1360.0);
    const goldNow = getLiveQuote("GC=F", 2900.0);
    const vixNow = getLiveQuote("^VIX", 21.0);
    const tsmNow = getLiveQuote("TSM", 190.0);

    const m = metrics.markets;
    const brentLo = Math.round(brentNow * (1 + m.brent_pct[0] / 100));
    const brentHi = Math.round(brentNow * (1 + m.brent_pct[1] / 100));
    const krwLo = Math.round(krwNow * (1 + m.krw_pct[0] / 100));
    const krwHi = Math.round(krwNow * (1 + m.krw_pct[1] / 100));
    const goldLo = Math.round(goldNow * (1 + m.gold_pct[0] / 100));
    const goldHi = Math.round(goldNow * (1 + m.gold_pct[1] / 100));
    const vixLo = Math.round(clamp(vixNow + m.vix_pts[0], 10, 95));
    const vixHi = Math.round(clamp(vixNow + m.vix_pts[1], 10, 95));
    const tsmLo = Math.round(tsmNow * (1 + m.semis_pct[0] / 100));
    const tsmHi = Math.round(tsmNow * (1 + m.semis_pct[1] / 100));

    const items = [
      {
        label: isKo ? "브렌트유 (BZ=F)" : "Brent Crude",
        range: formatRange(m.brent_pct, "%"),
        proj: `$${Math.min(brentLo, brentHi)}–$${Math.max(brentLo, brentHi)}`,
        now: `$${brentNow.toFixed(1)}`,
        cls: m.brent_pct[1] > 0 ? "is-up" : m.brent_pct[1] < 0 ? "is-down" : "",
      },
      {
        label: isKo ? "반도체 (TSM/SOX)" : "Semis (TSM/SOX)",
        range: formatRange(m.semis_pct, "%"),
        proj: `$${Math.min(tsmLo, tsmHi)}–$${Math.max(tsmLo, tsmHi)}`,
        now: `$${tsmNow.toFixed(0)}`,
        cls: m.semis_pct[0] < 0 ? "is-up" : "is-down",
      },
      {
        label: isKo ? "원/달러 (KRW)" : "USD/KRW",
        range: formatRange(m.krw_pct, "%"),
        proj: `₩${Math.min(krwLo, krwHi).toLocaleString()}–₩${Math.max(krwLo, krwHi).toLocaleString()}`,
        now: `₩${Math.round(krwNow).toLocaleString()}`,
        cls: m.krw_pct[1] > 0 ? "is-up" : "is-down",
      },
      {
        label: isKo ? "국제 금 (GC=F)" : "Gold Futures",
        range: formatRange(m.gold_pct, "%"),
        proj: `$${Math.min(goldLo, goldHi).toLocaleString()}–$${Math.max(goldLo, goldHi).toLocaleString()}`,
        now: `$${Math.round(goldNow).toLocaleString()}`,
        cls: m.gold_pct[1] > 0 ? "is-up" : "is-down",
      },
      {
        label: "VIX",
        range: formatRange(m.vix_pts, "pt"),
        proj: `${Math.min(vixLo, vixHi)}–${Math.max(vixLo, vixHi)}`,
        now: `${vixNow.toFixed(1)}`,
        cls: m.vix_pts[1] > 0 ? "is-up" : "is-down",
      },
    ];

    if (detailed) {
      return `
        <div class="wg-market-table-wrap">
          <table class="wg-market-table">
            <thead>
              <tr>
                <th>${isKo ? "핵심 자산" : "Asset"}</th>
                <th>${isKo ? "실시간 현재가" : "Live Spot"}</th>
                <th>${isKo ? "누적 충격 범위" : "Shock Range"}</th>
                <th>${isKo ? "예상 가격 범위" : "Projected Range"}</th>
              </tr>
            </thead>
            <tbody>
              ${items
                .map(
                  (it) => `
                <tr>
                  <td><strong>${escapeHtml(it.label)}</strong></td>
                  <td class="mono">${escapeHtml(it.now)}</td>
                  <td class="mono wg-delta-txt ${it.cls}">${escapeHtml(it.range)}</td>
                  <td class="mono">${escapeHtml(it.proj)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    return `
      <div class="wg-hud-markets">
        ${items
          .map(
            (it) => `
          <div class="wg-hud-mkt-row">
            <span class="wg-hud-mkt-name">${escapeHtml(it.label)}</span>
            <span class="wg-hud-mkt-range mono ${it.cls}">${escapeHtml(it.range)}</span>
            <span class="wg-hud-mkt-proj mono">${escapeHtml(it.proj)}</span>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  function renderLobby(root) {
    const isKo = getLang() === "ko";
    const scenarios = wgState.payload?.scenarios || [];
    const methNote = isKo ? wgState.payload?.methodology_note_ko : wgState.payload?.methodology_note_en;
    const savedSess = loadSavedSession();
    const savedSc = savedSess ? scenarios.find((s) => s.id === savedSess.scenarioId) : null;
    const totalTurns = savedSc?.turns?.length || 4;
    const doneTurns = Array.isArray(savedSess?.choiceIds) ? savedSess.choiceIds.length : 0;
    const resumeBannerHtml = savedSc
      ? `
        <div class="wg-resume-banner" role="region" aria-label="${isKo ? "저장된 워게임 세션" : "Saved wargame session"}">
          <div class="wg-resume-meta">
            <span class="wg-resume-kicker">${savedSess.completed ? (isKo ? "최근 완료 세션 · AAR 복구 가능" : "COMPLETED SESSION · AAR READY") : (isKo ? `진행 중 세션 · 턴 ${Math.min(doneTurns + 1, totalTurns)}/${totalTurns}` : `IN-PROGRESS SESSION · TURN ${Math.min(doneTurns + 1, totalTurns)}/${totalTurns}`)}</span>
            <strong class="wg-resume-title">${escapeHtml(isKo ? savedSc.title_ko : savedSc.title_en)}</strong>
          </div>
          <div class="wg-resume-actions">
            <button id="btn-wg-resume" type="button" class="btn-chip is-accent">${isKo ? "이어하기 →" : "Resume Session →"}</button>
            <button id="btn-wg-discard" type="button" class="btn-ghost">${isKo ? "세션 삭제" : "Discard"}</button>
          </div>
        </div>
      `
      : "";

    root.innerHTML = `
      <div class="wg-lobby">
        <div class="wg-lobby-head">
          <div>
            <span class="wg-kicker">${isKo ? "RESEARCH-GROUNDED STRATEGIC WARGAME · PHASE 2" : "RESEARCH-GROUNDED STRATEGIC WARGAME · PHASE 2"}</span>
            <h2 class="wg-lobby-title">${isKo ? "4대 지정학 전쟁 시나리오 워게임" : "4 Credible Geopolitical War Scenarios"}</h2>
            <p class="wg-lobby-sub">${escapeHtml(methNote || "")}</p>
          </div>
          <div class="wg-lobby-badges">
            <span class="wg-source-chip">CSIS</span>
            <span class="wg-source-chip">RAND</span>
            <span class="wg-source-chip">IISS</span>
            <span class="wg-source-chip">ISW</span>
            <span class="wg-source-chip">EIA</span>
          </div>
        </div>
        ${resumeBannerHtml}
        <div class="wg-scenario-grid">
          ${scenarios
            .map((sc) => {
              const title = isKo ? sc.title_ko : sc.title_en;
              const sub = isKo ? sc.subtitle_ko : sc.subtitle_en;
              const badge = isKo ? sc.badge_ko : sc.badge_en;
              const shock = isKo ? sc.headline_shock_ko : sc.headline_shock_en;
              const srcTags = (sc.sources || [])
                .map((s) => `<span class="wg-mini-src">${escapeHtml(s.org)} '${String(s.year).slice(-2)}</span>`)
                .join("");
              const isCiv = sc.category === "civilian";
              return `
                <article class="wg-scenario-card ${isCiv ? "is-civilian" : ""}" data-wg-start="${escapeHtml(sc.id)}">
                  <div class="wg-sc-top">
                    <span class="wg-sc-code mono">${escapeHtml(sc.code)}</span>
                    <span class="wg-sc-badge ${isCiv ? "is-civilian" : ""}">${escapeHtml(badge)}</span>
                  </div>
                  <h3 class="wg-sc-title">${escapeHtml(title)}</h3>
                  <p class="wg-sc-sub">${escapeHtml(sub)}</p>
                  <div class="wg-sc-shock">
                    <span class="wg-sc-shock-label">${isKo ? "핵심 충격" : "KEY SHOCK"}</span>
                    <span>${escapeHtml(shock)}</span>
                  </div>
                  <div class="wg-sc-foot">
                    <div class="wg-sc-sources">${srcTags}</div>
                    <button type="button" class="btn-chip is-accent wg-start-btn" data-wg-start="${escapeHtml(sc.id)}">
                      ${isKo ? "워게임 시작 (4턴) →" : "Launch Wargame (4 Turns) →"}
                    </button>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    el("btn-wg-resume")?.addEventListener("click", () => resumeSavedSession());
    el("btn-wg-discard")?.addEventListener("click", () => {
      clearSavedSession();
      window.WW3App?.showToast?.(isKo ? "저장된 워게임 세션 삭제됨" : "Saved wargame session discarded", "info");
      render();
    });
    root.querySelectorAll("[data-wg-start]").forEach((node) => {
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = node.dataset.wgStart;
        if (id) startScenario(id);
      });
    });
  }

  function renderTelemetryHud(metrics, isKo) {
    const nuc = getNuclearTier(metrics.nuclearRisk, isKo);
    const emb = getEmbassyLabel(metrics.embassyLevel, isKo);
    const scoreTone = metrics.ww3Score >= 75 ? "is-critical" : metrics.ww3Score >= 55 ? "is-high" : "is-elevated";

    return `
      <div class="wg-hud-grid">
        <div class="wg-hud-card ${scoreTone}">
          <span class="wg-hud-label">${isKo ? "예상 WW3 개전 지수" : "PROJECTED WW3 INDEX"}</span>
          <div class="wg-hud-main-row">
            <strong class="wg-hud-val mono">${metrics.ww3Score.toFixed(1)}<span class="wg-hud-den">/100</span></strong>
            <span class="wg-defcon-pill is-d${metrics.defcon}">DEFCON ${metrics.defcon}</span>
          </div>
          <span class="wg-hud-sub mono">${isKo ? `실시간 ${metrics.baseScore.toFixed(1)} 기준` : `Live base ${metrics.baseScore.toFixed(1)}`} (${formatSigned(metrics.ww3Delta, "p")})</span>
        </div>

        <div class="wg-hud-card">
          <span class="wg-hud-label">${isKo ? "방어 주도권 · 전력 소모" : "DEFENSE CONTROL · ATTRITION"}</span>
          <div class="wg-hud-main-row">
            <strong class="wg-hud-val mono">${metrics.frontControl}%</strong>
            <span class="wg-hud-attr mono">${isKo ? `소모 ${metrics.attritionPct}%` : `Attr. ${metrics.attritionPct}%`}</span>
          </div>
          <div class="wg-bar-track"><div class="wg-bar-fill ${metrics.frontControl < 45 ? "is-danger" : ""}" style="width:${metrics.frontControl}%"></div></div>
        </div>

        <div class="wg-hud-card">
          <span class="wg-hud-label">${isKo ? "핵 확전 위험 · 대사관 경보" : "NUCLEAR RISK · EMBASSY"}</span>
          <div class="wg-hud-main-row">
            <span class="wg-nuc-pill ${nuc.cls}">☢ ${escapeHtml(nuc.label)}</span>
            <strong class="mono wg-nuc-num">${metrics.nuclearRisk}/100</strong>
          </div>
          <span class="wg-hud-sub">${isKo ? "대사관 철수:" : "Embassy:"} <strong>${escapeHtml(emb.text)}</strong></span>
        </div>

        <div class="wg-hud-card is-markets">
          <span class="wg-hud-label">${isKo ? "누적 시장 충격 (조건부 범위)" : "MARKET SHOCK (CONDITIONAL RANGE)"}</span>
          ${buildMarketHudHtml(metrics, isKo, false)}
        </div>
      </div>
    `;
  }

  function renderStockpilePanel(metrics, isKo, compact = false) {
    const list = metrics.stockpiles || [];
    if (!list.length) return "";
    const critCount = list.filter((s) => s.critical).length;
    const renderCard = (sp) => {
      const label = isKo ? sp.label_ko : sp.label_en;
      const note = isKo ? sp.source_note_ko : sp.source_note_en;
      const sideLabel = sp.side === "blue" ? (isKo ? "BLUE · 방어" : "BLUE") : (isKo ? "RED · 공격" : "RED");
      const toneCls = sp.critical ? "is-critical" : sp.warning ? "is-warning" : "";
      const daysText = isKo ? `잔여 약 ${sp.daysLeft}일` : `~${sp.daysLeft}d left`;
      return `
        <div class="wg-stock-card is-${escapeHtml(sp.side)} ${toneCls}" title="${escapeHtml(note || "")}">
          <div class="wg-stock-top">
            <span class="wg-stock-side">${escapeHtml(sideLabel)}</span>
            <strong class="wg-stock-name">${escapeHtml(label)}</strong>
            ${sp.critical ? `<span class="wg-stock-crit">${isKo ? "고갈 임박" : "CRITICAL"}</span>` : ""}
          </div>
          <div class="wg-stock-bar"><span style="width:${sp.pct}%"></span></div>
          <div class="wg-stock-meta mono">
            <span><strong>${sp.pct}%</strong> · ${escapeHtml(daysText)}</span>
            <span class="wg-stock-delta">${sp.delta !== 0 ? formatSigned(sp.delta, "%") : (isKo ? "기준치" : "Base")}</span>
          </div>
          ${!compact && note ? `<div class="wg-stock-note">${escapeHtml(note)}</div>` : ""}
        </div>
      `;
    };

    return `
      <section class="wg-stockpile-panel ${compact ? "is-compact" : ""}" aria-label="${isKo ? "정밀유도탄·요격미사일 소진 게이지" : "PGM & Interceptor Stockpile Gauges"}">
        <div class="wg-stock-head">
          <div class="wg-stock-title-wrap">
            <strong>📦 ${isKo ? "정밀유도탄 · 요격미사일 재고 소진 게이지" : "PGM & Interceptor Stockpile Depletion"}</strong>
            <span class="wg-stock-sub">${isKo ? "CSIS · RAND · IISS 공개 비축·소모 추정 기반" : "Grounded in CSIS, RAND & IISS public munition studies"}</span>
          </div>
          ${critCount > 0 ? `<span class="wg-stock-alert-pill">⚠ ${isKo ? `고갈 임박 ${critCount}개 트랙` : `${critCount} Critical`}</span>` : ""}
        </div>
        <div class="wg-stock-grid">${list.map(renderCard).join("")}</div>
      </section>
    `;
  }

  function renderAssumptionsDrawer(scenario, isKo, openByDefault = false) {
    const assumptions = isKo ? scenario.assumptions_ko : scenario.assumptions_en;
    const sources = scenario.sources || [];
    return `
      <details class="wg-sources-drawer" ${openByDefault ? "open" : ""}>
        <summary class="wg-sources-summary">
          <span>📚 ${isKo ? "시나리오 핵심 가정 및 공개 연구 출처" : "Explicit Assumptions & Public Research Sources"} (${sources.length})</span>
          <span class="mono-tag">${isKo ? "조건부 모델" : "CONDITIONAL MODEL"}</span>
        </summary>
        <div class="wg-sources-body">
          <div class="wg-assumptions-col">
            <div class="wg-subhead">${isKo ? "명시적 전제 조건 (Assumptions)" : "Core Modeling Assumptions"}</div>
            <ul class="wg-assumptions-list">
              ${(assumptions || []).map((a) => `<li>${escapeHtml(a)}</li>`).join("")}
            </ul>
          </div>
          <div class="wg-refs-col">
            <div class="wg-subhead">${isKo ? "근거 연구 · 공개 데이터 출처" : "Primary Open-Source Citations"}</div>
            <div class="wg-ref-links">
              ${sources
                .map((s) => {
                  const safeRefUrl = typeof s.url === "string" && /^https?:\/\//i.test(s.url.trim()) ? s.url.trim() : "#";
                  return `
                <a class="wg-ref-card" href="${escapeHtml(safeRefUrl)}" target="_blank" rel="noopener noreferrer">
                  <span class="wg-ref-org">${escapeHtml(s.org)} (${escapeHtml(s.year)})</span>
                  <span class="wg-ref-title">${escapeHtml(s.title)} ↗</span>
                </a>`;
                })
                .join("")}
            </div>
          </div>
        </div>
      </details>
    `;
  }

  function buildShareReportText(scenario, metrics, ending, isKo) {
    const title = isKo ? scenario.title_ko : scenario.title_en;
    const endTitle = isKo ? ending.title_ko : ending.title_en;
    const path = wgState.history
      .map((h) => `${h.turnCode}: ${isKo ? h.choice.label_ko : h.choice.label_en}`)
      .join(" → ");
    const stockSummary = (metrics.stockpiles || [])
      .map((s) => `${isKo ? s.label_ko : s.label_en} ${s.pct}%`)
      .join(" · ");
    if (isKo) {
      return `[WHERE IS WW3? 전략 워게임 리포트]\n시나리오: ${title}\n최종 판정: ${endTitle}\n예상 개전 지수: ${metrics.ww3Score.toFixed(1)}/100 (DEFCON ${metrics.defcon}) | 방어 주도권: ${metrics.frontControl}% | 핵 위험: ${metrics.nuclearRisk}/100\n탄약 잔고: ${stockSummary}\n시장 충격(조건부 범위): 브렌트유 ${formatRange(metrics.markets.brent_pct, "%")} · 반도체 ${formatRange(metrics.markets.semis_pct, "%")} · 원/달러 ${formatRange(metrics.markets.krw_pct, "%")}\n분기 경로: ${path}`;
    }
    return `[WHERE IS WW3? Strategic Wargame AAR]\nScenario: ${title}\nOutcome: ${endTitle}\nProjected Index: ${metrics.ww3Score.toFixed(1)}/100 (DEFCON ${metrics.defcon}) | Defense Control: ${metrics.frontControl}% | Nuclear Risk: ${metrics.nuclearRisk}/100\nStockpiles: ${stockSummary}\nMarket Ranges: Brent ${formatRange(metrics.markets.brent_pct, "%")} · Semis ${formatRange(metrics.markets.semis_pct, "%")} · KRW ${formatRange(metrics.markets.krw_pct, "%")}\nPath: ${path}`;
  }

  function renderTurnView(root, scenario) {
    const isKo = getLang() === "ko";
    const turns = scenario.turns || [];
    const metrics = computeCurrentMetrics(scenario);
    const title = isKo ? scenario.title_ko : scenario.title_en;

    const triggerMapSync = (isAar = false) => {
      const refTurn = isAar ? turns[turns.length - 1] : turns[wgState.turnIndex];
      const payload = {
        scenarioId: scenario.id,
        scenarioCode: scenario.code,
        scenarioTitle: title,
        turnCode: isAar ? "AAR (D+30)" : (refTurn?.code || ""),
        turnPhase: isAar
          ? (isKo ? "D+30 최종 전선" : "D+30 Final Front")
          : (isKo ? refTurn?.phase_ko : refTurn?.phase_en) || "",
        mapFocus: scenario.map_focus || "global",
        weapons: refTurn?.engaged_weapons || [],
        ww3Score: metrics.ww3Score,
        defcon: metrics.defcon,
        isAar,
      };
      (window.WW3Loader?.ensureMapModule?.() || Promise.resolve()).then(() => {
        window.WW3Map?.syncWargameTurn?.(payload);
      });
    };

    const stepperHtml = [
      ...turns.map((t, idx) => {
        const done = idx < wgState.history.length;
        const active = !wgState.completed && idx === wgState.turnIndex;
        return `<div class="wg-step ${done ? "is-done" : ""} ${active ? "is-active" : ""}"><span class="wg-step-code mono">${escapeHtml(t.code)}</span></div>`;
      }),
      `<div class="wg-step ${wgState.completed ? "is-active is-done" : ""}"><span class="wg-step-code mono">${isKo ? "보고서" : "AAR"}</span></div>`,
    ].join(`<span class="wg-step-line" aria-hidden="true"></span>`);

    let mainBodyHtml = "";

    if (wgState.completed) {
      const ending = resolveEnding(scenario, metrics);
      const endTitle = isKo ? ending.title_ko : ending.title_en;
      const endSummary = isKo ? ending.summary_ko : ending.summary_en;
      const emb = getEmbassyLabel(metrics.embassyLevel, isKo);
      const nuc = getNuclearTier(metrics.nuclearRisk, isKo);

      mainBodyHtml = `
        <div class="wg-aar-banner is-tier-${escapeHtml(ending.tier || "elevated")}">
          <div class="wg-aar-kicker">${isKo ? "D+30 전략 사후 보고서 (AFTER-ACTION REPORT)" : "D+30 STRATEGIC AFTER-ACTION REPORT"}</div>
          <h3 class="wg-aar-title">${escapeHtml(endTitle)}</h3>
          <p class="wg-aar-summary">${escapeHtml(endSummary)}</p>
          <div class="wg-aar-chips">
            <span class="wg-defcon-pill is-d${metrics.defcon}">DEFCON ${metrics.defcon} · ${metrics.ww3Score.toFixed(1)}/100</span>
            <span class="wg-nuc-pill ${nuc.cls}">☢ ${escapeHtml(nuc.label)} (${metrics.nuclearRisk})</span>
            <span class="wg-mini-src">${isKo ? "대사관" : "Embassy"}: ${escapeHtml(emb.text)}</span>
          </div>
        </div>

        <div class="wg-aar-grid">
          <div class="wg-aar-card">
            <div class="wg-subhead">${isKo ? "4턴 의사결정 타임라인 리플레이" : "4-Turn Decision Timeline"}</div>
            <ol class="wg-timeline-list">
              ${wgState.history
                .map((h) => {
                  const st = getStanceMeta(h.choice.stance, isKo);
                  return `
                    <li class="wg-timeline-item">
                      <div class="wg-tl-head">
                        <span class="wg-tl-code mono">${escapeHtml(h.turnCode)}</span>
                        <span class="wg-stance-pill ${st.cls}">${escapeHtml(st.label)}</span>
                        <strong class="wg-tl-choice">${escapeHtml(isKo ? h.choice.label_ko : h.choice.label_en)}</strong>
                      </div>
                      <p class="wg-tl-outcome">${escapeHtml(isKo ? h.choice.outcome_ko : h.choice.outcome_en)}</p>
                    </li>
                  `;
                })
                .join("")}
            </ol>
          </div>

          <div class="wg-aar-card">
            <div class="wg-subhead">${isKo ? "최종 누적 글로벌 시장 충격 (실시간 시세 기준)" : "Cumulative Market Shock (Anchored to Live Spot)"}</div>
            ${buildMarketHudHtml(metrics, isKo, true)}
            <p class="wg-aar-note">${escapeHtml(isKo ? wgState.payload?.methodology_note_ko : wgState.payload?.methodology_note_en)}</p>
          </div>
        </div>

        ${renderStockpilePanel(metrics, isKo, true)}
        ${renderAarXpCard(scenario, metrics, ending, isKo)}

        <div class="wg-aar-actions">
          <button type="button" class="btn-chip is-accent" id="btn-wg-replay">🔄 ${isKo ? "다른 분기 재도전" : "Replay Other Branch"}</button>
          <button type="button" class="btn-chip" id="btn-wg-copy">📋 ${isKo ? "리포트 요약 복사" : "Copy AAR Summary"}</button>
          <button type="button" class="btn-chip" id="btn-wg-share-comm">💬 ${isKo ? "커뮤니티에 결과 공유" : "Share to Community"}</button>
          <button type="button" class="btn-chip is-accent" id="btn-wg-open-map">🗺️ ${isKo ? "최종 전선·무기 지도에 동기화" : "Sync Final Front to Map"}</button>
          <button type="button" class="btn-chip" id="btn-wg-open-signals">📡 ${isKo ? "이 전선 실시간 징후" : "Live Front Intel"}</button>
          <button type="button" class="btn-chip" id="btn-wg-open-reports">📑 ${isKo ? "관련 국방 리포트" : "Defense Reports"}</button>
          <button type="button" class="btn-chip is-accent" id="btn-wg-ask-ai">✦ ${isKo ? "AI 결과·한국 영향 분석" : "Ask AI Impact Brief"}</button>
        </div>

        ${renderAssumptionsDrawer(scenario, isKo, true)}
      `;
    } else {
      const turn = turns[wgState.turnIndex];
      const phase = isKo ? turn.phase_ko : turn.phase_en;
      const sit = isKo ? turn.situation_ko : turn.situation_en;
      const cue = isKo ? turn.intel_cue_ko : turn.intel_cue_en;
      const weapons = turn.engaged_weapons || [];

      const weaponsHtml = weapons.length
        ? `
          <div class="wg-weapons-strip">
            <span class="wg-weapons-label">🎯 ${isKo ? "이 턴 교전 무기 (클릭 시 지도 사정거리 확인):" : "Engaged Weapons (Click for Map Range):"}</span>
            <div class="wg-weapons-chips">
              ${weapons
                .map(
                  (wid) =>
                    `<button type="button" class="wg-weapon-chip" data-wg-weapon="${escapeHtml(wid)}">${escapeHtml(wid.toUpperCase())}</button>`
                )
                .join("")}
              <button type="button" class="btn-chip is-accent wg-sync-turn-btn" data-wg-sync-turn>🗺️ ${isKo ? "이 턴 전선·무기 전체 동기화" : "Sync All to Map"}</button>
            </div>
          </div>
        `
        : "";

      const choicesHtml = (turn.choices || [])
        .map((ch) => {
          const st = getStanceMeta(ch.stance, isKo);
          const isSelected = wgState.pendingChoice?.id === ch.id;
          const isDimmed = Boolean(wgState.pendingChoice && !isSelected);
          return `
            <button
              type="button"
              class="wg-choice-card ${isSelected ? "is-selected" : ""} ${isDimmed ? "is-dimmed" : ""}"
              data-wg-choice="${escapeHtml(ch.id)}"
            >
              <div class="wg-choice-top">
                <span class="wg-stance-pill ${st.cls}">${escapeHtml(st.label)}</span>
                ${isSelected ? `<span class="wg-selected-tag">✓ ${isKo ? "선택됨" : "SELECTED"}</span>` : ""}
              </div>
              <div class="wg-choice-title">${escapeHtml(isKo ? ch.label_ko : ch.label_en)}</div>
              <p class="wg-choice-rationale">${escapeHtml(isKo ? ch.rationale_ko : ch.rationale_en)}</p>
            </button>
          `;
        })
        .join("");

      let outcomeBoxHtml = "";
      if (wgState.pendingChoice) {
        const eff = wgState.pendingChoice.effects || {};
        const isLastTurn = wgState.turnIndex >= turns.length - 1;
        const nextTurnCode = !isLastTurn ? turns[wgState.turnIndex + 1].code : "";
        outcomeBoxHtml = `
          <div class="wg-outcome-box">
            <div class="wg-outcome-head">
              <span class="wg-outcome-kicker">📌 ${escapeHtml(turn.code)} ${isKo ? "결정 결과 브리핑" : "TURN OUTCOME BRIEF"}</span>
              <div class="wg-outcome-deltas mono">
                <span>WW3 ${formatSigned(eff.ww3_delta, "p")}</span>
                <span>${isKo ? "주도권" : "CTRL"} ${formatSigned(eff.front_control_delta, "%")}</span>
                <span>☢ ${formatSigned(eff.nuclear_risk_delta, "")}</span>
              </div>
            </div>
            <p class="wg-outcome-text">${escapeHtml(isKo ? wgState.pendingChoice.outcome_ko : wgState.pendingChoice.outcome_en)}</p>
            <div class="wg-outcome-actions">
              <button type="button" class="btn-ghost" id="btn-wg-rechoose">${isKo ? "다른 선택지 보기" : "Change Choice"}</button>
              <button type="button" class="btn-chip is-accent" id="btn-wg-next">
                ${isLastTurn ? (isKo ? "최종 사후 보고서 보기 →" : "View Final AAR →") : (isKo ? `다음 턴 (${nextTurnCode}) 진행 →` : `Proceed to ${nextTurnCode} →`)}
              </button>
            </div>
          </div>
        `;
      }

      mainBodyHtml = `
        <div class="wg-turn-card">
          <div class="wg-turn-head">
            <span class="wg-turn-pill mono">${escapeHtml(turn.code)}</span>
            <h3 class="wg-turn-title">${escapeHtml(phase)}</h3>
          </div>
          <p class="wg-turn-situation">${escapeHtml(sit)}</p>
          <div class="wg-intel-cue">
            <span class="wg-cue-tag">📡 INTEL</span>
            <span>${escapeHtml(cue)}</span>
          </div>
          ${weaponsHtml}
        </div>

        <div class="wg-choices-section">
          <div class="wg-subhead">${isKo ? "전략 의사결정 선택 (1개 선택)" : "Choose Strategic Response"}</div>
          <div class="wg-choices-grid">${choicesHtml}</div>
          ${outcomeBoxHtml}
        </div>

        ${renderAssumptionsDrawer(scenario, isKo, false)}
      `;
    }

    root.innerHTML = `
      <div class="wg-session">
        <div class="wg-session-topbar">
          <div class="wg-session-title-wrap">
            <button type="button" class="btn-ghost wg-back-btn" id="btn-wg-lobby">← ${isKo ? "시나리오 목록" : "All Scenarios"}</button>
            <span class="wg-sc-code mono">${escapeHtml(scenario.code)}</span>
            <strong class="wg-session-title">${escapeHtml(title)}</strong>
          </div>
          <div class="wg-session-controls">
            <button type="button" class="btn-chip is-accent" id="btn-wg-sync-map">🗺️ ${isKo ? "이 턴 지도에 동기화" : "Sync Turn to Map"}</button>
            ${wgState.history.length > 0 || wgState.pendingChoice || wgState.completed ? `<button type="button" class="btn-ghost" id="btn-wg-undo">↩ ${isKo ? "이전 턴" : "Undo"}</button>` : ""}
            <button type="button" class="btn-ghost" id="btn-wg-restart">↺ ${isKo ? "처음부터" : "Restart"}</button>
          </div>
        </div>

        <div class="wg-stepper" aria-label="Wargame timeline">${stepperHtml}</div>

        ${renderTelemetryHud(metrics, isKo)}
        ${!wgState.completed ? renderStockpilePanel(metrics, isKo, false) : ""}

        ${mainBodyHtml}
      </div>
    `;

    el("btn-wg-lobby")?.addEventListener("click", exitToLobby);
    el("btn-wg-undo")?.addEventListener("click", stepBackTurn);
    el("btn-wg-restart")?.addEventListener("click", () => startScenario(scenario.id));
    el("btn-wg-sync-map")?.addEventListener("click", () => triggerMapSync(wgState.completed));
    root.querySelector("[data-wg-sync-turn]")?.addEventListener("click", () => triggerMapSync(false));

    root.querySelectorAll("[data-wg-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const turn = turns[wgState.turnIndex];
        const chosen = (turn?.choices || []).find((c) => c.id === btn.dataset.wgChoice);
        if (!chosen) return;
        wgState.pendingChoice = chosen;
        render();
      });
    });

    el("btn-wg-rechoose")?.addEventListener("click", () => {
      wgState.pendingChoice = null;
      render();
    });

    el("btn-wg-next")?.addEventListener("click", () => {
      if (!wgState.pendingChoice) return;
      const turn = turns[wgState.turnIndex];
      wgState.history.push({
        turnIndex: wgState.turnIndex,
        turnCode: turn.code,
        choice: wgState.pendingChoice,
      });
      wgState.pendingChoice = null;
      if (wgState.turnIndex >= turns.length - 1) {
        wgState.completed = true;
        saveSession();
        const finalMetrics = computeCurrentMetrics(scenario);
        const finalEnding = resolveEnding(scenario, finalMetrics);
        submitWargameAar(scenario, finalMetrics, finalEnding);
      } else {
        wgState.turnIndex += 1;
        saveSession();
        render();
      }
      el("wargame-root")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    root.querySelectorAll("[data-wg-weapon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.wgWeapon;
        if (!wid) return;
        const turn = turns[wgState.turnIndex];
        const meta = {
          title: `${isKo ? scenario.title_ko : scenario.title_en} (${turn?.code || ""})`,
          source: "Strategic Wargame",
          url: "",
        };
        (window.WW3Loader?.ensureMapModule?.() || Promise.resolve()).then(() => {
          window.WW3Map?.openWeaponFromIntel?.([wid], meta);
        });
      });
    });

    if (wgState.completed) {
      const ending = resolveEnding(scenario, metrics);
      el("btn-wg-aar-login")?.addEventListener("click", () => {
        (window.WW3Loader?.ensureCommunityModule?.() || Promise.resolve()).then(() => {
          window.WW3Auth?.openAuthModal?.();
        });
      });
      el("btn-wg-aar-retry")?.addEventListener("click", () => {
        submitWargameAar(scenario, metrics, ending, wgState.aarStatus?.payload || null);
      });
      el("btn-wg-replay")?.addEventListener("click", () => startScenario(scenario.id));
      el("btn-wg-copy")?.addEventListener("click", async (e) => {
        const text = buildShareReportText(scenario, metrics, ending, isKo);
        const btn = e.currentTarget;
        const orig = btn.textContent;
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = isKo ? "✓ 리포트 복사됨!" : "✓ Copied!";
          window.WW3App?.showToast?.(isKo ? "워게임 AAR 리포트 복사됨" : "Wargame AAR copied", "ok");
        } catch {
          btn.textContent = isKo ? "복사 실패" : "Failed";
          window.WW3App?.showToast?.(isKo ? "복사 실패" : "Copy failed", "warn");
        }
        window.setTimeout(() => {
          btn.textContent = orig;
        }, 1600);
      });
      el("btn-wg-share-comm")?.addEventListener("click", () => {
        const titleTxt = isKo
          ? `[워게임 결과] ${scenario.title_ko} → ${ending.title_ko} (지수 ${metrics.ww3Score.toFixed(1)} · DEFCON ${metrics.defcon})`
          : `[Wargame AAR] ${scenario.title_en} → ${ending.title_en} (Index ${metrics.ww3Score.toFixed(1)} · DEFCON ${metrics.defcon})`;
        (window.WW3Loader?.ensureCommunityModule?.() || Promise.resolve()).then(() => window.dispatchEvent(
          new CustomEvent("ww3:citesignal", {
            detail: {
              title: titleTxt,
              url: "",
              source: isKo ? "전략 워게임" : "Strategic Wargame",
              theater: scenario.theater_code || "GLOBAL",
            },
          })
        ));
      });
      el("btn-wg-open-map")?.addEventListener("click", () => {
        triggerMapSync(true);
      });
      el("btn-wg-open-signals")?.addEventListener("click", () => {
        window.WW3App?.openSignalsTheater?.(scenario.theater_code || "GLOBAL");
      });
      el("btn-wg-open-reports")?.addEventListener("click", () => {
        window.WW3App?.openReportsTheater?.(scenario.theater_code || "GLOBAL");
      });
      el("btn-wg-ask-ai")?.addEventListener("click", () => {
        const scTitle = isKo ? scenario.title_ko : scenario.title_en;
        const endTitle = isKo ? ending.title_ko : ending.title_en;
        const prompt = isKo
          ? `[워게임 AAR · ${scTitle}] 최종 결과 "${endTitle}" (위험 지수 ${metrics.ww3Score.toFixed(1)}% · DEFCON ${metrics.defcon}) 시나리오가 현실화할 경우 한국 안보·에너지·방산 시장 및 민간 대비 핵심 영향을 3줄로 브리핑해줘.`
          : `[Wargame AAR · ${scTitle}] If the outcome "${endTitle}" (Index ${metrics.ww3Score.toFixed(1)}% · DEFCON ${metrics.defcon}) materializes, brief the top 3 strategic, war-market, and civilian preparedness implications.`;
        window.WW3App?.askAiAnalyst?.(prompt);
      });
    }
  }

  function render() {
    applyModeVisibility();
    const root = el("wargame-root");
    if (!root || wgState.mode !== "wargame") return;
    const isKo = getLang() === "ko";

    if (wgState.loading) {
      root.innerHTML = `<div class="wg-loading">${isKo ? "공개 연구 기반 워게임 시나리오를 불러오는 중..." : "Loading research-grounded wargame scenarios..."}</div>`;
      return;
    }
    if (wgState.loadError) {
      root.innerHTML = `<div class="wg-loading">${isKo ? "시나리오 로드 실패:" : "Failed to load scenarios:"} ${escapeHtml(wgState.loadError)}</div>`;
      return;
    }
    if (!wgState.loaded) {
      ensureLoaded();
      return;
    }

    const active = getActiveScenario();
    if (!active) {
      renderLobby(root);
    } else {
      renderTurnView(root, active);
    }
  }

  function bindModeControls() {
    document.querySelectorAll("[data-sim-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setMode(btn.dataset.simMode));
    });
  }

  function init() {
    bindModeControls();
    applyModeVisibility();

    window.addEventListener("ww3:tabchange", (e) => {
      if (e.detail?.tab === "simulator") {
        applyModeVisibility();
        if (wgState.mode === "wargame") {
          ensureLoaded().then(() => render());
        }
      }
    });

    window.addEventListener("ww3:statechange", () => {
      applyModeVisibility();
      if (wgState.loaded && wgState.mode === "wargame") {
        render();
      }
    });

    window.addEventListener("ww3:authchange", (e) => {
      const isAuthed = Boolean(e?.detail?.user || window.WW3Auth?.getState?.()?.user);
      if (isAuthed && wgState.completed && wgState.aarStatus?.state === "guest") {
        const active = getActiveScenario();
        if (active) {
          const m = computeCurrentMetrics(active);
          const end = resolveEnding(active, m);
          submitWargameAar(active, m, end, wgState.aarStatus.payload || null);
        }
      }
    });

    window.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
      const simPanel = el("tab-simulator");
      if (!simPanel || simPanel.classList.contains("is-hidden") || wgState.mode !== "wargame") return;
      if (!wgState.activeScenarioId || wgState.completed) return;
      const sc = getActiveScenario();
      const turn = sc?.turns?.[wgState.turnIndex];
      if (!turn) return;
      if (e.key >= "1" && e.key <= "3") {
        const choice = (turn.choices || [])[Number(e.key) - 1];
        if (choice) {
          e.preventDefault();
          e.stopImmediatePropagation();
          wgState.pendingChoice = choice;
          render();
        }
      } else if (e.key === "Enter" && wgState.pendingChoice) {
        e.preventDefault();
        el("btn-wg-next")?.click();
      }
    }, true);

    const params = new URLSearchParams(window.location.search);
    if ((params.get("tab") === "simulator" || !el("tab-simulator")?.classList.contains("is-hidden")) && wgState.mode === "wargame") {
      ensureLoaded();
    }
  }

  window.WW3Wargame = {
    setMode,
    startScenario,
    render,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
