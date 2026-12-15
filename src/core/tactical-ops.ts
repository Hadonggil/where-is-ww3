/**
 * WW3 TACTICAL OPS MODULE (Phase 2-1 Crisis Mode + Phase 3-1 Watchlist & Check-In)
 * Independent offline-capable civilian tactical module
 */

import type { TacticalOpsDeps } from "../../types/contracts";

interface EmergencyNumberItem {
  label: string;
  num: string;
}

interface EmergencyNumberGroup {
  regionEn: string;
  regionKo: string;
  items: EmergencyNumberItem[];
}

interface WatchlistTheater {
  id: string;
  zone: string;
  en: string;
  ko: string;
}

const CRISIS_CHECKS_KEY = "ww3_crisis_checks_v1";
const WATCHLIST_KEY = "ww3_region_watchlist_v1";
const CHECKIN_LOC_KEY = "ww3_checkin_loc_v1";

const CRISIS_EMERGENCY_NUMBERS: EmergencyNumberGroup[] = [
  { regionEn: "EU / Pan-Europe", regionKo: "유럽 통합 (EU)", items: [{ label: "Unified", num: "112" }] },
  { regionEn: "Germany (DE)", regionKo: "독일 (DE)", items: [{ label: "Fire/Med", num: "112" }, { label: "Police", num: "110" }] },
  { regionEn: "Poland (PL)", regionKo: "폴란드 (PL)", items: [{ label: "Unified", num: "112" }, { label: "Med", num: "999" }] },
  { regionEn: "Israel (IL)", regionKo: "이스라엘 (IL)", items: [{ label: "Home Front", num: "104" }, { label: "MDA", num: "101" }, { label: "Police", num: "100" }] },
  { regionEn: "UAE / Saudi / Jordan", regionKo: "중동 (UAE·사우디·요르단)", items: [{ label: "UAE/JO", num: "999" }, { label: "KSA", num: "911" }] },
  { regionEn: "South Korea (KR)", regionKo: "대한민국 (KR)", items: [{ label: "Fire/Med", num: "119" }, { label: "Police", num: "112" }] },
  { regionEn: "US / Canada / UK", regionKo: "미국·캐나다·영국", items: [{ label: "US/CA", num: "911" }, { label: "UK", num: "999" }] },
];

const WATCHLIST_THEATERS: WatchlistTheater[] = [
  { id: "EU-EAST", zone: "eastern_europe", en: "Europe / NATO", ko: "유럽 · NATO" },
  { id: "ME-HORMUZ", zone: "middle_east", en: "Middle East", ko: "중동 · 호르무즈" },
  { id: "EA-STRAIT", zone: "east_asia", en: "Indo-Pacific", ko: "인도·태평양" },
  { id: "KR-DMZ", zone: "korean_peninsula", en: "Korea / DMZ", ko: "한반도" },
  { id: "CYBER-GRID", zone: "cyber_infra", en: "Cyber / Grid", ko: "사이버·전력망" },
];

let deps: TacticalOpsDeps | null = null;
let crisisClockTimer: number | null = null;
let crisisActiveHazard = "grid_down";
let checkinActiveStatus = "safe_home";
let keydownBound = false;

const el = (id: string): HTMLElement | null => document.getElementById(id);

function loadCrisisChecks(): Record<string, number[]> {
  try {
    const raw = JSON.parse(localStorage.getItem(CRISIS_CHECKS_KEY) || "{}");
    return raw && typeof raw === "object" ? (raw as Record<string, number[]>) : {};
  } catch {
    return {};
  }
}

function saveCrisisChecks(map: Record<string, number[]>): void {
  try {
    localStorage.setItem(CRISIS_CHECKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadRegionWatchlist(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(WATCHLIST_KEY) || "null");
    if (Array.isArray(raw) && raw.length) {
      return raw.filter((id): id is string => typeof id === "string" && WATCHLIST_THEATERS.some((t) => t.id === id)).slice(0, 3);
    }
  } catch {
    // ignore storage errors
  }
  return ["EU-EAST", "ME-HORMUZ"];
}

function saveRegionWatchlist(list: string[]): void {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list.slice(0, 3)));
  } catch {
    // ignore storage errors
  }
}

function buildSafetyCheckinMessage(statusKey: string, customLoc: string, isKo: boolean): string {
  const now = new Date();
  const stamp = deps?.formatDualClockShort?.(now.toISOString()) || `${now.toISOString().slice(11, 16)}Z`;
  const pl = deps?.loadPlannerState?.() || { people: 2 };
  const locClean = String(customLoc || "").trim();
  const statusMap: Record<string, string> = {
    safe_home: isKo ? "[안전 확인] 현재 자택에서 안전합니다" : "[SAFE CHECK-IN] Safe at home",
    safe_shelter: isKo ? "[안전 확인] 대피소/안전구역에 도착해 안전합니다" : "[SAFE CHECK-IN] Safe at shelter / safe area",
    evacuating: isKo ? "[이동 중] 안전 구역으로 이동 중입니다" : "[STATUS UPDATE] Evacuating / en route to rally point",
  };
  const head = statusMap[statusKey] || statusMap.safe_home;
  const locPart = locClean ? (isKo ? ` · 위치: ${locClean}` : ` · Loc: ${locClean}`) : "";
  const hhPart = isKo ? ` (${pl.people}인 가구)` : ` (${pl.people}P)`;
  return `${head}${hhPart}${locPart} · ${stamp}`;
}

function updateCrisisClock(): void {
  const node = el("crisis-clock-readout");
  if (!node) return;
  const now = new Date();
  const utc = `${now.toISOString().slice(11, 19)}Z`;
  const loc = now.toTimeString().slice(0, 8);
  node.textContent = `${loc} LOCAL · ${utc}`;
}

function closeCrisisMode(): void {
  const host = el("crisis-mode-overlay");
  if (!host) return;
  host.classList.add("is-hidden");
  document.body.classList.remove("is-crisis-blackout");
  if (crisisClockTimer !== null) {
    window.clearInterval(crisisClockTimer);
    crisisClockTimer = null;
  }
}

function openCrisisMode(hazardId?: string): void {
  const host = el("crisis-mode-overlay");
  if (!host || !deps) return;
  if (hazardId) crisisActiveHazard = hazardId;
  host.classList.remove("is-hidden");
  document.body.classList.add("is-crisis-blackout");
  renderCrisisMode();
  updateCrisisClock();
  if (crisisClockTimer !== null) window.clearInterval(crisisClockTimer);
  crisisClockTimer = window.setInterval(updateCrisisClock, 1000);
}

function renderCrisisMode(): void {
  const host = el("crisis-mode-overlay");
  if (!host || host.classList.contains("is-hidden") || !deps) return;
  const {
    escapeHtml,
    getLang,
    getOfflineProtocols,
    loadSavedSheltersForCard,
    loadEmergencyCardData,
    loadPlannerState,
    printOfflineEmergencyCard,
    switchTab,
  } = deps;
  const isKo = getLang() === "ko";
  const isOnline = navigator.onLine !== false;
  const protocols = getOfflineProtocols() || [];
  const proto = protocols.find((p) => p.id === crisisActiveHazard) || protocols[0];
  if (!proto) return;

  const steps = isKo ? proto.stepsKo : proto.stepsEn;
  const checks = loadCrisisChecks();
  const checkedSet = new Set<number>(Array.isArray(checks[proto.id]) ? checks[proto.id] : []);
  const doneCount = steps.filter((_, idx) => checkedSet.has(idx)).length;
  const shelters = loadSavedSheltersForCard();
  const card = loadEmergencyCardData();
  const pl = loadPlannerState();
  const water = pl.unit === "us" ? `${Math.ceil((pl.people * pl.horizon * 3) / 3.785)} gal` : `${pl.people * pl.horizon * 3}L`;
  const houseTxt = pl.housing === "house" ? (isKo ? "단독주택" : "House") : isKo ? "아파트" : "Apt";

  const hazardTabsHtml = protocols
    .map((p) => {
      const active = p.id === proto.id;
      return `<button type="button" class="crisis-hz-btn ${active ? "is-active" : ""}" data-crisis-hz="${p.id}" aria-pressed="${active}">${escapeHtml(isKo ? p.tagKo : p.tagEn)}</button>`;
    })
    .join("");

  const stepsHtml = steps
    .map((txt, idx) => {
      const checked = checkedSet.has(idx);
      return `
        <label class="crisis-step-row ${checked ? "is-done" : ""}">
          <input type="checkbox" data-crisis-step="${idx}" ${checked ? "checked" : ""} />
          <span class="crisis-step-num">0${idx + 1}</span>
          <span class="crisis-step-txt">${escapeHtml(txt)}</span>
        </label>
      `;
    })
    .join("");

  const sheltersHtml = shelters.length
    ? shelters
        .map((s) => {
          const coords =
            Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))
              ? `${Number(s.lat).toFixed(5)}, ${Number(s.lng).toFixed(5)}`
              : "";
          return `
            <div class="crisis-shelter-row">
              <div class="crisis-shelter-info">
                <strong>${escapeHtml(s.name)}</strong>
                <span>${escapeHtml(s.address || coords || "--")}</span>
              </div>
              ${coords ? `<button type="button" class="crisis-mini-btn" data-crisis-copy="${escapeHtml(coords)}">${isKo ? "좌표 복사" : "Copy GPS"}</button>` : ""}
            </div>
          `;
        })
        .join("")
    : `<div class="crisis-empty-box">
          <p>${isKo ? "오프라인 저장된 대피소가 아직 없습니다. 평소 1~3곳을 저장해 두세요." : "No offline shelters saved yet. Save 1–3 nearby refuges before an outage."}</p>
          <button type="button" class="crisis-action-btn" data-crisis-jump="shelter">${isKo ? "주변 대피소 찾아 저장 →" : "Find &amp; Save Shelters →"}</button>
        </div>`;

  const hasCardData = Boolean(card.household || card.rallyLocal || card.rallyFar || card.outContact || card.medicalNote);
  const cardHtml = hasCardData
    ? `<dl class="crisis-card-dl">
          <div><dt>${isKo ? "가구/구성원" : "Household"}</dt><dd>${escapeHtml(card.household || "--")}</dd></div>
          <div><dt>${isKo ? "1차 집결지" : "Primary Rally"}</dt><dd>${escapeHtml(card.rallyLocal || "--")}</dd></div>
          <div><dt>${isKo ? "2차 광역 집결지" : "Secondary Rally"}</dt><dd>${escapeHtml(card.rallyFar || "--")}</dd></div>
          <div><dt>${isKo ? "타지역 비상연락" : "Out-of-Area Contact"}</dt><dd>${escapeHtml(card.outContact || "--")}</dd></div>
          <div><dt>${isKo ? "상비약·의료 메모" : "Medical / Meds"}</dt><dd>${escapeHtml(card.medicalNote || "--")}</dd></div>
        </dl>`
    : `<div class="crisis-empty-box">
          <p>${isKo ? "저장된 가족 비상카드가 없습니다. 기기 로컬에만 안전하게 보관됩니다." : "No local family emergency card saved yet. Stored locally on this device only."}</p>
        </div>`;

  const numbersHtml = CRISIS_EMERGENCY_NUMBERS.map(
    (grp) => `
      <div class="crisis-num-group">
        <span class="crisis-num-region">${escapeHtml(isKo ? grp.regionKo : grp.regionEn)}</span>
        <div class="crisis-num-chips">
          ${grp.items.map((it) => `<a class="crisis-tel-chip" href="tel:${escapeHtml(it.num)}"><strong>${escapeHtml(it.num)}</strong><span>${escapeHtml(it.label)}</span></a>`).join("")}
        </div>
      </div>
    `
  ).join("");

  host.innerHTML = `
      <div class="crisis-shell">
        <header class="crisis-topbar">
          <div class="crisis-top-left">
            <span class="crisis-badge">CRISIS · BLACKOUT MODE</span>
            <span class="crisis-net-pill ${isOnline ? "is-online" : "is-offline"}">${isOnline ? "ONLINE" : isKo ? "OFFLINE · 로컬 캐시" : "OFFLINE · LOCAL CACHE"}</span>
          </div>
          <div class="crisis-top-right">
            <span id="crisis-clock-readout" class="crisis-clock">--:--:--</span>
            <button type="button" id="btn-crisis-exit" class="crisis-exit-btn">${isKo ? "일반 화면 복귀 (ESC)" : "EXIT CRISIS MODE (ESC)"}</button>
          </div>
        </header>

        <div class="crisis-grid">
          <section class="crisis-panel crisis-panel-proto">
            <div class="crisis-panel-head">
              <h2>${escapeHtml(isKo ? "1. 초동 10분 행동 체크리스트" : "1. FIRST 10 MINUTES CHECKLIST")}</h2>
              <div class="crisis-proto-meta">
                <span class="crisis-progress">${doneCount}/${steps.length}</span>
                <button type="button" id="btn-crisis-reset-checks" class="crisis-mini-btn">${isKo ? "초기화" : "Reset"}</button>
              </div>
            </div>
            <div class="crisis-hz-bar" role="group" aria-label="Hazard scenario">${hazardTabsHtml}</div>
            <div class="crisis-golden-rule">${escapeHtml(isKo ? proto.ruleKo : proto.ruleEn)}</div>
            <div class="crisis-steps-list">${stepsHtml}</div>
          </section>

          <div class="crisis-side-stack">
            <section class="crisis-panel">
              <div class="crisis-panel-head">
                <h2>${escapeHtml(isKo ? "2. 오프라인 저장 대피소" : "2. SAVED OFFLINE SHELTERS")}</h2>
                <button type="button" class="crisis-mini-btn" data-crisis-jump="shelter">${isKo ? "대피소 지도 →" : "Shelter Map →"}</button>
              </div>
              ${sheltersHtml}
            </section>

            <section class="crisis-panel">
              <div class="crisis-panel-head">
                <h2>${escapeHtml(isKo ? "3. 가족 비상카드 (로컬 전용)" : "3. FAMILY EMERGENCY CARD")}</h2>
                <div class="crisis-proto-meta">
                  <a id="btn-crisis-safe-sms" class="crisis-mini-btn" href="sms:?&amp;body=${encodeURIComponent(buildSafetyCheckinMessage("safe_shelter", "", isKo))}" style="display:inline-flex;align-items:center;text-decoration:none;border-color:rgba(16,185,129,0.55);color:#34d399;">${isKo ? "안전 SMS" : "I'm Safe SMS"}</a>
                  <button type="button" id="btn-crisis-print-card" class="crisis-mini-btn">${isKo ? "인쇄" : "Print"}</button>
                  <button type="button" class="crisis-mini-btn" data-crisis-jump="card">${isKo ? "편집 →" : "Edit →"}</button>
                </div>
              </div>
              <div class="crisis-prof-strip">${isKo ? `${pl.people}인 가구 · ${pl.horizon}일 목표 · ${houseTxt} · 권장 식수 ${water}` : `${pl.people}P Household · ${pl.horizon}d Target · ${houseTxt} · Water ${water}`}</div>
              ${cardHtml}
            </section>

            <section class="crisis-panel">
              <div class="crisis-panel-head">
                <h2>${escapeHtml(isKo ? "4. 글로벌·유럽·중동 긴급 번호" : "4. EMERGENCY NUMBERS (EU · ME · GLOBAL)")}</h2>
              </div>
              <div class="crisis-numbers-grid">${numbersHtml}</div>
            </section>
          </div>
        </div>
      </div>
    `;

  el("btn-crisis-exit")?.addEventListener("click", closeCrisisMode);
  el("btn-crisis-reset-checks")?.addEventListener("click", () => {
    const map = loadCrisisChecks();
    delete map[proto.id];
    saveCrisisChecks(map);
    renderCrisisMode();
  });
  el("btn-crisis-print-card")?.addEventListener("click", () => {
    printOfflineEmergencyCard(card, loadPlannerState(), isKo);
  });
  host.querySelectorAll<HTMLElement>("[data-crisis-hz]").forEach((btn) => {
    btn.addEventListener("click", () => {
      crisisActiveHazard = btn.dataset.crisisHz || "grid_down";
      renderCrisisMode();
    });
  });
  host.querySelectorAll<HTMLInputElement>("[data-crisis-step]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const idx = Number(inp.dataset.crisisStep);
      const map = loadCrisisChecks();
      const next = new Set<number>(Array.isArray(map[proto.id]) ? map[proto.id] : []);
      if (inp.checked) next.add(idx);
      else next.delete(idx);
      map[proto.id] = Array.from(next).sort((a, b) => a - b);
      saveCrisisChecks(map);
      renderCrisisMode();
    });
  });
  host.querySelectorAll<HTMLElement>("[data-crisis-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const txt = btn.dataset.crisisCopy || "";
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
      const orig = btn.textContent;
      btn.textContent = isKo ? "복사됨 ✓" : "Copied ✓";
      window.setTimeout(() => {
        btn.textContent = orig;
      }, 1200);
    });
  });
  host.querySelectorAll<HTMLElement>("[data-crisis-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.crisisJump;
      closeCrisisMode();
      switchTab("prep");
      window.setTimeout(() => {
        if (target === "shelter") {
          (document.querySelector('[data-prep-view="shelter"]') as HTMLElement | null)?.click();
        } else {
          (document.querySelector('[data-prep-view="kit"]') as HTMLElement | null)?.click();
          el("prep-planner-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    });
  });
}

function renderWatchlistCheckinSection(): void {
  const host = el("watchlist-checkin-section");
  if (!host || !deps) return;
  const { escapeHtml, getLang, getStateData, loadSavedSheltersForCard, switchTab } = deps;
  const isKo = getLang() === "ko";
  const data = getStateData();
  const pinned = loadRegionWatchlist();
  const theatersData = Array.isArray(data?.theaters) ? data.theaters : [];
  const signalsData = Array.isArray(data?.signals) ? data.signals : [];
  const savedLoc = (() => {
    try {
      return localStorage.getItem(CHECKIN_LOC_KEY) || "";
    } catch {
      return "";
    }
  })();
  const defaultShelter = loadSavedSheltersForCard()[0]?.name || "";
  const locVal = savedLoc || defaultShelter;

  const pinBarHtml = WATCHLIST_THEATERS.map((t) => {
    const isPin = pinned.includes(t.id);
    return `<button type="button" class="wl-pin-btn ${isPin ? "is-pinned" : ""}" data-wl-toggle="${t.id}" aria-pressed="${isPin}">${isPin ? "★ " : "+ "}${escapeHtml(isKo ? t.ko : t.en)}</button>`;
  }).join("");

  const cardsHtml = pinned
    .map((id) => {
      const meta = WATCHLIST_THEATERS.find((t) => t.id === id);
      if (!meta) return "";
      const th = theatersData.find((x) => x.id === id || x.code === id || x.zone === meta.zone);
      const score = Number.isFinite(Number(th?.score)) ? Number(th?.score) : null;
      const delta = Number.isFinite(Number(th?.delta_24h)) ? Number(th?.delta_24h) : 0;
      const sigCount = signalsData.filter((s) => s.theater === id).length;
      const tone = score !== null && score >= 65 ? "is-high" : score !== null && score >= 40 ? "is-med" : "";
      const deltaTxt = delta > 0 ? `+${delta.toFixed(1)}` : delta < 0 ? delta.toFixed(1) : "0.0";
      return `
        <button type="button" class="wl-card" data-wl-jump="${meta.zone || "global"}">
          <div class="wl-card-top">
            <span>${escapeHtml(isKo ? meta.ko : meta.en)}</span>
            <span class="wl-card-score ${tone}">${score !== null ? score.toFixed(0) : "--"}</span>
          </div>
          <span class="wl-card-meta">24h ${deltaTxt} · ${sigCount} ${isKo ? "시그널" : "signals"} →</span>
        </button>
      `;
    })
    .join("");

  const smsHref = `sms:?&body=${encodeURIComponent(buildSafetyCheckinMessage(checkinActiveStatus, locVal, isKo))}`;

  host.innerHTML = `
      <div class="wl-block">
        <div class="wl-head">
          <span class="wl-kicker">${isKo ? "관심 지역 워치리스트 (최대 3곳)" : "PINNED REGION WATCHLIST (MAX 3)"}</span>
          <span class="wl-hint">${isKo ? "유럽·중동·본국 동시 추적" : "Track Europe · ME · Home"}</span>
        </div>
        <div class="wl-pin-bar" role="group" aria-label="Pin priority regions">${pinBarHtml}</div>
        <div class="wl-cards">${cardsHtml}</div>
      </div>

      <div class="wl-block">
        <div class="wl-head">
          <span class="wl-kicker">${isKo ? "원탭 안전 체크인 (가족·지인 공유)" : "ONE-TAP FAMILY SAFETY CHECK-IN"}</span>
          <span class="wl-hint">${isKo ? "저대역 SMS·메신저 즉시 발송" : "Low-bandwidth SMS &amp; Share"}</span>
        </div>
        <div class="ci-status-row" role="group" aria-label="Safety status">
          <button type="button" class="ci-status-btn ${checkinActiveStatus === "safe_home" ? "is-active" : ""}" data-ci-status="safe_home">${isKo ? "✓ 자택 안전" : "✓ Safe · Home"}</button>
          <button type="button" class="ci-status-btn ${checkinActiveStatus === "safe_shelter" ? "is-active" : ""}" data-ci-status="safe_shelter">${isKo ? "✓ 대피소 안전" : "✓ Safe · Shelter"}</button>
          <button type="button" class="ci-status-btn is-evac ${checkinActiveStatus === "evacuating" ? "is-active" : ""}" data-ci-status="evacuating">${isKo ? "→ 안전구역 이동중" : "→ Evacuating"}</button>
        </div>
        <div class="ci-input-row">
          <input id="ci-loc-input" class="ci-loc-input" type="text" maxlength="80" value="${escapeHtml(locVal)}" placeholder="${isKo ? "선택: 현재 위치·대피소 메모 (예: 베를린 미테 / 지하철역)" : "Optional: location note (e.g. Berlin Mitte / Tel Aviv shelter)"}" aria-label="Check-in location note" />
        </div>
        <div class="ci-actions-row">
          <button type="button" id="btn-ci-copy" class="ci-act-btn is-primary">${isKo ? "체크인 문구 복사" : "Copy Check-In"}</button>
          <button type="button" id="btn-ci-share" class="ci-act-btn">${isKo ? "메신저 공유" : "Share"}</button>
          <a id="btn-ci-sms" class="ci-act-btn" href="${smsHref}">${isKo ? "SMS 문자 작성 →" : "Open SMS →"}</a>
        </div>
      </div>
    `;

  host.querySelectorAll<HTMLElement>("[data-wl-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.wlToggle || "";
      if (!id) return;
      let next = loadRegionWatchlist();
      if (next.includes(id)) {
        if (next.length > 1) next = next.filter((x) => x !== id);
      } else {
        next = [...next, id].slice(-3);
      }
      saveRegionWatchlist(next);
      renderWatchlistCheckinSection();
    });
  });

  host.querySelectorAll<HTMLElement>("[data-wl-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const zone = btn.dataset.wlJump || "global";
      switchTab("map");
      window.setTimeout(() => {
        (document.querySelector(`[data-map-focus="${zone}"]`) as HTMLElement | null)?.click();
      }, 120);
    });
  });

  host.querySelectorAll<HTMLElement>("[data-ci-status]").forEach((btn) => {
    btn.addEventListener("click", () => {
      checkinActiveStatus = btn.dataset.ciStatus || "safe_home";
      renderWatchlistCheckinSection();
    });
  });

  const locInput = el("ci-loc-input") as HTMLInputElement | null;
  const smsLink = el("btn-ci-sms") as HTMLAnchorElement | null;
  locInput?.addEventListener("input", () => {
    const v = locInput.value || "";
    try {
      localStorage.setItem(CHECKIN_LOC_KEY, v);
    } catch {
      // ignore storage errors
    }
    if (smsLink) {
      smsLink.href = `sms:?&body=${encodeURIComponent(buildSafetyCheckinMessage(checkinActiveStatus, v, isKo))}`;
    }
  });

  el("btn-ci-copy")?.addEventListener("click", () => {
    const msg = buildSafetyCheckinMessage(checkinActiveStatus, locInput?.value || "", isKo);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(msg).catch(() => {});
    const btn = el("btn-ci-copy");
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = isKo ? "복사됨 ✓" : "Copied ✓";
      window.setTimeout(() => {
        btn.textContent = orig;
      }, 1300);
    }
  });

  el("btn-ci-share")?.addEventListener("click", () => {
    const msg = buildSafetyCheckinMessage(checkinActiveStatus, locInput?.value || "", isKo);
    if (navigator.share) {
      navigator.share({ text: msg }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(msg).catch(() => {});
      const btn = el("btn-ci-share");
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = isKo ? "클립보드 복사 ✓" : "Copied ✓";
        window.setTimeout(() => {
          btn.textContent = orig;
        }, 1300);
      }
    }
  });
}

function init(config: TacticalOpsDeps): void {
  deps = config;
  if (!keydownBound) {
    keydownBound = true;
    document.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Escape" && document.body.classList.contains("is-crisis-blackout")) {
        closeCrisisMode();
      }
    });
  }
}

if (typeof window !== "undefined") {
  window.WW3TacticalOps = {
    init,
    openCrisisMode,
    closeCrisisMode,
    renderCrisisMode,
    renderWatchlistCheckinSection,
    buildSafetyCheckinMessage,
    loadRegionWatchlist,
  };
}

export {};
