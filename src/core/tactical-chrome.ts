/**
 * WHERE IS WW3? — Tactical Audio SFX, Overview Layout Controls, Keyboard Shortcuts & Unified Modal A11y
 * Extracted from app.js into strict TypeScript.
 */

export interface TacticalChromeDeps {
  state: {
    lang: string;
    activeTab: string;
    sfxEnabled: boolean;
    alertsEnabled: boolean;
    overviewMode?: string;
    embassyExpanded?: boolean;
    selectedSignalId?: string;
    selectedReportId?: string;
  };
  sfxStorageKey: string;
  signalUiRef: { visibleIds: string[] };
  el: (id: string) => HTMLElement | null;
  escapeHtml: (value: unknown) => string;
  switchTab: (tab: string, updateUrl?: boolean) => void;
  selectSignalById: (id: string, scrollIntoView?: boolean) => void;
  selectReportById: (id: string, scrollIntoView?: boolean) => void;
  renderEmbassyMonitor: () => void;
}

let deps: TacticalChromeDeps | null = null;
let tacAudioCtx: AudioContext | null = null;

function init(nextDeps: TacticalChromeDeps | Record<string, unknown>): void {
  deps = nextDeps as TacticalChromeDeps;
}

function getTacAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctx = win.AudioContext || win.webkitAudioContext;
  if (!Ctx) return null;
  if (!tacAudioCtx) {
    tacAudioCtx = new Ctx();
  }
  if (tacAudioCtx.state === "suspended") {
    tacAudioCtx.resume().catch(() => {});
  }
  return tacAudioCtx;
}

function playTacSound(type = "click"): void {
  if (!deps?.state?.sfxEnabled) return;
  try {
    const ctx = getTacAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      gainVal: number,
      wave: OscillatorType = "sine",
      endFreq: number | null = null
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(gainVal, now + startOffset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (type === "ping") {
      playTone(1180, 0, 0.14, 0.045, "sine", 980);
      playTone(1480, 0.12, 0.18, 0.032, "sine", 1320);
    } else if (type === "alert") {
      playTone(880, 0, 0.13, 0.055, "triangle");
      playTone(1174, 0.14, 0.19, 0.055, "triangle");
    } else if (type === "defcon") {
      playTone(540, 0, 0.12, 0.06, "sawtooth", 480);
      playTone(540, 0.16, 0.12, 0.06, "sawtooth", 480);
      playTone(720, 0.32, 0.22, 0.065, "sawtooth", 640);
    } else {
      playTone(760, 0, 0.035, 0.025, "triangle", 520);
    }
  } catch {
    // Ignore Web Audio autoplay or device restrictions
  }
}

function updateSfxToggleUi(): void {
  if (!deps) return;
  const { state, el } = deps;
  const btn = el("btn-sfx-toggle");
  const label = el("sfx-toggle-label");
  const iconWrap = el("sfx-toggle-icon");
  if (!btn || !label) return;
  btn.classList.toggle("is-enabled", state.sfxEnabled);
  btn.setAttribute("aria-pressed", String(state.sfxEnabled));
  if (iconWrap) {
    iconWrap.innerHTML = `<svg class="tac-ico"><use href="#${state.sfxEnabled ? "ico-volume" : "ico-mute"}"/></svg>`;
  }
  const isKo = state.lang === "ko";
  label.textContent = state.sfxEnabled
    ? isKo
      ? "전술 음향 ON"
      : "SFX ON"
    : isKo
      ? "전술 음향"
      : "SFX OFF";
}

function toggleTacticalSfx(): void {
  if (!deps) return;
  deps.state.sfxEnabled = !deps.state.sfxEnabled;
  try {
    localStorage.setItem(deps.sfxStorageKey, deps.state.sfxEnabled ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
  updateSfxToggleUi();
  if (deps.state.sfxEnabled) {
    playTacSound("ping");
  }
}

function updateAlertToggleUi(): void {
  if (!deps) return;
  const { state, el } = deps;
  const btn = el("btn-alert-toggle");
  const label = el("alert-toggle-label");
  if (!btn || !label) return;
  btn.classList.toggle("is-enabled", state.alertsEnabled);
  btn.setAttribute("aria-pressed", String(state.alertsEnabled));
  const isKo = state.lang === "ko";
  label.textContent = state.alertsEnabled
    ? isKo
      ? "속보 알림 ON"
      : "ALERTS ON"
    : isKo
      ? "속보 알림"
      : "ALERTS OFF";
}

function syncOverviewLayoutChrome(): void {
  if (!deps || typeof document === "undefined") return;
  const { state, el } = deps;
  const isKo = state.lang === "ko";
  const mode = state.overviewMode === "full" ? "full" : "brief";
  const ov = el("tab-overview");
  const drawer = el("overview-telemetry-drawer") as HTMLDetailsElement | null;
  if (ov) ov.classList.toggle("is-brief-mode", mode === "brief");
  if (drawer) drawer.open = mode === "full";

  document.querySelectorAll<HTMLElement>("[data-ov-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.ovMode === mode);
  });
  const bBrief = el("btn-ov-mode-brief");
  const bFull = el("btn-ov-mode-full");
  const hint = el("ov-mode-hint");
  const dTitle = el("ov-drawer-title");
  const dBadge = el("ov-drawer-badge");
  const tTrend = el("ov-chart-tab-trend");
  const tHist = el("ov-chart-tab-history");

  if (bBrief) bBrief.textContent = isKo ? "간편 브리핑" : "Executive Brief";
  if (bFull) bFull.textContent = isKo ? "전체 텔레메트리" : "Full Telemetry";
  if (hint) {
    hint.textContent =
      mode === "brief"
        ? isKo
          ? "핵심 지수 · 5대 전선 · 상승 원인 TOP 3 · AI 브리핑 요약 뷰"
          : "Focused view: Index · 5 Fronts · Top 3 Drivers · AI Brief"
        : isKo
          ? "14일/역사 차트 · 물리 센서 · J2 10대 지표 · 체감 투표 전체 펼침"
          : "14D/Historical charts, physical sensors, J2 I&W & crowd poll expanded";
  }
  if (dTitle) {
    dTitle.textContent = isKo
      ? "세부 텔레메트리 · 물리 센서 · J2 10대 지표 · 군중 체감 투표"
      : "Deep Telemetry · Physical Sensors · J2 10-Point I&W · Crowd Poll";
  }
  if (dBadge) dBadge.textContent = isKo ? "3개 세부 패널" : "3 Panels";
  if (tTrend) tTrend.textContent = isKo ? "14일 추이" : "14-Day Trajectory";
  if (tHist) tHist.textContent = isKo ? "역사적 위기 비교" : "Historical Comparison";
}

function initOverviewLayoutControls(): void {
  if (!deps || typeof document === "undefined") return;
  const { state, el, renderEmbassyMonitor } = deps;
  let savedMode = "brief";
  try {
    const raw = localStorage.getItem("ww3_overview_mode");
    if (raw === "full" || raw === "brief") savedMode = raw;
  } catch {
    // Ignore storage errors
  }
  state.overviewMode = savedMode;
  syncOverviewLayoutChrome();

  document.querySelectorAll<HTMLElement>("[data-ov-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = btn.dataset.ovMode === "full" ? "full" : "brief";
      state.overviewMode = next;
      state.embassyExpanded = next === "full";
      try {
        localStorage.setItem("ww3_overview_mode", next);
      } catch {
        // Ignore storage errors
      }
      syncOverviewLayoutChrome();
      renderEmbassyMonitor();
    });
  });

  document.querySelectorAll<HTMLElement>("[data-ov-chart]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const key = tab.dataset.ovChart === "history" ? "history" : "trend";
      document.querySelectorAll<HTMLElement>("[data-ov-chart]").forEach((t) => {
        const active = t.dataset.ovChart === key;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", active ? "true" : "false");
      });
      el("ov-chart-pane-trend")?.classList.toggle("is-hidden", key !== "trend");
      el("ov-chart-pane-history")?.classList.toggle("is-hidden", key !== "history");
    });
  });
}

function openKbdShortcutsModal(): void {
  if (!deps || typeof document === "undefined") return;
  const { state, el, escapeHtml } = deps;
  const isKo = state.lang === "ko";
  let dlg = el("kbd-shortcuts-dialog") as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "kbd-shortcuts-dialog";
    dlg.className = "modal modal-kbd";
    dlg.setAttribute("aria-labelledby", "kbd-dialog-title");
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg?.close();
    });
  }
  const rows: Array<[string, string]> = isKo
    ? [
        ["1 – 8", "상단 8개 전술 탭 즉시 전환"],
        ["/", "현재 탭(또는 실시간 징후) 검색창 포커스"],
        ["J / K", "실시간 징후 피드 다음 / 이전 항목 선택 및 도시에 동기화"],
        ["?", "전술 키보드 단축키 치트시트 열기 / 닫기"],
        ["Esc", "검색창 포커스 해제 또는 열린 대화상자 닫기"],
      ]
    : [
        ["1 – 8", "Jump directly across the 8 command tabs"],
        ["/", "Focus search bar (switches to Intel Feed if needed)"],
        ["J / K", "Select next / previous dispatch in Intel Feed & sync Dossier"],
        ["?", "Toggle tactical keyboard shortcuts cheatsheet"],
        ["Esc", "Blur active input or close open dialog"],
      ];
  dlg.innerHTML = `
    <div class="modal-head">
      <h3 id="kbd-dialog-title" class="modal-title">${isKo ? "전술 키보드 단축키" : "Tactical Keyboard Shortcuts"}</h3>
      <button type="button" class="btn-ghost" data-kbd-close="1">${isKo ? "닫기" : "Close"}</button>
    </div>
    <div class="kbd-grid">
      ${rows.map(([k, desc]) => `<div class="kbd-row"><kbd class="kbd-cap">${escapeHtml(k)}</kbd><span>${escapeHtml(desc)}</span></div>`).join("")}
    </div>
  `;
  dlg.querySelector("[data-kbd-close]")?.addEventListener("click", () => dlg?.close());
  if (dlg.open) dlg.close();
  else dlg.showModal();
}

function initTacticalShortcuts(): void {
  if (!deps || typeof document === "undefined") return;
  const { state, signalUiRef, el, switchTab, selectSignalById, selectReportById } = deps;

  document.querySelectorAll<HTMLElement>("[data-intel-sub]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.intelSub === "reports" ? "reports" : "signals";
      switchTab(target, true);
    });
  });

  const TAB_ORDER = ["overview", "prep", "map", "signals", "arsenal", "markets", "simulator", "warroom"];
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const isEditable = Boolean(
      target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
    );
    if (e.key === "Escape") {
      if (isEditable && typeof target?.blur === "function") target.blur();
      const kbdDlg = el("kbd-shortcuts-dialog") as HTMLDialogElement | null;
      if (kbdDlg?.open) kbdDlg.close();
      return;
    }
    if (isEditable) return;

    if (e.key === "?") {
      e.preventDefault();
      openKbdShortcutsModal();
      return;
    }
    if (e.key === "/") {
      e.preventDefault();
      const repSearch = el("reports-search") as HTMLInputElement | null;
      const warSearch = el("warroom-search") as HTMLInputElement | null;
      if (state.activeTab === "reports" && repSearch) {
        repSearch.focus();
        repSearch.select();
      } else if (state.activeTab === "warroom" && warSearch) {
        warSearch.focus();
        warSearch.select();
      } else {
        if (state.activeTab !== "signals") switchTab("signals");
        requestAnimationFrame(() => {
          const input = el("signal-search") as HTMLInputElement | null;
          if (input) {
            input.focus();
            input.select();
          }
        });
      }
      return;
    }
    if (e.key >= "1" && e.key <= "8") {
      const tab = TAB_ORDER[Number(e.key) - 1];
      if (tab) {
        e.preventDefault();
        switchTab(tab);
      }
      return;
    }
    if ((e.key === "j" || e.key === "k") && state.activeTab === "signals" && signalUiRef.visibleIds.length) {
      e.preventDefault();
      const ids = signalUiRef.visibleIds;
      const curIdx = ids.indexOf(String(state.selectedSignalId || ""));
      const nextIdx =
        e.key === "j"
          ? curIdx < 0
            ? 0
            : Math.min(ids.length - 1, curIdx + 1)
          : curIdx <= 0
            ? 0
            : curIdx - 1;
      selectSignalById(ids[nextIdx], true);
    } else if ((e.key === "j" || e.key === "k") && state.activeTab === "reports") {
      const reportsApi = (window as unknown as { WW3Reports?: { getVisibleReportIds?: () => string[] } }).WW3Reports;
      const ids = reportsApi?.getVisibleReportIds?.() || [];
      if (!ids.length) return;
      e.preventDefault();
      const curIdx = ids.indexOf(String(state.selectedReportId || ""));
      const nextIdx =
        e.key === "j"
          ? curIdx < 0
            ? 0
            : Math.min(ids.length - 1, curIdx + 1)
          : curIdx <= 0
            ? 0
            : curIdx - 1;
      selectReportById(ids[nextIdx], true);
    }
  });
}

function initUnifiedModalBehavior(): void {
  if (typeof document === "undefined" || !document.body) return;
  const openerMap = new WeakMap<HTMLDialogElement, HTMLElement>();
  let lastTriggerEl: HTMLElement | null = null;

  const recordTrigger = (e: Event) => {
    const target = e.target;
    if (!target || !(target instanceof Element)) return;
    if (target.closest("dialog.modal[open]")) return;
    const interactive = target.closest<HTMLElement>("button, a, [role='button'], [tabindex], input, select, summary");
    lastTriggerEl = interactive || (target as HTMLElement);
  };
  document.addEventListener("pointerdown", recordTrigger, true);
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") recordTrigger(e);
    },
    true
  );

  const bindDialog = (dlg: HTMLDialogElement) => {
    if (!dlg || dlg.tagName !== "DIALOG" || !dlg.classList.contains("modal")) return;
    if (dlg.dataset.modalUnifiedBound === "1") return;
    dlg.dataset.modalUnifiedBound = "1";

    if (dlg.dataset.arsenalBound !== "1" && dlg.dataset.prepBound !== "1") {
      dlg.addEventListener("click", (e) => {
        if (e.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const inside =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;
        if (!inside) dlg.close();
      });
    }

    dlg.addEventListener("close", () => {
      if (dlg.id === "weapon-dossier-dialog" && dlg.dataset.owner === "arsenal") return;
      const opener = openerMap.get(dlg);
      openerMap.delete(dlg);
      if (opener && opener.isConnected && typeof opener.focus === "function") {
        requestAnimationFrame(() => {
          try {
            opener.focus({ preventScroll: true });
          } catch {
            opener.focus();
          }
        });
      }
    });
  };

  document.querySelectorAll<HTMLDialogElement>("dialog.modal").forEach(bindDialog);

  if (typeof MutationObserver === "function") {
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.attributeName === "open") {
          const dlg = m.target as HTMLDialogElement;
          if (dlg.tagName === "DIALOG" && dlg.classList.contains("modal")) {
            bindDialog(dlg);
            if (dlg.open && !openerMap.has(dlg)) {
              const active = document.activeElement as HTMLElement | null;
              const candidate =
                active && active !== document.body && !dlg.contains(active) ? active : lastTriggerEl;
              if (candidate) openerMap.set(dlg, candidate);
            }
          }
        } else if (m.type === "childList") {
          m.addedNodes.forEach((node) => {
            if (!(node instanceof Element)) return;
            if (node.matches("dialog.modal")) bindDialog(node as HTMLDialogElement);
            node.querySelectorAll?.<HTMLDialogElement>("dialog.modal").forEach(bindDialog);
          });
        }
      }
    });
    obs.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
  }
}

if (typeof window !== "undefined") {
  window.WW3TacticalChrome = {
    init,
    playTacSound,
    updateSfxToggleUi,
    toggleTacticalSfx,
    updateAlertToggleUi,
    syncOverviewLayoutChrome,
    initOverviewLayoutControls,
    openKbdShortcutsModal,
    initTacticalShortcuts,
    initUnifiedModalBehavior,
  };
}

export {};
