import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

const SUPABASE_URL = "https://bzavagqandxrwltaatme.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sHCzCjHTQ5ZNNx9O6NCGhg_qIaZq21H";

const DEVICE_SECRET_KEY = "ww3-device-secret";
const CALLSIGN_KEY = "ww3-callsign";
const PRED_VOTES_KEY = "ww3-pred-votes";
const POST_UPVOTES_KEY = "ww3-post-upvotes";
const PANIC_VOTE_DAY_KEY = "ww3-panic-vote-day";

const VALID_THEATERS = new Set(["GLOBAL", "ME-HORMUZ", "EU-EAST", "EA-STRAIT", "KR-DMZ", "CYBER-GRID"]);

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
  openReplyPosts: new Set(),
  crowdSummary: null,
  localPredVotes: {},
  localUpvotes: new Set(),
  citedSignal: null,
  linkedMarket: null,
  postSort: "latest",
  postTheater: "ALL",
  realtimeConnected: false,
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
}

function formatTimeAgo(iso) {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function daysUntil(iso) {
  const days = Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
  return getLang() === "ko" ? `${days}일 남음` : `${days}d left`;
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
    wrap.innerHTML = `<span class="row-desc">Post analysis or replies to claim top analyst rank.</span>`;
    return;
  }

  wrap.innerHTML = commState.leaderboard
    .map((r, idx) => {
      const pts = Number(r.reputation_pts || 0);
      const rank = rankForPoints(pts);
      const tagStr = r.author_tag && r.author_tag !== "0000" ? ` #${escapeHtml(r.author_tag)}` : "";
      return `
        <span class="leader-chip">
          <strong>#${idx + 1}</strong>
          <span>@${escapeHtml(r.author_handle)}${tagStr}</span>
          <span class="rank-tag">${rank}</span>
          <span class="author-tag-pill">${pts}p</span>
        </span>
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
    wrap.innerHTML = `<div class="row-desc">Loading prediction markets...</div>`;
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
            ? `${total}명 예측`
            : `${total} forecast${total === 1 ? "" : "s"}`
          : lang === "ko"
            ? "첫 예측 오픈"
            : "Open · cast first vote";

      const communityBadge = m.is_community
        ? `<span class="community-poll-tag">COMMUNITY${m.proposed_by ? ` · @${escapeHtml(m.proposed_by)}` : ""}</span>`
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
              <span class="pred-yes-txt">YES ${yesPct}% (${yes})</span>
              <span class="pred-no-txt">NO ${noPct}% (${no})</span>
            </div>
            <div class="pred-actions">
              <button
                class="pred-btn is-yes ${myChoice === "yes" ? "is-chosen" : ""}"
                data-pred-id="${m.id}"
                data-choice="yes"
                type="button"
                ${myChoice ? "disabled" : ""}
              >
                ${myChoice === "yes" ? "✓ Voted YES" : "Forecast YES"}
              </button>
              <button
                class="pred-btn is-no ${myChoice === "no" ? "is-chosen" : ""}"
                data-pred-id="${m.id}"
                data-choice="no"
                type="button"
                ${myChoice ? "disabled" : ""}
              >
                ${myChoice === "no" ? "✓ Voted NO" : "Forecast NO"}
              </button>
            </div>
            <div class="pred-foot-row">
              <span>${myChoice ? `Your position: ${myChoice.toUpperCase()}` : "Vote then defend your thesis"}</span>
              <button class="debate-market-btn" data-debate-id="${m.id}" type="button">
                💬 Debate (${commCount})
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
      renderComposerContext();
      el("sitroom-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      el("warroom-body")?.focus();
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

async function fetchWarRoomPosts() {
  const { data, error } = await supabase
    .from("war_room_feed")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(60);
  if (!error && Array.isArray(data)) {
    commState.posts = data;
    const badge = el("warroom-count-badge");
    if (badge) badge.textContent = String(data.length);
    renderWarRoomPosts();
    renderOverviewPreview();
  }
}

async function fetchRepliesForPost(postId) {
  const { data, error } = await supabase
    .from("war_room_replies")
    .select("*")
    .eq("post_id", postId)
    .order("created_at", { ascending: true })
    .limit(50);
  if (!error && Array.isArray(data)) {
    commState.repliesByPost[postId] = data;
    renderReplyDrawerContents(postId);
  }
}

function renderReplyDrawerContents(postId) {
  const listWrap = document.getElementById(`reply-list-${postId}`);
  if (!listWrap) return;
  const replies = commState.repliesByPost[postId] || [];
  if (!replies.length) {
    listWrap.innerHTML = `<div class="row-desc">No replies yet. Start the thread below.</div>`;
    return;
  }
  listWrap.innerHTML = replies
    .map((r) => {
      const tagStr = r.author_tag && r.author_tag !== "0000" ? ` #${escapeHtml(r.author_tag)}` : "";
      const dot = r.stance === "cooked" ? "🔴" : r.stance === "chill" ? "🟢" : "🟡";
      return `
        <div class="reply-item">
          <div class="reply-head">
            <strong>${dot} @${escapeHtml(r.author_handle)}${tagStr}</strong>
            <span>${escapeHtml(formatTimeAgo(r.created_at))}</span>
          </div>
          <div>${escapeHtml(r.body)}</div>
        </div>
      `;
    })
    .join("");
}

function renderWarRoomPosts() {
  const wrap = el("warroom-post-list");
  if (!wrap) return;
  const lang = getLang();

  const stanceLabels = {
    chill: lang === "ko" ? "🟢 평온" : "🟢 NOTHING HAPPENS",
    spicy: lang === "ko" ? "🟡 경계/헤징" : "🟡 HEDGING",
    cooked: lang === "ko" ? "🔴 임계 경보" : "🔴 BUNKER READY",
  };

  const marketMap = new Map(commState.markets.map((m) => [m.id, m]));

  let items = commState.posts.filter((p) =>
    commState.postTheater === "ALL" ? true : p.theater === commState.postTheater
  );

  if (commState.postSort === "top") {
    items = [...items].sort(
      (a, b) => Number(b.upvotes || 0) - Number(a.upvotes || 0) || b.created_at.localeCompare(a.created_at)
    );
  }

  if (!items.length) {
    wrap.innerHTML = `<div class="signal-card"><span class="row-desc">No dispatches in this theater yet. Post the first analysis above.</span></div>`;
    return;
  }

  wrap.innerHTML = items
    .map((p) => {
      const upvoted = commState.localUpvotes.has(p.id);
      const stanceTxt = stanceLabels[p.stance] || stanceLabels.spicy;
      const tagStr = p.author_tag && p.author_tag !== "0000" ? ` <span class="author-tag-pill">#${escapeHtml(p.author_tag)}</span>` : "";

      const leaderEntry = commState.leaderboard.find(
        (l) => l.author_handle === p.author_handle && l.author_tag === p.author_tag
      );
      const rankHtml = leaderEntry
        ? `<span class="rank-tag">${rankForPoints(Number(leaderEntry.reputation_pts || 0))}</span>`
        : "";

      let posHtml = "";
      if (p.linked_market_id && p.market_position) {
        posHtml = `<span class="pos-badge is-${escapeHtml(p.market_position)}">VOTED ${escapeHtml(p.market_position.toUpperCase())}</span>`;
      }

      let contextHtml = "";
      if (p.cited_signal_title) {
        const safeCite = `📰 <strong>${escapeHtml(p.cited_signal_source || "Intel")}:</strong> ${escapeHtml(p.cited_signal_title)}`;
        contextHtml +=
          p.cited_signal_url && /^https?:\/\//i.test(p.cited_signal_url)
            ? `<a class="cited-box" href="${escapeHtml(p.cited_signal_url)}" target="_blank" rel="noopener noreferrer">${safeCite} ↗</a>`
            : `<div class="cited-box">${safeCite}</div>`;
      } else if (p.linked_market_id && marketMap.has(p.linked_market_id)) {
        const lm = marketMap.get(p.linked_market_id);
        const q = lang === "ko" && lm.question_ko ? lm.question_ko : lm.question;
        contextHtml += `<div class="cited-box">🎯 <strong>Poll Thesis:</strong> ${escapeHtml(q)}</div>`;
      }

      let scenarioChipHtml = "";
      if (p.attached_score !== null && p.attached_score !== undefined && p.attached_scenarios) {
        const loadText =
          lang === "ko"
            ? `⚡ 시뮬레이션 ${Number(p.attached_score).toFixed(1)}% 계기판에 불러오기`
            : `⚡ Simulated ${Number(p.attached_score).toFixed(1)}% — Click to Load on Dial`;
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

      const isOpen = commState.openReplyPosts.has(p.id);
      const replyCount = Number(p.reply_count || 0);

      return `
        <article class="signal-card warroom-post">
          <div class="signal-head">
            <span class="signal-tags">
              <strong class="post-author">@${escapeHtml(p.author_handle)}</strong>${tagStr}
              ${rankHtml}
              <span class="stance-pill is-${escapeHtml(p.stance)}">${escapeHtml(stanceTxt)}</span>
              ${posHtml}
              <span class="channel-pill">${escapeHtml(p.theater)}</span>
            </span>
            <span>${escapeHtml(formatTimeAgo(p.created_at))}</span>
          </div>
          ${contextHtml}
          <p class="post-body">${escapeHtml(p.body)}</p>
          ${scenarioChipHtml}
          <div class="post-foot">
            <button class="reply-toggle-btn" data-toggle-reply="${p.id}" type="button">
              💬 ${lang === "ko" ? "댓글" : "Replies"} (${replyCount})
            </button>
            <button
              class="upvote-btn ${upvoted ? "is-upvoted" : ""}"
              data-upvote-id="${p.id}"
              type="button"
              ${upvoted ? "disabled" : ""}
            >
              ▲ Intel +${Number(p.upvotes || 0)}
            </button>
          </div>

          <div id="reply-drawer-${p.id}" class="reply-drawer ${isOpen ? "" : "is-hidden"}">
            <div id="reply-list-${p.id}" class="reply-list">
              <div class="row-desc">Loading thread...</div>
            </div>
            <form class="reply-form" data-reply-form="${p.id}">
              <input
                class="reply-input"
                type="text"
                minlength="2"
                maxlength="360"
                placeholder="${lang === "ko" ? "근거 또는 반론 답글 남기기..." : "Add counter-intel or reply..."}"
                aria-label="Reply text"
                required
              />
              <button class="btn-chip is-accent" type="submit">${lang === "ko" ? "답글" : "Reply"}</button>
            </form>
          </div>
        </article>
      `;
    })
    .join("");

  // Populate already-open drawers
  commState.openReplyPosts.forEach((pid) => {
    if (commState.repliesByPost[pid]) renderReplyDrawerContents(pid);
    else fetchRepliesForPost(pid);
  });

  wrap.querySelectorAll("[data-load-scenarios]").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.WW3App?.loadScenarioIds?.(btn.dataset.loadScenarios || "");
    });
  });

  wrap.querySelectorAll("[data-toggle-reply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pid = Number(btn.dataset.toggleReply);
      const drawer = document.getElementById(`reply-drawer-${pid}`);
      if (!drawer) return;
      if (commState.openReplyPosts.has(pid)) {
        commState.openReplyPosts.delete(pid);
        drawer.classList.add("is-hidden");
      } else {
        commState.openReplyPosts.add(pid);
        drawer.classList.remove("is-hidden");
        fetchRepliesForPost(pid);
      }
    });
  });

  wrap.querySelectorAll("[data-reply-form]").forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pid = Number(form.dataset.replyForm);
      const input = form.querySelector(".reply-input");
      const text = (input?.value || "").trim();
      if (text.length < 2) return;
      await getVoterKey();
      const handle = (el("warroom-handle")?.value || "").trim().slice(0, 24) || getOrInitCallsign();
      const stance = el("warroom-stance")?.value || "spicy";
      const submitBtn = form.querySelector("button");
      if (submitBtn) submitBtn.disabled = true;

      const { error } = await supabase.from("war_room_replies").insert({
        post_id: pid,
        author_handle: handle,
        author_tag: commState.authorTag,
        stance,
        body: text.slice(0, 360),
      });

      if (submitBtn) submitBtn.disabled = false;
      if (!error) {
        if (input) input.value = "";
        await Promise.all([fetchRepliesForPost(pid), fetchWarRoomPosts(), fetchLeaderboard()]);
      }
    });
  });

  wrap.querySelectorAll("[data-upvote-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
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

function renderOverviewPreview() {
  const mktWrap = el("overview-hot-markets");
  const postWrap = el("overview-hot-posts");
  const lang = getLang();

  if (mktWrap && commState.markets.length) {
    mktWrap.innerHTML = commState.markets
      .slice(0, 2)
      .map((m) => {
        const yes = Number(m.yes_total || 0);
        const no = Number(m.no_total || 0);
        const total = yes + no;
        const yesPct = total > 0 ? Math.round((yes / total) * 100) : 50;
        const q = lang === "ko" && m.question_ko ? m.question_ko : m.question;
        return `
          <div class="mini-comm-card" data-preview-jump="warroom">
            <div class="mini-comm-top">
              <span class="channel-pill">FORECAST · ${escapeHtml(m.theater)}</span>
              <span class="pred-yes-txt"><strong>YES ${yesPct}%</strong> (${total} votes)</span>
            </div>
            <div class="mini-comm-title">${escapeHtml(q)}</div>
            <div class="pred-bar-wrap"><div class="pred-bar-yes" style="width: ${yesPct}%"></div></div>
          </div>
        `;
      })
      .join("");
  }

  if (postWrap && commState.posts.length) {
    postWrap.innerHTML = commState.posts
      .slice(0, 2)
      .map((p) => {
        const tagStr = p.author_tag && p.author_tag !== "0000" ? ` #${escapeHtml(p.author_tag)}` : "";
        return `
          <div class="mini-comm-card" data-preview-jump="warroom">
            <div class="mini-comm-top">
              <span><strong>@${escapeHtml(p.author_handle)}</strong>${tagStr} · ${escapeHtml(p.theater)}</span>
              <span>▲ ${Number(p.upvotes || 0)} · 💬 ${Number(p.reply_count || 0)}</span>
            </div>
            <div class="mini-comm-title">${escapeHtml(p.body)}</div>
          </div>
        `;
      })
      .join("");
  }

  document.querySelectorAll("[data-preview-jump]").forEach((card) => {
    card.addEventListener("click", () => {
      window.WW3App?.switchTab?.("warroom");
    });
  });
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
      if (!proposeForm.classList.contains("is-hidden")) {
        el("propose-question")?.focus();
      }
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
            error.code === "23505"
              ? "Daily limit: 1 community poll per analyst per day."
              : `Error: ${error.message}`;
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
      const stance = el("warroom-stance")?.value || "spicy";
      const theater = el("warroom-theater")?.value || "GLOBAL";
      const bodyInput = el("warroom-body");
      const body = (bodyInput?.value || "").trim();

      if (body.length < 3) {
        if (statusEl) statusEl.textContent = "Please write at least 3 characters.";
        return;
      }

      const snap = window.WW3App?.getSimulationSnapshot?.();
      const attachSim = el("attach-sim-check")?.checked && snap?.hasSim && snap.scenarioIds.length > 0;
      const linkedMktId = commState.linkedMarket ? commState.linkedMarket.id : null;
      const marketPos = linkedMktId ? commState.localPredVotes[linkedMktId] || null : null;

      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) statusEl.textContent = "Transmitting...";

      const { error } = await supabase.from("war_room_posts").insert({
        author_handle: authorHandle,
        author_tag: commState.authorTag,
        stance,
        theater: VALID_THEATERS.has(theater) ? theater : "GLOBAL",
        body: body.slice(0, 500),
        attached_score: attachSim ? Number(snap.activeScore.toFixed(1)) : null,
        attached_scenarios: attachSim ? snap.scenarioIds.join(",") : null,
        linked_market_id: linkedMktId,
        market_position: marketPos,
        cited_signal_title: commState.citedSignal ? commState.citedSignal.title.slice(0, 220) : null,
        cited_signal_url: commState.citedSignal ? commState.citedSignal.url.slice(0, 500) : null,
        cited_signal_source: commState.citedSignal ? commState.citedSignal.source.slice(0, 90) : null,
      });

      if (submitBtn) submitBtn.disabled = false;

      if (error) {
        if (statusEl) statusEl.textContent = `Error: ${error.message}`;
        return;
      }

      localStorage.setItem(CALLSIGN_KEY, authorHandle);
      if (bodyInput) bodyInput.value = "";
      commState.citedSignal = null;
      commState.linkedMarket = null;
      renderComposerContext();
      if (statusEl) {
        statusEl.textContent = getLang() === "ko" ? "전송 완료 ✓" : "Posted live ✓";
        window.setTimeout(() => {
          statusEl.textContent = "";
        }, 2200);
      }
      await Promise.all([fetchWarRoomPosts(), fetchPredictionMarkets(), fetchLeaderboard()]);
    });
  }

  document.querySelectorAll("[data-wr-th]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-wr-th]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      commState.postTheater = btn.dataset.wrTh || "ALL";
      renderWarRoomPosts();
    });
  });

  document.querySelectorAll("[data-wr-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-wr-sort]").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      commState.postSort = btn.dataset.wrSort || "latest";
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
      el("warroom-body")?.focus();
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
    renderComposerContext();
    window.setTimeout(() => {
      el("sitroom-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
      el("warroom-body")?.focus();
    }, 60);
  });

  window.addEventListener("ww3:panicvote", (e) => {
    if (e.detail?.vote) submitPanicVote(Number(e.detail.vote));
  });

  window.addEventListener("ww3:statechange", () => {
    renderLiveCrowdCard();
    renderLeaderboard();
    renderPredictionMarkets();
    renderWarRoomPosts();
    renderOverviewPreview();
    updateComposerSimAttachment();
  });
}

function subscribeRealtime() {
  const badge = el("realtime-status");
  supabase
    .channel("ww3-warroom-v2")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_posts" }, () => {
      fetchWarRoomPosts();
      fetchPredictionMarkets();
      fetchLeaderboard();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_replies" }, (payload) => {
      const pid = payload.new?.post_id;
      if (pid && commState.openReplyPosts.has(pid)) fetchRepliesForPost(pid);
      fetchWarRoomPosts();
      fetchLeaderboard();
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
        badge.textContent = commState.realtimeConnected ? "● LIVE DB SYNC" : "○ CONNECTING...";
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
  subscribeRealtime();
}

initCommunity();
