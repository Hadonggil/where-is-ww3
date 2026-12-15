/**
 * WHERE IS WW3? — Civilian Readiness Planner, Zero-Cost Baseline, Offline Card & PWA Banner
 * Phase 3: Strict TypeScript bridge mounting the Preact ReadinessPlannerIsland.
 */
import type {
  EmergencyCardData,
  HouseholdProfile,
  OfflineProtocol,
  SavedShelter,
} from "../../types/contracts.d.ts";
import {
  mountReadinessPlannerIsland,
  mountUnifiedHouseholdBar,
} from "../islands/ReadinessPlannerIsland";

interface ZeroCostAction {
  id: string;
  title_en: string;
  title_ko: string;
  desc_en: string;
  desc_ko: string;
  action?: string;
}

interface HazardScenario {
  id: string;
  label_en: string;
  label_ko: string;
}

interface ReadinessPlannerState {
  lang?: string;
  zeroCostDone?: Set<string>;
  prepHazardFilter?: string;
  prepLoadoutPack?: string | null;
  prepPlanner?: HouseholdProfile | null;
  prepHouseholdSize?: number;
  supplies?: unknown;
  offlineProtoTab?: string;
}

interface ReadinessPlannerDeps {
  state?: ReadinessPlannerState;
  el?: (id: string) => HTMLElement | null;
  escapeHtml?: (value: unknown) => string;
  detectDefaultUnit?: () => "metric" | "us";
  normalizeHouseholdProfile?: (raw: unknown, fallbackUnit?: "metric" | "us") => HouseholdProfile;
  showAppToast?: (msg: string, tone?: string) => void;
  copyWithFeedback?: (btn: HTMLElement | null, text: string, feedback: string) => void;
  switchTab?: (tabName: string) => void;
  renderSurvivalPrep?: () => void;
  updateLiveStatusUi?: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

interface ReadinessCatalogGlobal {
  PREP_ZERO_COST_ACTIONS: ZeroCostAction[];
  PREP_HAZARD_SCENARIOS: HazardScenario[];
  OFFLINE_FIRST10_PROTOCOLS: OfflineProtocol[];
}

(() => {
  const PREP_ZERO_COST_KEY = "ww3-prep-zero-cost";
  const PREP_PLANNER_KEY = "ww3-prep-planner";
  const PREP_EMG_CARD_KEY = "ww3-offline-emg-card";
  const PREP_HOUSEHOLD_KEY = "ww3-prep-household";

  let state: ReadinessPlannerState = { lang: "en" };
  let el: (id: string) => HTMLElement | null = (id) => document.getElementById(id);
  let escapeHtml: (v: unknown) => string = (v) => String(v ?? "");
  let detectDefaultUnit: () => "metric" | "us" = () =>
    window.WW3Formatters?.detectDefaultUnit?.() || "metric";
  let normalizeHouseholdProfile: (raw: unknown, fb?: "metric" | "us") => HouseholdProfile = (
    raw,
    fb
  ) =>
    window.WW3Formatters?.normalizeHouseholdProfile?.(raw, fb) || {
      people: 2,
      horizon: 3,
      housing: "apartment",
      unit: "metric",
    };
  let showAppToast: (msg: string, tone?: string) => void = () => {};
  let copyWithFeedback: (btn: HTMLElement | null, text: string, feedback: string) => void = () => {};
  let switchTab: (tabName: string) => void = () => {};
  let renderSurvivalPrep: () => void = () => {};
  let updateLiveStatusUi: () => void = () => {};

  const catalog = (window as unknown as { WW3ReadinessCatalog: ReadinessCatalogGlobal })
    .WW3ReadinessCatalog;
  const PREP_ZERO_COST_ACTIONS = catalog.PREP_ZERO_COST_ACTIONS;
  const PREP_HAZARD_SCENARIOS = catalog.PREP_HAZARD_SCENARIOS;
  const OFFLINE_FIRST10_PROTOCOLS = catalog.OFFLINE_FIRST10_PROTOCOLS;

  function getPrepHazardById(id: string): HazardScenario | null {
    return PREP_HAZARD_SCENARIOS.find((h) => h.id === id) || null;
  }

  function loadZeroCostDoneSet(): Set<string> {
    if (state.zeroCostDone instanceof Set) return state.zeroCostDone;
    try {
      const raw = JSON.parse(localStorage.getItem(PREP_ZERO_COST_KEY) || "[]") as unknown;
      state.zeroCostDone = new Set(Array.isArray(raw) ? raw.map(String) : []);
    } catch {
      state.zeroCostDone = new Set();
    }
    return state.zeroCostDone;
  }

  function saveZeroCostDoneSet(): void {
    try {
      localStorage.setItem(PREP_ZERO_COST_KEY, JSON.stringify(Array.from(loadZeroCostDoneSet())));
    } catch {
      // ignore storage restrictions
    }
  }

  function renderPrepZeroCostSection(): void {
    const host = el("prep-zero-cost-section");
    if (!host) return;
    const isKo = state.lang === "ko";
    const doneSet = loadZeroCostDoneSet();
    const doneCount = PREP_ZERO_COST_ACTIONS.filter((a) => doneSet.has(a.id)).length;
    const total = PREP_ZERO_COST_ACTIONS.length;

    host.innerHTML = `
      <div class="zero-cost-head">
        <div>
          <div class="zero-cost-kicker">${isKo ? "PHASE 01 // 비용 0원 기본 대비 (오늘 당장 시작)" : "PHASE 01 // ZERO-COST BASELINE (START TODAY FOR $0)"}</div>
          <h2 class="zero-cost-title">${isKo ? "물건을 사기 전에 먼저 끝내는 5가지 핵심 준비" : "5 essential steps before you spend a single dollar"}</h2>
          <p class="zero-cost-sub">${isKo ? "전쟁·정전·지진·태풍 어느 상황에서나 당황하지 않게 만드는 가장 효과적인 기본기입니다." : "The highest-impact habits that keep any household calm during blackouts, storms, supply shocks, or conflict."}</p>
        </div>
        <span class="zero-cost-progress">${doneCount} / ${total} ${isKo ? "완료" : "DONE"}</span>
      </div>
      <div class="zero-cost-grid">
        ${PREP_ZERO_COST_ACTIONS.map((act) => {
          const done = doneSet.has(act.id);
          return `
            <article class="zero-cost-card${done ? " is-done" : ""}">
              <label class="zero-cost-check">
                <input type="checkbox" data-zero-cost-id="${escapeHtml(act.id)}" ${done ? "checked" : ""} />
                <span>${escapeHtml(isKo ? act.title_ko : act.title_en)}</span>
              </label>
              <p class="zero-cost-desc">${escapeHtml(isKo ? act.desc_ko : act.desc_en)}</p>
              ${act.action === "shelter" ? `<button type="button" class="zero-cost-action-link" data-zc-open-shelter>${isKo ? "주변 대피소 지도 열기 →" : "Open Nearby Shelters Map →"}</button>` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `;

    host.querySelectorAll<HTMLInputElement>("[data-zero-cost-id]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.dataset.zeroCostId;
        if (!id) return;
        const set = loadZeroCostDoneSet();
        if (cb.checked) set.add(id);
        else set.delete(id);
        saveZeroCostDoneSet();
        renderPrepZeroCostSection();
        renderPrepPlannerSection();
      });
    });

    host.querySelector<HTMLElement>("[data-zc-open-shelter]")?.addEventListener("click", () => {
      document.querySelector<HTMLElement>('[data-prep-view="shelter"]')?.click();
    });
  }

  function renderPrepHazardBar(): void {
    const host = el("prep-hazard-bar");
    if (!host) return;
    const isKo = state.lang === "ko";
    const active = state.prepHazardFilter || "ALL";
    host.innerHTML = PREP_HAZARD_SCENARIOS.map(
      (hz) => `
      <button type="button" class="prep-hazard-chip${active === hz.id ? " is-active" : ""}" data-prep-hazard="${escapeHtml(hz.id)}">
        ${escapeHtml(isKo ? hz.label_ko : hz.label_en)}
      </button>
    `
    ).join("");

    host.querySelectorAll<HTMLElement>("[data-prep-hazard]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.prepHazard || "ALL";
        state.prepHazardFilter = next;
        if (next !== "ALL") state.prepLoadoutPack = null;
        renderSurvivalPrep();
      });
    });
  }

  function loadPlannerState(): HouseholdProfile {
    if (state.prepPlanner) return state.prepPlanner;
    const fallbackUnit = detectDefaultUnit();
    try {
      const saved = JSON.parse(localStorage.getItem(PREP_PLANNER_KEY) || "null") as unknown;
      state.prepPlanner = normalizeHouseholdProfile(saved, fallbackUnit);
    } catch {
      state.prepPlanner = normalizeHouseholdProfile(null, fallbackUnit);
    }
    return state.prepPlanner;
  }

  function savePlannerState(pl: Partial<HouseholdProfile>): HouseholdProfile {
    const normalized = normalizeHouseholdProfile(pl, detectDefaultUnit());
    state.prepPlanner = normalized;
    state.prepHouseholdSize = normalized.people;
    try {
      localStorage.setItem(PREP_PLANNER_KEY, JSON.stringify(normalized));
      localStorage.setItem(PREP_HOUSEHOLD_KEY, String(normalized.people));
    } catch {
      // ignore storage errors
    }
    return normalized;
  }

  function syncHouseholdProfile(patch?: Partial<HouseholdProfile>): void {
    const cur = loadPlannerState();
    savePlannerState({ ...cur, ...(patch || {}) });
    renderUnifiedHouseholdBar();
    renderPrepPlannerSection();
    if (typeof renderSurvivalPrep === "function" && state.supplies) {
      renderSurvivalPrep();
    }
  }

  function loadSavedSheltersForCard(): SavedShelter[] {
    try {
      const raw = JSON.parse(localStorage.getItem("ww3_saved_shelters_v1") || "[]") as unknown;
      return Array.isArray(raw)
        ? (raw as SavedShelter[]).slice(0, 3).filter((s) => Boolean(s && s.name))
        : [];
    } catch {
      return [];
    }
  }

  function formatSavedSheltersLine(list: SavedShelter[]): string {
    return list
      .map((s) => {
        const loc = s.address
          ? s.address
          : Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))
            ? `${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}`
            : "";
        return loc ? `${s.name} (${loc})` : s.name;
      })
      .join(" / ");
  }

  function loadEmergencyCardData(): EmergencyCardData {
    const savedShelters = loadSavedSheltersForCard();
    const autoShelter = savedShelters.length ? formatSavedSheltersLine(savedShelters) : "";
    try {
      const raw = JSON.parse(localStorage.getItem(PREP_EMG_CARD_KEY) || "null") as Record<
        string,
        unknown
      > | null;
      return {
        household: String(raw?.household || ""),
        rallyLocal: String(raw?.rallyLocal || ""),
        rallyFar: String(raw?.rallyFar || ""),
        outContact: String(raw?.outContact || ""),
        shelterNote: String(raw?.shelterNote || autoShelter),
        medicalNote: String(raw?.medicalNote || ""),
      };
    } catch {
      return {
        household: "",
        rallyLocal: "",
        rallyFar: "",
        outContact: "",
        shelterNote: autoShelter,
        medicalNote: "",
      };
    }
  }

  function saveEmergencyCardData(card: EmergencyCardData): void {
    try {
      localStorage.setItem(PREP_EMG_CARD_KEY, JSON.stringify(card));
    } catch {
      // ignore storage errors
    }
  }

  function printOfflineEmergencyCard(
    card: EmergencyCardData,
    planner: HouseholdProfile,
    isKo: boolean
  ): void {
    const win = window.open("", "_blank", "width=760,height=900");
    if (!win) {
      window.print();
      return;
    }
    const horizonLabel =
      planner.horizon === 3
        ? isKo
          ? "72시간 (3일)"
          : "72 Hours (3 Days)"
        : planner.horizon === 14
          ? isKo
            ? "14일 (2주)"
            : "14 Days"
          : isKo
            ? "60일 (2개월)"
            : "60 Days";
    const waterL = planner.horizon === 60 ? planner.people * 14 * 3 : planner.people * planner.horizon * 3;
    const waterGal = (waterL * 0.264172).toFixed(1);
    const waterDisplay = planner.unit === "us" ? `${waterGal} gal (${waterL}L)` : `${waterL}L (${waterGal} gal)`;
    const foodKcal = (planner.people * planner.horizon * 2000).toLocaleString();
    const esc = escapeHtml;
    const saved = loadSavedSheltersForCard();
    const savedHtml = saved.length
      ? `<div class="box" style="margin-bottom:12px"><span class="lbl">${isKo ? "저장된 오프라인 대피소 (GPS 좌표)" : "SAVED OFFLINE SHELTERS (GPS COORDINATES)"}</span><div style="font-size:12px;margin-top:4px">${saved
          .map(
            (s, idx) =>
              `<div><strong>${idx + 1}. ${esc(s.name)}</strong>${s.address ? ` — ${esc(s.address)}` : ""} <span style="font-family:monospace;color:#444">(${Number(s.lat).toFixed(5)}, ${Number(s.lng).toFixed(5)})</span></div>`
          )
          .join("")}</div></div>`
      : "";
    const html = `<!doctype html><html lang="${isKo ? "ko" : "en"}"><head><meta charset="utf-8"><title>${isKo ? "가족 오프라인 비상 카드" : "Family Offline Emergency Card"}</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;color:#111;background:#fff;padding:24px;max-width:680px;margin:0 auto;line-height:1.5}
      .card{border:2px solid #111;border-radius:10px;padding:20px}
      .kicker{font-family:monospace;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#444}
      h1{margin:4px 0 12px;font-size:20px;border-bottom:2px solid #111;padding-bottom:8px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
      .box{border:1px solid #bbb;border-radius:6px;padding:8px 10px}
      .lbl{font-size:10px;font-family:monospace;text-transform:uppercase;color:#555;display:block;margin-bottom:2px}
      .val{font-size:13px;font-weight:700}
      .steps{border-top:1px dashed #999;padding-top:12px;font-size:12px}
      .steps ol{margin:6px 0 0 18px;padding:0}
      .foot{margin-top:14px;font-size:11px;color:#555;display:flex;justify-content:space-between}
      @media print{body{padding:0}.no-print{display:none}}
    </style></head><body>
    <div class="card">
      <div class="kicker">WHERE IS WW3? // ALL-HAZARDS OFFLINE FAMILY CARD</div>
      <h1>${esc(card.household || (isKo ? "우리 가족 비상 프로토콜 카드" : "Household Emergency Protocol Card"))}</h1>
      <div class="grid">
        <div class="box"><span class="lbl">${isKo ? "1차 집결지 (도보권)" : "PRIMARY RALLY POINT (LOCAL)"}</span><span class="val">${esc(card.rallyLocal || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "2차 집결지 (광역)" : "SECONDARY RALLY POINT (OUT-OF-AREA)"}</span><span class="val">${esc(card.rallyFar || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "원거리 비상 연락인" : "OUT-OF-AREA EMERGENCY CONTACT"}</span><span class="val">${esc(card.outContact || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "가까운 대피소 / 지하공간" : "NEAREST SHELTER / BASEMENT"}</span><span class="val">${esc(card.shelterNote || "______________________")}</span></div>
        <div class="box"><span class="lbl">${isKo ? "목표 대비 기준" : "READINESS TARGET"}</span><span class="val">${planner.people}${isKo ? "인" : "P"} · ${esc(horizonLabel)} · ${esc(waterDisplay)} / ${foodKcal} kcal</span></div>
        <div class="box"><span class="lbl">${isKo ? "필수 의료 / 알레르기 메모" : "CRITICAL MEDICAL / ALLERGIES"}</span><span class="val">${esc(card.medicalNote || (isKo ? "특이사항 없음" : "None listed"))}</span></div>
      </div>
      ${savedHtml}
      <div class="steps">
        <strong>${isKo ? "정전 · 통신 두절 시 첫 10분 프로토콜" : "FIRST 10 MINUTES — BLACKOUT / COMMS OUTAGE PROTOCOL"}</strong>
        <ol>
          <li>${isKo ? "당황하지 말고 가족 안전 확인 후, 휴대폰을 저전력·비행기 모드로 전환해 배터리를 보존합니다." : "Stay calm, check household safety, and switch phones to Low Power Mode to preserve battery."}</li>
          <li>${isKo ? "문자(SMS)는 음성 통화보다 복구율이 높습니다. 원거리 비상 연락인에게 위치와 상태만 짧게 보냅니다." : "Use SMS instead of voice calls — text your status and location to your out-of-area contact."}</li>
          <li>${isKo ? "가스·전기 차단 상태를 확인하고, FM 재난 라디오로 공식 안내를 청취합니다." : "Check gas/water shutoffs if shaking or leaks occur, and tune an analog FM/NOAA radio for official alerts."}</li>
          <li>${isKo ? "실내 대기가 안전하면 냉장고 문을 닫아두고(4~24시간 보냉), 대피 명령 시 Go-Bag과 서류 파우치만 들고 1차 집결지로 이동합니다." : "Keep fridge doors closed if sheltering in place; if evacuating, take Go-Bag and document pouch to Primary Rally Point."}</li>
        </ol>
      </div>
      <div class="foot">
        <span>${isKo ? "100% 로컬 생성 · 서버 미저장" : "100% Generated Locally · Zero Server Storage"}</span>
        <span>${isKo ? "준비된 사람은 당황하지 않습니다." : "Prepare calmly — live today with gratitude."}</span>
      </div>
    </div>
    <p class="no-print" style="margin-top:14px;text-align:center"><button onclick="window.print()" style="padding:8px 18px;font-weight:700;cursor:pointer">${isKo ? "인쇄 / PDF 저장" : "Print / Save as PDF"}</button></p>
    </body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function renderUnifiedHouseholdBar(): void {
    const host = el("prep-profile-summary-bar");
    if (!host) return;
    mountUnifiedHouseholdBar(host, {
      isKo: state.lang === "ko",
      profile: loadPlannerState(),
      sheltersCount: loadSavedSheltersForCard().length,
      onSyncProfile: (patch) => syncHouseholdProfile(patch),
      onOpenCrisisMode: () => window.WW3TacticalOps?.openCrisisMode?.(),
    });
  }

  function renderPrepPlannerSection(): void {
    renderUnifiedHouseholdBar();
    const host = el("prep-planner-section");
    if (!host) return;
    const isKo = state.lang === "ko";
    const pl = loadPlannerState();
    const card = loadEmergencyCardData();
    const savedShelters = loadSavedSheltersForCard();
    const doneSet = loadZeroCostDoneSet();
    const zeroDoneCount = PREP_ZERO_COST_ACTIONS.filter((a) => doneSet.has(a.id)).length;

    mountReadinessPlannerIsland(host, {
      isKo,
      profile: pl,
      initialCard: card,
      savedShelters,
      zeroDoneCount,
      zeroTotalCount: PREP_ZERO_COST_ACTIONS.length,
      onSyncProfile: (patch) => syncHouseholdProfile(patch),
      onSaveCard: (nextCard) => saveEmergencyCardData(nextCard),
      onPrintCard: (latest, profile, ko) => printOfflineEmergencyCard(latest, profile, ko),
      onSyncSavedShelters: (latest) => {
        const saved = loadSavedSheltersForCard();
        if (!saved.length) return null;
        const updated: EmergencyCardData = { ...latest, shelterNote: formatSavedSheltersLine(saved) };
        saveEmergencyCardData(updated);
        showAppToast(
          isKo
            ? `저장된 대피소 ${saved.length}곳을 비상 카드에 반영했습니다.`
            : `Synced ${saved.length} saved shelter(s) into your card.`,
          "ok"
        );
        return updated;
      },
      onOpenShelterMap: () => {
        document.querySelector<HTMLElement>('[data-prep-view="shelter"]')?.click();
      },
      onCopyText: (btn, txt, feedback) => copyWithFeedback(btn, txt, feedback),
      onShareWarRoom: (payload) => {
        const comm = window.WW3Community as
          | { openReadinessShare?: (p: { title: string; body: string }) => void }
          | undefined;
        if (comm?.openReadinessShare) {
          comm.openReadinessShare(payload);
        } else {
          switchTab("warroom");
        }
      },
    });
  }

  window.addEventListener("ww3:sheltersaved", () => {
    renderPrepPlannerSection();
  });

  function renderOfflineProtocolsSection(): void {
    const host = el("prep-offline-protocols");
    if (!host) return;
    const isKo = state.lang === "ko";
    const activeId = state.offlineProtoTab || "grid_down";
    const active = OFFLINE_FIRST10_PROTOCOLS.find((p) => p.id === activeId) || OFFLINE_FIRST10_PROTOCOLS[0];
    const steps = isKo ? active.stepsKo : active.stepsEn;

    host.innerHTML = `
      <div class="offline-proto-card">
        <div class="offline-proto-head">
          <div>
            <span class="offline-proto-kicker">${isKo ? "100% OFFLINE POCKET MANUAL // 인터넷 두절 시에도 즉시 열람" : "100% OFFLINE POCKET MANUAL // WORKS WITH ZERO SIGNAL"}</span>
            <h2 class="offline-proto-title">${isKo ? "4대 재난별 '첫 10분' 행동 프로토콜" : "All-Hazards 'First 10 Minutes' Action Protocols"}</h2>
          </div>
          <span class="offline-ready-pill">${isKo ? "✓ 오프라인 내장" : "✓ CACHED OFFLINE"}</span>
        </div>
        <div class="offline-proto-tabs" role="tablist">
          ${OFFLINE_FIRST10_PROTOCOLS.map(
            (p) => `
            <button type="button" role="tab" aria-selected="${p.id === active.id ? "true" : "false"}" class="offline-proto-tab${p.id === active.id ? " is-active" : ""}" data-proto-id="${p.id}">${escapeHtml(isKo ? p.tagKo : p.tagEn)}</button>
          `
          ).join("")}
        </div>
        <div class="offline-proto-body">
          <div class="offline-proto-subhead">
            <h3>${escapeHtml(isKo ? active.titleKo : active.titleEn)}</h3>
            <button type="button" class="btn-ghost" id="btn-copy-offline-proto">${isKo ? "이 수칙 복사" : "Copy Protocol"}</button>
          </div>
          <div class="offline-proto-rule">${escapeHtml(isKo ? active.ruleKo : active.ruleEn)}</div>
          <ol class="offline-proto-list">
            ${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
          </ol>
        </div>
      </div>
    `;

    host.querySelectorAll<HTMLElement>("[data-proto-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.offlineProtoTab = btn.dataset.protoId || "grid_down";
        renderOfflineProtocolsSection();
      });
    });

    const copyBtn = host.querySelector<HTMLElement>("#btn-copy-offline-proto");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const txt =
          `[WHERE IS WW3? — ${isKo ? active.titleKo : active.titleEn}]\n${isKo ? active.ruleKo : active.ruleEn}\n` +
          steps.map((s, i) => `${i + 1}. ${s}`).join("\n");
        copyWithFeedback(copyBtn, txt, isKo ? "복사됨!" : "Copied!");
      });
    }
  }

  function renderOfflineReadyBanner(): void {
    const bar = el("offline-ready-banner");
    if (!bar) return;
    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
    if (!isOffline) {
      bar.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    bar.classList.remove("is-hidden");
    bar.innerHTML = `
      <div class="orb-copy">
        <span class="orb-pill">${isKo ? "오프라인 · 대비 모드" : "OFFLINE · READY MODE"}</span>
        <span class="orb-text">${isKo ? "인터넷 연결이 끊겼습니다. 오프라인에서도 비상 카드·첫 10분 수칙·저장된 대피소·0원 체크리스트를 바로 사용할 수 있습니다." : "No internet connection. Your Offline Card, 10-Min Protocols, Saved Shelters, and $0 Checklist remain available."}</span>
      </div>
      <div class="orb-actions">
        <button type="button" class="btn-chip is-accent" data-orb-jump="protocols">${isKo ? "첫 10분 수칙 →" : "10-Min Manual →"}</button>
        <button type="button" class="btn-chip" data-orb-jump="card">${isKo ? "비상 카드 →" : "Offline Card →"}</button>
        <button type="button" class="btn-chip" data-orb-jump="shelter">${isKo ? "저장된 대피소 →" : "Saved Shelters →"}</button>
      </div>
    `;
    bar.querySelectorAll<HTMLElement>("[data-orb-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.orbJump;
        switchTab("prep");
        window.setTimeout(() => {
          if (target === "shelter") {
            document.querySelector<HTMLElement>('[data-prep-view="shelter"]')?.click();
            return;
          }
          document.querySelector<HTMLElement>('[data-prep-view="kit"]')?.click();
          const scrollId = target === "protocols" ? "prep-offline-protocols" : "prep-planner-section";
          el(scrollId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 100);
      });
    });
  }

  let deferredPwaPrompt: BeforeInstallPromptEvent | null = null;
  function renderPwaInstallBanner(): void {
    const bar = el("pwa-install-banner");
    if (!bar) return;
    const navStandalone = (window.navigator as Navigator & { standalone?: boolean })?.standalone === true;
    const isStandalone =
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navStandalone;
    const dismissed = (() => {
      try {
        return localStorage.getItem("ww3-pwa-install-dismissed") === "1";
      } catch {
        return false;
      }
    })();
    if (!deferredPwaPrompt || isStandalone || dismissed) {
      bar.classList.add("is-hidden");
      return;
    }
    const isKo = state.lang === "ko";
    bar.classList.remove("is-hidden");
    bar.innerHTML = `
      <div class="orb-copy">
        <span class="orb-pill is-pwa">${isKo ? "OFFLINE PWA" : "OFFLINE PWA"}</span>
        <span class="orb-text">${isKo ? "홈 화면에 설치해 두면 정전·통신 두절 시에도 오프라인 비상 카드와 첫 10분 행동 수칙을 바로 열 수 있습니다." : "Install on your home screen so your Offline Emergency Card, Saved Shelters & 10-Min Manual open even when the grid is down."}</span>
      </div>
      <div class="orb-actions">
        <button type="button" class="btn-chip is-accent" id="btn-pwa-install-now">${isKo ? "홈 화면에 설치" : "Install App"}</button>
        <button type="button" class="btn-ghost" id="btn-pwa-install-dismiss" aria-label="${isKo ? "닫기" : "Dismiss"}">×</button>
      </div>
    `;
    bar.querySelector("#btn-pwa-install-now")?.addEventListener("click", async () => {
      if (!deferredPwaPrompt) return;
      try {
        await deferredPwaPrompt.prompt();
        await deferredPwaPrompt.userChoice;
      } catch {
        // ignore prompt errors
      }
      deferredPwaPrompt = null;
      renderPwaInstallBanner();
    });
    bar.querySelector("#btn-pwa-install-dismiss")?.addEventListener("click", () => {
      try {
        localStorage.setItem("ww3-pwa-install-dismissed", "1");
      } catch {
        // ignore storage errors
      }
      renderPwaInstallBanner();
    });
  }

  function initOfflineReadinessStatus(): void {
    const syncOfflineState = () => {
      const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
      document.documentElement.dataset.offline = isOffline ? "1" : "0";
      updateLiveStatusUi();
      renderOfflineReadyBanner();
    };
    window.addEventListener("offline", syncOfflineState);
    window.addEventListener("online", syncOfflineState);
    window.addEventListener("ww3:langchange", () => {
      renderOfflineReadyBanner();
      renderPwaInstallBanner();
    });
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPwaPrompt = e as BeforeInstallPromptEvent;
      renderPwaInstallBanner();
    });
    window.addEventListener("appinstalled", () => {
      deferredPwaPrompt = null;
      renderPwaInstallBanner();
    });
    syncOfflineState();
  }

  function init(deps: ReadinessPlannerDeps = {}): void {
    if (deps.state) state = deps.state;
    if (deps.el) el = deps.el;
    if (deps.escapeHtml) escapeHtml = deps.escapeHtml;
    if (deps.detectDefaultUnit) detectDefaultUnit = deps.detectDefaultUnit;
    if (deps.normalizeHouseholdProfile) normalizeHouseholdProfile = deps.normalizeHouseholdProfile;
    if (deps.showAppToast) showAppToast = deps.showAppToast;
    if (deps.copyWithFeedback) copyWithFeedback = deps.copyWithFeedback;
    if (deps.switchTab) switchTab = deps.switchTab;
    if (deps.renderSurvivalPrep) renderSurvivalPrep = deps.renderSurvivalPrep;
    if (deps.updateLiveStatusUi) updateLiveStatusUi = deps.updateLiveStatusUi;
  }

  (window as unknown as Record<string, unknown>).WW3ReadinessPlanner = {
    init,
    getPrepHazardById,
    loadZeroCostDoneSet,
    saveZeroCostDoneSet,
    renderPrepZeroCostSection,
    renderPrepHazardBar,
    loadPlannerState,
    savePlannerState,
    syncHouseholdProfile,
    renderUnifiedHouseholdBar,
    loadSavedSheltersForCard,
    loadEmergencyCardData,
    saveEmergencyCardData,
    printOfflineEmergencyCard,
    renderPrepPlannerSection,
    renderOfflineProtocolsSection,
    renderOfflineReadyBanner,
    renderPwaInstallBanner,
    initOfflineReadinessStatus,
  };
})();
