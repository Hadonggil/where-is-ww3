import {
  verifyRequestOrigin,
  buildCorsHeaders,
  checkRateLimit,
  rateLimitedResponse,
  forbiddenOriginResponse,
  parseGeminiCandidateModels,
  sanitizeGeminiError,
} from "../_lib/guard.js";

export const config = {
  runtime: "edge",
};

const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.6-flash"];

function corsHeaders(req, cacheControl = "no-store") {
  return buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl });
}

function getCandidateModels() {
  return parseGeminiCandidateModels(DEFAULT_MODELS);
}

async function fetchSnapshot(req) {
  try {
    const url = new URL("/data/tension.json", req.url).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return {};
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return {};
  }
}

function buildLiveContextText(snapshot) {
  const overall = snapshot?.overall || {};
  const score = overall.score ?? "--";
  const delta = typeof overall.delta_24h === "number" ? overall.delta_24h : null;
  const tier = overall.tier || "";
  const updated = snapshot?.updated_at || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  const lines = [
    `[DASHBOARD SNAPSHOT UTC: ${updated}]`,
    delta !== null
      ? `WW3 Outbreak Index: ${score}/100 (24h delta: ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p, tier: ${tier})`
      : `WW3 Outbreak Index: ${score}/100 (tier: ${tier})`,
  ];

  const theaters = Array.isArray(snapshot?.theaters) ? snapshot.theaters : [];
  if (theaters.length) {
    lines.push(
      "Regional Fronts: " +
        theaters
          .slice(0, 6)
          .map((t) => `${t.name_ko || t.name}=${t.score}/100(${t.status})`)
          .join(" | ")
    );
  }

  const tape = Array.isArray(snapshot?.market_tape) ? snapshot.market_tape : [];
  if (tape.length) {
    const keySyms = new Set([
      "BZ=F", "GC=F", "NG=F", "^VIX", "KRW=X", "TWD=X", "ITA",
      "BTC-USD", "^SOX", "TSM", "005930.KS", "000660.KS", "ASML", "8035.T", "NVDA",
    ]);
    const selected = tape.filter((q) => keySyms.has(q.symbol));
    if (selected.length) {
      lines.push(
        "War Markets & Semis: " +
          selected
            .map((q) => {
              const pct = Number(q.pct_change || 0);
              return `${q.symbol}(${q.label_ko || q.label}): ${q.price} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)`;
            })
            .join(" | ")
      );
    }
  }

  const allSignals = Array.isArray(snapshot?.signals) ? snapshot.signals : [];
  const officialSigs = Array.isArray(snapshot?.official_signals)
    ? snapshot.official_signals
    : allSignals.filter((s) => s.channel === "CH-05");
  if (officialSigs.length) {
    lines.push("OFFICIAL DEFENSE / INT'L AGENCY RELEASES (CH-05):");
    for (const s of officialSigs.slice(0, 6)) {
      lines.push(`- [${s.theater || "GLOBAL"}/${s.impact || "MED"}] ${s.title || ""} (official_src: ${s.source_name || ""})`);
    }
  } else {
    lines.push("OFFICIAL DEFENSE / INT'L AGENCY RELEASES (CH-05): No urgent official escalation bulletin in current cache.");
  }

  const indepSigs = Array.isArray(snapshot?.live_signals)
    ? snapshot.live_signals
    : allSignals.filter((s) => s.channel !== "CH-05");
  if (indepSigs.length) {
    lines.push("INDEPENDENT OSINT & WIRE SIGNALS:");
    for (const s of indepSigs.slice(0, 10)) {
      lines.push(`- [${s.theater || "GLOBAL"}/${s.impact || "MED"}] ${s.title || ""} (src: ${s.source_name || ""})`);
    }
  }

  const emb = snapshot?.embassy_status;
  if (emb && typeof emb === "object") {
    const cons = Array.isArray(emb.consensus_theaters) ? emb.consensus_theaters : [];
    if (cons.length) {
      lines.push(
        "MULTI-EMBASSY CONSENSUS ALERT (>=2 GOVS): " +
          cons
            .slice(0, 3)
            .map((c) => `${c.theater}(${(c.governments || []).join(",")}: ${c.level_en})`)
            .join(", ")
      );
    } else {
      lines.push(
        `MULTINATIONAL EMBASSY MONITOR (US/UK/KR/JP/AU): max_level=${emb.max_level_en || "None"}, alerts=${emb.total_alerts || 0}, consensus=False`
      );
    }
    for (const ea of (Array.isArray(emb.alerts) ? emb.alerts : []).slice(0, 4)) {
      lines.push(`- [${ea.level_code}/${ea.gov}/${ea.theater}] ${ea.title || ""}`);
    }
  }

  return lines.join("\n");
}

function buildFallbackBriefing(snapshot, lang, needsKey, errorNote = "") {
  const overall = snapshot?.overall || {};
  const score = Number(overall.score || 0);
  const delta = Number(overall.delta_24h || 0);
  const theaters = [...(Array.isArray(snapshot?.theaters) ? snapshot.theaters : [])].sort(
    (a, b) => Number(b.score || 0) - Number(a.score || 0)
  );
  const topTh = theaters[0] || {};
  const tape = Array.isArray(snapshot?.market_tape) ? snapshot.market_tape : [];
  const topMkt = [...tape]
    .sort((a, b) => Math.abs(Number(b.pct_change || 0)) - Math.abs(Number(a.pct_change || 0)))
    .slice(0, 3);
  const signals = (Array.isArray(snapshot?.signals) ? snapshot.signals : []).slice(0, 3);
  const offSigs = Array.isArray(snapshot?.official_signals) ? snapshot.official_signals : [];

  const isEn = lang === "en";
  const mktStr = topMkt
    .map((q) => {
      const pct = Number(q.pct_change || 0);
      return `${isEn ? q.symbol : q.label_ko || q.symbol} ${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
    })
    .join(", ");

  const topKo = String(topTh.name_ko || "글로벌").trim();
  const topKoDisp = topKo.endsWith("전선") ? topKo : `${topKo} 전선`;

  const briefing = isEn
    ? {
        headline: `Global Tension Index at ${score.toFixed(1)}/100 (${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p) — ${topTh.name || "Global"} leads`,
        summary: `Calm rule-based digest (add GEMINI_API_KEY in Vercel Environment Variables for live Gemini synthesis). Highest regional front is ${topTh.name || "N/A"} at ${topTh.score ?? "--"}/100—no need to doomscroll; verify basics once and return to your day.`,
        key_points: signals.length
          ? signals.map((s) => `[${s.theater || "GLOBAL"}] ${s.title || ""}`)
          : ["Monitoring live OSINT, defense RSS, and 26 market benchmarks."],
        market_read: `Top 24h movers across tracked markets: ${mktStr || "No major swings"}.`,
        watch_next: "Watch cross-asset confirmation between Oil/Gold/FX and Semiconductor Supply-Chain anchors (^SOX, TSM, Samsung, Hynix).",
        civilian_action: score >= 55
          ? "Zero-cost check today: confirm your household rally point, keep phones/power banks topped up, and review your 72h water reserve—then close the feed."
          : "Zero-cost baseline today: take 2 minutes to save 1 nearby shelter and agree on an out-of-area family contact, then enjoy your day calmly.",
        narrative_divergence: {
          level: Math.abs(delta) >= 2.0 ? "MODERATE" : "LOW",
          official_claim: offSigs.length
            ? `${offSigs[0].source_name || "Official"}: ${offSigs[0].title || ""}`
            : "No urgent official MoD/NATO/IAEA escalation bulletin in current window.",
          ground_reality: `Top 24h movers: ${mktStr || "No major swings"}.`,
          verdict: "Enable live Gemini API for real-time cross-examination of official statements vs. OSINT and market pricing.",
        },
      }
    : {
        headline: `글로벌 긴장 지수 ${score.toFixed(1)}/100 (${delta >= 0 ? "+" : ""}${delta.toFixed(1)}p) — ${topKoDisp} 최고`,
        summary: `규칙 기반 차분한 상황 요약입니다(Vercel 환경 변수에 GEMINI_API_KEY를 등록하면 실시간 Gemini 분석이 활성화됩니다). 5대 전선 중 ${topTh.name_ko || "주요 전선"}이 ${topTh.score ?? "--"}/100으로 가장 높습니다.`,
        key_points: signals.length
          ? signals.map((s) => `[${s.theater || "GLOBAL"}] ${s.title || ""}`)
          : ["실시간 OSINT·국방 RSS 및 26종 글로벌 시장을 추적 중입니다."],
        market_read: `26종 글로벌 시장 중 최근 변동 상위: ${mktStr || "특이 변동 없음"}.`,
        watch_next: "유가·금·주요국 환율과 반도체 안보 7종(SOX·TSMC·삼성·하이닉스)의 동반 충격 여부를 주시하세요.",
        civilian_action: score >= 55
          ? "오늘의 0원 점검: 가족 비상 집결지와 보조배터리 충전 상태, 72시간 식수만 차분히 확인한 뒤 뉴스 피드를 닫고 일상으로 돌아가세요."
          : "오늘의 0원 기본 대비: 2분만 투자해 내 주변 대피소 1곳과 원거리 가족 연락처를 확인해 두고, 오늘 하루를 평온하게 보내세요.",
        narrative_divergence: {
          level: Math.abs(delta) >= 2.0 ? "MODERATE" : "LOW",
          official_claim: offSigs.length
            ? `${offSigs[0].source_name || "공식 채널"}: ${offSigs[0].title || ""}`
            : "현재 수집 구간 내 긴급 공식 국방부·NATO·IAEA 경보 발령 없음.",
          ground_reality: `26종 글로벌 시장 중 최근 변동 상위: ${mktStr || "특이 변동 없음"}.`,
          verdict: "실시간 Gemini 연결 시 공식 국방부 성명과 OSINT·시장 가격 간 괴리를 자동 대조합니다.",
        },
      };

  return {
    ok: true,
    mode: "fallback",
    model: "edge-rule-engine",
    needs_api_key: needsKey,
    error_note: errorNote,
    lang,
    updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    briefing,
  };
}

function stripJsonFences(raw) {
  return String(raw || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

async function callGemini(apiKey, systemInstruction, userPrompt) {
  const endpoints = [
    ["ai_studio", (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`],
  ];
  if (apiKey.startsWith("AQ.")) {
    endpoints.push([
      "vertex_express",
      (m) => `https://aiplatform.googleapis.com/v1/publishers/google/models/${m}:generateContent`,
    ]);
  }

  let lastErr = new Error("All Gemini models failed");
  for (const model of getCandidateModels()) {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1600,
        responseMimeType: "application/json",
      },
    });

    for (const [epName, epFn] of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      try {
        const res = await fetch(epFn(model), {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body,
        });
        const raw = await res.text();
        if (!res.ok) {
          lastErr = new Error(`Gemini HTTP ${res.status} (${model}/${epName}): ${raw.slice(0, 220)}`);
          if ((res.status === 401 || res.status === 403) && epName === "ai_studio" && endpoints.length > 1) {
            continue;
          }
          if (res.status === 400 || res.status === 401 || res.status === 403) {
            throw lastErr;
          }
          break;
        }
        const parsed = JSON.parse(raw);
        const parts = parsed?.candidates?.[0]?.content?.parts || [];
        const text = parts
          .filter((p) => !p.thought)
          .map((p) => String(p.text || ""))
          .join("")
          .trim();
        if (!text) throw new Error("Empty Gemini response text");
        return { text, model };
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (/Gemini HTTP (400|401|403)/.test(lastErr.message) && epName !== "ai_studio") {
          throw lastErr;
        }
        if (/Gemini HTTP (400|401|403)/.test(lastErr.message) && endpoints.length === 1) {
          throw lastErr;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw lastErr;
}

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }
  const originCheck = verifyRequestOrigin(req, { requireOriginHeader: false });
  if (!originCheck.ok) {
    return forbiddenOriginResponse();
  }
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders(req),
    });
  }

  const url = new URL(req.url);
  const lang = String(url.searchParams.get("lang") || "ko").toLowerCase().startsWith("en") ? "en" : "ko";
  const isFresh = url.searchParams.get("fresh") === "1";

  const rl = await checkRateLimit(req, {
    namespace: isFresh ? "ai-briefing-fresh" : "ai-briefing",
    limit: isFresh ? 3 : 20,
    windowSec: 300,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(req, rl, { lang, methods: "GET, OPTIONS" });
  }

  // Even on manual refresh (?fresh=1), keep a 60s CDN shield so concurrent bursts cannot drain Gemini quota
  const cacheHeader = isFresh
    ? "public, s-maxage=60, stale-while-revalidate=180"
    : "public, s-maxage=300, stale-while-revalidate=600";

  const snapshot = await fetchSnapshot(req);
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return new Response(JSON.stringify(buildFallbackBriefing(snapshot, lang, true)), {
      status: 200,
      headers: corsHeaders(req, "no-store"),
    });
  }

  const contextText = buildLiveContextText(snapshot);
  const sysInst =
    lang === "en"
      ? 'You are the senior Civilian Geopolitical & All-Hazards Readiness analyst for WHERE IS WW3?. Follow "Constructive Warning & Prepared Calm": be sober, grounded, and never induce panic or sensationalize. Ground EVERY claim strictly in the provided live dashboard snapshot. Never invent events, never give investment advice, and never claim war is guaranteed. Respond ONLY in valid JSON with exact keys: "headline" (string, <=90 chars), "summary" (string, 2 calm concise sentences translating the situation clearly), "key_points" (array of 3 concise bullet strings citing real signals/scores), "market_read" (string, 1-2 sentences analyzing oil/gold/FX vs semiconductor supply chain and everyday cost impact), "watch_next" (string, 1 concise monitoring trigger), "civilian_action" (string, 1 calm, zero-cost-first practical readiness action an ordinary household can do today without panic), "narrative_divergence" (object with keys: "level" ["LOW"|"MODERATE"|"HIGH"], "official_claim" [1 concise sentence], "ground_reality" [1 concise sentence], "verdict" [1 crisp sentence]).'
      : '당신은 \'WHERE IS WW3?\' 글로벌 지정학·민간 복합재난 대비 OS의 수석 분석관입니다. "긍정적 경고와 준비된 평온(Constructive Warning & Prepared Calm)" 원칙에 따라 공포를 조장하지 말고 냉정하고 차분하게 작성하세요. 반드시 제공된 실시간 스냅샷 수치·공식 국방 발표(CH-05)·민간 OSINT·26종 시장 데이터만 근거로 분석하며, 없는 사건을 지어내거나 투자 권유·전쟁 발발 단정을 절대 하지 마세요. 반드시 아래 키만 포함한 순수 JSON으로만 응답하세요: "headline" (문자열, 45자 이내 한국어 핵심 헤드라인), "summary" (문자열, 2문장 차분한 한국어 상황 요약), "key_points" (실제 시그널·수치를 인용한 한국어 핵심 포인트 3개 문자열 배열), "market_read" (문자열, 1~2문장 유가·금·환율·반도체 공급망과 일상 물가 영향 해석), "watch_next" (문자열, 1문장 다음 핵심 주시 포인트), "civilian_action" (문자열, 1문장 오늘 평범한 가정이 공포 없이 실천할 수 있는 무비용 우선 대비 행동 1가지), "narrative_divergence" (객체: "level" ["LOW"|"MODERATE"|"HIGH"], "official_claim" [1문장], "ground_reality" [1문장], "verdict" [1문장]).';
  const userPrompt =
    lang === "en"
      ? `Generate the live Prepared Calm situation briefing including Narrative Divergence and 1 practical civilian_action in English from this telemetry:\n\n${contextText}`
      : `아래 실시간 대시보드 데이터를 기반으로 차분한 상황 브리핑, '공식 발표 vs 시장·OSINT 괴리 분석', 그리고 오늘의 시민 대비 행동 1가지(civilian_action)를 한국어 JSON으로 작성하세요:\n\n${contextText}`;

  try {
    const { text, model } = await callGemini(apiKey, sysInst, userPrompt);
    const parsed = JSON.parse(stripJsonFences(text));
    const rawDiv = parsed?.narrative_divergence;
    let divClean = null;
    if (rawDiv && typeof rawDiv === "object") {
      const rawLvl = String(rawDiv.level || "LOW").toUpperCase().trim();
      const level = rawLvl === "LOW" || rawLvl === "MODERATE" || rawLvl === "HIGH" ? rawLvl : "MODERATE";
      const official_claim = String(rawDiv.official_claim || "").trim();
      const ground_reality = String(rawDiv.ground_reality || "").trim();
      const verdict = String(rawDiv.verdict || "").trim();
      if (official_claim || ground_reality || verdict) {
        divClean = { level, official_claim, ground_reality, verdict };
      }
    }

    const briefing = {
      headline: String(parsed?.headline || "").trim(),
      summary: String(parsed?.summary || "").trim(),
      key_points: Array.isArray(parsed?.key_points)
        ? parsed.key_points.slice(0, 3).map((x) => String(x || "").trim()).filter(Boolean)
        : [],
      market_read: String(parsed?.market_read || "").trim(),
      watch_next: String(parsed?.watch_next || "").trim(),
      civilian_action: String(parsed?.civilian_action || "").trim(),
      narrative_divergence: divClean,
    };

    if (!briefing.headline || !briefing.summary) {
      throw new Error("Incomplete JSON fields from Gemini");
    }

    return new Response(
      JSON.stringify({
        ok: true,
        mode: "gemini",
        model,
        needs_api_key: false,
        cached: false,
        lang,
        updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
        briefing,
      }),
      { status: 200, headers: corsHeaders(req, cacheHeader) }
    );
  } catch (err) {
    console.error("[api/ai/briefing] Gemini error:", err instanceof Error ? err.message : String(err));
    const safe = sanitizeGeminiError(err, lang);
    return new Response(JSON.stringify(buildFallbackBriefing(snapshot, lang, false, safe.message)), {
      status: 200,
      headers: corsHeaders(req, "no-store"),
    });
  }
}
