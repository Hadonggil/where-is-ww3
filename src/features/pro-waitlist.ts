/**
 * WHERE IS WW3? — Tactical Pro & Calm Weekly Digest Early-Access / WTP Validation
 * Aligned with VISION_MANIFESTO.md:
 * - 100% Free Core Forever (no paywall on Crisis Mode, shelters, readiness planner, or offline card)
 * - Zero fear-mongering or dark-pattern urgency
 * - Local-first persistence + optional Supabase `user_feedback` demand signal capture
 */

export type ProFeatureId = "j2_alerts" | "calm_digest" | "household_sync" | "portfolio_shock";
export type WtpTierId = "9_mo" | "99_yr" | "free_only";

export interface ProWaitlistSubmission {
  features: ProFeatureId[];
  wtpTier: WtpTierId;
  email: string;
  note: string;
  savedAt: string;
  synced: boolean;
}

export interface ProFeatureOption {
  id: ProFeatureId;
  en: string;
  ko: string;
  descEn: string;
  descKo: string;
}

export interface WtpTierOption {
  id: WtpTierId;
  en: string;
  ko: string;
}

const PRO_WAITLIST_KEY = "ww3-pro-waitlist-v1";

const PRO_FEATURE_OPTIONS: ProFeatureOption[] = [
  {
    id: "j2_alerts",
    en: "J2 Threshold Alerts",
    ko: "J2 10대 징후 임계 알림",
    descEn: "Email or webhook only when verified triggers move",
    descKo: "검증된 핵심 징후가 움직일 때만 조용히 알림",
  },
  {
    id: "calm_digest",
    en: "Weekly Calm Digest",
    ko: "주간 차분한 지정학 다이제스트",
    descEn: "5-minute Sunday brief — zero noise, zero panic",
    descKo: "일요일 5분 요약 — 소음·공포 없는 정세 브리핑",
  },
  {
    id: "household_sync",
    en: "Multi-Household Sync",
    ko: "가족·팀 다중 가구 대비 동기화",
    descEn: "Encrypted readiness checklist & shelter sync across devices",
    descKo: "가족·팀 기기 간 암호화된 대비 체크리스트·대피소 공유",
  },
  {
    id: "portfolio_shock",
    en: "Portfolio Shock Tracker",
    ko: "포트폴리오·공급망 충격 추적",
    descEn: "Custom Brent / FX / Semis sensitivity alerts",
    descKo: "유가·환율·반도체 맞춤 민감도 및 공급망 리스크 알림",
  },
];

const WTP_TIERS: WtpTierOption[] = [
  { id: "9_mo", en: "$9 / mo", ko: "월 $9" },
  { id: "99_yr", en: "$99 / yr (Save 18%)", ko: "연 $99 (18% 절약)" },
  { id: "free_only", en: "Free only (Digest / Alerts)", ko: "무료만 이용" },
];

const VALID_FEATURES = new Set<string>(PRO_FEATURE_OPTIONS.map((f) => f.id));
const VALID_TIERS = new Set<string>(WTP_TIERS.map((t) => t.id));

function escapeHtmlSafe(v: unknown): string {
  if (typeof window !== "undefined" && window.WW3Formatters?.escapeHtml) {
    return window.WW3Formatters.escapeHtml(v);
  }
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isKoLang(): boolean {
  if (typeof document === "undefined") return false;
  return (document.documentElement?.lang || "en").toLowerCase().startsWith("ko");
}

function sanitizeWaitlistInput(raw: {
  features?: unknown;
  wtpTier?: unknown;
  email?: unknown;
  note?: unknown;
}): { features: ProFeatureId[]; wtpTier: WtpTierId; email: string; note: string } {
  const rawFeatures = Array.isArray(raw?.features) ? raw.features : [];
  const features: ProFeatureId[] = [];
  const seen = new Set<string>();
  for (const item of rawFeatures) {
    const id = String(item || "").trim();
    if (VALID_FEATURES.has(id) && !seen.has(id)) {
      seen.add(id);
      features.push(id as ProFeatureId);
    }
  }
  const rawTier = String(raw?.wtpTier || "").trim();
  const wtpTier: WtpTierId = VALID_TIERS.has(rawTier) ? (rawTier as WtpTierId) : "9_mo";
  const email = String(raw?.email || "").trim().slice(0, 160);
  const note = String(raw?.note || "").replace(/\s+/g, " ").trim().slice(0, 400);
  return { features, wtpTier, email, note };
}

function buildWaitlistMessage(input: {
  features?: unknown;
  wtpTier?: unknown;
  note?: unknown;
}): string {
  const clean = sanitizeWaitlistInput(input);
  const featStr = clean.features.length > 0 ? clean.features.join(",") : "none_selected";
  const notePart = clean.note ? ` | note=${clean.note}` : "";
  return `[PRO_WAITLIST] tier=${clean.wtpTier} | features=${featStr}${notePart}`;
}

function loadWaitlistSubmission(): ProWaitlistSubmission | null {
  try {
    const raw = localStorage.getItem(PRO_WAITLIST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProWaitlistSubmission>;
    const clean = sanitizeWaitlistInput(parsed);
    return {
      ...clean,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
      synced: Boolean(parsed.synced),
    };
  } catch {
    return null;
  }
}

function saveWaitlistSubmission(sub: {
  features: string[];
  wtpTier: string;
  email: string;
  note: string;
  savedAt: string;
  synced: boolean;
}): ProWaitlistSubmission {
  const normalized: ProWaitlistSubmission = {
    ...sanitizeWaitlistInput(sub),
    savedAt: sub.savedAt || new Date().toISOString(),
    synced: Boolean(sub.synced),
  };
  try {
    localStorage.setItem(PRO_WAITLIST_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota errors in private browsing
  }
  return normalized;
}

function getActiveTabId(): string {
  if (typeof document === "undefined") return "overview";
  const active = document.querySelector(".tab-panel:not(.is-hidden)");
  return active?.id || "overview";
}

function syncTriggerLabel(): void {
  const btn = document.getElementById("btn-open-pro-waitlist");
  if (!btn) return;
  const ko = isKoLang();
  const existing = loadWaitlistSubmission();
  if (existing) {
    btn.textContent = ko ? "Pro 얼리액세스 등록됨 ✓" : "Pro Waitlist ✓";
    btn.classList.add("is-joined");
  } else {
    btn.textContent = ko ? "Pro · 주간 브리핑 얼리액세스" : "Pro & Calm Digest";
    btn.classList.remove("is-joined");
  }
}

function renderProWaitlistDialog(dlg: HTMLDialogElement): void {
  const ko = isKoLang();
  const existing = loadWaitlistSubmission();
  const selectedFeatures = new Set<ProFeatureId>(
    existing?.features?.length ? existing.features : ["calm_digest", "j2_alerts"]
  );
  const selectedTier: WtpTierId = existing?.wtpTier || "9_mo";

  const featuresHtml = PRO_FEATURE_OPTIONS.map((opt) => {
    const checked = selectedFeatures.has(opt.id) ? "checked" : "";
    return `
      <label class="pro-wl-feature">
        <input type="checkbox" name="pro_feature" value="${opt.id}" ${checked} />
        <span class="pro-wl-feature-body">
          <strong>${escapeHtmlSafe(ko ? opt.ko : opt.en)}</strong>
          <span>${escapeHtmlSafe(ko ? opt.descKo : opt.descEn)}</span>
        </span>
      </label>
    `;
  }).join("");

  const tiersHtml = WTP_TIERS.map((tier) => {
    const active = tier.id === selectedTier ? "is-active" : "";
    const pressed = tier.id === selectedTier ? "true" : "false";
    return `
      <button type="button" class="pro-wl-tier-btn ${active}" data-pro-tier="${tier.id}" aria-pressed="${pressed}">
        ${escapeHtmlSafe(ko ? tier.ko : tier.en)}
      </button>
    `;
  }).join("");

  const savedBannerHtml = existing
    ? `<div class="pro-wl-saved-banner">${
        ko
          ? "✓ 얼리액세스 선호도가 저장되었습니다. 아래에서 언제든 수정할 수 있습니다."
          : "✓ Your early-access preferences are saved. You can update them anytime below."
      }</div>`
    : "";

  dlg.innerHTML = `
    <div class="modal-head">
      <div>
        <h2 class="modal-title">${escapeHtmlSafe(ko ? "Tactical Pro · 주간 차분한 브리핑 (얼리액세스)" : "Tactical Pro & Weekly Calm Digest")}</h2>
        <p class="pro-wl-sub">${escapeHtmlSafe(ko ? "출시 전 수요 검증 · 필요한 기능과 적정 가격을 알려주세요" : "Pre-launch demand check · Tell us which Pro tools matter to you")}</p>
      </div>
      <button id="btn-close-pro-waitlist" class="btn-ghost" type="button">${escapeHtmlSafe(ko ? "닫기" : "Close")}</button>
    </div>
    <form id="pro-waitlist-form" class="modal-body pro-wl-form">
      <div class="pro-wl-pledge">
        <strong>${escapeHtmlSafe(ko ? "핵심 안전 기능은 평생 무료" : "100% Free Core Forever")}</strong>
        <span>${escapeHtmlSafe(
          ko
            ? "위기 모드, 주변 대피소, 72시간~60일 대비 플래너, 오프라인 비상 카드는 절대 유료화하지 않습니다."
            : "Crisis Mode, nearby shelters, readiness planner, and offline emergency cards will never go behind a paywall."
        )}</span>
      </div>
      ${savedBannerHtml}
      <div class="pro-wl-section">
        <span class="field-label">${escapeHtmlSafe(ko ? "1. 가장 필요한 기능 (복수 선택)" : "1. FEATURES YOU WOULD ACTUALLY USE")}</span>
        <div class="pro-wl-features">${featuresHtml}</div>
      </div>
      <div class="pro-wl-section">
        <span class="field-label">${escapeHtmlSafe(ko ? "2. 적정하다고 생각하는 가격대" : "2. PREFERRED TIER")}</span>
        <div class="pro-wl-tiers" role="group" aria-label="Preferred pricing tier">${tiersHtml}</div>
        <input id="pro-wl-tier-val" type="hidden" value="${selectedTier}" />
      </div>
      <label class="feedback-field">
        <span class="field-label">${escapeHtmlSafe(ko ? "3. 출시 알림 이메일 (선택)" : "3. EARLY-ACCESS EMAIL (OPTIONAL)")}</span>
        <input
          id="pro-wl-email"
          class="input-text"
          type="email"
          maxlength="160"
          value="${escapeHtmlSafe(existing?.email || "")}"
          placeholder="${escapeHtmlSafe(ko ? "name@example.com (선택 — 스팸 없음)" : "name@example.com (optional — zero spam)")}"
          autocomplete="email"
        />
      </label>
      <label class="feedback-field">
        <span class="field-label">${escapeHtmlSafe(ko ? "4. 한 줄 의견 (선택)" : "4. ONE-LINE NOTE (OPTIONAL)")}</span>
        <input
          id="pro-wl-note"
          class="input-text"
          type="text"
          maxlength="280"
          value="${escapeHtmlSafe(existing?.note || "")}"
          placeholder="${escapeHtmlSafe(ko ? "예: 호르무즈 유가 급등 시 텔레그램 알림 원함" : "e.g. Want Telegram alert when Brent or J2 indicators spike")}"
        />
      </label>
      <div class="feedback-actions">
        <span id="pro-wl-status" class="feedback-status" role="status" aria-live="polite"></span>
        <div class="row-actions-inline">
          <button id="btn-cancel-pro-waitlist" class="btn-ghost" type="button">${escapeHtmlSafe(ko ? "취소" : "Cancel")}</button>
          <button id="btn-submit-pro-waitlist" class="btn-chip is-accent" type="submit">${escapeHtmlSafe(
            existing ? (ko ? "선호도 업데이트" : "Update Preferences") : ko ? "얼리액세스 참여" : "Join Early Access"
          )}</button>
        </div>
      </div>
    </form>
  `;

  const closeModal = () => {
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  };

  dlg.querySelector("#btn-close-pro-waitlist")?.addEventListener("click", closeModal);
  dlg.querySelector("#btn-cancel-pro-waitlist")?.addEventListener("click", closeModal);

  const tierHidden = dlg.querySelector<HTMLInputElement>("#pro-wl-tier-val");
  dlg.querySelectorAll<HTMLButtonElement>("[data-pro-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTier = btn.dataset.proTier || "9_mo";
      if (tierHidden) tierHidden.value = nextTier;
      dlg.querySelectorAll<HTMLButtonElement>("[data-pro-tier]").forEach((b) => {
        const isAct = b.dataset.proTier === nextTier;
        b.classList.toggle("is-active", isAct);
        b.setAttribute("aria-pressed", isAct ? "true" : "false");
      });
    });
  });

  const form = dlg.querySelector<HTMLFormElement>("#pro-waitlist-form");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const statusEl = dlg.querySelector<HTMLElement>("#pro-wl-status");
    const submitBtn = dlg.querySelector<HTMLButtonElement>("#btn-submit-pro-waitlist");
    const checked = Array.from(dlg.querySelectorAll<HTMLInputElement>('input[name="pro_feature"]:checked')).map(
      (i) => i.value
    );
    if (checked.length === 0) {
      if (statusEl) {
        statusEl.textContent = ko ? "최소 1개 이상의 기능을 선택해 주세요." : "Select at least one feature.";
        statusEl.className = "feedback-status is-error";
      }
      return;
    }

    const emailVal = dlg.querySelector<HTMLInputElement>("#pro-wl-email")?.value || "";
    const noteVal = dlg.querySelector<HTMLInputElement>("#pro-wl-note")?.value || "";
    const tierVal = tierHidden?.value || "9_mo";
    const clean = sanitizeWaitlistInput({ features: checked, wtpTier: tierVal, email: emailVal, note: noteVal });

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = ko ? "저장 중..." : "Saving...";
      statusEl.className = "feedback-status";
    }

    let synced = false;
    try {
      if (window.WW3Loader?.ensureCommunityModule) {
        await window.WW3Loader.ensureCommunityModule({ silent: true });
      }
      if (window.WW3Community?.submitProWaitlist) {
        const res = await window.WW3Community.submitProWaitlist({
          features: clean.features,
          wtpTier: clean.wtpTier,
          email: clean.email || null,
          note: clean.note,
          message: buildWaitlistMessage(clean),
          pageTab: getActiveTabId(),
        });
        synced = Boolean(res?.ok);
      }
    } catch {
      synced = false;
    }

    saveWaitlistSubmission({
      ...clean,
      savedAt: new Date().toISOString(),
      synced,
    });
    window.WW3Funnel?.track("pro_waitlist_submit", {
      tier: clean.wtpTier,
      featureCount: clean.features.length,
      synced,
    });
    syncTriggerLabel();

    if (statusEl) {
      statusEl.textContent = synced
        ? ko
          ? "등록되었습니다! 출시 전 조용히 안내드리겠습니다."
          : "Recorded! We'll notify you calmly before launch."
        : ko
          ? "이 기기에 저장되었습니다 (오프라인/대기 상태)."
          : "Saved on this device (offline mode).";
      statusEl.className = "feedback-status is-ok";
    }
    if (submitBtn) submitBtn.disabled = false;
    window.setTimeout(() => closeModal(), 1200);
  });
}

function openProWaitlistModal(): void {
  const dlg = document.getElementById("pro-waitlist-dialog") as HTMLDialogElement | null;
  if (!dlg) return;
  renderProWaitlistDialog(dlg);
  if (!dlg.dataset.backdropBound) {
    dlg.dataset.backdropBound = "1";
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) {
        if (typeof dlg.close === "function") dlg.close();
        else dlg.removeAttribute("open");
      }
    });
  }
  if (typeof dlg.showModal === "function") {
    if (!dlg.open) dlg.showModal();
  } else {
    dlg.setAttribute("open", "");
  }
}

let proWaitlistBound = false;

function initProWaitlist(): void {
  if (proWaitlistBound || typeof document === "undefined") return;
  proWaitlistBound = true;
  syncTriggerLabel();

  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest("#btn-open-pro-waitlist") || target.closest("[data-open-pro-waitlist]")) {
      openProWaitlistModal();
    }
  });

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("ww3:statechange", () => {
      syncTriggerLabel();
    });
  }
}

if (typeof window !== "undefined") {
  window.WW3ProWaitlist = {
    PRO_WAITLIST_KEY,
    PRO_FEATURE_OPTIONS,
    WTP_TIERS,
    sanitizeWaitlistInput,
    buildWaitlistMessage,
    loadWaitlistSubmission,
    saveWaitlistSubmission,
    openProWaitlistModal,
    initProWaitlist,
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initProWaitlist, { once: true });
    } else {
      initProWaitlist();
    }
  }
}

export {};
