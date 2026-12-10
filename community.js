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

const VALID_THEATERS = new Set(["GLOBAL", "ME-HORMUZ", "EU-EAST", "EA-STRAIT", "KR-DMZ", "CYBER-GRID"]);
const VALID_FLAIRS = new Set(["discussion", "analysis", "scenario", "survival", "osint", "question"]);

const FLAIR_META = {
  ALL: { en: "All Topics", ko: "전체 글" },
  discussion: { en: "💬 Discussion", ko: "💬 자유토론" },
  analysis: { en: "🧠 Analysis", ko: "🧠 정세분석" },
  scenario: { en: "⚡ WW3 Scenario", ko: "⚡ 개전 시나리오" },
  survival: { en: "🎒 Survival & Prep", ko: "🎒 생존·대비" },
  osint: { en: "🛰️ OSINT Intel", ko: "🛰️ OSINT 첩보" },
  question: { en: "❓ Question", ko: "❓ 질문" },
};

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const commState = {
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

function rankForPoints(pts) {
  if (pts >= 25) return "STRATEGIST";
  if (pts >= 10) return "SENIOR ANALYST";
  if (pts >= 4) return "FIELD OSINT";
  return "OBSERVER";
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
  if (!btn) return;
  const remaining = Math.ceil((commState.postCooldownUntil - Date.now()) / 1000);
  const isKo = getLang() === "ko";
  if (remaining > 0) {
    btn.disabled = true;
    btn.textContent = isKo ? `쿨다운 ${remaining}초...` : `Wait ${remaining}s...`;
  } else {
    if (commState.cooldownTimerId) {
      window.clearInterval(commState.cooldownTimerId);
      commState.cooldownTimerId = null;
    }
    commState.postCooldownUntil = 0;
    btn.disabled = false;
    btn.textContent = isKo ? "게시물 올리기 →" : "Publish Post →";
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

function syncPostUrlParam(postId) {
  const params = new URLSearchParams(window.location.search);
  params.set("tab", "warroom");
  if (postId) {
    params.set("post", String(postId));
  } else {
    params.delete("post");
  }
  window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
}

function openComposer(opts = {}) {
  commState.composerOpen = true;
  if (opts.flair && VALID_FLAIRS.has(opts.flair)) {
    const flairSel = el("warroom-flair");
    if (flairSel) flairSel.value = opts.flair;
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
  el("warroom-form")?.classList.add("is-hidden");
  el("composer-link-row")?.classList.add("is-hidden");
  el("comm-prompt-bar")?.classList.remove("is-hidden");
}

function openPostThread(postId, updateUrl = true) {
  commState.activePostId = Number(postId);
  commState.replyTargetId = null;
  if (updateUrl) syncPostUrlParam(commState.activePostId);
  el("warroom-post-list")?.classList.add("is-hidden");
  el("comm-toolbar")?.classList.add("is-hidden");
  el("comm-prompt-bar")?.classList.add("is-hidden");
  el("warroom-form")?.classList.add("is-hidden");
  commState.composerOpen = false;
  el("warroom-thread-view")?.classList.remove("is-hidden");
  renderThreadView();
  fetchRepliesForPost(commState.activePostId);
}

function closePostThread(updateUrl = true) {
  commState.activePostId = null;
  commState.replyTargetId = null;
  if (updateUrl) syncPostUrlParam(null);
  el("warroom-thread-view")?.classList.add("is-hidden");
  el("warroom-post-list")?.classList.remove("is-hidden");
  el("comm-toolbar")?.classList.remove("is-hidden");
  if (!commState.composerOpen) {
    el("comm-prompt-bar")?.classList.remove("is-hidden");
  }
}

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
  const baseAlgo = window.WW3App?.getSimulationSnapshot?.()?.baseScore ?? 40.0;

  const liveCount = Number(s.live_votes || 0);
  const displayAvg = liveCount > 0 ? Number(s.avg_score) : Math.min(95, Math.max(12, baseAlgo + 4.5));
  if (scoreEl) scoreEl.textContent = `${displayAvg.toFixed(1)}%`;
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
  const { data, error } = await supabase.from("analyst_leaderboard").select("*").limit(8);
  if (!error && Array.isArray(data)) {
    commState.leaderboard = data;
    renderLeaderboard();
  }
}

function renderLeaderboard() {
  const wrap = el("analyst-leaderboard");
  const myBadge = el("my-identity-badge");
  const myTagEl = el("my-author-tag");
  const myHandle = el("warroom-handle")?.value?.trim() || getOrInitCallsign();

  if (myTagEl) myTagEl.textContent = `#${commState.authorTag}`;

  const meRow = commState.leaderboard.find(
    (r) => r.author_handle === myHandle && r.author_tag === commState.authorTag
  );
  const myPts = meRow ? Number(meRow.reputation_pts || 0) : Object.keys(commState.localPredVotes).length * 2;
  const myRank = rankForPoints(myPts);
  if (myBadge) {
    myBadge.textContent = `@${myHandle} #${commState.authorTag} · ${myRank} (${myPts} pts)`;
  }

  if (!wrap) return;
  if (!commState.leaderboard.length) {
    wrap.innerHTML = `<span class="row-desc">Post threads or replies to earn contributor rank.</span>`;
    return;
  }

  wrap.innerHTML = commState.leaderboard
    .map((r, idx) => {
      const pts = Number(r.reputation_pts || 0);
      const rank = rankForPoints(pts);
      const tagStr = r.author_tag && r.author_tag !== "0000" ? ` #${escapeHtml(r.author_tag)}` : "";
      return `
        <div class="leader-chip">
          <strong>#${idx + 1}</strong>
          <span class="leader-name">@${escapeHtml(r.author_handle)}${tagStr}</span>
          <span class="rank-tag">${rank}</span>
          <span class="author-tag-pill">${pts}p</span>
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
  if (!error && Array.isArray(data)) {
    commState.markets = data;
    renderPredictionMarkets();
    renderOverviewPreview();
  }
}

function renderPredictionMarkets() {
  const wrap = el("prediction-list");
  if (!wrap) return;
  const lang = getLang();

  if (!commState.markets.length) {
    wrap.innerHTML = `<div class="row-desc">Loading prediction polls...</div>`;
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

function renderFlairBar() {
  const bar = el("comm-flair-bar");
  if (!bar) return;
  const counts = { ALL: commState.posts.length };
  for (const fl of VALID_FLAIRS) counts[fl] = 0;
  for (const p of commState.posts) {
    const fl = VALID_FLAIRS.has(p.flair) ? p.flair : "discussion";
    counts[fl] = (counts[fl] || 0) + 1;
  }

  const keys = ["ALL", "discussion", "analysis", "scenario", "survival", "osint", "question"];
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
  if (!error && Array.isArray(data)) {
    commState.posts = data;
    const badge = el("warroom-count-badge");
    if (badge) badge.textContent = String(data.length);
    renderFlairBar();
    renderWarRoomPosts();
    renderThreadView();
    renderOverviewPreview();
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
  let items = commState.posts.filter((p) => {
    const fl = VALID_FLAIRS.has(p.flair) ? p.flair : "discussion";
    if (commState.postFlair !== "ALL" && fl !== commState.postFlair) return false;
    if (commState.postTheater !== "ALL" && p.theater !== commState.postTheater) return false;
    if (q) {
      const hay = `${p.title || ""} ${p.body || ""} ${p.author_handle || ""} ${p.cited_signal_title || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (commState.postSort === "hot") {
    const now = Date.now();
    items = [...items].sort((a, b) => {
      const ageA = Math.max(0.2, (now - new Date(a.created_at).getTime()) / 3600000);
      const ageB = Math.max(0.2, (now - new Date(b.created_at).getTime()) / 3600000);
      const hotA = (Number(a.upvotes || 0) + Number(a.reply_count || 0) * 1.6 + 2) / Math.pow(ageA + 2, 1.35);
      const hotB = (Number(b.upvotes || 0) + Number(b.reply_count || 0) * 1.6 + 2) / Math.pow(ageB + 2, 1.35);
      return hotB - hotA;
    });
  } else if (commState.postSort === "top") {
    items = [...items].sort(
      (a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0) || b.created_at.localeCompare(a.created_at)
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
    wrap.innerHTML = `<div class="signal-card"><span class="row-desc">${
      lang === "ko" ? "조건에 맞는 게시물이 아직 없습니다. 첫 글을 올려보세요!" : "No forum posts match this filter yet. Start the discussion above!"
    }</span></div>`;
    return;
  }

  wrap.innerHTML = items
    .map((p) => {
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
      const rankHtml = leaderEntry
        ? `<span class="rank-tag">${rankForPoints(Number(leaderEntry.reputation_pts || 0))}</span>`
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
    hubMeta.textContent =
      getLang() === "ko"
        ? `게시물 ${commState.posts.length}건 · 예측 폴 ${commState.markets.length}개 실시간`
        : `${commState.posts.length} forum threads · ${commState.markets.length} active polls`;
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
      if (titleInput) titleInput.value = "";
      if (bodyInput) bodyInput.value = "";
      if (linkUrlInput) linkUrlInput.value = "";
      if (linkTitleInput) linkTitleInput.value = "";
      commState.citedSignal = null;
      commState.linkedMarket = null;
      renderComposerContext();
      closeComposer();
      if (statusEl) statusEl.textContent = "";
      startPostCooldown(45);
      await Promise.all([fetchWarRoomPosts(), fetchPredictionMarkets(), fetchLeaderboard()]);
    });
  }

  el("warroom-th-filter")?.addEventListener("change", (e) => {
    commState.postTheater = e.target.value || "ALL";
    renderWarRoomPosts();
  });

  el("warroom-search")?.addEventListener("input", (e) => {
    commState.searchQuery = e.target.value || "";
    renderWarRoomPosts();
  });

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
      const check = el("attach-sim-check");
      if (check) check.checked = true;
      updateComposerSimAttachment();
      window.WW3App?.switchTab?.("warroom");
      openComposer({ flair: "scenario", focusTitle: true });
    });
  }

  window.addEventListener("ww3:citesignal", (e) => {
    const d = e.detail;
    if (!d || !d.title) return;
    commState.citedSignal = {
      title: d.title,
      url: d.url || "",
      source: d.source || "Intel",
    };
    commState.linkedMarket = null;
    const thSelect = el("warroom-theater");
    if (thSelect && VALID_THEATERS.has(d.theater)) thSelect.value = d.theater;
    const titleEl = el("warroom-title");
    if (titleEl && !titleEl.value.trim()) titleEl.value = String(d.title).slice(0, 140);
    renderComposerContext();
    openComposer({ flair: "osint", focusTitle: true });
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
    renderLiveCrowdCard();
    renderLeaderboard();
    renderPredictionMarkets();
    renderFlairBar();
    renderWarRoomPosts();
    renderThreadView();
    renderOverviewPreview();
    updateComposerSimAttachment();
  });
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

async function initCommunity() {
  loadLocalTrackers();
  await getVoterKey();
  bindWarRoomEvents();
  updateComposerSimAttachment();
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
