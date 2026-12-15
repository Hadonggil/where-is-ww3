import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

const SUPABASE_URL = "https://bzavagqandxrwltaatme.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sHCzCjHTQ5ZNNx9O6NCGhg_qIaZq21H";

const DEVICE_SECRET_KEY = "ww3-device-secret";
const CALLSIGN_KEY = "ww3-callsign";
const PRED_VOTES_KEY = "ww3-pred-votes";
const POST_UPVOTES_KEY = "ww3-post-upvotes";
const REPLY_UPVOTES_KEY = "ww3-reply-upvotes";
const PANIC_VOTE_DAY_KEY = "ww3-panic-vote-day";
const REPORTED_ITEMS_KEY = "ww3-reported-items";
const COMPOSER_DRAFT_KEY = "ww3-warroom-draft";

const VALID_THEATERS = new Set(["GLOBAL", "ME-HORMUZ", "EU-EAST", "EA-STRAIT", "KR-DMZ", "CYBER-GRID"]);
const VALID_FLAIRS = new Set(["discussion", "analysis", "scenario", "survival", "osint", "question"]);

const FLAIR_META = {
  ALL: { en: "All Topics", ko: "전체 글" },
  briefing: { en: "🚨 J2 Briefings", ko: "🚨 J2 속보·리포트" },
  featured: { en: "🔥 Featured", ko: "🔥 개념글" },
  discussion: { en: "💬 Discussion", ko: "💬 자유토론" },
  analysis: { en: "🧠 Analysis", ko: "🧠 정세분석" },
  scenario: { en: "⚡ WW3 Scenario", ko: "⚡ 개전 시나리오" },
  survival: { en: "🎒 Survival & Prep", ko: "🎒 생존·대비" },
  osint: { en: "🛰️ OSINT Intel", ko: "🛰️ OSINT 첩보" },
  question: { en: "❓ Question", ko: "❓ 질문" },
};

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

const LAUNCH_EPOCH_MS = Date.parse("2026-12-12T05:00:00Z");

const LEGACY_SEED_AUTHORS = new Set([
  "SeoulHawk|a4f2",
  "OSINT-Watch|7c91",
  "PrepperKR|3e81",
  "NordicTrack|b108",
]);

function isLegacySeedRow(row) {
  if (!row) return false;
  if (row.author_tag === "0000") return true;
  if (LEGACY_SEED_AUTHORS.has(`${row.author_handle || ""}|${row.author_tag || ""}`)) return true;
  if (row.created_at) {
    const ts = Date.parse(row.created_at);
    if (Number.isFinite(ts) && ts < LAUNCH_EPOCH_MS) return true;
  }
  return false;
}

const commState = {
  postsLoaded: false,
  marketsLoaded: false,
  voterKey: null,
  authorTag: "0000",
  markets: [],
  posts: [],
  leaderboard: [],
  repliesByPost: {},
  crowdSummary: null,
  localPredVotes: {},
  localUpvotes: new Set(),
  localReplyUpvotes: new Set(),
  citedSignal: null,
  linkedMarket: null,
  composerOpen: false,
  pickerOpen: false,
  pickerTab: "signals",
  pickerQuery: "",
  activePostId: null,
  replyTargetId: null,
  postFlair: "ALL",
  postSort: "hot",
  postTheater: "ALL",
  searchQuery: "",
  realtimeConnected: false,
  reportedItems: new Set(),
  revealedReported: new Set(),
  activeReportKey: null,
  confirmDeleteKey: null,
  postCooldownUntil: 0,
  cooldownTimerId: null,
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

function getLang() {
  return window.WW3App?.getLang?.() || "en";
}

const MILITARY_RANKS = [
  { code: "PVT", minXp: 0, glyph: "▏", tier: "enlisted", ko: "이병", en: "Private" },
  { code: "CPL", minXp: 5, glyph: "▎", tier: "enlisted", ko: "상병", en: "Corporal" },
  { code: "SGT", minXp: 15, glyph: "▍", tier: "enlisted", ko: "병장", en: "Sergeant" },
  { code: "SSG", minXp: 35, glyph: "▅", tier: "nco", ko: "하사", en: "Staff Sgt" },
  { code: "2LT", minXp: 65, glyph: "◆", tier: "company", ko: "소위", en: "2nd Lt" },
  { code: "1LT", minXp: 110, glyph: "◆◆", tier: "company", ko: "중위", en: "1st Lt" },
  { code: "CPT", minXp: 180, glyph: "◆◆◆", tier: "company", ko: "대위", en: "Captain" },
  { code: "MAJ", minXp: 280, glyph: "✦", tier: "field", ko: "소령", en: "Major" },
  { code: "LTC", minXp: 420, glyph: "✦✦", tier: "field", ko: "중령", en: "Lt. Col" },
  { code: "COL", minXp: 600, glyph: "✦✦✦", tier: "field", ko: "대령", en: "Colonel" },
  { code: "BG", minXp: 900, glyph: "★", tier: "general", ko: "준장", en: "Brig. Gen" },
  { code: "MG", minXp: 1300, glyph: "★★", tier: "general", ko: "소장", en: "Maj. Gen" },
  { code: "LTG", minXp: 1800, glyph: "★★★", tier: "general", ko: "중장", en: "Lt. Gen" },
  { code: "GEN", minXp: 2500, glyph: "★★★★", tier: "general", ko: "대장", en: "General" },
];

const MEDAL_META = {
  DETERRENCE_FIRST: { icon: "🛡️", ko: "첫 억지 성공", en: "First Deterrence" },
  STRATEGIC_SHIELD: { icon: "⚔️", ko: "전략 방패 (3회 억지)", en: "Strategic Shield (3x)" },
  GLOBAL_COMMANDER: { icon: "🌐", ko: "전구 사령관 (4대 시나리오)", en: "Global Commander (All 4)" },
};

function getRankMeta(xp) {
  const val = Math.max(0, Number(xp) || 0);
  let current = MILITARY_RANKS[0];
  for (const r of MILITARY_RANKS) {
    if (val >= r.minXp) current = r;
  }
  return current;
}

function getRankMetaByCode(code) {
  const upper = String(code || "PVT").toUpperCase();
  return MILITARY_RANKS.find((r) => r.code === upper) || MILITARY_RANKS[0];
}

function getNextRankProgress(xp) {
  const val = Math.max(0, Number(xp) || 0);
  const current = getRankMeta(val);
  const idx = MILITARY_RANKS.findIndex((r) => r.code === current.code);
  const next = idx >= 0 && idx < MILITARY_RANKS.length - 1 ? MILITARY_RANKS[idx + 1] : null;
  if (!next) {
    return { current, next: null, pct: 100, remaining: 0 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const pct = Math.min(100, Math.max(0, Math.round(((val - current.minXp) / span) * 100)));
  return { current, next, pct, remaining: Math.max(0, next.minXp - val) };
}

function buildRankBadgeHtml(rankMeta, { isKo = getLang() === "ko", compact = false } = {}) {
  const r = rankMeta || MILITARY_RANKS[0];
  const title = isKo ? r.ko : r.en;
  const label = compact ? `${r.glyph} ${r.code} ${title}` : `${r.glyph} ${r.code} · ${title}`;
  return `<span class="rank-tag is-tier-${escapeHtml(r.tier)}" title="${escapeHtml(`${r.code} (${r.en}) · ${r.minXp}+ XP`)}">${escapeHtml(label)}</span>`;
}

function rankForPoints(pts) {
  const r = getRankMeta(pts);
  return `${r.glyph} ${r.code} ${getLang() === "ko" ? r.ko : r.en}`;
}

function flairLabel(flair) {
  const lang = getLang();
  const entry = FLAIR_META[flair] || FLAIR_META.discussion;
  return lang === "ko" ? entry.ko : entry.en;
}

function derivePostTitle(post) {
  if (post.title && String(post.title).trim().length >= 2) {
    return String(post.title).trim();
  }
  const cleanBody = String(post.body || "").trim();
  return cleanBody.length > 72 ? `${cleanBody.slice(0, 69)}...` : cleanBody;
}

async function getVoterKey() {
  if (commState.voterKey) return commState.voterKey;
  let secret = localStorage.getItem(DEVICE_SECRET_KEY);
  if (!secret) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    secret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE_SECRET_KEY, secret);
  }
  const data = new TextEncoder().encode(`ww3-v1:${secret}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  commState.voterKey = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 40);
  commState.authorTag = commState.voterKey.slice(0, 4);
  return commState.voterKey;
}

function getOrInitCallsign() {
  let saved = localStorage.getItem(CALLSIGN_KEY);
  if (!saved) {
    const num = Math.floor(100 + Math.random() * 900);
    saved = `OSINT-${num}`;
    localStorage.setItem(CALLSIGN_KEY, saved);
  }
  return saved;
}

function loadLocalTrackers() {
  try {
    commState.localPredVotes = JSON.parse(localStorage.getItem(PRED_VOTES_KEY) || "{}") || {};
  } catch {
    commState.localPredVotes = {};
  }
  try {
    const arr = JSON.parse(localStorage.getItem(POST_UPVOTES_KEY) || "[]") || [];
    commState.localUpvotes = new Set(arr);
  } catch {
    commState.localUpvotes = new Set();
  }
  try {
    const rArr = JSON.parse(localStorage.getItem(REPLY_UPVOTES_KEY) || "[]") || [];
    commState.localReplyUpvotes = new Set(rArr);
  } catch {
    commState.localReplyUpvotes = new Set();
  }
  try {
    const repArr = JSON.parse(localStorage.getItem(REPORTED_ITEMS_KEY) || "[]") || [];
    commState.reportedItems = new Set(repArr);
  } catch {
    commState.reportedItems = new Set();
  }
}

function formatModerationError(err, lang = getLang()) {
  const msg = String(err?.message || err || "");
  const isKo = lang === "ko";
  if (msg.includes("ERR_POST_COOLDOWN")) {
    return isKo
      ? "도배 방지: 새 글은 45초에 한 번만 작성할 수 있습니다. 잠시 후 다시 시도하세요."
      : "Cooldown active: please wait 45 seconds between new posts.";
  }
  if (msg.includes("ERR_POST_HOURLY_CAP")) {
    return isKo
      ? "시간당 게시물 작성 한도(10건)에 도달했습니다."
      : "Hourly post limit (10/hr) reached for this device.";
  }
  if (msg.includes("ERR_DUPLICATE_POST")) {
    return isKo
      ? "최근 30분 내 동일한 제목·내용의 게시물이 이미 올라왔습니다."
      : "Duplicate post detected within the last 30 minutes.";
  }
  if (msg.includes("ERR_REPLY_COOLDOWN")) {
    return isKo
      ? "도배 방지: 댓글은 12초 간격으로 작성할 수 있습니다."
      : "Cooldown active: please wait 12 seconds between comments.";
  }
  if (msg.includes("ERR_REPLY_HOURLY_CAP")) {
    return isKo
      ? "시간당 댓글 작성 한도(30건)에 도달했습니다."
      : "Hourly comment limit (30/hr) reached for this device.";
  }
  if (msg.includes("ERR_DUPLICATE_REPLY")) {
    return isKo
      ? "이 스레드에 동일한 댓글을 연속 등록할 수 없습니다."
      : "Duplicate comment already posted in this thread.";
  }
  if (msg.includes("ERR_LINK_SPAM")) {
    return isKo
      ? "과도한 외부 링크 또는 반복 문자열이 포함되어 차단되었습니다."
      : "Blocked by anti-spam filter (excessive links or repeated characters).";
  }
  if (msg.includes("ERR_TAG_MISMATCH") || msg.includes("ERR_INVALID_KEY")) {
    return isKo
      ? "기기 식별 태그 검증에 실패했습니다. 페이지를 새로고침 후 다시 시도하세요."
      : "Device identity tag mismatch. Please refresh and try again.";
  }
  if (msg.includes("ERR_REPORT_RATE_LIMIT")) {
    return isKo
      ? "시간당 신고 가능 횟수(12건)를 초과했습니다."
      : "Hourly report limit (12/hr) reached.";
  }
  return isKo ? `오류: ${msg}` : `Error: ${msg}`;
}

function updatePostSubmitCooldownUi() {
  const btn = el("btn-submit-post");
  const qdBtn = el("qd-submit-btn");
  const remaining = Math.ceil((commState.postCooldownUntil - Date.now()) / 1000);
  const isKo = getLang() === "ko";
  if (remaining > 0) {
    if (btn) {
      btn.disabled = true;
      btn.textContent = isKo ? `쿨다운 ${remaining}초...` : `Wait ${remaining}s...`;
    }
    if (qdBtn) {
      qdBtn.disabled = true;
      qdBtn.textContent = isKo ? `쿨다운 ${remaining}초...` : `Wait ${remaining}s...`;
    }
  } else {
    if (commState.cooldownTimerId) {
      window.clearInterval(commState.cooldownTimerId);
      commState.cooldownTimerId = null;
    }
    commState.postCooldownUntil = 0;
    if (btn) {
      btn.disabled = false;
      btn.textContent = isKo ? "게시물 올리기 →" : "Publish Post →";
    }
    if (qdBtn) {
      qdBtn.disabled = false;
      qdBtn.textContent = isKo ? "바로 등록 (화면 유지)" : "Post & Stay Here";
    }
  }
}

function startPostCooldown(seconds = 45) {
  commState.postCooldownUntil = Date.now() + seconds * 1000;
  if (commState.cooldownTimerId) window.clearInterval(commState.cooldownTimerId);
  updatePostSubmitCooldownUi();
  commState.cooldownTimerId = window.setInterval(updatePostSubmitCooldownUi, 1000);
}

function buildInlineModUi(targetType, targetId, canDelete, lang) {
  const key = `${targetType}:${targetId}`;
  const isKo = lang === "ko";

  if (commState.activeReportKey === key) {
    const reasons = [
      ["spam", isKo ? "스팸·도배" : "Spam"],
      ["abuse", isKo ? "욕설·혐오" : "Abuse"],
      ["disinfo", isKo ? "허위·조작" : "Fake Intel"],
      ["offtopic", isKo ? "주제무관" : "Off-topic"],
    ];
    return `
      <div class="inline-mod-picker">
        <span class="mod-picker-label">${isKo ? "신고 사유:" : "Report reason:"}</span>
        ${reasons
          .map(
            ([code, label]) =>
              `<button class="mod-reason-btn" data-report-target="${key}" data-report-reason="${code}" type="button">${escapeHtml(label)}</button>`
          )
          .join("")}
        <button class="mod-reason-btn is-cancel" data-cancel-report type="button">${isKo ? "취소" : "Cancel"}</button>
      </div>
    `;
  }

  if (canDelete && commState.confirmDeleteKey === key) {
    return `
      <div class="inline-mod-picker">
        <span class="mod-picker-label">${isKo ? "정말 삭제하시겠습니까?" : "Delete your item permanently?"}</span>
        <button class="mod-reason-btn danger-confirm-btn" data-confirm-delete="${key}" type="button">${isKo ? "삭제 확인" : "Confirm Delete"}</button>
        <button class="mod-reason-btn is-cancel" data-cancel-delete type="button">${isKo ? "취소" : "Cancel"}</button>
      </div>
    `;
  }

  return "";
}

function bindModerationActions(container) {
  if (!container) return;

  container.querySelectorAll("[data-reveal-post]").forEach((btn) => {
    btn.addEventListener("click", () => {
      commState.revealedReported.add(Number(btn.dataset.revealPost));
      renderWarRoomPosts();
    });
  });

  container.querySelectorAll("[data-open-report]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.dataset.openReport;
      commState.activeReportKey = commState.activeReportKey === key ? null : key;
      commState.confirmDeleteKey = null;
      renderWarRoomPosts();
      renderThreadView();
    });
  });

  container.querySelectorAll("[data-cancel-report]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      commState.activeReportKey = null;
      renderWarRoomPosts();
      renderThreadView();
    });
  });

  container.querySelectorAll("[data-report-reason]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const [targetType, rawId] = String(btn.dataset.reportTarget || "").split(":");
      const targetId = Number(rawId);
      const reason = btn.dataset.reportReason;
      if (!targetType || !targetId || !reason) return;
      btn.disabled = true;
      const voterKey = await getVoterKey();
      const { error } = await supabase.rpc("report_community_item", {
        p_target_type: targetType,
        p_target_id: targetId,
        p_voter_key: voterKey,
        p_reason: reason,
      });
      if (!error) {
        const key = `${targetType}:${targetId}`;
        commState.reportedItems.add(key);
        localStorage.setItem(REPORTED_ITEMS_KEY, JSON.stringify(Array.from(commState.reportedItems)));
      }
      commState.activeReportKey = null;
      await fetchWarRoomPosts();
      if (commState.activePostId !== null) {
        await fetchRepliesForPost(commState.activePostId);
      }
      renderThreadView();
      renderLeaderboard();
    });
  });

  container.querySelectorAll("[data-open-delete]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const key = btn.dataset.openDelete;
      commState.confirmDeleteKey = commState.confirmDeleteKey === key ? null : key;
      commState.activeReportKey = null;
      renderWarRoomPosts();
      renderThreadView();
    });
  });

  container.querySelectorAll("[data-cancel-delete]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      commState.confirmDeleteKey = null;
      renderWarRoomPosts();
      renderThreadView();
    });
  });

  container.querySelectorAll("[data-confirm-delete]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const [targetType, rawId] = String(btn.dataset.confirmDelete || "").split(":");
      const targetId = Number(rawId);
      if (!targetType || !targetId) return;
      btn.disabled = true;
      const voterKey = await getVoterKey();
      const { data, error } = await supabase.rpc("delete_own_community_item", {
        p_target_type: targetType,
        p_target_id: targetId,
        p_voter_key: voterKey,
      });
      commState.confirmDeleteKey = null;
      if (!error && data?.ok) {
        if (targetType === "post" && commState.activePostId === targetId) {
          closePostThread(true);
        }
        await fetchWarRoomPosts();
        if (commState.activePostId !== null) {
          await fetchRepliesForPost(commState.activePostId);
        }
        await fetchLeaderboard();
      } else {
        renderWarRoomPosts();
        renderThreadView();
      }
    });
  });
}

function formatTimeAgo(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return getLang() === "ko" ? "방금 전" : "just now";
  if (diffSec < 3600) return getLang() === "ko" ? `${Math.floor(diffSec / 60)}분 전` : `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return getLang() === "ko" ? `${Math.floor(diffSec / 3600)}시간 전` : `${Math.floor(diffSec / 3600)}h ago`;
  return getLang() === "ko" ? `${Math.floor(diffSec / 86400)}일 전` : `${Math.floor(diffSec / 86400)}d ago`;
}

function daysUntil(iso) {
  const days = Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
  return getLang() === "ko" ? `${days}일 남음` : `${days}d left`;
}

function syncPostUrlParam(postId, pushHistory = false) {
  const params = new URLSearchParams(window.location.search);
  params.delete("tab");
  if (postId) {
    params.set("post", String(postId));
  } else {
    params.delete("post");
  }
  const qs = params.toString();
  const basePath = window.location.pathname === "/community" || window.location.pathname === "/warroom" ? window.location.pathname : "/";
  const nextUrl = qs ? `${basePath}?${qs}` : basePath;
  const curUrl = `${window.location.pathname}${window.location.search}`;
  if (nextUrl === curUrl) return;
  if (pushHistory) {
    window.history.pushState({ tab: "warroom", post: postId || null }, "", nextUrl);
  } else {
    window.history.replaceState({ tab: "warroom", post: postId || null }, "", nextUrl);
  }
}

function openComposer(opts = {}) {
  commState.composerOpen = true;
  if (opts.flair && VALID_FLAIRS.has(opts.flair)) {
    const flairSel = el("warroom-flair");
    if (flairSel) flairSel.value = opts.flair;
  }
  if (opts.theater) {
    const thSel = el("warroom-theater");
    if (thSel) thSel.value = opts.theater;
  }
  if (opts.stance) {
    const stSel = el("warroom-stance");
    if (stSel) stSel.value = opts.stance;
  }
  if (typeof opts.title === "string") {
    const titleEl = el("warroom-title");
    if (titleEl) titleEl.value = opts.title;
  }
  if (typeof opts.body === "string") {
    const bodyEl = el("warroom-body");
    if (bodyEl) bodyEl.value = opts.body;
  }
  el("warroom-form")?.classList.remove("is-hidden");
  el("comm-prompt-bar")?.classList.add("is-hidden");
  closePostThread(false);
  if (opts.focusTitle !== false) {
    window.setTimeout(() => el("warroom-title")?.focus(), 40);
  }
}

function closeComposer() {
  commState.composerOpen = false;
  commState.pickerOpen = false;
  el("warroom-form")?.classList.add("is-hidden");
  el("composer-link-row")?.classList.add("is-hidden");
  el("composer-intel-picker")?.classList.add("is-hidden");
  el("comm-prompt-bar")?.classList.remove("is-hidden");
}

function openPostThread(postId, updateUrl = true) {
  commState.activePostId = Number(postId);
  commState.replyTargetId = null;
  document.body.dataset.commView = "thread";
  if (updateUrl) syncPostUrlParam(commState.activePostId, true);
  el("warroom-post-list")?.classList.add("is-hidden");
  el("comm-toolbar")?.classList.add("is-hidden");
  el("comm-prompt-bar")?.classList.add("is-hidden");
  el("warroom-form")?.classList.add("is-hidden");
  commState.composerOpen = false;
  el("warroom-thread-view")?.classList.remove("is-hidden");
  renderThreadView();
  fetchRepliesForPost(commState.activePostId);
  if (updateUrl) window.scrollTo({ top: 0, behavior: "smooth" });
}

function closePostThread(updateUrl = true) {
  commState.activePostId = null;
  commState.replyTargetId = null;
  document.body.dataset.commView = "list";
  if (updateUrl) syncPostUrlParam(null, true);
  el("warroom-thread-view")?.classList.add("is-hidden");
  el("warroom-post-list")?.classList.remove("is-hidden");
  el("comm-toolbar")?.classList.remove("is-hidden");
  if (!commState.composerOpen) {
    el("comm-prompt-bar")?.classList.remove("is-hidden");
  }
}

window.addEventListener("popstate", () => {
  const params = new URLSearchParams(window.location.search);
  const postParam = params.get("post");
  const isCommPath = window.location.pathname === "/" || window.location.pathname === "/community" || window.location.pathname === "/warroom";
  if (isCommPath && postParam) {
    const pid = Number(postParam);
    if (!Number.isNaN(pid) && commState.activePostId !== pid) {
      openPostThread(pid, false);
    }
  } else if (commState.activePostId !== null) {
    closePostThread(false);
  }
});

async function fetchCrowdSummary() {
  const { data, error } = await supabase.from("crowd_panic_summary").select("*").limit(1);
  if (!error && data && data[0]) {
    commState.crowdSummary = data[0];
    renderLiveCrowdCard();
  }
}

function renderLiveCrowdCard() {
  const s = commState.crowdSummary;
  if (!s) return;
  const scoreEl = el("crowd-score-val");
  const subEl = el("crowd-vote-meta");

  const liveCount = Number(s.live_votes || 0);
  if (scoreEl) {
    if (liveCount > 0 && Number.isFinite(Number(s.avg_score))) {
      scoreEl.textContent = `${Number(s.avg_score).toFixed(1)}%`;
      scoreEl.dataset.liveCrowd = "1";
    } else {
      scoreEl.textContent = "--%";
      delete scoreEl.dataset.liveCrowd;
    }
  }
  if (subEl) {
    subEl.textContent =
      getLang() === "ko"
        ? liveCount > 0
          ? `실시간 투표 ${liveCount}명 참여`
          : "첫 실시간 체감 투표를 남겨보세요"
        : liveCount > 0
          ? `${liveCount} live community vote${liveCount === 1 ? "" : "s"}`
          : "Cast today's first live pulse vote";
  }
}

export async function submitPanicVote(voteScore) {
  const valid = [28, 66, 92].includes(voteScore) ? voteScore : 66;
  const voterKey = await getVoterKey();
  const todayUtc = new Date().toISOString().slice(0, 10);

  const { error } = await supabase.from("panic_votes").insert({
    vote_score: valid,
    voter_key: voterKey,
    vote_day: todayUtc,
  });

  localStorage.setItem(PANIC_VOTE_DAY_KEY, `${todayUtc}:${valid}`);
  if (error && error.code !== "23505") {
    console.warn("Panic vote error:", error.message);
  }
  await fetchCrowdSummary();
}

async function fetchLeaderboard() {
  const { data, error } = await supabase.from("analyst_leaderboard").select("*").limit(20);
  if (!error && Array.isArray(data)) {
    const activeAuthors = new Set(commState.posts.map((p) => `${p.author_handle || ""}|${p.author_tag || ""}`));
    commState.leaderboard = data
      .filter((r) => !isLegacySeedRow(r) && (!commState.postsLoaded || activeAuthors.has(`${r.author_handle || ""}|${r.author_tag || ""}`)))
      .slice(0, 8);
    renderLeaderboard();
  }
}

function renderLeaderboard() {
  const wrap = el("analyst-leaderboard");
  const myBadge = el("my-identity-badge");
  const myTagEl = el("my-author-tag");
  const myHandle = el("warroom-handle")?.value?.trim() || getOrInitCallsign();
  const lang = getLang();

  if (myTagEl) myTagEl.textContent = `#${commState.authorTag}`;

  const isKo = lang === "ko";
  const meRow = commState.leaderboard.find(
    (r) => r.author_handle === myHandle && r.author_tag === commState.authorTag
  );
  const myPts = authState.profile
    ? Number(authState.profile.xp || 0)
    : meRow
      ? Number(meRow.reputation_pts || 0)
      : Object.keys(commState.localPredVotes).length * 2;
  const myRankMeta = authState.profile?.rank_code
    ? getRankMetaByCode(authState.profile.rank_code)
    : meRow?.rank_code
      ? getRankMetaByCode(meRow.rank_code)
      : getRankMeta(myPts);
  if (myBadge) {
    const rankLabel = `${myRankMeta.glyph} ${myRankMeta.code} ${isKo ? myRankMeta.ko : myRankMeta.en}`;
    myBadge.textContent = `@${myHandle} #${commState.authorTag} · ${rankLabel} (${myPts} XP)`;
  }

  if (!wrap) return;
  if (!commState.leaderboard.length) {
    wrap.innerHTML = `<span class="row-desc">${
      isKo
        ? "아직 등록된 기여자가 없습니다. 첫 글이나 댓글을 남겨 첫 번째 기여자가 되어보세요."
        : "No contributors yet — post a thread or reply to become a Founding Analyst."
    }</span>`;
    return;
  }

  wrap.innerHTML = commState.leaderboard
    .map((r, idx) => {
      const pts = Number(r.reputation_pts ?? r.xp ?? 0);
      const rankMeta = r.rank_code ? getRankMetaByCode(r.rank_code) : getRankMeta(pts);
      const tagStr = r.author_tag && r.author_tag !== "0000" ? ` #${escapeHtml(r.author_tag)}` : "";
      return `
        <div class="leader-chip">
          <strong>#${idx + 1}</strong>
          <span class="leader-name">@${escapeHtml(r.author_handle)}${tagStr}</span>
          ${buildRankBadgeHtml(rankMeta, { isKo, compact: true })}
          <span class="author-tag-pill">${pts} XP</span>
        </div>
      `;
    })
    .join("");
}

async function fetchPredictionMarkets() {
  const { data, error } = await supabase
    .from("prediction_market_totals")
    .select("*")
    .order("is_community", { ascending: true })
    .order("id", { ascending: false });
  commState.marketsLoaded = true;
  if (!error && Array.isArray(data)) {
    commState.markets = data;
  }
  renderPredictionMarkets();
  renderOverviewPreview();
}

function renderPredictionMarkets() {
  const wrap = el("prediction-list");
  if (!wrap) return;
  const lang = getLang();

  if (!commState.markets.length) {
    wrap.innerHTML = `<div class="row-desc">${
      !commState.marketsLoaded
        ? (lang === "ko" ? "예측 폴 불러오는 중..." : "Loading prediction polls...")
        : (lang === "ko" ? "현재 진행 중인 예측 폴이 없습니다. 상단 [+ 제안]으로 첫 질문을 올려보세요." : "No active polls yet. Click [+ Propose] above to launch the first poll.")
    }</div>`;
    return;
  }

  wrap.innerHTML = commState.markets
    .map((m) => {
      const yes = Number(m.yes_total || 0);
      const no = Number(m.no_total || 0);
      const total = yes + no;
      const yesPct = total > 0 ? Math.round((yes / total) * 100) : 50;
      const noPct = 100 - yesPct;
      const qText = lang === "ko" && m.question_ko ? m.question_ko : m.question;
      const myChoice = commState.localPredVotes[m.id] || null;
      const commCount = Number(m.comment_count || 0);
      const totalText =
        total > 0
          ? lang === "ko"
            ? `${total}명`
            : `${total} votes`
          : lang === "ko"
            ? "신규"
            : "Open";

      const communityBadge = m.is_community
        ? `<span class="community-poll-tag">USER POLL</span>`
        : "";

      return `
        <article class="pred-card">
          <div>
            <div class="pred-meta">
              <span class="signal-tags">
                <span class="channel-pill">${escapeHtml(m.theater)}</span>
                ${communityBadge}
              </span>
              <span>${escapeHtml(daysUntil(m.closes_at))} · ${escapeHtml(totalText)}</span>
            </div>
            <h3 class="pred-question">${escapeHtml(qText)}</h3>
          </div>
          <div>
            <div class="pred-bar-wrap" aria-label="YES ${yesPct}% vs NO ${noPct}%">
              <div class="pred-bar-yes" style="width: ${yesPct}%"></div>
            </div>
            <div class="pred-stats-row">
              <span class="pred-yes-txt">YES ${yesPct}%</span>
              <span class="pred-no-txt">NO ${noPct}%</span>
            </div>
            <div class="pred-actions">
              <button
                class="pred-btn is-yes ${myChoice === "yes" ? "is-chosen" : ""}"
                data-pred-id="${m.id}"
                data-choice="yes"
                type="button"
                ${myChoice ? "disabled" : ""}
              >
                ${myChoice === "yes" ? "✓ YES" : "Vote YES"}
              </button>
              <button
                class="pred-btn is-no ${myChoice === "no" ? "is-chosen" : ""}"
                data-pred-id="${m.id}"
                data-choice="no"
                type="button"
                ${myChoice ? "disabled" : ""}
              >
                ${myChoice === "no" ? "✓ NO" : "Vote NO"}
              </button>
            </div>
            <div class="pred-foot-row">
              <span>${myChoice ? `Voted ${myChoice.toUpperCase()}` : "Cast vote"}</span>
              <button class="debate-market-btn" data-debate-id="${m.id}" type="button">
                💬 Thread (${commCount})
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  wrap.querySelectorAll("[data-pred-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const marketId = Number(btn.dataset.predId);
      const choice = btn.dataset.choice === "no" ? "no" : "yes";
      btn.disabled = true;
      const voterKey = await getVoterKey();

      const { error } = await supabase.from("prediction_votes").insert({
        market_id: marketId,
        choice,
        voter_key: voterKey,
      });

      if (!error || error.code === "23505") {
        commState.localPredVotes[marketId] = choice;
        localStorage.setItem(PRED_VOTES_KEY, JSON.stringify(commState.localPredVotes));
      }
      await fetchPredictionMarkets();
      renderLeaderboard();
      renderComposerContext();
    });
  });

  wrap.querySelectorAll("[data-debate-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const marketId = Number(btn.dataset.debateId);
      const market = commState.markets.find((m) => m.id === marketId);
      if (!market) return;
      commState.linkedMarket = market;
      commState.citedSignal = null;
      const thSelect = el("warroom-theater");
      if (thSelect && VALID_THEATERS.has(market.theater)) thSelect.value = market.theater;
      const titleEl = el("warroom-title");
      if (titleEl && !titleEl.value.trim()) {
        const q = getLang() === "ko" && market.question_ko ? market.question_ko : market.question;
        titleEl.value = q.slice(0, 140);
      }
      renderComposerContext();
      openComposer({ flair: "analysis", focusTitle: true });
    });
  });
}

function renderComposerContext() {
  const box = el("composer-context-box");
  const txt = el("composer-context-text");
  if (!box || !txt) return;

  if (commState.citedSignal) {
    box.classList.remove("is-hidden");
    txt.textContent = `📰 Citing Intel: [${commState.citedSignal.source}] ${commState.citedSignal.title}`;
    return;
  }

  if (commState.linkedMarket) {
    const pos = commState.localPredVotes[commState.linkedMarket.id];
    const posTag = pos ? ` (Your Badge: VOTED ${pos.toUpperCase()})` : "";
    box.classList.remove("is-hidden");
    txt.textContent = `🎯 Debating Poll: ${commState.linkedMarket.question}${posTag}`;
    return;
  }

  box.classList.add("is-hidden");
  txt.textContent = "";
}

function isFeaturedPost(p) {
  return !p.isVirtual && (Number(p.upvotes || 0) >= 3 || Number(p.reply_count || 0) >= 2);
}

function buildVirtualBriefingPosts() {
  const feed = window.WW3App?.getBriefingFeedData?.();
  if (!feed) return [];
  const items = [];
  const seenKeys = new Set();

  const pushVirtual = (raw, kind) => {
    if (!raw || !raw.title) return;
    const dedupKey = normalizeDiscussUrl(raw.url) || String(raw.title).trim().toLowerCase().slice(0, 48);
    if (seenKeys.has(dedupKey)) return;
    if (findMatchingThread({ title: raw.title, url: raw.url })) return;
    seenKeys.add(dedupKey);
    const theater = VALID_THEATERS.has(raw.theater) ? raw.theater : "GLOBAL";
    items.push({
      isVirtual: true,
      virtualId: `${kind}:${raw.id || dedupKey.slice(0, 20)}`,
      virtualKind: kind,
      title: raw.title,
      body: raw.summary || "",
      flair: kind === "report" ? "analysis" : "osint",
      theater,
      author_handle: kind === "report" ? "J2-REPORTS" : "J2-OSINT",
      source: raw.source || (kind === "report" ? "Think Tank" : "OSINT"),
      url: raw.url || "",
      impact: raw.impact || (kind === "report" ? "REPORT" : "HIGH"),
      verification: raw.verification || (kind === "report" ? "REPORT" : "VERIFIED"),
      created_at: raw.timestamp || new Date().toISOString(),
      upvotes: 0,
      reply_count: 0,
    });
  };

  for (const s of feed.signals || []) pushVirtual(s, "signal");
  for (const r of feed.reports || []) pushVirtual(r, "report");
  return items;
}

function renderFlairBar() {
  const bar = el("comm-flair-bar");
  if (!bar) return;
  const virtuals = buildVirtualBriefingPosts();
  const counts = {
    ALL: commState.posts.length + virtuals.length,
    briefing: virtuals.length,
    featured: commState.posts.filter(isFeaturedPost).length,
  };
  for (const fl of VALID_FLAIRS) counts[fl] = 0;
  for (const p of commState.posts) {
    const fl = VALID_FLAIRS.has(p.flair) ? p.flair : "discussion";
    counts[fl] = (counts[fl] || 0) + 1;
  }
  for (const v of virtuals) {
    counts[v.flair] = (counts[v.flair] || 0) + 1;
  }

  const keys = ["ALL", "briefing", "featured", "discussion", "analysis", "scenario", "survival", "osint", "question"];
  bar.innerHTML = keys
    .map((key) => {
      const isActive = commState.postFlair === key;
      const extraClass = key === "ALL" ? "" : `is-${key}`;
      return `
        <button type="button" class="flair-chip ${extraClass} ${isActive ? "is-active" : ""}" data-comm-flair="${key}">
          <span>${escapeHtml(flairLabel(key))}</span>
          <span class="flair-count">${counts[key] || 0}</span>
        </button>
      `;
    })
    .join("");

  bar.querySelectorAll("[data-comm-flair]").forEach((btn) => {
    btn.addEventListener("click", () => {
      commState.postFlair = btn.dataset.commFlair || "ALL";
      closePostThread(true);
      renderFlairBar();
      renderWarRoomPosts();
    });
  });
}

async function fetchWarRoomPosts() {
  const { data, error } = await supabase
    .from("war_room_feed")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(80);
  commState.postsLoaded = true;
  if (!error && Array.isArray(data)) {
    const cleanPosts = data.filter((p) => !isLegacySeedRow(p));
    commState.posts = cleanPosts;
    const badge = el("warroom-count-badge");
    if (badge) {
      badge.textContent = String(cleanPosts.length);
      badge.classList.toggle("is-hidden", cleanPosts.length <= 0);
    }
    renderFlairBar();
    renderWarRoomPosts();
    renderThreadView();
    renderOverviewPreview();
    fetchLeaderboard();
    window.dispatchEvent(new CustomEvent("ww3:community-updated"));
  }
}

async function fetchRepliesForPost(postId) {
  const { data, error } = await supabase
    .from("war_room_replies_feed")
    .select("*")
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (!error && Array.isArray(data)) {
    commState.repliesByPost[postId] = data;
    renderThreadView();
  }
}

function getFilteredSortedPosts() {
  const q = commState.searchQuery.trim().toLowerCase();
  const combined = [...commState.posts, ...buildVirtualBriefingPosts()];
  let items = combined.filter((p) => {
    const fl = VALID_FLAIRS.has(p.flair) ? p.flair : "discussion";
    if (commState.postFlair === "briefing") {
      if (!p.isVirtual) return false;
    } else if (commState.postFlair === "featured") {
      if (!isFeaturedPost(p)) return false;
    } else if (commState.postFlair !== "ALL" && fl !== commState.postFlair) {
      return false;
    }
    if (commState.postTheater !== "ALL" && p.theater !== commState.postTheater) return false;
    if (q) {
      const hay = `${p.title || ""} ${p.body || ""} ${p.author_handle || ""} ${p.cited_signal_title || ""} ${p.source || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (commState.postSort === "hot") {
    const now = Date.now();
    items = [...items].sort((a, b) => {
      const tsA = Date.parse(a.created_at) || now;
      const tsB = Date.parse(b.created_at) || now;
      const ageA = Math.max(0.2, (now - tsA) / 3600000);
      const ageB = Math.max(0.2, (now - tsB) / 3600000);
      const boostA = a.isVirtual ? 1.4 : 3.2;
      const boostB = b.isVirtual ? 1.4 : 3.2;
      const hotA = (Number(a.upvotes || 0) + Number(a.reply_count || 0) * 1.6 + boostA) / Math.pow(ageA + 2, 1.3);
      const hotB = (Number(b.upvotes || 0) + Number(b.reply_count || 0) * 1.6 + boostB) / Math.pow(ageB + 2, 1.3);
      return hotB - hotA;
    });
  } else if (commState.postSort === "latest") {
    items = [...items].sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  } else if (commState.postSort === "top") {
    items = [...items].sort(
      (a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0) || (a.isVirtual ? 1 : 0) - (b.isVirtual ? 1 : 0) || String(b.created_at || "").localeCompare(String(a.created_at || ""))
    );
  } else if (commState.postSort === "comments") {
    items = [...items].sort(
      (a, b) => Number(b.reply_count || 0) - Number(a.reply_count || 0) || Number(b.upvotes || 0) - Number(a.upvotes || 0)
    );
  }

  return items;
}

function buildPostAttachmentsHtml(p, marketMap, lang) {
  let posHtml = "";
  if (p.linked_market_id && p.market_position) {
    posHtml = `<span class="pos-badge is-${escapeHtml(p.market_position)}">VOTED ${escapeHtml(p.market_position.toUpperCase())}</span>`;
  }

  let contextHtml = "";
  if (p.cited_signal_title || p.cited_signal_url) {
    const srcLabel = escapeHtml(p.cited_signal_source || "Link");
    const linkTitle = escapeHtml(p.cited_signal_title || p.cited_signal_url);
    contextHtml +=
      p.cited_signal_url && /^https?:\/\//i.test(p.cited_signal_url)
        ? `<a class="cited-box" href="${escapeHtml(p.cited_signal_url)}" target="_blank" rel="noopener noreferrer">🔗 <strong>${srcLabel}:</strong> ${linkTitle} ↗</a>`
        : `<div class="cited-box">📰 <strong>${srcLabel}:</strong> ${linkTitle}</div>`;
  } else if (p.linked_market_id && marketMap.has(p.linked_market_id)) {
    const lm = marketMap.get(p.linked_market_id);
    const q = lang === "ko" && lm.question_ko ? lm.question_ko : lm.question;
    contextHtml += `<div class="cited-box">🎯 <strong>Poll Thesis:</strong> ${escapeHtml(q)}</div>`;
  }

  let scenarioChipHtml = "";
  if (p.attached_score !== null && p.attached_score !== undefined && p.attached_scenarios) {
    const loadText =
      lang === "ko"
        ? `⚡ 시뮬레이션 ${Number(p.attached_score).toFixed(1)}% 계기판에 적용`
        : `⚡ What-If ${Number(p.attached_score).toFixed(1)}% — Load on Dial`;
    scenarioChipHtml = `
      <button
        class="attached-sim-btn"
        type="button"
        data-load-scenarios="${escapeHtml(p.attached_scenarios)}"
      >
        ${escapeHtml(loadText)} (${escapeHtml(p.attached_scenarios)})
      </button>
    `;
  }

  return { posHtml, contextHtml, scenarioChipHtml };
}

function renderWarRoomPosts() {
  const wrap = el("warroom-post-list");
  if (!wrap) return;
  const lang = getLang();
  const stanceLabels = {
    chill: lang === "ko" ? "🟢 국지전" : "🟢 CONTAINED",
    spicy: lang === "ko" ? "🟡 확전 경계" : "🟡 ESCALATING",
    cooked: lang === "ko" ? "🔴 임계 경보" : "🔴 CRITICAL",
  };
  const marketMap = new Map(commState.markets.map((m) => [m.id, m]));
  const items = getFilteredSortedPosts();

  if (!items.length) {
    if (commState.posts.length === 0) {
      const isKo = lang === "ko";
      const starters = [
        {
          flair: "analysis",
          title: isKo ? "🧠 실시간 전선 정세 분석" : "🧠 Live Frontline Analysis",
          desc: isKo ? "지금 가장 위험하다고 보는 전선과 근거를 공유하세요." : "Break down which theater carries the highest near-term risk.",
        },
        {
          flair: "scenario",
          title: isKo ? "⚡ What-If 시나리오 공유" : "⚡ Share a What-If Scenario",
          desc: isKo ? "현재 시뮬레이션 결과를 첨부해 확전 분기점을 토론하세요." : "Attach your escalation model and stress-test it with others.",
        },
        {
          flair: "survival",
          title: isKo ? "🎒 생존 키트 점검 공유" : "🎒 Survival Kit Check-In",
          desc: isKo ? "현재 단계 기준 실제로 챙겨둔 물품과 현실 팁을 나누세요." : "Compare practical 72h–14d essentials and household readiness.",
        },
        {
          flair: "question",
          title: isKo ? "❓ 첫 번째 질문 올리기" : "❓ Ask the First Question",
          desc: isKo ? "지표 해석·시장 충격·외교 뉴스 중 궁금한 점을 물어보세요." : "Ask about index scoring, market shocks, or breaking OSINT.",
        },
      ];
      wrap.innerHTML = `
        <div class="comm-empty-launch">
          <div class="comm-empty-head">
            <span class="comm-empty-badge">${isKo ? "LIVE · 런칭 오픈" : "LIVE · OPEN FORUM"}</span>
            <h3 class="comm-empty-title">${isKo ? "워룸 커뮤니티가 열렸습니다 — 첫 번째 토론을 시작해 보세요" : "War Room Community is live — start the first thread"}</h3>
            <p class="comm-empty-sub">${isKo ? "별도 회원가입 없이 익명 콜사인으로 바로 글을 남길 수 있습니다. 아래 주제를 누르면 작성창이 즉시 열립니다." : "No login required — post immediately with your cryptographic callsign. Pick a starter below to open the composer."}</p>
          </div>
          <div class="comm-starter-grid">
            ${starters
              .map(
                (s) => `
              <button type="button" class="comm-starter-btn" data-starter-flair="${s.flair}">
                <span class="comm-starter-title">${escapeHtml(s.title)}</span>
                <span class="comm-starter-desc">${escapeHtml(s.desc)}</span>
              </button>`
              )
              .join("")}
          </div>
        </div>
      `;
      wrap.querySelectorAll("[data-starter-flair]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openComposer({ flair: btn.dataset.starterFlair });
        });
      });
    } else {
      wrap.innerHTML = `<div class="signal-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;"><span class="row-desc">${
        lang === "ko" ? "선택한 필터·검색어와 일치하는 게시물이 없습니다." : "No forum posts match the current filter or search."
      }</span><button type="button" class="btn-ghost" data-comm-reset-filter="1">${
        lang === "ko" ? "필터 초기화" : "Reset Filters"
      }</button></div>`;
      wrap.querySelector("[data-comm-reset-filter]")?.addEventListener("click", () => {
        commState.postFlair = "ALL";
        commState.postTheater = "ALL";
        commState.searchQuery = "";
        const thSel = el("warroom-th-filter");
        if (thSel) thSel.value = "ALL";
        const sIn = el("warroom-search");
        if (sIn) sIn.value = "";
        renderFlairBar();
        renderWarRoomPosts();
      });
    }
    return;
  }

  const virtualMap = new Map();
  const starterBannerHtml =
    commState.posts.length === 0 && items.some((it) => it.isVirtual)
      ? `<div class="comm-starter-strip">
           <span class="comm-starter-strip-text"><strong>${lang === "ko" ? "LIVE · 워룸 오픈" : "LIVE · OPEN FORUM"}</strong> ${lang === "ko" ? "실시간 J2 속보·리포트에 바로 댓글을 달거나 첫 직접 토론을 올려보세요." : "Jump into any live J2 briefing below or start the first community thread."}</span>
           <button type="button" class="btn-chip is-accent" data-starter-open="1">${lang === "ko" ? "+ 첫 글 쓰기" : "+ New Thread"}</button>
         </div>`
      : "";

  wrap.innerHTML =
    starterBannerHtml +
    items
      .map((p) => {
        if (p.isVirtual) {
          virtualMap.set(p.virtualId, p);
          const isKo = lang === "ko";
          const isRep = p.virtualKind === "report";
          const deskBadge = isRep
            ? isKo ? "📑 J2 리포트" : "📑 J2 REPORT"
            : isKo ? "🚨 J2 속보" : "🚨 J2 FLASH";
          const verTag = isRep
            ? `<span class="j2-ver-pill is-report">THINK TANK</span>`
            : `<span class="j2-ver-pill is-${escapeHtml(String(p.impact || "HIGH").toLowerCase())}">${escapeHtml(p.impact || "HIGH")}</span>`;
          const extHtml = p.url && /^https?:\/\//i.test(p.url)
            ? `<a class="reply-toggle-btn j2-ext-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${isKo ? "원문 ↗" : "Source ↗"}</a>`
            : "";
          return `
            <article class="reddit-card is-j2-briefing">
              <div class="vote-rail is-j2-rail" aria-hidden="true">
                <span class="j2-rail-icon">${isRep ? "📑" : "🚨"}</span>
                <span class="j2-rail-tag">J2</span>
              </div>
              <div class="reddit-card-main">
                <div class="reddit-meta-row">
                  <span class="j2-desk-badge ${isRep ? "is-report" : "is-signal"}">${escapeHtml(deskBadge)}</span>
                  ${verTag}
                  <span class="channel-pill">${escapeHtml(p.theater)}</span>
                  <strong class="post-author">${escapeHtml(p.source)}</strong>
                  <span class="reddit-time">${escapeHtml(formatTimeAgo(p.created_at))}</span>
                </div>
                <button class="reddit-title-btn" data-discuss-virtual="${escapeHtml(p.virtualId)}" type="button">
                  ${escapeHtml(p.title)}
                </button>
                ${p.body ? `<p class="reddit-body-preview" data-discuss-virtual="${escapeHtml(p.virtualId)}">${escapeHtml(p.body)}</p>` : ""}
                <div class="reddit-actions-row">
                  <button class="reply-toggle-btn is-j2-cta" data-discuss-virtual="${escapeHtml(p.virtualId)}" type="button">
                    💬 ${isKo ? "토론 시작 · 의견 남기기" : "Start Discussion"}
                  </button>
                  ${extHtml}
                </div>
              </div>
            </article>
          `;
        }
        const postKey = `post:${p.id}`;
      if (commState.reportedItems.has(postKey) && !commState.revealedReported.has(p.id)) {
        return `
          <div class="reported-collapsed-card">
            <span>🚩 ${lang === "ko" ? "신고 처리되어 접힌 게시물입니다." : "You reported and hid this post."}</span>
            <button class="btn-chip" data-reveal-post="${p.id}" type="button">${lang === "ko" ? "보기" : "Show"}</button>
          </div>
        `;
      }

      const upvoted = commState.localUpvotes.has(p.id);
      const fl = VALID_FLAIRS.has(p.flair) ? p.flair : "discussion";
      const stanceTxt = stanceLabels[p.stance] || stanceLabels.spicy;
      const tagStr = p.author_tag && p.author_tag !== "0000" ? ` <span class="author-tag-pill">#${escapeHtml(p.author_tag)}</span>` : "";
      const leaderEntry = commState.leaderboard.find(
        (l) => l.author_handle === p.author_handle && l.author_tag === p.author_tag
      );
      const postRankCode = p.author_rank_code || p.rank_code;
      const postRankMeta = postRankCode
        ? getRankMetaByCode(postRankCode)
        : leaderEntry?.rank_code
          ? getRankMetaByCode(leaderEntry.rank_code)
          : leaderEntry
            ? getRankMeta(Number(leaderEntry.reputation_pts || 0))
            : null;
      const rankHtml = postRankMeta
        ? buildRankBadgeHtml(postRankMeta, { isKo: lang === "ko", compact: true })
        : "";
      const { posHtml, contextHtml, scenarioChipHtml } = buildPostAttachmentsHtml(p, marketMap, lang);
      const replyCount = Number(p.reply_count || 0);
      const postTitle = derivePostTitle(p);
      const canDelete = Boolean(p.can_self_manage && p.author_tag === commState.authorTag && !p.is_hidden);
      const modUi = buildInlineModUi("post", p.id, canDelete, lang);

      return `
        <article class="reddit-card">
          <div class="vote-rail">
            <button
              class="rail-up-btn ${upvoted ? "is-upvoted" : ""}"
              data-upvote-id="${p.id}"
              type="button"
              aria-label="Upvote post"
              ${upvoted ? "disabled" : ""}
            >▲</button>
            <strong class="rail-count">${Number(p.upvotes || 0)}</strong>
          </div>

          <div class="reddit-card-main">
            <div class="reddit-meta-row">
              <span class="flair-badge is-${escapeHtml(fl)}">${escapeHtml(flairLabel(fl))}</span>
              <span class="channel-pill">${escapeHtml(p.theater)}</span>
              <strong class="post-author">@${escapeHtml(p.author_handle)}</strong>${tagStr}
              ${rankHtml}
              <span class="stance-pill is-${escapeHtml(p.stance)}">${escapeHtml(stanceTxt)}</span>
              ${posHtml}
              <span class="reddit-time">${escapeHtml(formatTimeAgo(p.created_at))}</span>
            </div>

            <button class="reddit-title-btn" data-open-post="${p.id}" type="button">
              ${escapeHtml(postTitle)}
            </button>

            <p class="reddit-body-preview" data-open-post="${p.id}">${escapeHtml(p.body)}</p>
            ${contextHtml}
            ${scenarioChipHtml}

            <div class="reddit-actions-row">
              <button class="reply-toggle-btn" data-open-post="${p.id}" type="button">
                💬 ${lang === "ko" ? `댓글 ${replyCount}개` : `${replyCount} Comment${replyCount === 1 ? "" : "s"}`}
              </button>
              <button class="reply-toggle-btn" data-share-post="${p.id}" type="button">
                🔗 ${lang === "ko" ? "글 링크 복사" : "Share"}
              </button>
              <button class="reply-toggle-btn" data-open-report="${postKey}" type="button">
                🚩 ${lang === "ko" ? "신고" : "Report"}
              </button>
              ${
                canDelete
                  ? `<button class="reply-toggle-btn" data-open-delete="${postKey}" type="button">🗑 ${lang === "ko" ? "삭제" : "Delete"}</button>`
                  : ""
              }
            </div>
            ${modUi}
          </div>
        </article>
      `;
    })
    .join("");

  wrap.querySelector("[data-starter-open]")?.addEventListener("click", () => openComposer({ flair: "discussion" }));
  wrap.querySelectorAll("[data-discuss-virtual]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = virtualMap.get(btn.dataset.discussVirtual);
      if (!v) return;
      openQuickDiscussModal({
        citedSignal: { title: v.title, url: v.url, source: v.source },
        theater: v.theater,
        defaultMode: "analysis",
      });
    });
  });
  wrap.querySelectorAll("[data-open-post]").forEach((btn) => {
    btn.addEventListener("click", () => openPostThread(Number(btn.dataset.openPost), true));
  });
  wrap.querySelectorAll("[data-load-scenarios]").forEach((btn) => {
    btn.addEventListener("click", () => window.WW3App?.loadScenarioIds?.(btn.dataset.loadScenarios || ""));
  });
  wrap.querySelectorAll("[data-share-post]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pid = btn.dataset.sharePost;
      const shareUrl = `${window.location.origin}${window.location.pathname}?tab=warroom&post=${pid}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        btn.textContent = getLang() === "ko" ? "복사 완료 ✓" : "Copied ✓";
        window.setTimeout(() => renderWarRoomPosts(), 1400);
      } catch {
        // Fallback no-op
      }
    });
  });
  bindPostUpvoteButtons(wrap);
  bindModerationActions(wrap);
}

function bindPostUpvoteButtons(container) {
  container.querySelectorAll("[data-upvote-id]").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const postId = Number(btn.dataset.upvoteId);
      btn.disabled = true;
      const voterKey = await getVoterKey();
      const { error } = await supabase.from("war_room_upvotes").insert({
        post_id: postId,
        voter_key: voterKey,
      });
      if (!error || error.code === "23505") {
        commState.localUpvotes.add(postId);
        localStorage.setItem(POST_UPVOTES_KEY, JSON.stringify(Array.from(commState.localUpvotes)));
      }
      await Promise.all([fetchWarRoomPosts(), fetchLeaderboard()]);
    });
  });
}

function buildCommentTreeHtml(repliesByParent, parentId, depth, lang) {
  const list = repliesByParent.get(parentId) || [];
  if (!list.length) return "";

  const sorted = [...list].sort(
    (a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0) || a.created_at.localeCompare(b.created_at)
  );

  return sorted
    .map((r) => {
      const tagStr = r.author_tag && r.author_tag !== "0000" ? ` #${escapeHtml(r.author_tag)}` : "";
      const dot = r.stance === "cooked" ? "🔴" : r.stance === "chill" ? "🟢" : "🟡";
      const upvoted = commState.localReplyUpvotes.has(r.id);
      const isReplyingHere = commState.replyTargetId === r.id;
      const childrenHtml = buildCommentTreeHtml(repliesByParent, r.id, depth + 1, lang);

      if (r.is_hidden) {
        return `
          <div class="comment-node ${depth > 0 ? "is-nested" : ""}">
            <div class="comment-card is-quarantined">
              <div class="comment-body">${
                lang === "ko"
                  ? "[신고 누적으로 자동 격리된 댓글입니다]"
                  : "[Comment quarantined by community reports]"
              }</div>
            </div>
            ${childrenHtml ? `<div class="comment-children ${depth >= 3 ? "is-flat-cap" : ""}">${childrenHtml}</div>` : ""}
          </div>
        `;
      }

      const replyKey = `reply:${r.id}`;
      const canDelete = Boolean(r.can_self_manage && r.author_tag === commState.authorTag && !r.is_hidden);
      const modUi = buildInlineModUi("reply", r.id, canDelete, lang);

      return `
        <div class="comment-node ${depth > 0 ? "is-nested" : ""}">
          <div class="comment-card">
            <div class="comment-head">
              <strong>${dot} @${escapeHtml(r.author_handle)}${tagStr}</strong>
              <span class="reddit-time">${escapeHtml(formatTimeAgo(r.created_at))}</span>
            </div>
            <div class="comment-body">${escapeHtml(r.body)}</div>
            <div class="comment-actions">
              <button
                class="comment-act-btn ${upvoted ? "is-upvoted" : ""}"
                data-reply-upvote="${r.id}"
                type="button"
                ${upvoted ? "disabled" : ""}
              >▲ ${Number(r.upvotes || 0)}</button>
              <button class="comment-act-btn" data-reply-to="${r.id}" type="button">
                ↪ ${lang === "ko" ? "답글 달기" : "Reply"}
              </button>
              <button class="comment-act-btn" data-open-report="${replyKey}" type="button">
                🚩 ${lang === "ko" ? "신고" : "Report"}
              </button>
              ${
                canDelete
                  ? `<button class="comment-act-btn" data-open-delete="${replyKey}" type="button">🗑 ${lang === "ko" ? "삭제" : "Delete"}</button>`
                  : ""
              }
            </div>
            ${modUi}
            ${
              isReplyingHere
                ? `
              <form class="reply-form child-reply-form" data-child-reply-form="${r.id}">
                <input
                  class="reply-input"
                  type="text"
                  minlength="2"
                  maxlength="1200"
                  placeholder="${lang === "ko" ? `@${escapeHtml(r.author_handle)}님에게 대댓글 남기기...` : `Reply to @${escapeHtml(r.author_handle)}...`}"
                  required
                />
                <button class="btn-chip is-accent" type="submit">${lang === "ko" ? "등록" : "Reply"}</button>
                <button class="btn-ghost" data-cancel-child-reply type="button">${lang === "ko" ? "취소" : "Cancel"}</button>
                <span class="reply-status-msg child-reply-status"></span>
              </form>
            `
                : ""
            }
          </div>
          ${childrenHtml ? `<div class="comment-children ${depth >= 3 ? "is-flat-cap" : ""}">${childrenHtml}</div>` : ""}
        </div>
      `;
    })
    .join("");
}

function renderThreadView() {
  const wrap = el("warroom-thread-view");
  if (!wrap || commState.activePostId === null) return;
  const lang = getLang();
  const post = commState.posts.find((p) => p.id === commState.activePostId);
  if (!post) {
    wrap.innerHTML = `
      <button id="btn-back-feed" class="btn-ghost" type="button">← ${lang === "ko" ? "목록으로" : "Back to Feed"}</button>
      <div class="signal-card" style="margin-top:12px;"><span class="row-desc">Loading thread...</span></div>
    `;
    el("btn-back-feed")?.addEventListener("click", () => closePostThread(true));
    return;
  }

  const upvoted = commState.localUpvotes.has(post.id);
  const fl = VALID_FLAIRS.has(post.flair) ? post.flair : "discussion";
  const tagStr = post.author_tag && post.author_tag !== "0000" ? ` <span class="author-tag-pill">#${escapeHtml(post.author_tag)}</span>` : "";
  const marketMap = new Map(commState.markets.map((m) => [m.id, m]));
  const { posHtml, contextHtml, scenarioChipHtml } = buildPostAttachmentsHtml(post, marketMap, lang);
  const replies = commState.repliesByPost[post.id] || [];

  const byParent = new Map();
  for (const r of replies) {
    const key = r.parent_reply_id ?? null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(r);
  }
  const treeHtml =
    replies.length > 0
      ? buildCommentTreeHtml(byParent, null, 0, lang)
      : `<div class="row-desc">${lang === "ko" ? "아직 댓글이 없습니다. 첫 의견을 남겨보세요." : "No comments yet. Start the discussion below."}</div>`;

  const threadKey = `post:${post.id}`;
  const canDeletePost = Boolean(post.can_self_manage && post.author_tag === commState.authorTag && !post.is_hidden);
  const heroModUi = buildInlineModUi("post", post.id, canDeletePost, lang);
  const heroLeader = commState.leaderboard.find(
    (l) => l.author_handle === post.author_handle && l.author_tag === post.author_tag
  );
  const heroRankCode = post.author_rank_code || post.rank_code;
  const heroRankMeta = heroRankCode
    ? getRankMetaByCode(heroRankCode)
    : heroLeader?.rank_code
      ? getRankMetaByCode(heroLeader.rank_code)
      : heroLeader
        ? getRankMeta(Number(heroLeader.reputation_pts || 0))
        : null;
  const heroRankHtml = heroRankMeta
    ? buildRankBadgeHtml(heroRankMeta, { isKo: lang === "ko", compact: true })
    : "";

  wrap.innerHTML = `
    <div class="thread-topbar">
      <button id="btn-back-feed" class="btn-ghost" type="button">← ${lang === "ko" ? "전체 게시물로" : "Back to All Posts"}</button>
      <span class="mono-tag">${lang === "ko" ? `스레드 #${post.id}` : `THREAD #${post.id}`}</span>
    </div>

    <article class="reddit-card thread-hero-card">
      <div class="vote-rail">
        <button
          class="rail-up-btn ${upvoted ? "is-upvoted" : ""}"
          data-upvote-id="${post.id}"
          type="button"
          ${upvoted ? "disabled" : ""}
        >▲</button>
        <strong class="rail-count">${Number(post.upvotes || 0)}</strong>
      </div>
      <div class="reddit-card-main">
        <div class="reddit-meta-row">
          <span class="flair-badge is-${escapeHtml(fl)}">${escapeHtml(flairLabel(fl))}</span>
          <span class="channel-pill">${escapeHtml(post.theater)}</span>
          <strong class="post-author">@${escapeHtml(post.author_handle)}</strong>${tagStr}
          ${heroRankHtml}
          ${posHtml}
          <span class="reddit-time">${escapeHtml(formatTimeAgo(post.created_at))}</span>
        </div>
        <h2 class="thread-full-title">${escapeHtml(derivePostTitle(post))}</h2>
        <div class="thread-full-body">${escapeHtml(post.body)}</div>
        ${contextHtml}
        ${scenarioChipHtml}
        <div class="reddit-actions-row">
          <button class="reply-toggle-btn" data-open-report="${threadKey}" type="button">
            🚩 ${lang === "ko" ? "신고" : "Report"}
          </button>
          ${
            canDeletePost
              ? `<button class="reply-toggle-btn" data-open-delete="${threadKey}" type="button">🗑 ${lang === "ko" ? "삭제" : "Delete"}</button>`
              : ""
          }
        </div>
        ${heroModUi}
      </div>
    </article>

    <div class="thread-comments-box">
      <h3 class="thread-comments-title">💬 ${lang === "ko" ? `댓글 ${replies.length}개` : `${replies.length} Comments`}</h3>
      <form id="thread-root-reply-form" class="reply-form root-reply-form">
        <input
          id="thread-root-reply-input"
          class="reply-input"
          type="text"
          minlength="2"
          maxlength="1200"
          placeholder="${lang === "ko" ? "이 게시물에 대한 생각이나 근거를 남기세요..." : "Add your thoughts, counter-argument, or question to this thread..."}"
          required
        />
        <button class="btn-chip is-accent" type="submit">${lang === "ko" ? "댓글 등록" : "Comment"}</button>
      </form>
      <div id="thread-reply-status" class="reply-status-msg"></div>
      <div class="comment-tree">${treeHtml}</div>
    </div>
  `;

  el("btn-back-feed")?.addEventListener("click", () => closePostThread(true));
  bindPostUpvoteButtons(wrap);
  bindModerationActions(wrap);

  wrap.querySelectorAll("[data-load-scenarios]").forEach((btn) => {
    btn.addEventListener("click", () => window.WW3App?.loadScenarioIds?.(btn.dataset.loadScenarios || ""));
  });

  el("thread-root-reply-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = el("thread-root-reply-input");
    const statusEl = el("thread-reply-status");
    const text = (input?.value || "").trim();
    if (text.length < 2) return;
    const res = await submitReplyRow(post.id, null, text, e.currentTarget.querySelector("button"), statusEl);
    if (res.ok && input) input.value = "";
  });

  wrap.querySelectorAll("[data-reply-to]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = Number(btn.dataset.replyTo);
      commState.replyTargetId = commState.replyTargetId === targetId ? null : targetId;
      renderThreadView();
      if (commState.replyTargetId) {
        wrap.querySelector(`[data-child-reply-form="${targetId}"] .reply-input`)?.focus();
      }
    });
  });

  wrap.querySelectorAll("[data-cancel-child-reply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      commState.replyTargetId = null;
      renderThreadView();
    });
  });

  wrap.querySelectorAll("[data-child-reply-form]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const parentId = Number(form.dataset.childReplyForm);
      const input = form.querySelector(".reply-input");
      const statusEl = form.querySelector(".child-reply-status");
      const text = (input?.value || "").trim();
      if (text.length < 2) return;
      const res = await submitReplyRow(post.id, parentId, text, form.querySelector("button"), statusEl);
      if (res.ok) commState.replyTargetId = null;
    });
  });

  wrap.querySelectorAll("[data-reply-upvote]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const replyId = Number(btn.dataset.replyUpvote);
      btn.disabled = true;
      const voterKey = await getVoterKey();
      const { error } = await supabase.from("war_room_reply_upvotes").insert({
        reply_id: replyId,
        voter_key: voterKey,
      });
      if (!error || error.code === "23505") {
        commState.localReplyUpvotes.add(replyId);
        localStorage.setItem(REPLY_UPVOTES_KEY, JSON.stringify(Array.from(commState.localReplyUpvotes)));
      }
      await fetchRepliesForPost(post.id);
    });
  });
}

async function submitReplyRow(postId, parentReplyId, bodyText, submitBtn, statusEl) {
  await getVoterKey();
  const handle = (el("warroom-handle")?.value || "").trim().slice(0, 24) || getOrInitCallsign();
  const stance = el("warroom-stance")?.value || "spicy";
  if (submitBtn) submitBtn.disabled = true;
  if (statusEl) statusEl.textContent = "";

  const { error } = await supabase.from("war_room_replies").insert({
    post_id: postId,
    parent_reply_id: parentReplyId,
    author_handle: handle,
    author_tag: commState.authorTag,
    author_key: commState.voterKey,
    stance,
    body: bodyText.slice(0, 1200),
  });

  if (submitBtn) submitBtn.disabled = false;
  if (error) {
    if (statusEl) statusEl.textContent = formatModerationError(error, getLang());
    return { ok: false, error };
  }
  await Promise.all([fetchRepliesForPost(postId), fetchWarRoomPosts(), fetchLeaderboard()]);
  return { ok: true, error: null };
}

function renderOverviewPreview() {
  const hubMeta = el("hub-comm-meta");
  if (hubMeta) {
    const isKo = getLang() === "ko";
    if (commState.posts.length === 0) {
      hubMeta.textContent = isKo
        ? `첫 토론 열기 · 예측 폴 ${commState.markets.length}개 실시간`
        : `Start first thread · ${commState.markets.length} live polls`;
    } else {
      hubMeta.textContent = isKo
        ? `게시물 ${commState.posts.length}건 · 예측 폴 ${commState.markets.length}개 실시간`
        : `${commState.posts.length} forum threads · ${commState.markets.length} active polls`;
    }
  }
}

function updateComposerSimAttachment() {
  const snap = window.WW3App?.getSimulationSnapshot?.();
  const wrap = el("attach-sim-wrap");
  const label = el("attach-sim-label");
  const check = el("attach-sim-check");
  if (!wrap || !label || !check) return;

  if (snap && snap.hasSim && snap.scenarioIds.length > 0) {
    wrap.classList.remove("is-hidden");
    label.textContent =
      getLang() === "ko"
        ? `내 What-If 시뮬레이션 첨부 (${snap.activeScore.toFixed(1)}% · ${snap.scenarioLabels.join(" + ")})`
        : `Attach my active What-If simulation (${snap.activeScore.toFixed(1)}% · ${snap.scenarioLabels.join(" + ")})`;
  } else {
    wrap.classList.add("is-hidden");
    check.checked = false;
  }
}

function bindWarRoomEvents() {
  const handleInput = el("warroom-handle");
  if (handleInput) {
    handleInput.value = getOrInitCallsign();
    handleInput.addEventListener("change", () => {
      const cleaned = handleInput.value.trim().slice(0, 24);
      if (cleaned.length >= 2) {
        localStorage.setItem(CALLSIGN_KEY, cleaned);
        renderLeaderboard();
      }
    });
  }

  el("btn-open-composer")?.addEventListener("click", () => openComposer());
  el("btn-prompt-expand")?.addEventListener("click", () => openComposer());
  el("btn-prompt-new")?.addEventListener("click", () => openComposer());
  el("btn-cancel-composer")?.addEventListener("click", closeComposer);
  const renderComposerIntelPicker = () => {
    const picker = el("composer-intel-picker");
    const listEl = el("composer-picker-list");
    const toggleBtn = el("btn-toggle-intel-picker");
    const searchIn = el("composer-picker-search");
    const isKo = getLang() === "ko";
    if (toggleBtn) {
      toggleBtn.textContent = isKo ? "📎 실시간 징후·시장 지표 첨부" : "📎 Cite Live Intel / Market";
    }
    if (searchIn) {
      searchIn.placeholder = isKo
        ? "키워드 검색 (예: 호르무즈, NATO, 원유, 금, TSMC)..."
        : "Filter by keyword (e.g. Hormuz, NATO, Oil, Gold, TSMC)...";
    }
    if (!picker || !listEl || !commState.pickerOpen) return;

    picker.querySelectorAll("[data-picker-tab]").forEach((b) => {
      const k = b.dataset.pickerTab;
      b.classList.toggle("is-active", k === commState.pickerTab);
      if (k === "signals") b.textContent = isKo ? "📡 실시간 징후" : "📡 Live Signals";
      else if (k === "reports") b.textContent = isKo ? "📑 국방 리포트" : "📑 Defense Reports";
      else if (k === "markets") b.textContent = isKo ? "📈 전쟁 시장 지표" : "📈 War Markets";
    });

    const data = window.WW3App?.getComposerAttachables?.() || { signals: [], reports: [], markets: [] };
    const q = (commState.pickerQuery || "").trim().toLowerCase();
    const tab = commState.pickerTab || "signals";
    const rawItems = tab === "reports" ? data.reports : tab === "markets" ? data.markets : data.signals;

    const filtered = (rawItems || [])
      .filter((it) => {
        if (!q) return true;
        const hay =
          tab === "markets"
            ? `${it.label || ""} ${it.symbol || ""} ${it.category || ""}`.toLowerCase()
            : `${it.title || ""} ${it.source || ""} ${it.theater || ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);

    if (!filtered.length) {
      listEl.innerHTML = `<div class="picker-empty">${isKo ? "일치하는 실시간 데이터가 없습니다." : "No matching live items found."}</div>`;
      return;
    }

    if (tab === "markets") {
      listEl.innerHTML = filtered
        .map((m, i) => {
          const pct = Number(m.pct_change || 0);
          const pctStr = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
          const priceStr = m.price >= 1000 ? m.price.toLocaleString(undefined, { maximumFractionDigits: 2 }) : m.price.toFixed(2);
          const chgCls = pct > 0.05 ? "is-up" : pct < -0.05 ? "is-down" : "";
          return `<div class="picker-item"><div class="picker-item-main"><span class="channel-pill">${escapeHtml(m.symbol)}</span><strong class="picker-item-title">${escapeHtml(m.label)}</strong><span class="picker-item-price">${escapeHtml(priceStr)}</span><span class="picker-item-chg ${chgCls}">${escapeHtml(pctStr)}</span></div><button type="button" class="btn-chip is-accent picker-attach-btn" data-pick-idx="${i}">${isKo ? "첨부" : "Attach"}</button></div>`;
        })
        .join("");
    } else {
      listEl.innerHTML = filtered
        .map(
          (it, i) =>
            `<div class="picker-item"><div class="picker-item-main"><span class="channel-pill">${escapeHtml(it.theater || "GLOBAL")}</span><span class="picker-item-src">${escapeHtml(it.source || "INTEL")}</span><span class="picker-item-title">${escapeHtml(it.title)}</span></div><button type="button" class="btn-chip is-accent picker-attach-btn" data-pick-idx="${i}">${isKo ? "첨부" : "Attach"}</button></div>`
        )
        .join("");
    }

    listEl.querySelectorAll("[data-pick-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const picked = filtered[Number(btn.dataset.pickIdx)];
        if (!picked) return;
        if (tab === "markets") {
          const pct = Number(picked.pct_change || 0);
          const pctStr = `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
          const priceStr = picked.price >= 1000 ? picked.price.toLocaleString(undefined, { maximumFractionDigits: 2 }) : picked.price.toFixed(2);
          commState.citedSignal = {
            title: `${picked.label} (${picked.symbol}): ${priceStr} (${pctStr})`,
            url: `${window.location.origin}/markets`,
            source: "WAR MARKET",
          };
          commState.linkedMarket = null;
        } else {
          commState.citedSignal = {
            title: picked.title,
            url: picked.url || "",
            source: picked.source || (tab === "reports" ? "Defense Report" : "OSINT"),
          };
          commState.linkedMarket = null;
          const thSel = el("warroom-theater");
          if (thSel && thSel.value === "GLOBAL" && VALID_THEATERS.has(picked.theater)) {
            thSel.value = picked.theater;
          }
          const tIn = el("warroom-title");
          if (tIn && !tIn.value.trim()) {
            tIn.value = String(picked.title || "").slice(0, 140);
          }
        }
        commState.pickerOpen = false;
        el("composer-intel-picker")?.classList.add("is-hidden");
        renderComposerContext();
      });
    });
  };

  el("btn-toggle-intel-picker")?.addEventListener("click", () => {
    commState.pickerOpen = !commState.pickerOpen;
    el("composer-intel-picker")?.classList.toggle("is-hidden", !commState.pickerOpen);
    if (commState.pickerOpen) {
      renderComposerIntelPicker();
      el("composer-picker-search")?.focus();
    }
  });

  el("composer-intel-picker")?.querySelectorAll("[data-picker-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      commState.pickerTab = btn.dataset.pickerTab || "signals";
      renderComposerIntelPicker();
    });
  });

  el("composer-picker-search")?.addEventListener("input", (e) => {
    commState.pickerQuery = e.target.value || "";
    renderComposerIntelPicker();
  });

  window.addEventListener("ww3:statechange", () => {
    if (commState.pickerOpen) renderComposerIntelPicker();
    else {
      const toggleBtn = el("btn-toggle-intel-picker");
      if (toggleBtn) toggleBtn.textContent = getLang() === "ko" ? "📎 실시간 징후·시장 지표 첨부" : "📎 Cite Live Intel / Market";
    }
  });

  el("btn-toggle-link-row")?.addEventListener("click", () => {
    const linkRow = el("composer-link-row");
    if (!linkRow) return;
    linkRow.classList.toggle("is-hidden");
    if (!linkRow.classList.contains("is-hidden")) el("warroom-link-url")?.focus();
  });

  const clearCtxBtn = el("btn-clear-context");
  if (clearCtxBtn) {
    clearCtxBtn.addEventListener("click", () => {
      commState.citedSignal = null;
      commState.linkedMarket = null;
      renderComposerContext();
    });
  }

  const toggleProposeBtn = el("btn-toggle-propose");
  const proposeForm = el("propose-poll-form");
  if (toggleProposeBtn && proposeForm) {
    toggleProposeBtn.addEventListener("click", () => {
      proposeForm.classList.toggle("is-hidden");
      if (!proposeForm.classList.contains("is-hidden")) el("propose-question")?.focus();
    });

    proposeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const qInput = el("propose-question");
      const statusEl = el("propose-status");
      const submitBtn = el("btn-submit-poll");
      const question = (qInput?.value || "").trim();
      if (question.length < 10) return;

      const voterKey = await getVoterKey();
      const handle = (el("warroom-handle")?.value || "").trim().slice(0, 24) || getOrInitCallsign();
      const theater = el("propose-theater")?.value || "GLOBAL";
      const days = Number(el("propose-days")?.value || 30);
      const closesAt = new Date(Date.now() + days * 86400000).toISOString();
      const todayUtc = new Date().toISOString().slice(0, 10);
      const slug = `comm-${Date.now().toString(36)}-${commState.authorTag}`;

      if (submitBtn) submitBtn.disabled = true;
      const { error } = await supabase.from("prediction_markets").insert({
        slug,
        question,
        question_ko: question,
        theater: VALID_THEATERS.has(theater) ? theater : "GLOBAL",
        closes_at: closesAt,
        seed_yes: 0,
        seed_no: 0,
        is_active: true,
        is_community: true,
        proposed_by: handle,
        proposer_tag: commState.authorTag,
        proposer_key: voterKey,
        propose_day: todayUtc,
      });
      if (submitBtn) submitBtn.disabled = false;

      if (error) {
        if (statusEl) {
          statusEl.textContent =
            error.code === "23505" ? "Daily limit: 1 poll per day." : `Error: ${error.message}`;
        }
        return;
      }

      if (qInput) qInput.value = "";
      proposeForm.classList.add("is-hidden");
      if (statusEl) statusEl.textContent = "";
      await fetchPredictionMarkets();
    });
  }

  const form = el("warroom-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      await getVoterKey();
      const submitBtn = el("btn-submit-post");
      const statusEl = el("warroom-post-status");
      const rawHandle = (el("warroom-handle")?.value || "").trim().slice(0, 24);
      const authorHandle = rawHandle.length >= 2 ? rawHandle : getOrInitCallsign();
      const rawFlair = el("warroom-flair")?.value || "discussion";
      const flair = VALID_FLAIRS.has(rawFlair) ? rawFlair : "discussion";
      const stance = el("warroom-stance")?.value || "spicy";
      const theater = el("warroom-theater")?.value || "GLOBAL";
      const titleInput = el("warroom-title");
      const bodyInput = el("warroom-body");
      const linkUrlInput = el("warroom-link-url");
      const linkTitleInput = el("warroom-link-title");
      const title = (titleInput?.value || "").trim();
      const body = (bodyInput?.value || "").trim();

      if (title.length < 2) {
        if (statusEl) statusEl.textContent = "Title must be at least 2 characters.";
        return;
      }
      if (body.length < 3) {
        if (statusEl) statusEl.textContent = "Body must be at least 3 characters.";
        return;
      }

      const snap = window.WW3App?.getSimulationSnapshot?.();
      const attachSim = el("attach-sim-check")?.checked && snap?.hasSim && snap.scenarioIds.length > 0;
      const linkedMktId = commState.linkedMarket ? commState.linkedMarket.id : null;
      const marketPos = linkedMktId ? commState.localPredVotes[linkedMktId] || null : null;

      let citeTitle = commState.citedSignal ? commState.citedSignal.title.slice(0, 220) : null;
      let citeUrl = commState.citedSignal ? commState.citedSignal.url.slice(0, 500) : null;
      let citeSource = commState.citedSignal ? commState.citedSignal.source.slice(0, 90) : null;

      if (!commState.citedSignal && linkUrlInput?.value?.trim()) {
        const rawUrl = linkUrlInput.value.trim();
        if (/^https?:\/\//i.test(rawUrl)) {
          citeUrl = rawUrl.slice(0, 500);
          citeTitle = (linkTitleInput?.value?.trim() || rawUrl).slice(0, 220);
          citeSource = "Link";
        }
      }

      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) statusEl.textContent = getLang() === "ko" ? "등록 중..." : "Publishing...";

      const { error } = await supabase.from("war_room_posts").insert({
        title: title.slice(0, 160),
        flair,
        author_handle: authorHandle,
        author_tag: commState.authorTag,
        author_key: commState.voterKey,
        stance,
        theater: VALID_THEATERS.has(theater) ? theater : "GLOBAL",
        body: body.slice(0, 3000),
        attached_score: attachSim ? Number(snap.activeScore.toFixed(1)) : null,
        attached_scenarios: attachSim ? snap.scenarioIds.join(",") : null,
        linked_market_id: linkedMktId,
        market_position: marketPos,
        cited_signal_title: citeTitle,
        cited_signal_url: citeUrl,
        cited_signal_source: citeSource,
      });

      if (submitBtn) submitBtn.disabled = false;

      if (error) {
        if (statusEl) statusEl.textContent = formatModerationError(error, getLang());
        return;
      }

      localStorage.setItem(CALLSIGN_KEY, authorHandle);
      try { localStorage.removeItem(COMPOSER_DRAFT_KEY); } catch {}
      if (titleInput) titleInput.value = "";
      if (bodyInput) bodyInput.value = "";
      if (linkUrlInput) linkUrlInput.value = "";
      if (linkTitleInput) linkTitleInput.value = "";
      commState.citedSignal = null;
      commState.linkedMarket = null;
      renderComposerContext();
      closeComposer();
      if (statusEl) statusEl.textContent = "";
      window.WW3App?.showToast?.(getLang() === "ko" ? "워룸 게시글이 등록되었습니다" : "Post published to War Room", "ok");
      startPostCooldown(45);
      await Promise.all([fetchWarRoomPosts(), fetchPredictionMarkets(), fetchLeaderboard()]);
    });
  }

  // Auto-save & restore War Room composer draft (title/body/meta)
  (() => {
    const tIn = el("warroom-title");
    const bIn = el("warroom-body");
    const fSel = el("warroom-flair");
    const thSel = el("warroom-theater");
    const stSel = el("warroom-stance");
    if (!tIn || !bIn) return;
    let draftTimer = null;
    const persistDraft = () => {
      window.clearTimeout(draftTimer);
      draftTimer = window.setTimeout(() => {
        const title = (tIn.value || "").trim();
        const body = (bIn.value || "").trim();
        try {
          if (!title && !body) {
            localStorage.removeItem(COMPOSER_DRAFT_KEY);
          } else {
            localStorage.setItem(COMPOSER_DRAFT_KEY, JSON.stringify({
              title: tIn.value || "",
              body: bIn.value || "",
              flair: fSel?.value || "discussion",
              theater: thSel?.value || "GLOBAL",
              stance: stSel?.value || "spicy",
            }));
          }
        } catch {}
      }, 250);
    };
    [tIn, bIn].forEach((n) => n.addEventListener("input", persistDraft));
    [fSel, thSel, stSel].forEach((n) => n?.addEventListener("change", persistDraft));
    try {
      const saved = JSON.parse(localStorage.getItem(COMPOSER_DRAFT_KEY) || "null");
      if (saved && (saved.title || saved.body)) {
        if (!tIn.value && saved.title) tIn.value = String(saved.title).slice(0, 160);
        if (!bIn.value && saved.body) bIn.value = String(saved.body).slice(0, 3000);
        if (fSel && saved.flair) fSel.value = saved.flair;
        if (thSel && saved.theater) thSel.value = saved.theater;
        if (stSel && saved.stance) stSel.value = saved.stance;
        const newBtn = el("btn-prompt-new");
        if (newBtn) newBtn.textContent = getLang() === "ko" ? "+ 임시저장 이어쓰기" : "+ Resume Draft";
      }
    } catch {}
  })();

  el("warroom-th-filter")?.addEventListener("change", (e) => {
    commState.postTheater = e.target.value || "ALL";
    renderWarRoomPosts();
  });

  window.addEventListener("ww3:commfiltertheater", (e) => {
    const nextTh = e.detail?.theater || "ALL";
    commState.postTheater = nextTh === "ALL" || VALID_THEATERS.has(nextTh) ? nextTh : "ALL";
    const thSel = el("warroom-th-filter");
    if (thSel) thSel.value = commState.postTheater;
    if (commState.activePostId !== null) closePostThread(true);
    renderWarRoomPosts();
  });

  (() => {
    const searchIn = el("warroom-search");
    const clearBtn = el("btn-warroom-search-clear");
    if (!searchIn) return;
    let wrSearchTimer = null;
    const syncClear = () => clearBtn?.classList.toggle("is-hidden", !(searchIn.value || "").trim());
    searchIn.addEventListener("input", (e) => {
      const val = e.target.value || "";
      syncClear();
      window.clearTimeout(wrSearchTimer);
      wrSearchTimer = window.setTimeout(() => {
        commState.searchQuery = val;
        renderWarRoomPosts();
      }, 180);
    });
    clearBtn?.addEventListener("click", () => {
      searchIn.value = "";
      commState.searchQuery = "";
      syncClear();
      renderWarRoomPosts();
      searchIn.focus();
    });
  })();

  document.querySelectorAll("[data-wr-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-wr-sort]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      commState.postSort = btn.dataset.wrSort || "hot";
      renderWarRoomPosts();
    });
  });

  const heroDiscuss = el("btn-hero-discuss");
  if (heroDiscuss) {
    heroDiscuss.addEventListener("click", () => {
      openQuickDiscussModal({ attachSim: true, defaultMode: "scenario" });
    });
  }

  window.addEventListener("ww3:citesignal", (e) => {
    const d = e.detail;
    if (!d || !d.title) return;
    openQuickDiscussModal({
      citedSignal: {
        title: d.title,
        url: d.url || "",
        source: d.source || "Intel",
      },
      theater: VALID_THEATERS.has(d.theater) ? d.theater : "GLOBAL",
      defaultMode: "analysis",
    });
  });

  window.addEventListener("ww3:panicvote", (e) => {
    if (e.detail?.vote) submitPanicVote(Number(e.detail.vote));
  });

  window.addEventListener("ww3:tabchange", (e) => {
    if (e.detail?.tab !== "warroom" && commState.activePostId !== null) {
      closePostThread(false);
    }
  });

  window.addEventListener("ww3:statechange", () => {
    const warroomHidden = el("tab-warroom")?.classList.contains("is-hidden");
    renderOverviewPreview();
    renderAuthUi();
    if (!warroomHidden) {
      renderLiveCrowdCard();
      renderLeaderboard();
      renderPredictionMarkets();
      renderFlairBar();
      renderWarRoomPosts();
      renderThreadView();
      updateComposerSimAttachment();
    }
    const authDialog = el("auth-dialog");
    if (authDialog?.open && !authDialog.contains(document.activeElement)) {
      renderAuthModal();
    }
    const qdDialog = el("quick-discuss-dialog");
    if (qdDialog?.open && !qdDialog.contains(document.activeElement)) {
      renderQuickDiscussModal();
    }
  });
}

/* ==========================================================================
   QUICK DISCUSS POPUP MODAL (#quick-discuss-dialog)
   Lets users pick a writing angle, spot existing duplicate threads, and post
   directly without losing their current tab / scroll / filter context.
   ========================================================================== */
const QUICK_DISCUSS_MODES = [
  {
    id: "analysis",
    flair: "analysis",
    defaultStance: "spicy",
    labelKo: "🧠 정세·확전 해석",
    labelEn: "🧠 Escalation Analysis",
    hintKo: "실제 확전 전조인지 경고성 시위인지 핵심 근거를 정리해 보세요.",
    hintEn: "Assess whether this signal is a genuine escalation trigger or rhetoric.",
    phKo: "예: 이번 움직임은 단순 경고인지, 실제 확전 전조인지 근거 2~3줄...",
    phEn: "e.g. Why this matters (or doesn't) for direct escalation...",
  },
  {
    id: "question",
    flair: "question",
    defaultStance: "chill",
    labelKo: "❓ 팩트체크·질문",
    labelEn: "❓ Fact-Check & Q&A",
    hintKo: "확인이 필요한 지점이나 다른 출처의 교차 근거를 물어보세요.",
    hintEn: "Ask what needs verification or cross-checking across other sources.",
    phKo: "예: 다른 외신이나 위성/OSINT에서 교차 확인된 내용이 있을까요?",
    phEn: "e.g. Has any independent wire or satellite feed corroborated this yet?",
  },
  {
    id: "scenario",
    flair: "scenario",
    defaultStance: "spicy",
    labelKo: "⚡ 시나리오 연결",
    labelEn: "⚡ What-If Scenario",
    hintKo: "다음 연쇄 반응이나 What-If 전개를 예측해 보세요.",
    hintEn: "Map out the next chain reaction or attach a What-If scenario.",
    phKo: "예: 향후 72시간 내 예상되는 보복·해협 봉쇄·외교 대응 시나리오는...",
    phEn: "e.g. Likely 72h chain reaction or retaliation scenario...",
  },
  {
    id: "survival",
    flair: "survival",
    defaultStance: "spicy",
    labelKo: "🎒 생존·시장 영향",
    labelEn: "🎒 Market & Prep Impact",
    hintKo: "유가·환율·생필품 대비 관점에서 체감 영향을 공유해 보세요.",
    hintEn: "Share expected impact on oil, FX, supply chains, or civilian prep.",
    phKo: "예: 유가·환율 변동이나 당장 점검해야 할 대비 품목이 있다면...",
    phEn: "e.g. Expected oil/FX impact or practical preparedness steps...",
  },
  {
    id: "discussion",
    flair: "discussion",
    defaultStance: "spicy",
    labelKo: "💬 한줄 의견",
    labelEn: "💬 Quick Take",
    hintKo: "부담 없이 1~2줄로 빠르게 의견을 남겨보세요.",
    hintEn: "Drop a fast 1–2 line take without leaving your current view.",
    phKo: "예: 아직은 국지전 선에서 관리될 가능성이 높다고 봅니다.",
    phEn: "e.g. Quick take: feels contained unless a second front flares up.",
  },
];

const quickDiscussState = {
  mode: "analysis",
  citedSignal: null,
  attachSim: false,
  stance: "spicy",
  stanceTouched: false,
  theater: "GLOBAL",
  draftKey: "",
  draftTitle: "",
  draftBody: "",
  statusMsg: "",
  matchedPost: null,
};

function normalizeDiscussUrl(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    u.hash = "";
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^utm_|^fbclid$|^gclid$/i.test(k)) u.searchParams.delete(k);
    }
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch {
    return String(url).trim().toLowerCase().replace(/\/+$/, "");
  }
}

function findMatchingThread(citedSignal) {
  if (!citedSignal || !commState.posts.length) return null;
  const targetUrl = normalizeDiscussUrl(citedSignal.url);
  const targetTitle = String(citedSignal.title || "").trim().toLowerCase();
  const titlePrefix = targetTitle.slice(0, 40);

  const matches = commState.posts.filter((p) => {
    if (p.is_hidden) return false;
    if (targetUrl && p.cited_signal_url && normalizeDiscussUrl(p.cited_signal_url) === targetUrl) {
      return true;
    }
    if (titlePrefix.length >= 16) {
      const pCite = String(p.cited_signal_title || "").trim().toLowerCase();
      const pTitle = String(p.title || "").trim().toLowerCase();
      if (pCite.includes(titlePrefix) || pTitle.includes(titlePrefix)) return true;
    }
    return false;
  });

  if (!matches.length) return null;
  matches.sort(
    (a, b) =>
      Number(b.reply_count || 0) - Number(a.reply_count || 0) ||
      Number(b.upvotes || 0) - Number(a.upvotes || 0)
  );
  return matches[0];
}

function showQuickDiscussToast(postId, title) {
  const stack = el("flash-toast-stack");
  if (!stack) return;
  const isKo = getLang() === "ko";
  while (stack.children.length >= 3) {
    stack.firstElementChild?.remove();
  }
  const toast = document.createElement("div");
  toast.className = "flash-alert-toast qd-toast";
  toast.innerHTML = `
    <div class="toast-head">
      <strong class="toast-title">${isKo ? "✅ 토론 글이 등록되었습니다" : "✅ Discussion Published"}</strong>
      <button type="button" class="toast-close" aria-label="Close">×</button>
    </div>
    <p class="toast-body">${escapeHtml(String(title || "").slice(0, 90))}</p>
    <div class="toast-actions">
      <button type="button" class="btn-chip is-accent toast-cta">${isKo ? "내 글 보러가기 →" : "View Thread →"}</button>
    </div>
  `;
  toast.querySelector(".toast-close")?.addEventListener("click", () => toast.remove());
  toast.querySelector(".toast-cta")?.addEventListener("click", () => {
    window.WW3App?.switchTab?.("warroom");
    if (postId) openPostThread(postId, true);
    toast.remove();
  });
  stack.appendChild(toast);
  window.setTimeout(() => toast.remove(), 8000);
}

function openQuickDiscussModal({ citedSignal = null, attachSim = false, defaultMode = "analysis", theater = "GLOBAL" } = {}) {
  const dialog = el("quick-discuss-dialog");
  if (!dialog) {
    if (citedSignal) {
      commState.citedSignal = citedSignal;
      renderComposerContext();
    }
    window.WW3App?.switchTab?.("warroom");
    openComposer({ flair: defaultMode, focusTitle: true });
    return;
  }

  const snap = window.WW3App?.getSimulationSnapshot?.();
  const newKey = citedSignal
    ? `cite:${normalizeDiscussUrl(citedSignal.url) || citedSignal.title.slice(0, 50)}`
    : `sim:${(snap?.scenarioIds || []).join(",")}`;

  if (quickDiscussState.draftKey !== newKey) {
    quickDiscussState.draftKey = newKey;
    quickDiscussState.mode = defaultMode;
    const modeCfg = QUICK_DISCUSS_MODES.find((m) => m.id === defaultMode) || QUICK_DISCUSS_MODES[0];
    quickDiscussState.stance = modeCfg.defaultStance;
    quickDiscussState.stanceTouched = false;
    quickDiscussState.draftBody = "";
    if (citedSignal) {
      quickDiscussState.draftTitle = String(citedSignal.title || "").slice(0, 140);
    } else if (attachSim && snap?.hasSim && snap.scenarioLabels?.length) {
      quickDiscussState.draftTitle = `[What-If ${snap.activeScore.toFixed(1)}%] ${snap.scenarioLabels.join(" + ")}`;
    } else {
      quickDiscussState.draftTitle = "";
    }
  }

  quickDiscussState.citedSignal = citedSignal;
  quickDiscussState.attachSim = Boolean(attachSim && snap?.hasSim && snap.scenarioIds?.length);
  quickDiscussState.theater = VALID_THEATERS.has(theater) ? theater : "GLOBAL";
  quickDiscussState.statusMsg = "";
  quickDiscussState.matchedPost = findMatchingThread(citedSignal);

  renderQuickDiscussModal();
  if (!dialog.open) dialog.showModal();
  window.setTimeout(() => {
    const bodyEl = el("qd-body");
    const titleEl = el("qd-title");
    if (quickDiscussState.draftTitle.trim() && bodyEl) bodyEl.focus();
    else titleEl?.focus();
  }, 30);
}

function renderQuickDiscussModal() {
  const dialog = el("quick-discuss-dialog");
  if (!dialog) return;
  const isKo = getLang() === "ko";
  const modeCfg = QUICK_DISCUSS_MODES.find((m) => m.id === quickDiscussState.mode) || QUICK_DISCUSS_MODES[0];
  const snap = window.WW3App?.getSimulationSnapshot?.();
  const hasSim = Boolean(snap?.hasSim && snap.scenarioIds?.length);
  const handle = (el("warroom-handle")?.value || "").trim() || getOrInitCallsign();

  const theaterOpts = [
    ["GLOBAL", isKo ? "글로벌 전체" : "Global"],
    ["ME-HORMUZ", isKo ? "중동 · 호르무즈" : "Middle East · Hormuz"],
    ["EU-EAST", isKo ? "유럽 · 나토" : "Europe / NATO"],
    ["EA-STRAIT", isKo ? "인도태평양 · 대만" : "Indo-Pacific · Taiwan"],
    ["KR-DMZ", isKo ? "한반도" : "Korean Peninsula"],
    ["CYBER-GRID", isKo ? "사이버 · 해저망" : "Cyber · Grid"],
  ];

  const stanceOpts = [
    ["chill", isKo ? "🟢 국지전 · 여유" : "🟢 Contained"],
    ["spicy", isKo ? "🟡 긴장 고조" : "🟡 Escalating"],
    ["cooked", isKo ? "🔴 개전 임박" : "🔴 Critical"],
  ];

  let contextHtml = "";
  if (quickDiscussState.citedSignal) {
    const cs = quickDiscussState.citedSignal;
    const hasUrl = typeof cs.url === "string" && /^https?:\/\//i.test(cs.url);
    contextHtml = `
      <div class="qd-cite-card">
        <div class="qd-cite-meta">
          <span class="channel-pill">${escapeHtml(cs.source || "INTEL")}</span>
          <span class="mono-tag">${escapeHtml(quickDiscussState.theater)}</span>
          ${hasUrl ? `<a class="qd-cite-ext" href="${escapeHtml(cs.url)}" target="_blank" rel="noopener noreferrer">${isKo ? "원문 ↗" : "Source ↗"}</a>` : ""}
        </div>
        <div class="qd-cite-title">${escapeHtml(cs.title)}</div>
      </div>
    `;
  } else if (hasSim) {
    contextHtml = `
      <div class="qd-cite-card is-sim">
        <div class="qd-cite-meta">
          <span class="impact-pill HIGH">⚡ WHAT-IF ${snap.activeScore.toFixed(1)}%</span>
          <span class="mono-tag">${escapeHtml(snap.scenarioLabels.join(" + "))}</span>
        </div>
      </div>
    `;
  }

  let existingHtml = "";
  if (quickDiscussState.matchedPost) {
    const mp = quickDiscussState.matchedPost;
    const repCnt = Number(mp.reply_count || 0);
    const upCnt = Number(mp.upvotes || 0);
    existingHtml = `
      <div class="qd-existing-banner">
        <div class="qd-existing-info">
          <strong>${isKo ? "💬 이미 진행 중인 토론이 있습니다" : "💬 Active thread already exists"}</strong>
          <span>${escapeHtml(derivePostTitle(mp))} · ${isKo ? `댓글 ${repCnt}개 · 추천 ${upCnt}` : `${repCnt} comments · ${upCnt} upvotes`}</span>
        </div>
        <button id="qd-join-existing" class="btn-chip is-accent" type="button">${isKo ? "기존 스레드 합류 →" : "Join Thread →"}</button>
      </div>
    `;
  }

  const modeChipsHtml = QUICK_DISCUSS_MODES.map((m) => {
    const active = m.id === quickDiscussState.mode;
    return `<button type="button" class="qd-mode-chip ${active ? "is-active" : ""}" data-qd-mode="${m.id}">${escapeHtml(isKo ? m.labelKo : m.labelEn)}</button>`;
  }).join("");

  const stanceBtnsHtml = stanceOpts
    .map(
      ([val, lbl]) =>
        `<button type="button" class="qd-stance-btn is-${val} ${quickDiscussState.stance === val ? "is-active" : ""}" data-qd-stance="${val}">${escapeHtml(lbl)}</button>`
    )
    .join("");

  const theaterSelectOpts = theaterOpts
    .map(
      ([val, lbl]) =>
        `<option value="${val}" ${quickDiscussState.theater === val ? "selected" : ""}>${escapeHtml(lbl)}</option>`
    )
    .join("");

  const simAttachHtml = hasSim
    ? `<label class="attach-sim-label qd-sim-check">
         <input id="qd-attach-sim" type="checkbox" ${quickDiscussState.attachSim ? "checked" : ""} />
         <span>${isKo ? `현재 What-If 시뮬레이션 첨부 (${snap.activeScore.toFixed(1)}%)` : `Attach active What-If (${snap.activeScore.toFixed(1)}%)`}</span>
       </label>`
    : "";

  dialog.innerHTML = `
    <div class="qd-shell">
      <div class="modal-head qd-head">
        <div class="qd-head-left">
          <h2 class="modal-title">${isKo ? "💬 어떤 결로 토론을 올릴까요?" : "💬 Quick Discuss"}</h2>
          <span class="author-tag-pill">@${escapeHtml(handle)} #${escapeHtml(commState.authorTag)}</span>
        </div>
        <button id="qd-close-btn" class="btn-ghost" type="button" aria-label="Close">✕</button>
      </div>

      ${contextHtml}
      ${existingHtml}

      <div class="qd-section-label">${isKo ? "1. 글쓰기 방향 선택 (말머리 자동 설정)" : "1. Choose your angle (auto-sets flair)"}</div>
      <div class="qd-mode-grid" role="group" aria-label="Discussion angle">${modeChipsHtml}</div>
      <div class="qd-mode-hint">${escapeHtml(isKo ? modeCfg.hintKo : modeCfg.hintEn)}</div>

      <form id="qd-form" class="qd-form">
        <input
          id="qd-title"
          class="input-text composer-title-input"
          type="text"
          minlength="2"
          maxlength="160"
          value="${escapeHtml(quickDiscussState.draftTitle)}"
          placeholder="${escapeHtml(isKo ? "글 제목을 입력하세요..." : "Post title...")}"
          required
        />

        <div class="qd-controls-row">
          <div class="qd-stance-group" role="group" aria-label="Stance">${stanceBtnsHtml}</div>
          <select id="qd-theater" class="select-compact" aria-label="Theater">${theaterSelectOpts}</select>
        </div>

        <textarea
          id="qd-body"
          class="composer-textarea qd-textarea"
          rows="4"
          minlength="3"
          maxlength="3000"
          placeholder="${escapeHtml(isKo ? modeCfg.phKo : modeCfg.phEn)}"
          required
        >${escapeHtml(quickDiscussState.draftBody)}</textarea>

        ${simAttachHtml}
        <div id="qd-status" class="post-status-msg qd-status">${escapeHtml(quickDiscussState.statusMsg)}</div>

        <div class="qd-foot">
          <button id="qd-open-full-editor" class="link-btn qd-full-link" type="button">
            ${isKo ? "커뮤니티 전체 에디터로 이어쓰기 →" : "Open in Full Community Editor →"}
          </button>
          <div class="qd-foot-actions">
            <button id="qd-cancel-btn" class="btn-ghost" type="button">${isKo ? "취소" : "Cancel"}</button>
            <button id="qd-submit-btn" class="btn-chip is-accent btn-post" type="submit">
              ${isKo ? "바로 등록 (화면 유지)" : "Post & Stay Here"}
            </button>
          </div>
        </div>
      </form>
    </div>
  `;

  if (!dialog.dataset.backdropBound) {
    dialog.dataset.backdropBound = "1";
    dialog.addEventListener("click", (evt) => {
      if (evt.target === dialog) dialog.close();
    });
  }

  el("qd-close-btn")?.addEventListener("click", () => dialog.close());
  el("qd-cancel-btn")?.addEventListener("click", () => dialog.close());

  el("qd-join-existing")?.addEventListener("click", () => {
    const mpId = quickDiscussState.matchedPost?.id;
    dialog.close();
    window.WW3App?.switchTab?.("warroom");
    if (mpId) openPostThread(mpId, true);
  });

  dialog.querySelectorAll("[data-qd-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextMode = btn.dataset.qdMode;
      const cfg = QUICK_DISCUSS_MODES.find((m) => m.id === nextMode);
      if (!cfg) return;
      quickDiscussState.mode = cfg.id;
      if (!quickDiscussState.stanceTouched) {
        quickDiscussState.stance = cfg.defaultStance;
      }
      renderQuickDiscussModal();
      el("qd-body")?.focus();
    });
  });

  dialog.querySelectorAll("[data-qd-stance]").forEach((btn) => {
    btn.addEventListener("click", () => {
      quickDiscussState.stance = btn.dataset.qdStance || "spicy";
      quickDiscussState.stanceTouched = true;
      dialog.querySelectorAll("[data-qd-stance]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.qdStance === quickDiscussState.stance);
      });
    });
  });

  el("qd-title")?.addEventListener("input", (e) => {
    quickDiscussState.draftTitle = e.target.value || "";
  });

  const qdBodyEl = el("qd-body");
  qdBodyEl?.addEventListener("input", (e) => {
    quickDiscussState.draftBody = e.target.value || "";
  });
  qdBodyEl?.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      el("qd-form")?.requestSubmit();
    }
  });

  el("qd-theater")?.addEventListener("change", (e) => {
    quickDiscussState.theater = e.target.value || "GLOBAL";
  });

  el("qd-attach-sim")?.addEventListener("change", (e) => {
    quickDiscussState.attachSim = Boolean(e.target.checked);
  });

  el("qd-open-full-editor")?.addEventListener("click", () => {
    commState.citedSignal = quickDiscussState.citedSignal;
    commState.linkedMarket = null;
    const thSelect = el("warroom-theater");
    if (thSelect && VALID_THEATERS.has(quickDiscussState.theater)) thSelect.value = quickDiscussState.theater;
    const stanceSelect = el("warroom-stance");
    if (stanceSelect) stanceSelect.value = quickDiscussState.stance;
    const titleInput = el("warroom-title");
    if (titleInput) titleInput.value = quickDiscussState.draftTitle;
    const bodyInput = el("warroom-body");
    if (bodyInput) bodyInput.value = quickDiscussState.draftBody;
    const simChk = el("attach-sim-check");
    if (simChk) simChk.checked = quickDiscussState.attachSim;
    updateComposerSimAttachment();
    renderComposerContext();
    dialog.close();
    window.WW3App?.switchTab?.("warroom");
    openComposer({ flair: modeCfg.flair, focusTitle: false });
    window.setTimeout(() => el("warroom-body")?.focus(), 60);
  });

  el("qd-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await getVoterKey();
    const submitBtn = el("qd-submit-btn");
    const statusEl = el("qd-status");
    const title = (quickDiscussState.draftTitle || "").trim();
    const body = (quickDiscussState.draftBody || "").trim();
    if (title.length < 2) {
      if (statusEl) statusEl.textContent = isKo ? "제목은 2자 이상 입력하세요." : "Title must be at least 2 characters.";
      return;
    }
    if (body.length < 3) {
      if (statusEl) statusEl.textContent = isKo ? "내용은 3자 이상 입력하세요." : "Body must be at least 3 characters.";
      return;
    }

    const rawHandle = (el("warroom-handle")?.value || "").trim().slice(0, 24);
    const authorHandle = rawHandle.length >= 2 ? rawHandle : getOrInitCallsign();
    const curSnap = window.WW3App?.getSimulationSnapshot?.();
    const shouldAttachSim = quickDiscussState.attachSim && curSnap?.hasSim && curSnap.scenarioIds?.length > 0;
    const cs = quickDiscussState.citedSignal;

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) statusEl.textContent = isKo ? "등록 중..." : "Publishing...";

    const { error } = await supabase.from("war_room_posts").insert({
      title: title.slice(0, 160),
      flair: VALID_FLAIRS.has(modeCfg.flair) ? modeCfg.flair : "discussion",
      author_handle: authorHandle,
      author_tag: commState.authorTag,
      author_key: commState.voterKey,
      stance: quickDiscussState.stance || "spicy",
      theater: VALID_THEATERS.has(quickDiscussState.theater) ? quickDiscussState.theater : "GLOBAL",
      body: body.slice(0, 3000),
      attached_score: shouldAttachSim ? Number(curSnap.activeScore.toFixed(1)) : null,
      attached_scenarios: shouldAttachSim ? curSnap.scenarioIds.join(",") : null,
      linked_market_id: null,
      market_position: null,
      cited_signal_title: cs ? String(cs.title || "").slice(0, 220) : null,
      cited_signal_url: cs && cs.url ? String(cs.url).slice(0, 500) : null,
      cited_signal_source: cs ? String(cs.source || "Intel").slice(0, 90) : null,
    });

    if (submitBtn) submitBtn.disabled = false;

    if (error) {
      if (statusEl) statusEl.textContent = formatModerationError(error, getLang());
      return;
    }

    localStorage.setItem(CALLSIGN_KEY, authorHandle);
    quickDiscussState.draftKey = "";
    quickDiscussState.draftTitle = "";
    quickDiscussState.draftBody = "";
    dialog.close();
    startPostCooldown(45);
    await Promise.all([fetchWarRoomPosts(), fetchPredictionMarkets(), fetchLeaderboard()]);
    const newestMine = commState.posts.find(
      (p) => p.author_tag === commState.authorTag && derivePostTitle(p) === title.slice(0, 160)
    );
    showQuickDiscussToast(newestMine?.id || null, title);
  });

  updatePostSubmitCooldownUi();
}

function subscribeRealtime() {
  const badge = el("realtime-status");
  supabase
    .channel("ww3-warroom-v3")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_posts" }, () => {
      fetchWarRoomPosts();
      fetchPredictionMarkets();
      fetchLeaderboard();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_replies" }, (payload) => {
      const pid = payload.new?.post_id;
      if (pid && commState.activePostId === pid) fetchRepliesForPost(pid);
      fetchWarRoomPosts();
      fetchLeaderboard();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_reply_upvotes" }, () => {
      if (commState.activePostId) fetchRepliesForPost(commState.activePostId);
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "prediction_markets" }, () => {
      fetchPredictionMarkets();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "prediction_votes" }, () => {
      fetchPredictionMarkets();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "panic_votes" }, () => {
      fetchCrowdSummary();
    })
    .subscribe((status) => {
      commState.realtimeConnected = status === "SUBSCRIBED";
      if (badge) {
        badge.textContent = commState.realtimeConnected ? "● LIVE DB" : "○ CONNECTING";
        badge.classList.toggle("is-online", commState.realtimeConnected);
      }
    });
}

/* ==========================================================================
   PROGRESSIVE AUTH & RECORD BACKUP (PHASE 2)
   ========================================================================== */
const AUTH_CLAIM_CACHE_PREFIX = "ww3-auth-claimed:";

const authState = {
  session: null,
  user: null,
  profile: null,
  loading: false,
  mode: "login",
  statusMsg: "",
  statusType: "info",
  lastClaimResult: null,
  initialized: false,
  recentRuns: [],
  runsLoading: false,
  runsLoadedFor: null,
};

const RUN_OUTCOME_META = {
  deterrence_held: { icon: "🛡️", ko: "억지 성공", en: "Deterrence Held", cls: "is-deterrence" },
  limited_escalation: { icon: "⚠️", ko: "제한적 확전", en: "Limited Escalation", cls: "is-limited" },
  nuclear_brink: { icon: "☢️", ko: "핵 위기 임계", en: "Nuclear Brink", cls: "is-brink" },
  supply_collapse: { icon: "📉", ko: "보급·경제 붕괴", en: "Supply Collapse", cls: "is-collapse" },
  other: { icon: "🎖️", ko: "작전 종료", en: "Completed", cls: "is-other" },
};

function showPromotionToast(prevRankMeta, nextRankMeta, newMedals = []) {
  const stack = el("flash-toast-stack");
  if (!stack || !nextRankMeta) return;
  const isKo = getLang() === "ko";
  while (stack.children.length >= 3) {
    stack.firstElementChild?.remove();
  }
  const prevLabel = prevRankMeta
    ? `${prevRankMeta.glyph} ${prevRankMeta.code} ${isKo ? prevRankMeta.ko : prevRankMeta.en}`
    : "";
  const nextLabel = `${nextRankMeta.glyph} ${nextRankMeta.code} ${isKo ? nextRankMeta.ko : nextRankMeta.en}`;
  const medalHtml = Array.isArray(newMedals) && newMedals.length
    ? `<div class="promo-toast-medals">${newMedals
        .map((code) => {
          const m = MEDAL_META[code] || { icon: "🏅", ko: code, en: code };
          return `<span class="auth-medal-chip">${escapeHtml(m.icon)} ${escapeHtml(isKo ? m.ko : m.en)}</span>`;
        })
        .join("")}</div>`
    : "";

  const toast = document.createElement("div");
  toast.className = "flash-alert-toast promo-toast";
  toast.innerHTML = `
    <div class="toast-head">
      <strong class="toast-title">${isKo ? "🎖️ 진급을 축하합니다!" : "🎖️ Promotion Confirmed!"}</strong>
      <button type="button" class="toast-close" aria-label="Close">×</button>
    </div>
    <p class="toast-body promo-toast-ranks">
      ${prevLabel ? `<span class="promo-old">${escapeHtml(prevLabel)}</span> <span class="promo-arrow">→</span> ` : ""}
      <span class="promo-new">${escapeHtml(nextLabel)}</span>
    </p>
    ${medalHtml}
    <div class="toast-actions">
      <button type="button" class="btn-chip is-accent toast-cta">${isKo ? "지휘관 프로필 보기" : "View Profile"}</button>
    </div>
  `;
  toast.querySelector(".toast-close")?.addEventListener("click", () => toast.remove());
  toast.querySelector(".toast-cta")?.addEventListener("click", () => {
    openAuthModal();
    toast.remove();
  });
  stack.appendChild(toast);
  window.setTimeout(() => toast.remove(), 9500);
}

async function fetchRecentWargameRuns(force = false) {
  if (!authState.user) {
    authState.recentRuns = [];
    authState.runsLoadedFor = null;
    return [];
  }
  if (!force && authState.runsLoading) return authState.recentRuns;
  if (!force && authState.runsLoadedFor === authState.user.id) return authState.recentRuns;

  authState.runsLoading = true;
  if (el("auth-dialog")?.open) renderAuthModal();

  const { data, error } = await supabase
    .from("wargame_runs")
    .select("id, scenario_id, outcome_type, final_tension, turns_survived, xp_awarded, aar_summary, created_at")
    .eq("user_id", authState.user.id)
    .order("created_at", { ascending: false })
    .limit(5);

  authState.runsLoading = false;
  authState.runsLoadedFor = authState.user.id;
  if (!error && Array.isArray(data)) {
    authState.recentRuns = data;
  }
  if (el("auth-dialog")?.open) renderAuthModal();
  return authState.recentRuns;
}

async function updateCallsign(rawCallsign) {
  if (!authState.user) return { ok: false, error: "unauthenticated" };
  const isKo = getLang() === "ko";
  const cleaned = String(rawCallsign || "").trim();
  if (cleaned.length < 2 || cleaned.length > 24) {
    authState.statusMsg = isKo
      ? "콜사인은 2~24자로 입력해 주세요."
      : "Callsign must be between 2 and 24 characters.";
    authState.statusType = "error";
    renderAuthModal();
    return { ok: false, error: "invalid_length" };
  }

  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const { data, error } = await supabase
    .from("profiles")
    .update({ callsign: cleaned, updated_at: new Date().toISOString() })
    .eq("id", authState.user.id)
    .select()
    .single();

  authState.loading = false;
  if (error) {
    authState.statusMsg = isKo
      ? `콜사인 저장 실패: ${error.message}`
      : `Failed to update callsign: ${error.message}`;
    authState.statusType = "error";
    renderAuthModal();
    return { ok: false, error: error.message };
  }

  if (data) {
    authState.profile = data;
  } else if (authState.profile) {
    authState.profile.callsign = cleaned;
  }
  localStorage.setItem(CALLSIGN_KEY, cleaned);
  const handleInput = el("warroom-handle");
  if (handleInput) handleInput.value = cleaned;
  authState.statusMsg = isKo
    ? `콜사인이 @${cleaned}(으)로 변경되었습니다.`
    : `Callsign updated to @${cleaned}.`;
  authState.statusType = "success";
  renderAuthUi();
  renderLeaderboard();
  renderAuthModal();
  dispatchAuthChange();
  return { ok: true, profile: authState.profile };
}

function handleAuthUrlFeedback() {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(window.location.search);
  const errDesc = hashParams.get("error_description") || searchParams.get("error_description");
  if (errDesc) {
    authState.statusMsg = errDesc;
    authState.statusType = "error";
    if (window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    openAuthModal();
  } else if (hashParams.has("access_token") && window.location.hash) {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }
}

function dispatchAuthChange() {
  window.dispatchEvent(
    new CustomEvent("ww3:authchange", {
      detail: { session: authState.session, user: authState.user, profile: authState.profile },
    })
  );
}

async function claimCurrentDeviceHistory(silent = false) {
  if (!authState.user) return null;
  await getVoterKey();
  const callsign = (el("warroom-handle")?.value || "").trim().slice(0, 24) || getOrInitCallsign();

  const { data, error } = await supabase.rpc("claim_guest_history", {
    p_raw_voter_key: commState.voterKey,
    p_callsign: callsign,
  });

  if (error) {
    if (!silent) {
      authState.statusMsg =
        getLang() === "ko"
          ? `기록 병합 대기 중: ${error.message}`
          : `History sync pending: ${error.message}`;
      authState.statusType = "error";
      renderAuthModal();
    }
    return null;
  }

  if (data?.profile) {
    authState.profile = data.profile;
  }
  authState.lastClaimResult = data?.claimed || { posts: 0, replies: 0, prediction_votes: 0, panic_votes: 0 };
  localStorage.setItem(`${AUTH_CLAIM_CACHE_PREFIX}${authState.user.id}:${commState.voterKey}`, "1");

  if (!silent) {
    const c = authState.lastClaimResult;
    const total = Number(c.posts || 0) + Number(c.replies || 0) + Number(c.prediction_votes || 0) + Number(c.panic_votes || 0);
    authState.statusMsg =
      getLang() === "ko"
        ? total > 0
          ? `이 기기의 기록 ${total}건(글 ${c.posts || 0} · 댓글 ${c.replies || 0} · 투표 ${(c.prediction_votes || 0) + (c.panic_votes || 0)})을 계정에 백업했습니다.`
          : "이 기기와 계정이 이미 최신 상태로 동기화되어 있습니다."
        : total > 0
          ? `Backed up ${total} items from this device to your account.`
          : "This device is already synced with your account.";
    authState.statusType = "success";
  }

  renderAuthUi();
  if (el("auth-dialog")?.open) renderAuthModal();
  dispatchAuthChange();
  await Promise.all([fetchWarRoomPosts(), fetchLeaderboard(), fetchCrowdSummary()]);
  return data;
}

async function syncSessionProfile(autoClaim = false) {
  if (!authState.user) {
    authState.profile = null;
    renderAuthUi();
    dispatchAuthChange();
    return null;
  }

  await getVoterKey();
  const callsign = (el("warroom-handle")?.value || "").trim().slice(0, 24) || getOrInitCallsign();
  const { data, error } = await supabase.rpc("ensure_profile", {
    p_callsign: callsign,
    p_author_tag: commState.authorTag,
  });

  if (!error && data) {
    authState.profile = data;
  }

  const claimKey = `${AUTH_CLAIM_CACHE_PREFIX}${authState.user.id}:${commState.voterKey}`;
  if (autoClaim && !localStorage.getItem(claimKey)) {
    await claimCurrentDeviceHistory(true);
  }

  renderAuthUi();
  renderLeaderboard();
  if (el("auth-dialog")?.open) renderAuthModal();
  dispatchAuthChange();
  return authState.profile;
}

async function recordWargameRun({ scenarioId, outcomeType, finalTension, turnsSurvived = 4, aarSummary = {} }) {
  if (!authState.user) {
    return { ok: false, reason: "unauthenticated" };
  }
  const { data, error } = await supabase.rpc("record_wargame_run", {
    p_scenario_id: String(scenarioId || "unknown"),
    p_outcome_type: String(outcomeType || "other"),
    p_final_tension: Math.max(0, Math.min(100, Math.round(Number(finalTension) || 0))),
    p_turns_survived: Math.max(1, Math.min(4, Math.round(Number(turnsSurvived) || 4))),
    p_aar_summary: aarSummary || {},
  });

  if (error) {
    return { ok: false, reason: "rpc_error", error: error.message };
  }

  const prevRankCode = authState.profile?.rank_code || "PVT";
  const prevRankMeta = getRankMetaByCode(prevRankCode);
  const prevMedals = Array.isArray(authState.profile?.medals) ? authState.profile.medals : [];
  if (data?.profile) {
    authState.profile = data.profile;
  }
  const nextRankCode = authState.profile?.rank_code || prevRankCode;
  const nextRankMeta = getRankMetaByCode(nextRankCode);
  const nextMedals = Array.isArray(authState.profile?.medals) ? authState.profile.medals : [];
  const newMedals = nextMedals.filter((m) => !prevMedals.includes(m));
  const promoted = nextRankMeta.minXp > prevRankMeta.minXp;

  if (promoted) {
    showPromotionToast(prevRankMeta, nextRankMeta, newMedals);
  }

  authState.runsLoadedFor = null;
  fetchRecentWargameRuns(true);
  renderAuthUi();
  renderLeaderboard();
  if (el("auth-dialog")?.open) renderAuthModal();
  dispatchAuthChange();

  return {
    ok: true,
    xp_awarded: Number(data?.xp_awarded || 0),
    daily_cap_reached: Boolean(data?.daily_cap_reached),
    promoted,
    prev_rank_code: prevRankCode,
    next_rank_code: nextRankCode,
    new_medals: newMedals,
    profile: authState.profile,
  };
}

function formatAuthError(err) {
  const isKo = getLang() === "ko";
  const raw = String(err?.message || err || "");
  const lower = raw.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return isKo ? "이메일 또는 비밀번호가 올바르지 않습니다." : "Invalid email or password.";
  }
  if (lower.includes("email not confirmed")) {
    return isKo ? "이메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 먼저 클릭해 주세요." : "Please verify your email from the link in your inbox before signing in.";
  }
  if (lower.includes("user already registered") || lower.includes("already exists")) {
    return isKo ? "이미 가입된 이메일입니다. 로그인 탭에서 진행해 주세요." : "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("password should be at least")) {
    return isKo ? "비밀번호는 최소 6자 이상 입력해 주세요." : "Password must be at least 6 characters.";
  }
  if (lower.includes("provider is not enabled")) {
    return isKo
      ? "해당 소셜 로그인 제공자가 Supabase 콘솔에서 아직 활성화되지 않았습니다."
      : "This OAuth provider is not enabled in the Supabase dashboard yet.";
  }
  if (lower.includes("rate limit")) {
    return isKo ? "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요." : "Too many requests. Please wait a moment and try again.";
  }
  return raw || (isKo ? "인증 처리 중 오류가 발생했습니다." : "Authentication error occurred.");
}

async function signInWithOAuthProvider(provider) {
  const isKo = getLang() === "ko";
  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });

  if (error || !data?.url) {
    authState.loading = false;
    authState.statusMsg = formatAuthError(error || (isKo ? "OAuth 로그인 URL을 생성하지 못했습니다." : "Could not create OAuth URL."));
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  try {
    const probe = await fetch(data.url, { method: "GET", redirect: "manual" });
    if (probe.type !== "opaqueredirect" && probe.status >= 400) {
      let msg = "";
      try {
        const body = await probe.json();
        msg = body?.msg || body?.error_description || body?.error || "";
      } catch {
        msg = "";
      }
      authState.loading = false;
      authState.statusMsg = formatAuthError(msg || `HTTP ${probe.status}`);
      authState.statusType = "error";
      renderAuthModal();
      return;
    }
  } catch {
    // If CORS or browser prevents preflight probing, proceed with standard OAuth redirect.
  }

  window.location.assign(data.url);
}

async function signInWithGoogle() {
  return signInWithOAuthProvider("google");
}

async function signInWithKakao() {
  return signInWithOAuthProvider("kakao");
}

async function signInWithPassword(email, password) {
  const isKo = getLang() === "ko";
  const cleanEmail = String(email || "").trim();
  const cleanPw = String(password || "");
  if (!cleanEmail || !cleanPw) {
    authState.statusMsg = isKo ? "이메일과 비밀번호를 모두 입력해 주세요." : "Please enter both email and password.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password: cleanPw,
  });

  authState.loading = false;
  if (error) {
    authState.statusMsg = formatAuthError(error);
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  authState.session = data?.session || null;
  authState.user = data?.user || data?.session?.user || null;
  authState.statusMsg = isKo
    ? "로그인되었습니다. 이 기기의 기록을 계정과 동기화합니다."
    : "Signed in. Syncing this device's records with your account.";
  authState.statusType = "success";
  if (authState.user) {
    await syncSessionProfile(true);
  } else {
    renderAuthModal();
  }
}

async function signUpWithPassword(email, password, confirmPassword, callsign) {
  const isKo = getLang() === "ko";
  const cleanEmail = String(email || "").trim();
  const cleanPw = String(password || "");
  const cleanConfirm = String(confirmPassword || "");
  const cleanCallsign = String(callsign || "").trim();

  if (!cleanEmail) {
    authState.statusMsg = isKo ? "이메일을 입력해 주세요." : "Please enter an email address.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }
  if (cleanPw.length < 6) {
    authState.statusMsg = isKo ? "비밀번호는 최소 6자 이상이어야 합니다." : "Password must be at least 6 characters.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }
  if (cleanPw !== cleanConfirm) {
    authState.statusMsg = isKo ? "비밀번호와 비밀번호 확인이 일치하지 않습니다." : "Passwords do not match.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }
  if (cleanCallsign && (cleanCallsign.length < 2 || cleanCallsign.length > 24)) {
    authState.statusMsg = isKo ? "콜사인은 2~24자로 입력해 주세요." : "Callsign must be between 2 and 24 characters.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  if (cleanCallsign) {
    localStorage.setItem(CALLSIGN_KEY, cleanCallsign);
    const handleInput = el("warroom-handle");
    if (handleInput) handleInput.value = cleanCallsign;
  }

  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const emailRedirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: cleanPw,
    options: {
      emailRedirectTo,
      data: cleanCallsign ? { callsign: cleanCallsign } : undefined,
    },
  });

  authState.loading = false;
  if (error) {
    authState.statusMsg = formatAuthError(error);
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  if (data?.session?.user) {
    authState.session = data.session;
    authState.user = data.session.user;
    authState.statusMsg = isKo
      ? "회원가입이 완료되었습니다! 이 기기의 기록을 계정에 백업했습니다."
      : "Account created! Syncing this device's history to your profile.";
    authState.statusType = "success";
    await syncSessionProfile(true);
  } else {
    authState.mode = "login";
    authState.statusMsg = isKo
      ? `${cleanEmail} 주소로 인증 메일을 보냈습니다. 메일의 확인 링크를 누른 뒤 로그인해 주세요.`
      : `Verification email sent to ${cleanEmail}. Confirm your email, then sign in.`;
    authState.statusType = "success";
    renderAuthModal();
  }
}

async function resetPasswordForEmail(email) {
  const isKo = getLang() === "ko";
  const cleanEmail = String(email || "").trim();
  if (!cleanEmail) {
    authState.statusMsg = isKo
      ? "비밀번호 재설정 링크를 받을 이메일을 먼저 입력해 주세요."
      : "Enter your email address first to receive a reset link.";
    authState.statusType = "error";
    renderAuthModal();
    return;
  }

  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });

  authState.loading = false;
  if (error) {
    authState.statusMsg = formatAuthError(error);
    authState.statusType = "error";
  } else {
    authState.statusMsg = isKo
      ? `${cleanEmail} 주소로 비밀번호 재설정 링크를 보냈습니다.`
      : `Password reset link sent to ${cleanEmail}.`;
    authState.statusType = "success";
  }
  renderAuthModal();
}

async function signInWithMagicLink(email) {
  const cleanEmail = String(email || "").trim();
  if (!cleanEmail) return;
  authState.loading = true;
  authState.statusMsg = "";
  renderAuthModal();

  const emailRedirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const { error } = await supabase.auth.signInWithOtp({
    email: cleanEmail,
    options: { emailRedirectTo },
  });

  authState.loading = false;
  if (error) {
    authState.statusMsg = error.message;
    authState.statusType = "error";
  } else {
    authState.statusMsg =
      getLang() === "ko"
        ? `${cleanEmail} 주소로 로그인 링크를 보냈습니다. 메일함에서 링크를 클릭하면 즉시 백업이 완료됩니다.`
        : `Magic login link sent to ${cleanEmail}. Open it from your inbox to sync your records.`;
    authState.statusType = "success";
  }
  renderAuthModal();
}

async function signOutAuth() {
  authState.loading = true;
  renderAuthModal();
  await supabase.auth.signOut();
  authState.session = null;
  authState.user = null;
  authState.profile = null;
  authState.lastClaimResult = null;
  authState.recentRuns = [];
  authState.runsLoading = false;
  authState.runsLoadedFor = null;
  authState.loading = false;
  authState.statusMsg =
    getLang() === "ko"
      ? "로그아웃되었습니다. 게스트 모드로 계속 활동할 수 있습니다."
      : "Signed out. You can continue using all features in guest mode.";
  authState.statusType = "info";
  renderAuthUi();
  renderAuthModal();
  dispatchAuthChange();
}

function renderAuthUi() {
  const isKo = getLang() === "ko";
  const headerBtn = el("btn-auth-open");
  const sideBox = el("comm-auth-box");
  const user = authState.user;
  const profile = authState.profile;

  if (headerBtn) {
    if (user) {
      const rankMeta = profile?.rank_code ? getRankMetaByCode(profile.rank_code) : getRankMeta(profile?.xp || 0);
      const rankTitle = isKo ? rankMeta.ko : rankMeta.en;
      const labelName = profile?.callsign || user.email?.split("@")[0] || "OPERATIVE";
      headerBtn.classList.add("is-authed");
      headerBtn.innerHTML = `<span class="btn-auth-dot" aria-hidden="true"></span><span>${escapeHtml(rankMeta.glyph)} ${escapeHtml(rankMeta.code)} ${escapeHtml(rankTitle)} · ${escapeHtml(labelName)}</span>`;
    } else {
      headerBtn.classList.remove("is-authed");
      headerBtn.innerHTML = `<span class="btn-auth-dot" aria-hidden="true"></span><span>${isKo ? "로그인 · 백업" : "LOGIN / BACKUP"}</span>`;
    }
  }

  if (sideBox) {
    if (user) {
      const xp = Number(profile?.xp || 0);
      const rankMeta = profile?.rank_code ? getRankMetaByCode(profile.rank_code) : getRankMeta(xp);
      const rankTitle = isKo ? rankMeta.ko : rankMeta.en;
      sideBox.classList.add("is-authed");
      sideBox.innerHTML = `
        <div class="comm-auth-head">
          <span>🟢 ${isKo ? "계정 백업 연결됨" : "Cloud Backup Active"}</span>
          <span class="auth-rank-badge is-tier-${escapeHtml(rankMeta.tier)}">${escapeHtml(rankMeta.glyph)} ${escapeHtml(rankMeta.code)} ${escapeHtml(rankTitle)} · ${xp} XP</span>
        </div>
        <p class="comm-auth-desc">${escapeHtml(user.email || (isKo ? "인증된 계정" : "Authenticated account"))}</p>
        <div class="comm-auth-actions">
          <button id="btn-side-claim" class="btn-chip" type="button">${isKo ? "이 기기 기록 병합" : "Sync Device"}</button>
          <button id="btn-side-account" class="btn-chip is-accent" type="button">${isKo ? "계정·계급 보기" : "Account"}</button>
        </div>
      `;
      el("btn-side-claim")?.addEventListener("click", () => claimCurrentDeviceHistory(false));
      el("btn-side-account")?.addEventListener("click", () => openAuthModal());
    } else {
      sideBox.classList.remove("is-authed");
      sideBox.innerHTML = `
        <div class="comm-auth-head">
          <span>🛡️ ${isKo ? "게스트 모드 (로그인 불필요)" : "Guest Mode (No Login Needed)"}</span>
        </div>
        <p class="comm-auth-desc">
          ${
            isKo
              ? "지금 작성한 글·투표·워게임 전적을 계정에 영구 백업하고 다른 기기에서도 이어갈 수 있습니다."
              : "Back up your posts, poll votes, and wargame history across devices with 1-click sign-in."
          }
        </p>
        <div class="comm-auth-actions">
          <button id="btn-side-login" class="btn-chip is-accent" type="button">${isKo ? "내 기록 백업 · 로그인" : "Back Up My Records"}</button>
        </div>
      `;
      el("btn-side-login")?.addEventListener("click", () => openAuthModal());
    }
  }
}

function openAuthModal() {
  const dialog = el("auth-dialog");
  if (!dialog) return;
  renderAuthModal();
  if (!dialog.open) dialog.showModal();
  if (authState.user) {
    fetchRecentWargameRuns();
  }
}

function renderAuthModal() {
  const dialog = el("auth-dialog");
  if (!dialog) return;
  const isKo = getLang() === "ko";
  const user = authState.user;
  const profile = authState.profile;

  const statusHtml = authState.statusMsg
    ? `<div class="auth-status-msg is-${escapeHtml(authState.statusType)}">${escapeHtml(authState.statusMsg)}</div>`
    : "";

  if (user) {
    const xp = Number(profile?.xp || 0);
    const prog = getNextRankProgress(xp);
    const rankMeta = profile?.rank_code ? getRankMetaByCode(profile.rank_code) : prog.current;
    const rankTitle = isKo ? rankMeta.ko : rankMeta.en;
    const callsign = profile?.callsign || getOrInitCallsign();
    const wgPlayed = Number(profile?.wargame_stats?.played || 0);
    const wgDet = Number(profile?.wargame_stats?.deterrence_held || 0);
    const predTotal = Number(profile?.predictions_total || 0);
    const predCorrect = Number(profile?.predictions_correct || 0);
    const medals = Array.isArray(profile?.medals) ? profile.medals : [];
    const medalsHtml = medals.length
      ? medals
          .map((code) => {
            const m = MEDAL_META[code] || { icon: "🏅", ko: code, en: code };
            return `<span class="auth-medal-chip">${escapeHtml(m.icon)} ${escapeHtml(isKo ? m.ko : m.en)}</span>`;
          })
          .join("")
      : `<span class="auth-medals-empty">${isKo ? "워게임 억지 성공 시 훈장이 수여됩니다" : "Earn medals by holding deterrence in wargames"}</span>`;
    const nextRankText = prog.next
      ? isKo
        ? `다음 계급: ${prog.next.glyph} ${prog.next.code} ${prog.next.ko} (-${prog.remaining} XP)`
        : `Next: ${prog.next.glyph} ${prog.next.code} ${prog.next.en} (-${prog.remaining} XP)`
      : isKo
        ? "최고 계급 (★★★★ 대장) 달성!"
        : "Top Rank (★★★★ General) Reached!";
    const c = authState.lastClaimResult;
    const claimHtml = c
      ? `<div class="auth-claim-banner">
           ${
             isKo
               ? `✅ 기기 병합 완료: 게시물 ${c.posts || 0} · 댓글 ${c.replies || 0} · 예측투표 ${c.prediction_votes || 0} · 체감투표 ${c.panic_votes || 0}`
               : `✅ Device synced: ${c.posts || 0} posts · ${c.replies || 0} replies · ${c.prediction_votes || 0} poll votes · ${c.panic_votes || 0} pulse votes`
           }
         </div>`
      : "";

    dialog.innerHTML = `
      <div class="auth-shell">
        <div class="auth-head">
          <div>
            <h2 class="modal-title">${isKo ? "🎖️ 지휘관 프로필 &amp; 기록 백업" : "🎖️ Commander Profile &amp; Backup"}</h2>
            <p class="auth-sub">${escapeHtml(user.email || "")}</p>
          </div>
          <button id="auth-close-btn" class="btn-ghost" type="button" aria-label="Close">✕</button>
        </div>

        <div class="auth-profile-card">
          <div class="auth-profile-top">
            <strong>@${escapeHtml(callsign)} <span class="author-tag-pill">#${escapeHtml(commState.authorTag)}</span></strong>
            <span class="auth-rank-badge is-tier-${escapeHtml(rankMeta.tier)}">${escapeHtml(rankMeta.glyph)} ${escapeHtml(rankMeta.code)} · ${escapeHtml(rankTitle)}</span>
          </div>
          <form id="auth-callsign-form" class="auth-callsign-form">
            <input
              id="auth-callsign-input"
              class="input-text auth-callsign-input"
              type="text"
              minlength="2"
              maxlength="24"
              value="${escapeHtml(callsign)}"
              placeholder="${isKo ? "콜사인 (2~24자)" : "Callsign (2-24 chars)"}"
              aria-label="Callsign"
              required
            />
            <button id="auth-callsign-save" class="btn-chip" type="submit" ${authState.loading ? "disabled" : ""}>
              ${isKo ? "콜사인 변경" : "Save"}
            </button>
          </form>
          <div class="auth-xp-wrap">
            <div class="auth-xp-head">
              <span>${xp} XP</span>
              <span>${escapeHtml(nextRankText)}</span>
            </div>
            <div class="auth-xp-bar"><span class="auth-xp-fill is-tier-${escapeHtml(rankMeta.tier)}" style="width:${prog.pct}%"></span></div>
          </div>
          <div class="auth-stat-grid">
            <div class="auth-stat-cell">
              <span>XP</span>
              <strong>${xp}</strong>
            </div>
            <div class="auth-stat-cell">
              <span>${isKo ? "워게임 (억지)" : "WARGAMES"}</span>
              <strong>${wgPlayed} (${wgDet})</strong>
            </div>
            <div class="auth-stat-cell">
              <span>${isKo ? "예측 적중" : "POLLS"}</span>
              <strong>${predCorrect}/${predTotal}</strong>
            </div>
          </div>
          <div class="auth-medals-row">${medalsHtml}</div>
        </div>

        <div class="auth-runs-section">
          <div class="auth-runs-head">${isKo ? "📋 최근 워게임 작전 기록 (최신 5건)" : "📋 Recent Wargame Operations (Last 5)"}</div>
          ${
            authState.runsLoading
              ? `<div class="auth-runs-empty">${isKo ? "작전 기록 불러오는 중..." : "Loading operation logs..."}</div>`
              : authState.recentRuns.length
                ? `<div class="auth-runs-list">${authState.recentRuns
                    .map((run) => {
                      const out = RUN_OUTCOME_META[run.outcome_type] || RUN_OUTCOME_META.other;
                      const scenLabel = String(run.scenario_id || "unknown").replace(/_/g, " ").toUpperCase();
                      const tensionVal = Number(run.final_tension ?? 0);
                      const xpVal = Number(run.xp_awarded ?? 0);
                      return `
                        <div class="auth-run-row">
                          <div class="auth-run-main">
                            <span class="auth-run-scenario">${escapeHtml(scenLabel)}</span>
                            <span class="auth-run-outcome ${escapeHtml(out.cls)}">${escapeHtml(out.icon)} ${escapeHtml(isKo ? out.ko : out.en)}</span>
                          </div>
                          <div class="auth-run-meta">
                            <span>${isKo ? "긴장" : "DEF"} ${tensionVal}</span>
                            <span class="auth-run-xp">+${xpVal} XP</span>
                            <span>${escapeHtml(formatTimeAgo(run.created_at))}</span>
                          </div>
                        </div>
                      `;
                    })
                    .join("")}</div>`
                : `<div class="auth-runs-empty">${isKo ? "아직 저장된 워게임 기록이 없습니다." : "No wargame operations recorded yet."}</div>`
          }
        </div>

        ${claimHtml}
        ${statusHtml}

        <div class="auth-foot-actions">
          <button id="auth-claim-btn" class="btn-chip is-accent" type="button" ${authState.loading ? "disabled" : ""}>
            ${isKo ? "현재 기기 기록 병합하기" : "Sync This Device's History"}
          </button>
          <button id="auth-signout-btn" class="btn-ghost" type="button" ${authState.loading ? "disabled" : ""}>
            ${isKo ? "로그아웃" : "Sign Out"}
          </button>
        </div>
      </div>
    `;
  } else {
    const activeMode = authState.mode || "login";
    const formHtml =
      activeMode === "signup"
        ? `
        <form id="auth-signup-form" class="auth-cred-form">
          <input
            id="auth-signup-email"
            class="input-text"
            type="email"
            autocomplete="email"
            required
            placeholder="${isKo ? "이메일 (name@example.com)" : "Email (name@example.com)"}"
            aria-label="Email address"
          />
          <input
            id="auth-signup-callsign"
            class="input-text"
            type="text"
            minlength="2"
            maxlength="24"
            placeholder="${isKo ? "콜사인 (선택, 2~24자)" : "Callsign (optional, 2-24 chars)"}"
            aria-label="Callsign"
          />
          <input
            id="auth-signup-pw"
            class="input-text"
            type="password"
            minlength="6"
            autocomplete="new-password"
            required
            placeholder="${isKo ? "비밀번호 (6자 이상)" : "Password (6+ characters)"}"
            aria-label="Password"
          />
          <input
            id="auth-signup-pw-confirm"
            class="input-text"
            type="password"
            minlength="6"
            autocomplete="new-password"
            required
            placeholder="${isKo ? "비밀번호 확인" : "Confirm password"}"
            aria-label="Confirm password"
          />
          <button id="auth-signup-submit" class="btn-chip is-accent auth-submit-full" type="submit" ${authState.loading ? "disabled" : ""}>
            ${isKo ? "이메일로 회원가입" : "Create Account"}
          </button>
        </form>`
        : activeMode === "magic"
          ? `
        <form id="auth-otp-form" class="auth-otp-form">
          <div class="auth-otp-row">
            <input
              id="auth-otp-email"
              class="input-text"
              type="email"
              autocomplete="email"
              required
              placeholder="${isKo ? "name@example.com" : "name@example.com"}"
              aria-label="Email address"
            />
            <button id="auth-otp-submit" class="btn-chip is-accent" type="submit" ${authState.loading ? "disabled" : ""}>
              ${isKo ? "링크 받기" : "Send Link"}
            </button>
          </div>
        </form>`
          : `
        <form id="auth-login-form" class="auth-cred-form">
          <input
            id="auth-login-email"
            class="input-text"
            type="email"
            autocomplete="email"
            required
            placeholder="${isKo ? "이메일 (name@example.com)" : "Email (name@example.com)"}"
            aria-label="Email address"
          />
          <input
            id="auth-login-pw"
            class="input-text"
            type="password"
            autocomplete="current-password"
            required
            placeholder="${isKo ? "비밀번호" : "Password"}"
            aria-label="Password"
          />
          <div class="auth-login-aux">
            <button id="auth-reset-pw-btn" class="auth-inline-link" type="button" ${authState.loading ? "disabled" : ""}>
              ${isKo ? "비밀번호를 잊으셨나요?" : "Forgot password?"}
            </button>
          </div>
          <button id="auth-login-submit" class="btn-chip is-accent auth-submit-full" type="submit" ${authState.loading ? "disabled" : ""}>
            ${isKo ? "이메일로 로그인" : "Sign In"}
          </button>
        </form>`;

    dialog.innerHTML = `
      <div class="auth-shell">
        <div class="auth-head">
          <div>
            <h2 class="modal-title">${isKo ? "🛡️ 내 기록 백업 &amp; 계급 연동" : "🛡️ Back Up Records &amp; Rank"}</h2>
            <p class="auth-sub">
              ${
                isKo
                  ? "로그인 없이도 모든 기능을 쓸 수 있습니다. 로그인하면 현재 기기의 글·투표·계급·워게임 기록이 계정에 안전하게 백업됩니다."
                  : "Guest mode stays 100% open. Sign in anytime to back up your posts, votes, rank XP, and wargame history across devices."
              }
            </p>
          </div>
          <button id="auth-close-btn" class="btn-ghost" type="button" aria-label="Close">✕</button>
        </div>

        <div class="auth-oauth-row">
          <button id="auth-google-btn" class="auth-oauth-btn" type="button" ${authState.loading ? "disabled" : ""}>
            <span class="auth-oauth-glyph">G</span>
            <span>${isKo ? "Google 계속하기" : "Google"}</span>
          </button>
          <button id="auth-kakao-btn" class="auth-oauth-btn auth-kakao-btn" type="button" ${authState.loading ? "disabled" : ""}>
            <span class="auth-oauth-glyph">💬</span>
            <span>${isKo ? "카카오 로그인" : "Kakao"}</span>
          </button>
        </div>

        <div class="auth-divider"><span>${isKo ? "또는 이메일로 계속하기" : "OR EMAIL"}</span></div>

        <div class="auth-mode-tabs" role="tablist" aria-label="Email authentication mode">
          <button type="button" role="tab" aria-selected="${activeMode === "login"}" class="auth-mode-tab ${activeMode === "login" ? "is-active" : ""}" data-auth-mode="login">
            ${isKo ? "로그인" : "Sign In"}
          </button>
          <button type="button" role="tab" aria-selected="${activeMode === "signup"}" class="auth-mode-tab ${activeMode === "signup" ? "is-active" : ""}" data-auth-mode="signup">
            ${isKo ? "회원가입" : "Sign Up"}
          </button>
          <button type="button" role="tab" aria-selected="${activeMode === "magic"}" class="auth-mode-tab ${activeMode === "magic" ? "is-active" : ""}" data-auth-mode="magic">
            ${isKo ? "매직링크" : "Magic Link"}
          </button>
        </div>

        ${formHtml}
        ${statusHtml}
      </div>
    `;
  }

  if (!dialog.dataset.backdropBound) {
    dialog.dataset.backdropBound = "1";
    dialog.addEventListener("click", (evt) => {
      if (evt.target === dialog) dialog.close();
    });
  }

  el("auth-close-btn")?.addEventListener("click", () => dialog.close());
  el("auth-google-btn")?.addEventListener("click", () => signInWithGoogle());
  el("auth-kakao-btn")?.addEventListener("click", () => signInWithKakao());
  el("auth-signout-btn")?.addEventListener("click", () => signOutAuth());
  el("auth-claim-btn")?.addEventListener("click", () => claimCurrentDeviceHistory(false));
  dialog.querySelectorAll("[data-auth-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      authState.mode = btn.dataset.authMode || "login";
      authState.statusMsg = "";
      renderAuthModal();
    });
  });
  el("auth-callsign-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    updateCallsign(el("auth-callsign-input")?.value || "");
  });
  el("auth-login-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    signInWithPassword(el("auth-login-email")?.value || "", el("auth-login-pw")?.value || "");
  });
  el("auth-signup-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    signUpWithPassword(
      el("auth-signup-email")?.value || "",
      el("auth-signup-pw")?.value || "",
      el("auth-signup-pw-confirm")?.value || "",
      el("auth-signup-callsign")?.value || ""
    );
  });
  el("auth-reset-pw-btn")?.addEventListener("click", () => {
    resetPasswordForEmail(el("auth-login-email")?.value || "");
  });
  el("auth-otp-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    signInWithMagicLink(el("auth-otp-email")?.value || "");
  });
}

async function initAuth() {
  el("btn-auth-open")?.addEventListener("click", () => openAuthModal());
  handleAuthUrlFeedback();

  try {
    const { data } = await supabase.auth.getSession();
    authState.session = data?.session || null;
    authState.user = data?.session?.user || null;
    if (authState.user) {
      await syncSessionProfile(true);
    }
  } catch (err) {
    console.warn("Auth session check skipped:", err?.message || err);
  }

  supabase.auth.onAuthStateChange(async (event, session) => {
    authState.session = session || null;
    authState.user = session?.user || null;
    if (event === "SIGNED_IN" && authState.user) {
      await syncSessionProfile(true);
    } else if (event === "SIGNED_OUT") {
      authState.profile = null;
      renderAuthUi();
      if (el("auth-dialog")?.open) renderAuthModal();
      dispatchAuthChange();
    }
  });

  authState.initialized = true;
  renderAuthUi();
  dispatchAuthChange();
}

let openFeedbackModalFn = null;
let resolveCommunityReady = null;
const communityReady = new Promise((resolve) => {
  resolveCommunityReady = resolve;
});

window.WW3Auth = {
  getSession: () => authState.session,
  getProfile: () => authState.profile,
  openAuthModal,
  claimHistory: () => claimCurrentDeviceHistory(false),
  recordWargameRun,
  getRankMeta,
  getRankMetaByCode,
};

function getPostsForTicker(symbol, label = "") {
  const sym = String(symbol || "").trim().toUpperCase();
  const baseCode = sym.replace(/\.(KS|T|DE|L|PA|MI|ST)$/i, "").replace(/=.*$/, "");
  const cleanLabel = String(label || "").trim().toLowerCase();
  const labelTokens = cleanLabel
    .split(/[\s·(),/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !["corp", "inc", "ltd", "plc", "etf", "usd", "krw", "index"].includes(t));

  const matches = (commState.posts || []).filter((p) => {
    if (!p || p.is_hidden) return false;
    const hay = `${p.title || ""} ${p.body || ""} ${p.cited_signal_title || ""} ${p.cited_signal_source || ""}`;
    const hayUpper = hay.toUpperCase();
    const hayLower = hay.toLowerCase();
    if (sym && hayUpper.includes(sym)) return true;
    if (baseCode.length >= 3 && hayUpper.includes(baseCode)) return true;
    if (cleanLabel.length >= 2 && hayLower.includes(cleanLabel)) return true;
    if (labelTokens.some((tok) => tok.length >= 3 && hayLower.includes(tok))) return true;
    return false;
  });

  return matches
    .sort((a, b) => Number(b.upvotes || 0) + Number(b.reply_count || 0) * 2 - (Number(a.upvotes || 0) + Number(a.reply_count || 0) * 2))
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      title: derivePostTitle(p),
      author_handle: p.author_handle,
      author_tag: p.author_tag,
      upvotes: Number(p.upvotes || 0),
      reply_count: Number(p.reply_count || 0),
      stance: p.stance || "spicy",
      created_at: p.created_at,
    }));
}

function openTickerDiscussion({ symbol, label, theater = "GLOBAL", priceStr = "", pctStr = "" } = {}) {
  const sym = String(symbol || "").trim();
  const name = String(label || sym).trim();
  const priceMeta = priceStr ? `: ${priceStr}${pctStr ? ` (${pctStr})` : ""}` : "";
  openQuickDiscussModal({
    citedSignal: {
      title: `${name} (${sym})${priceMeta}`,
      url: `${window.location.origin}/markets?symbol=${encodeURIComponent(sym)}`,
      source: `ASSET · ${sym}`,
    },
    theater: VALID_THEATERS.has(theater) ? theater : "GLOBAL",
    defaultMode: "analysis",
  });
}

function openThread(postId) {
  const pid = Number(postId);
  if (!pid) return;
  window.WW3App?.switchTab?.("warroom");
  openPostThread(pid, true);
}

function openReadinessShare(opts = {}) {
  window.WW3App?.switchTab?.("warroom");
  openComposer({
    flair: "survival",
    theater: "GLOBAL",
    title: opts.title || "",
    body: opts.body || "",
    focusTitle: false,
  });
  window.setTimeout(() => {
    el("warroom-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    el("warroom-body")?.focus();
  }, 100);
}

async function submitProWaitlist({ features = [], wtpTier = "9_mo", email = null, note = "", message = "", pageTab = "overview" } = {}) {
  try {
    await getVoterKey();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id || null;
    const featStr = Array.isArray(features) && features.length ? features.join(",") : "none_selected";
    const finalMsg =
      typeof message === "string" && message.trim().length >= 10
        ? message.trim().slice(0, 1500)
        : `[PRO_WAITLIST] tier=${wtpTier || "9_mo"} | features=${featStr}${note ? ` | note=${String(note).trim().slice(0, 400)}` : ""}`;
    const { error } = await supabase.from("user_feedback").insert({
      category: "feature",
      message: finalMsg,
      contact_email: email ? String(email).trim().slice(0, 160) : null,
      page_tab: String(pageTab || "overview").slice(0, 64),
      lang: document.documentElement.lang || navigator.language || "en",
      app_url: window.location.href.slice(0, 400),
      voter_key: commState.voterKey || null,
      user_id: userId,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "network_error" };
  }
}

window.WW3Community = {
  ready: communityReady,
  openFeedbackModal: () => openFeedbackModalFn?.(),
  openQuickDiscuss: openQuickDiscussModal,
  submitPanicVote,
  submitProWaitlist,
  getPostsForTicker,
  openTickerDiscussion,
  openThread,
  openReadinessShare,
};

async function initCommunity() {
  loadLocalTrackers();
  await getVoterKey();
  await initAuth();
  bindWarRoomEvents();
  bindFeedbackDialog();
  updateComposerSimAttachment();
  resolveCommunityReady?.();
  await Promise.all([
    fetchCrowdSummary(),
    fetchLeaderboard(),
    fetchPredictionMarkets(),
    fetchWarRoomPosts(),
  ]);
  const urlPostId = Number(new URLSearchParams(window.location.search).get("post"));
  if (urlPostId && commState.posts.some((p) => p.id === urlPostId)) {
    openPostThread(urlPostId, false);
  }
  subscribeRealtime();
}

initCommunity();


const FEEDBACK_COOLDOWN_KEY = "ww3-feedback-last-ts";

function bindFeedbackDialog() {
  const openBtn = document.getElementById("btn-open-feedback");
  const dlg = document.getElementById("feedback-dialog");
  const form = document.getElementById("feedback-form");
  if (!openBtn || !dlg || !form) return;

  const closeBtn = document.getElementById("btn-close-feedback");
  const cancelBtn = document.getElementById("btn-cancel-feedback");
  const submitBtn = document.getElementById("btn-submit-feedback");
  const statusEl = document.getElementById("feedback-status");
  const catEl = document.getElementById("feedback-category");
  const msgEl = document.getElementById("feedback-message");
  const emailEl = document.getElementById("feedback-email");
  const ctxEl = document.getElementById("feedback-context-note");

  const isKoLang = () => (document.documentElement.lang || "ko").toLowerCase().startsWith("ko");

  const getActiveTabId = () => {
    const active = document.querySelector(".tab-panel:not(.is-hidden)");
    return active?.id || "unknown";
  };

  const applyLabels = () => {
    const ko = isKoLang();
    openBtn.textContent = ko ? "피드백 보내기" : "Send Feedback";
    const titleEl = document.getElementById("feedback-modal-title");
    const descEl = document.getElementById("feedback-modal-desc");
    const catLbl = document.getElementById("feedback-cat-label");
    const msgLbl = document.getElementById("feedback-msg-label");
    const emailLbl = document.getElementById("feedback-email-label");
    if (titleEl) titleEl.textContent = ko ? "피드백 · 버그 제보" : "Feedback & Bug Report";
    if (descEl) {
      descEl.textContent = ko
        ? "불편한 점, 데이터·지도 오류, 추가했으면 하는 기능을 남겨주세요. 로그인 없이도 보낼 수 있습니다."
        : "Share bugs, data/map errors, or feature ideas. No login required.";
    }
    if (catLbl) catLbl.textContent = ko ? "유형" : "CATEGORY";
    if (msgLbl) msgLbl.textContent = ko ? "내용 (10자 이상)" : "MESSAGE (10+ CHARS)";
    if (emailLbl) emailLbl.textContent = ko ? "답변받을 이메일 (선택)" : "REPLY EMAIL (OPTIONAL)";
    if (closeBtn) closeBtn.textContent = ko ? "닫기" : "Close";
    if (cancelBtn) cancelBtn.textContent = ko ? "취소" : "Cancel";
    if (submitBtn) submitBtn.textContent = ko ? "피드백 보내기" : "Submit";
    if (ctxEl) {
      ctxEl.textContent = ko
        ? `현재 화면 정보(${getActiveTabId()})가 함께 기록되어 문제를 더 빨리 확인할 수 있습니다.`
        : `Current tab (${getActiveTabId()}) is attached to help reproduce issues.`;
    }
  };

  const openModal = () => {
    applyLabels();
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.className = "feedback-status";
    }
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
    msgEl?.focus();
  };
  openFeedbackModalFn = openModal;

  const closeModal = () => {
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  };

  openBtn.addEventListener("click", openModal);
  closeBtn?.addEventListener("click", closeModal);
  cancelBtn?.addEventListener("click", closeModal);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) closeModal();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ko = isKoLang();
    const msg = (msgEl?.value || "").trim();
    const category = catEl?.value || "feature";
    const contactEmail = (emailEl?.value || "").trim() || null;

    if (msg.length < 10) {
      if (statusEl) {
        statusEl.textContent = ko ? "내용을 10자 이상 입력해 주세요." : "Please enter at least 10 characters.";
        statusEl.className = "feedback-status is-error";
      }
      return;
    }

    const lastTs = Number(localStorage.getItem(FEEDBACK_COOLDOWN_KEY) || "0");
    if (Date.now() - lastTs < 30000) {
      const waitSec = Math.ceil((30000 - (Date.now() - lastTs)) / 1000);
      if (statusEl) {
        statusEl.textContent = ko ? `잠시 후(${waitSec}초) 다시 시도해 주세요.` : `Please wait ${waitSec}s before sending again.`;
        statusEl.className = "feedback-status is-error";
      }
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = ko ? "전송 중..." : "Sending...";
      statusEl.className = "feedback-status";
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id || null;
      const { error } = await supabase.from("user_feedback").insert({
        category,
        message: msg,
        contact_email: contactEmail,
        page_tab: getActiveTabId(),
        lang: document.documentElement.lang || navigator.language || "ko",
        app_url: window.location.href.slice(0, 400),
        voter_key: commState.voterKey || null,
        user_id: userId,
      });
      if (error) throw error;
      localStorage.setItem(FEEDBACK_COOLDOWN_KEY, String(Date.now()));
      form.reset();
      if (statusEl) {
        statusEl.textContent = ko ? "소중한 피드백 감사합니다!" : "Thank you for your feedback!";
        statusEl.className = "feedback-status is-ok";
      }
      setTimeout(() => closeModal(), 1100);
    } catch (err) {
      if (statusEl) {
        const hint = err?.message || "";
        statusEl.textContent = ko
          ? `전송 실패: ${hint || "잠시 후 다시 시도해 주세요."}`
          : `Failed to send: ${hint || "Please try again."}`;
        statusEl.className = "feedback-status is-error";
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
