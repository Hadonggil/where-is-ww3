(() => {
  const DATA_URL = "./data/tension.json";
  const THEME_KEY = "ww3-theme";

  const THEATER_LABELS = {
    "ME-HORMUZ": "중동 · 호르무즈",
    "EU-EAST": "동유럽",
    "CYBER-GRID": "사이버 · 인프라",
    "KR-DMZ": "한반도",
    "EA-STRAIT": "동아시아",
    GLOBAL: "글로벌",
  };

  const IMPACT_LABELS = {
    HIGH: "높음",
    MED: "보통",
    LOW: "낮음",
  };

  const CHANNEL_LABELS = {
    "CH-01": "외신",
    "CH-02": "시장",
    "CH-03": "OSINT",
    "CH-04": "유튜브·트렌드",
  };

  const CHANNEL_STATUS_LABELS = {
    SPIKE: "급등 감지",
    ACTIVE: "정상 수집",
    NOMINAL: "기준선 유지",
    DEGRADED: "일부 지연",
  };

  const state = {
    data: null,
    activeTab: "overview",
    selectedScenarios: new Set(),
    customScenarios: [],
    activeMarkerId: "ukraine_2022",
    signalFilter: "ALL",
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function formatSigned(val, suffix = "") {
    const sign = val > 0 ? "+" : "";
    return `${sign}${val.toFixed(1)}${suffix}`;
  }

  function formatTimestamp(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}.${mm}.${dd} ${hh}:${min}`;
  }

  function applyTheme(theme) {
    const resolved = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    localStorage.setItem(THEME_KEY, resolved);
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeVal === resolved);
    });
    if (state.data) {
      renderTrendSparkline();
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    applyTheme(saved === "dark" ? "dark" : "light");
  }

  function syncUrlState() {
    const params = new URLSearchParams();
    if (state.activeTab && state.activeTab !== "overview") {
      params.set("tab", state.activeTab);
    }
    if (state.selectedScenarios.size > 0) {
      params.set("s", Array.from(state.selectedScenarios).join(","));
    }
    if (state.customScenarios.length > 0) {
      const encoded = state.customScenarios
        .map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}`)
        .join(";");
      params.set("c", encoded);
    }
    const qs = params.toString();
    const target = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", target);
  }

  function buildShareUrl() {
    const params = new URLSearchParams();
    params.set("tab", "simulator");
    if (state.selectedScenarios.size > 0) {
      params.set("s", Array.from(state.selectedScenarios).join(","));
    }
    if (state.customScenarios.length > 0) {
      const encoded = state.customScenarios
        .map((c) => `${c.id}|${c.title}|${c.delta}|${c.selected ? 1 : 0}`)
        .join(";");
      params.set("c", encoded);
    }
    return `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  }

  function buildShareSummaryText() {
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const projScore = clamp(baseScore + simDelta, 0, 100);
    const selectedTitles = [
      ...state.data.what_if_scenarios
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => sc.title),
      ...state.customScenarios.filter((c) => c.selected).map((c) => c.title),
    ];
    const scenarioText = selectedTitles.length > 0 ? selectedTitles.join(" + ") : "기본 현황";
    return `[WHERE IS WW3?] ${scenarioText} 시나리오 적용 시 위기 지수 ${baseScore.toFixed(1)}% → ${projScore.toFixed(1)}% (${formatSigned(simDelta, "p")})\n${buildShareUrl()}`;
  }

  function downloadShareCardPng() {
    if (!state.data) return;
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const projScore = clamp(baseScore + simDelta, 0, 100);
    const styles = getComputedStyle(document.documentElement);
    const bg = styles.getPropertyValue("--bg").trim() || "#f6f5f1";
    const surface = styles.getPropertyValue("--surface").trim() || "#ffffff";
    const line = styles.getPropertyValue("--line").trim() || "#dfdcd3";
    const text = styles.getPropertyValue("--text").trim() || "#181817";
    const muted = styles.getPropertyValue("--text-muted").trim() || "#5d5c56";
    const accent = styles.getPropertyValue("--accent").trim() || "#b92b27";

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.fillStyle = surface;
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.fillRect(48, 48, 1104, 534);
    ctx.strokeRect(48, 48, 1104, 534);

    ctx.fillStyle = muted;
    ctx.font = "600 20px 'IBM Plex Sans KR', sans-serif";
    ctx.fillText("WHERE IS WW3? · WHAT-IF SCENARIO CARD", 92, 108);

    ctx.fillStyle = text;
    ctx.font = "700 84px 'IBM Plex Mono', monospace";
    ctx.fillText(`${projScore.toFixed(1)}%`, 92, 232);

    ctx.fillStyle = accent;
    ctx.font = "600 30px 'IBM Plex Mono', monospace";
    ctx.fillText(
      `현재 ${baseScore.toFixed(1)}%  (${formatSigned(simDelta, "p")})`,
      92,
      284
    );

    // Scale bar
    ctx.fillStyle = line;
    ctx.fillRect(92, 326, 1016, 18);
    ctx.fillStyle = accent;
    ctx.fillRect(92, 326, (1016 * projScore) / 100, 18);

    const activeTitles = [
      ...state.data.what_if_scenarios
        .filter((sc) => state.selectedScenarios.has(sc.id))
        .map((sc) => `${sc.title} (${formatSigned(sc.delta, "p")})`),
      ...state.customScenarios
        .filter((c) => c.selected)
        .map((c) => `${c.title} (${formatSigned(c.delta, "p")})`),
    ];

    ctx.fillStyle = text;
    ctx.font = "600 22px 'IBM Plex Sans KR', sans-serif";
    ctx.fillText(
      activeTitles.length > 0 ? "적용 시나리오:" : "적용 시나리오: 기본 현황",
      92,
      398
    );

    ctx.fillStyle = muted;
    ctx.font = "400 20px 'IBM Plex Sans KR', sans-serif";
    activeTitles.slice(0, 4).forEach((lineText, idx) => {
      ctx.fillText(`• ${lineText}`, 92, 438 + idx * 32);
    });

    ctx.fillStyle = muted;
    ctx.font = "400 16px 'IBM Plex Mono', monospace";
    ctx.fillText(
      `UPDATED ${formatTimestamp(state.data.updated_at)} · 참고용 상대 긴장도 지표`,
      92,
      548
    );

    const link = document.createElement("a");
    link.download = `ww3-what-if-${projScore.toFixed(1)}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  async function copyWithFeedback(buttonEl, text, copiedLabel = "복사됨") {
    const original = buttonEl.textContent;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(area);
    }

    buttonEl.textContent = copied ? copiedLabel : "복사 실패";
    if (copied) buttonEl.classList.add("is-copied");
    window.setTimeout(() => {
      buttonEl.textContent = original;
      buttonEl.classList.remove("is-copied");
    }, 1800);
  }

  function switchTab(tabName, updateUrl = true) {
    const allowed = new Set(["overview", "theaters", "simulator", "signals"]);
    const resolved = allowed.has(tabName) ? tabName : "overview";
    state.activeTab = resolved;
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === resolved;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.id !== `tab-${resolved}`);
    });
    if (updateUrl) {
      syncUrlState();
    }
  }

  function getSimulatedDelta() {
    if (!state.data) return 0;
    let delta = 0;
    for (const sc of state.data.what_if_scenarios) {
      if (state.selectedScenarios.has(sc.id)) {
        delta += sc.delta;
      }
    }
    for (const c of state.customScenarios) {
      if (c.selected) {
        delta += c.delta;
      }
    }
    return delta;
  }

  function getTheaterScenarioBoost(theaterId) {
    if (!state.data) return 0;
    let boost = 0;
    for (const sc of state.data.what_if_scenarios) {
      if (state.selectedScenarios.has(sc.id) && sc.theater_id === theaterId) {
        boost += sc.delta;
      }
    }
    return boost;
  }

  function renderHeader() {
    const { mode, updated_at: updatedAt, signals } = state.data;
    const modeEl = el("data-mode");
    const modeLabel = mode === "live" ? "실시간" : mode === "partial" ? "부분 수집" : "목업";
    modeEl.textContent = modeLabel;
    modeEl.className = `mode-pill ${mode === "live" ? "is-live" : ""}`;
    el("updated-at").textContent = `${formatTimestamp(updatedAt)} 기준`;
    el("signal-count-badge").textContent = String((signals || []).length);
    el("quick-signals-desc").textContent = `수집된 최신 뉴스·시장 징후 ${(signals || []).length}건 확인`;
  }

  function renderOverview() {
    const { overall } = state.data;
    const baseScore = clamp(overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const activeCount = state.selectedScenarios.size + state.customScenarios.filter((c) => c.selected).length;
    const hasSim = activeCount > 0;
    const simScore = clamp(baseScore + simDelta, 0, 100);

    el("current-score").textContent = baseScore.toFixed(1);
    el("overall-label").textContent = overall.label;
    el("overall-briefing").textContent = overall.briefing;

    const delta24 = el("delta-24h");
    delta24.textContent = `24시간 ${formatSigned(overall.delta_24h, "p")}`;
    delta24.className = `delta-pill ${overall.delta_24h >= 0 ? "is-up" : "is-down"}`;

    el("delta-7d").textContent = `7일 변동 ${formatSigned(overall.delta_7d, "p")}`;

    el("scale-fill").style.width = `${baseScore}%`;
    el("needle-current").style.left = `${baseScore}%`;

    const simBanner = el("overview-sim-banner");
    const simFill = el("scale-sim-fill");
    const simNeedle = el("needle-sim");

    if (hasSim) {
      simBanner.classList.remove("is-hidden");
      simFill.classList.remove("is-hidden");
      simNeedle.classList.remove("is-hidden");
      el("overview-sim-score").textContent = `${simScore.toFixed(1)}% (${formatSigned(simDelta, "p")})`;
      simFill.style.width = `${simScore}%`;
      simNeedle.style.left = `${simScore}%`;
    } else {
      simBanner.classList.add("is-hidden");
      simFill.classList.add("is-hidden");
      simNeedle.classList.add("is-hidden");
    }
  }

  function renderMarkers() {
    const markers = state.data.historical_markers || [];
    const pinWrap = el("scale-markers");
    const pillsWrap = el("marker-pills");
    pinWrap.innerHTML = "";
    pillsWrap.innerHTML = "";

    for (const marker of markers) {
      const isActive = marker.id === state.activeMarkerId;

      const pin = document.createElement("div");
      pin.className = `scale-pin ${isActive ? "is-active" : ""}`;
      pin.style.left = `${clamp(marker.score, 0, 100)}%`;
      pin.dataset.year = String(marker.year);
      pin.title = `${marker.year} ${marker.label} (${marker.score}%)`;
      pin.addEventListener("click", () => {
        state.activeMarkerId = marker.id;
        renderMarkers();
      });
      pinWrap.appendChild(pin);

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = `marker-pill ${isActive ? "is-active" : ""}`;
      pill.textContent = `${marker.year} ${marker.label} (${marker.score}%)`;
      pill.addEventListener("click", () => {
        state.activeMarkerId = marker.id;
        renderMarkers();
      });
      pillsWrap.appendChild(pill);
    }

    const active = markers.find((m) => m.id === state.activeMarkerId) || markers[0];
    if (active) {
      const gap = state.data.overall.score - active.score;
      const gapText =
        gap >= 0
          ? `현재 지수가 당시 기준보다 +${gap.toFixed(1)}p 높습니다`
          : `당시 기준보다 ${Math.abs(gap).toFixed(1)}p 낮습니다`;
      el("marker-detail-title").textContent = `${active.year} · ${active.label}`;
      el("marker-detail-gap").textContent = gapText;
      el("marker-detail-note").textContent = active.note;
    }
  }

  function renderTrendSparkline() {
    const svg = el("trend-svg");
    const history = state.data.history || [];
    if (history.length < 2) {
      svg.innerHTML = "";
      return;
    }

    const styles = getComputedStyle(document.documentElement);
    const gridColor = styles.getPropertyValue("--chart-grid").trim() || "#e7e4dc";
    const lineColor = styles.getPropertyValue("--accent").trim() || "#b92b27";
    const textColor = styles.getPropertyValue("--text-dim").trim() || "#8a8880";
    const dotColor = styles.getPropertyValue("--text").trim() || "#181817";

    const w = 760;
    const h = 120;
    const padX = 16;
    const padY = 22;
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
      <polyline fill="none" stroke="${lineColor}" stroke-width="2" points="${polyline}" />
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4" fill="${dotColor}" />
      <text x="${padX}" y="15" fill="${textColor}" font-family="IBM Plex Mono, monospace" font-size="11">${first.date.slice(5)} (${first.score.toFixed(1)}%)</text>
      <text x="${w - padX}" y="15" text-anchor="end" fill="${dotColor}" font-family="IBM Plex Mono, monospace" font-size="11">${last.date.slice(5)} (${last.score.toFixed(1)}%)</text>
    `;
  }

  function renderTheatersAndChannels() {
    const theaterEl = el("theater-list");
    theaterEl.innerHTML = "";

    for (const th of state.data.theaters) {
      const boost = getTheaterScenarioBoost(th.id);
      const effective = clamp(th.score + boost, 0, 100);
      const boostNote = boost !== 0 ? ` → 가상 ${effective.toFixed(1)}%` : "";

      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(th.name)}</span>
          <span class="row-metric">${th.score.toFixed(1)}% (${formatSigned(th.delta_24h, "p")})${boostNote}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${effective >= 75 ? "is-high" : ""}" style="width: ${effective}%"></div>
        </div>
        <div class="row-desc">${escapeHtml(th.status)}</div>
      `;
      theaterEl.appendChild(row);
    }

    const channelEl = el("channel-list");
    channelEl.innerHTML = "";

    for (const ch of state.data.channels) {
      const statusLabel = CHANNEL_STATUS_LABELS[ch.status] || ch.status;
      const badgeClass = ch.status === "SPIKE" ? "is-spike" : ch.status === "ACTIVE" ? "is-ok" : "";
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(ch.name)}</span>
          <span class="row-metric">${ch.score.toFixed(1)}% (${formatSigned(ch.delta_24h, "p")})</span>
        </div>
        <div class="channel-meta-row">
          <span>${escapeHtml(ch.source_hint)} · 가중치 ${Math.round(ch.weight * 100)}%</span>
          <span class="status-badge ${badgeClass}">${escapeHtml(statusLabel)}</span>
        </div>
      `;
      channelEl.appendChild(row);
    }
  }

  function renderSimulator() {
    const baseScore = clamp(state.data.overall.score, 0, 100);
    const simDelta = getSimulatedDelta();
    const projScore = clamp(baseScore + simDelta, 0, 100);
    const activeCount = state.selectedScenarios.size + state.customScenarios.filter((c) => c.selected).length;

    el("sim-base-val").textContent = `${baseScore.toFixed(1)}%`;
    el("sim-proj-val").textContent = `${projScore.toFixed(1)}%`;
    el("sim-active-count").textContent = `${activeCount}개 선택됨`;

    const diffBadge = el("sim-diff-badge");
    diffBadge.textContent = formatSigned(simDelta, "p");
    diffBadge.className = `delta-pill ${simDelta > 0 ? "is-up" : simDelta < 0 ? "is-down" : ""}`;

    const listEl = el("scenario-list");
    listEl.innerHTML = "";

    for (const sc of state.data.what_if_scenarios) {
      const checked = state.selectedScenarios.has(sc.id);
      const isNeg = sc.delta < 0;

      const label = document.createElement("label");
      label.className = "scenario-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "scenario-check";
      checkbox.checked = checked;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          state.selectedScenarios.add(sc.id);
        } else {
          state.selectedScenarios.delete(sc.id);
        }
        renderOverview();
        renderTheatersAndChannels();
        renderSimulator();
        syncUrlState();
      });

      const body = document.createElement("div");
      body.className = "scenario-body";
      body.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(sc.title)}</span>
          <span class="scenario-delta ${isNeg ? "is-neg" : "is-pos"}">${formatSigned(sc.delta, "p")}</span>
        </div>
        <div class="row-desc">${escapeHtml(sc.rationale)}</div>
      `;

      label.appendChild(checkbox);
      label.appendChild(body);
      listEl.appendChild(label);
    }

    for (const custom of state.customScenarios) {
      const isNeg = custom.delta < 0;
      const row = document.createElement("div");
      row.className = "scenario-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "scenario-check";
      checkbox.checked = custom.selected;
      checkbox.addEventListener("change", () => {
        custom.selected = checkbox.checked;
        renderOverview();
        renderTheatersAndChannels();
        renderSimulator();
        syncUrlState();
      });

      const body = document.createElement("div");
      body.className = "scenario-body";
      body.innerHTML = `
        <div class="row-top">
          <span class="row-title">${escapeHtml(custom.title)}<span class="custom-tag">사용자 추가</span></span>
          <span class="scenario-delta ${isNeg ? "is-neg" : "is-pos"}">${formatSigned(custom.delta, "p")}</span>
        </div>
        <div class="row-desc">URL에 포함되어 함께 공유됩니다 · <button class="link-btn" data-remove-custom="${escapeHtml(custom.id)}" type="button">삭제</button></div>
      `;

      row.appendChild(checkbox);
      row.appendChild(body);
      listEl.appendChild(row);
    }

    listEl.querySelectorAll("[data-remove-custom]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        const cid = btn.dataset.removeCustom;
        state.customScenarios = state.customScenarios.filter((c) => c.id !== cid);
        renderOverview();
        renderTheatersAndChannels();
        renderSimulator();
        syncUrlState();
      });
    });
  }

  function renderSignals() {
    const listEl = el("signal-list");
    listEl.innerHTML = "";

    const filtered = (state.data.signals || []).filter((sig) =>
      state.signalFilter === "ALL" ? true : sig.impact === state.signalFilter
    );

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="list-row"><span class="row-desc">해당 조건의 징후가 없습니다.</span></div>`;
      return;
    }

    for (const sig of filtered) {
      const theaterName = THEATER_LABELS[sig.theater] || sig.theater;
      const channelName = CHANNEL_LABELS[sig.channel] || sig.channel;
      const impactLabel = IMPACT_LABELS[sig.impact] || sig.impact;
      const safeTitle = escapeHtml(sig.title);
      const hasUrl = typeof sig.url === "string" && /^https?:\/\//i.test(sig.url);
      const headlineHtml = hasUrl
        ? `<a class="signal-link" href="${escapeHtml(sig.url)}" target="_blank" rel="noopener noreferrer">${safeTitle}</a>`
        : safeTitle;

      const item = document.createElement("article");
      item.className = "signal-item";
      item.innerHTML = `
        <div class="signal-head">
          <span class="signal-tags">
            <span class="impact-pill ${escapeHtml(sig.impact)}">영향 ${escapeHtml(impactLabel)}</span>
            <span class="channel-pill">${escapeHtml(channelName)}</span>
            <span>${escapeHtml(theaterName)}</span>
            <span>·</span>
            <span>${escapeHtml(sig.source_name)}</span>
          </span>
          <span>${escapeHtml(formatTimestamp(sig.timestamp))} (${escapeHtml(sig.delta_effect)}p)</span>
        </div>
        <div class="signal-headline">${headlineHtml}</div>
        <div class="signal-summary">${escapeHtml(sig.summary)}</div>
      `;
      listEl.appendChild(item);
    }
  }

  function resetSimulation() {
    state.selectedScenarios.clear();
    state.customScenarios.forEach((c) => {
      c.selected = false;
    });
    renderOverview();
    renderTheatersAndChannels();
    renderSimulator();
    syncUrlState();
  }

  function restoreUrlState() {
    const params = new URLSearchParams(window.location.search);
    const rawScenarios = params.get("s");
    if (rawScenarios && state.data) {
      const validIds = new Set((state.data.what_if_scenarios || []).map((sc) => sc.id));
      for (const id of rawScenarios.split(",").map((x) => x.trim()).filter(Boolean)) {
        if (validIds.has(id)) {
          state.selectedScenarios.add(id);
        }
      }
    }
    const rawCustom = params.get("c");
    if (rawCustom) {
      const parsed = [];
      for (const chunk of rawCustom.split(";").slice(0, 5)) {
        const parts = chunk.split("|");
        if (parts.length >= 3) {
          const id = parts[0].trim() || `custom-${parsed.length + 1}`;
          const title = parts[1].trim().slice(0, 60);
          const delta = clamp(Number.parseFloat(parts[2]), -25, 25);
          const selected = parts[3] !== "0";
          if (title && !Number.isNaN(delta)) {
            parsed.push({ id, title, delta, selected });
          }
        }
      }
      state.customScenarios = parsed;
    }
    const requestedTab = params.get("tab");
    if (requestedTab) {
      switchTab(requestedTab, false);
    } else if (state.selectedScenarios.size > 0 || state.customScenarios.some((c) => c.selected)) {
      switchTab("simulator", false);
    }
  }

  function bindEvents() {
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.themeVal));
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.jump));
    });

    el("btn-reset-sim").addEventListener("click", resetSimulation);
    el("btn-overview-reset").addEventListener("click", resetSimulation);
    el("btn-copy-sim-link").addEventListener("click", () => {
      copyWithFeedback(el("btn-copy-sim-link"), buildShareUrl(), "링크 복사됨");
    });
    el("btn-copy-sim-text").addEventListener("click", () => {
      copyWithFeedback(el("btn-copy-sim-text"), buildShareSummaryText(), "요약 복사됨");
    });
    el("btn-download-sim-img").addEventListener("click", downloadShareCardPng);
    el("btn-overview-copy").addEventListener("click", () => {
      copyWithFeedback(el("btn-overview-copy"), buildShareUrl(), "복사됨");
    });

    el("custom-scenario-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleInput = el("custom-scenario-title");
      const deltaInput = el("custom-scenario-delta");
      const title = titleInput.value.trim().slice(0, 60);
      const delta = clamp(Number.parseFloat(deltaInput.value), -25, 25);
      if (!title || Number.isNaN(delta)) return;
      if (state.customScenarios.length >= 5) {
        state.customScenarios.shift();
      }
      state.customScenarios.push({
        id: `c${Date.now().toString(36)}`,
        title,
        delta: Math.round(delta * 10) / 10,
        selected: true,
      });
      titleInput.value = "";
      renderOverview();
      renderTheatersAndChannels();
      renderSimulator();
      syncUrlState();
    });

    document.querySelectorAll(".filter-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        state.signalFilter = btn.dataset.impact || "ALL";
        renderSignals();
      });
    });

    const dialog = el("methodology-dialog");
    el("btn-methodology").addEventListener("click", () => dialog.showModal());
    el("btn-close-modal").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  async function init() {
    initTheme();
    bindEvents();
    try {
      const res = await fetch(DATA_URL, { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      state.data = await res.json();
      restoreUrlState();
      renderHeader();
      renderOverview();
      renderMarkers();
      renderTrendSparkline();
      renderTheatersAndChannels();
      renderSimulator();
      renderSignals();
    } catch (err) {
      el("overall-label").textContent = `데이터 로드 실패 (${err.message})`;
      el("overall-briefing").textContent = "data/tension.json 파일을 읽을 수 없습니다.";
    }
  }

  init();
})();
