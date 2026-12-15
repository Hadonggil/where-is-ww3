import type { SignalItem, TensionData, TheaterItem } from "../../types/contracts";

type LiveTheater = TheaterItem & { name_ko?: string; [key: string]: unknown };

interface LiveScoreState {
  data: (Omit<TensionData, "overall" | "theaters" | "signals"> & {
    overall?: Record<string, unknown>;
    channels?: Array<{ id: string; score?: number; status?: string; [key: string]: unknown }>;
    theaters?: LiveTheater[];
    signals?: Array<SignalItem & { severity_score?: number }>;
  }) | null;
  rubric?: Record<string, unknown> | null;
  initialDeltaBaseScore: number | null;
  prevLiveScore: number | null;
  lastScoreAudit: unknown;
}

interface LiveScoreDeps {
  state?: LiveScoreState;
}

interface FivePillarResult {
  score: number;
  uncappedScore: number;
  capApplied: boolean;
  hardCap: number;
  points_to_ww3: number;
  pillars: unknown;
  pillarMap: Record<string, number>;
  layers: unknown;
  audit: unknown;
  updatedTheaters?: LiveTheater[];
  channels?: Record<string, number | { score?: number; status?: string }>;
  [key: string]: unknown;
}

(() => {
  let deps: LiveScoreDeps = {};

  function init(config: LiveScoreDeps = {}): void {
    deps = config || {};
  }

  const DRIVER_STOPWORDS = new Set<string>([
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "live",
    "news", "says", "said", "after", "amid", "war", "update", "updates", "report",
    "new", "has", "have", "are", "was", "were", "will", "its", "his", "her",
  ]);

  const DRIVER_TOKEN_CACHE = new Map<string, Set<string>>();

  function extractDriverTokens(title: unknown): Set<string> {
    const key = String(title || "");
    const cached = DRIVER_TOKEN_CACHE.get(key);
    if (cached) return cached;
    const raw = key.toLowerCase().replace(/[^a-z0-9가-힣\s]/g, " ");
    const tokens = new Set<string>();
    for (const w of raw.split(/\s+/)) {
      if (w.length >= 3 && !DRIVER_STOPWORDS.has(w)) tokens.add(w);
    }
    if (DRIVER_TOKEN_CACHE.size > 600) DRIVER_TOKEN_CACHE.clear();
    DRIVER_TOKEN_CACHE.set(key, tokens);
    return tokens;
  }

  function isNearDuplicateSignal(tokensA: Set<string>, tokensB: Set<string>): boolean {
    if (!tokensA.size || !tokensB.size) return false;
    let overlap = 0;
    for (const t of tokensA) {
      if (tokensB.has(t)) overlap += 1;
    }
    const denom = Math.min(tokensA.size, tokensB.size);
    return denom > 0 && overlap / denom >= 0.45;
  }

  function dedupeTopDriverSignals(
    signals: Array<SignalItem & { severity_score?: number }> | null | undefined,
    limit = 3
  ): Array<SignalItem & { severity_score?: number }> {
    const sorted = [...(signals || [])].sort(
      (a, b) => Number(b.severity_score || 0) - Number(a.severity_score || 0)
    );
    const picked: Array<SignalItem & { severity_score?: number }> = [];
    const pickedTokens: Array<Set<string>> = [];
    for (const s of sorted) {
      const tok = extractDriverTokens(s.title);
      if (pickedTokens.some((prev) => isNearDuplicateSignal(prev, tok))) continue;
      picked.push(s);
      pickedTokens.push(tok);
      if (picked.length >= limit) break;
    }
    return picked;
  }

  function recalculateLiveScore(triggerSource = "live"): FivePillarResult | null {
    const state = deps.state;
    if (!state?.data || !window.WW3ScoreEngine) return null;
    const prevScore = Number(state.data.overall?.score ?? 0);
    const res = window.WW3ScoreEngine.computeFivePillarScore({
      signals: state.data.signals || [],
      marketTape: state.data.market_tape || [],
      seismicEvents: state.data.seismic_events || [],
      theaters: state.data.theaters || [],
      rubric: state.rubric,
      physicalSensors: state.data.physical_sensors || null,
      triggerSource,
    }) as unknown as FivePillarResult | null;
    if (!res) return null;

    if (state.initialDeltaBaseScore === null) {
      const prevDelta = Number(state.data.overall?.delta_24h || 0);
      state.initialDeltaBaseScore = res.score - prevDelta;
    }
    state.prevLiveScore = prevScore;
    state.lastScoreAudit = res.audit;

    if (Array.isArray(res.updatedTheaters) && res.updatedTheaters.length) {
      state.data.theaters = res.updatedTheaters;
    }

    const nextDelta = Math.round((res.score - state.initialDeltaBaseScore) * 10) / 10;
    const sortedTh = [...(state.data.theaters || [])].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0)
    );
    const topTh = sortedTh[0];
    const sigCount = (state.data.signals || []).length;
    const signedDelta = `${nextDelta >= 0 ? "+" : ""}${nextDelta.toFixed(1)}p`;

    state.data.overall = {
      ...(state.data.overall || {}),
      score: res.score,
      uncapped_score: res.uncappedScore,
      cap_applied: res.capApplied,
      hard_cap: res.hardCap,
      points_to_ww3: res.points_to_ww3,
      pillars: res.pillars,
      pillar_map: res.pillarMap,
      layers: res.layers,
      delta_24h: nextDelta,
      briefing: `WW3 Outbreak Index stands at ${res.score.toFixed(1)} / 100 (${res.points_to_ww3.toFixed(1)}p below 100p War Declaration · 24H ${signedDelta})${topTh ? `, led by ${topTh.name}` : ""}. Tracking ${sigCount} verified signals across wire, defense press, OSINT, and war-risk markets.`,
      briefing_ko: `현재 3차 세계대전 개전 지수는 ${res.score.toFixed(1)}점(100p 선전포고 임계까지 ${res.points_to_ww3.toFixed(1)}p 여유 · 24H ${signedDelta})${topTh ? `이며 '${topTh.name_ko || topTh.name}' 전선이 가장 뜨겁습니다.` : "입니다."} 외신·군사 전문지·OSINT·시장에서 검증된 ${sigCount}건의 징후를 실시간 추적 중입니다.`,
    };

    if (Array.isArray(state.data.channels) && res.channels) {
      for (const ch of state.data.channels) {
        const chVal = res.channels[ch.id];
        if (chVal !== undefined && chVal !== null) {
          const nextScore = typeof chVal === "object" ? Number(chVal.score) : Number(chVal);
          if (Number.isFinite(nextScore)) {
            ch.score = nextScore;
          }
          ch.status =
            typeof chVal === "object" && chVal.status
              ? chVal.status
              : Number(ch.score || 0) >= 75
                ? "SPIKE"
                : Number(ch.score || 0) >= 45
                  ? "ACTIVE"
                  : "BASELINE";
        }
      }
    }

    const rankedSignals = dedupeTopDriverSignals(state.data.signals || [], 3);
    if (rankedSignals.length) {
      state.data.overall.top_drivers = rankedSignals.map((s, idx) => ({
        rank: idx + 1,
        title: s.title,
        theater: s.theater || "GLOBAL",
        delta_effect: s.delta_effect || `+${(Number(s.severity_score || 12) / 25).toFixed(1)}`,
        url: s.url || "#",
        reason_tag: Number(s.corroboration || 0) > 1 ? `✓ ${s.corroboration}-Outlet Verified` : s.source_name || "LIVE",
        reason_tag_ko: Number(s.corroboration || 0) > 1 ? `✓ ${s.corroboration}개 출처 교차검증` : s.source_name || "LIVE",
      }));
    }
    return res;
  }

  window.WW3LiveScore = {
    init,
    extractDriverTokens,
    isNearDuplicateSignal,
    dedupeTopDriverSignals,
    recalculateLiveScore,
  };
})();

export {};
