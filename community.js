import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

const SUPABASE_URL = "https://bzavagqandxrwltaatme.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_sHCzCjHTQ5ZNNx9O6NCGhg_qIaZq21H";

const DEVICE_SECRET_KEY = "ww3-device-secret";
const CALLSIGN_KEY = "ww3-callsign";
const PRED_VOTES_KEY = "ww3-pred-votes";
const POST_UPVOTES_KEY = "ww3-post-upvotes";
const PANIC_VOTE_DAY_KEY = "ww3-panic-vote-day";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const commState = {
  voterKey: null,
  markets: [],
  posts: [],
  crowdSummary: null,
  localPredVotes: {},
  localUpvotes: new Set(),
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
  const baseAlgo = window.WW3App?.getSimulationSnapshot?.()?.baseScore ?? 62.0;

  // When live_votes > 0, display true live community average; when 0, show open state
  const liveCount = Number(s.live_votes || 0);
  const displayAvg = liveCount > 0 ? Number(s.avg_score) : Math.min(95, Math.max(20, baseAlgo + 6.4));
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

async function fetchPredictionMarkets() {
  const { data, error } = await supabase
    .from("prediction_market_totals")
    .select("*")
    .order("id", { ascending: true });
  if (!error && Array.isArray(data)) {
    commState.markets = data;
    renderPredictionMarkets();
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
      const totalText =
        total > 0
          ? lang === "ko"
            ? `${total}명 예측 참여`
            : `${total} forecast${total === 1 ? "" : "s"}`
          : lang === "ko"
            ? "투표 오픈 · 첫 예측 참여"
            : "Open market · cast first forecast";

      return `
        <article class="pred-card">
          <div class="pred-meta">
            <span class="channel-pill">${escapeHtml(m.theater)}</span>
            <span>${escapeHtml(daysUntil(m.closes_at))} · ${escapeHtml(totalText)}</span>
          </div>
          <h3 class="pred-question">${escapeHtml(qText)}</h3>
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
    });
  });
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
  }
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

      return `
        <article class="signal-card warroom-post">
          <div class="signal-head">
            <span class="signal-tags">
              <strong class="post-author">@${escapeHtml(p.author_handle)}</strong>
              <span class="stance-pill is-${escapeHtml(p.stance)}">${escapeHtml(stanceTxt)}</span>
              <span class="channel-pill">${escapeHtml(p.theater)}</span>
            </span>
            <span>${escapeHtml(formatTimeAgo(p.created_at))}</span>
          </div>
          <p class="post-body">${escapeHtml(p.body)}</p>
          ${scenarioChipHtml}
          <div class="post-foot">
            <button
              class="upvote-btn ${upvoted ? "is-upvoted" : ""}"
              data-upvote-id="${p.id}"
              type="button"
              ${upvoted ? "disabled" : ""}
            >
              ▲ Intel +${Number(p.upvotes || 0)}
            </button>
          </div>
        </article>
      `;
    })
    .join("");

  wrap.querySelectorAll("[data-load-scenarios]").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.WW3App?.loadScenarioIds?.(btn.dataset.loadScenarios || "");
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
      await fetchWarRoomPosts();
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
      if (cleaned.length >= 2) localStorage.setItem(CALLSIGN_KEY, cleaned);
    });
  }

  const form = el("warroom-form");
  if (form) {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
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

      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) statusEl.textContent = "Transmitting...";

      const { error } = await supabase.from("war_room_posts").insert({
        author_handle: authorHandle,
        stance,
        theater,
        body: body.slice(0, 500),
        attached_score: attachSim ? Number(snap.activeScore.toFixed(1)) : null,
        attached_scenarios: attachSim ? snap.scenarioIds.join(",") : null,
      });

      if (submitBtn) submitBtn.disabled = false;

      if (error) {
        if (statusEl) statusEl.textContent = `Error: ${error.message}`;
        return;
      }

      localStorage.setItem(CALLSIGN_KEY, authorHandle);
      if (bodyInput) bodyInput.value = "";
      if (statusEl) {
        statusEl.textContent = getLang() === "ko" ? "전송 완료 ✓" : "Posted live ✓";
        window.setTimeout(() => {
          statusEl.textContent = "";
        }, 2200);
      }
      await fetchWarRoomPosts();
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

  window.addEventListener("ww3:panicvote", (e) => {
    if (e.detail?.vote) submitPanicVote(Number(e.detail.vote));
  });

  window.addEventListener("ww3:statechange", () => {
    renderLiveCrowdCard();
    renderPredictionMarkets();
    renderWarRoomPosts();
    updateComposerSimAttachment();
  });
}

function subscribeRealtime() {
  const badge = el("realtime-status");
  supabase
    .channel("ww3-warroom-live")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "war_room_posts" }, () => {
      fetchWarRoomPosts();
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
  bindWarRoomEvents();
  updateComposerSimAttachment();
  await Promise.all([fetchCrowdSummary(), fetchPredictionMarkets(), fetchWarRoomPosts()]);
  subscribeRealtime();
}

initCommunity();
