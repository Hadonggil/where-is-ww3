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

function corsHeaders(req) {
  return buildCorsHeaders(req, { methods: "POST, OPTIONS", cacheControl: "no-store" });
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

  return lines.join("\n");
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
        temperature: 0.25,
        maxOutputTokens: 700,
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
  const originCheck = verifyRequestOrigin(req, { requireOriginHeader: true });
  if (!originCheck.ok) {
    return forbiddenOriginResponse();
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders(req),
    });
  }

  const MAX_BODY_BYTES = 8192;
  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ ok: false, error: "Payload too large" }), {
      status: 413,
      headers: corsHeaders(req),
    });
  }

  let body = {};
  try {
    const rawText = await req.text();
    if (new TextEncoder().encode(rawText).length > MAX_BODY_BYTES) {
      return new Response(JSON.stringify({ ok: false, error: "Payload too large" }), {
        status: 413,
        headers: corsHeaders(req),
      });
    }
    body = JSON.parse(rawText);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("Body must be a JSON object");
    }
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Invalid JSON body" }), {
      status: 400,
      headers: corsHeaders(req),
    });
  }

  const lang = String(body.lang || "ko").toLowerCase().startsWith("en") ? "en" : "ko";
  const rl = await checkRateLimit(req, { namespace: "ai-ask", limit: 10, windowSec: 600 });
  if (!rl.allowed) {
    return rateLimitedResponse(req, rl, { lang, methods: "POST, OPTIONS" });
  }

  const question = String(body.question || "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (!question) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: lang === "en" ? "Please enter a question." : "질문을 입력해 주세요.",
      }),
      { status: 400, headers: corsHeaders(req) }
    );
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        ok: true,
        mode: "fallback",
        needs_api_key: true,
        model: "none",
        answer:
          lang === "en"
            ? "GEMINI_API_KEY is not configured in Vercel Environment Variables yet. Add it under Settings → Environment Variables (Production) and redeploy to activate live Q&A."
            : "Vercel 환경 변수에 GEMINI_API_KEY가 아직 설정되지 않았습니다. Settings → Environment Variables (Production)에 Secret으로 추가하고 재배포하면 실시간 AI 질의응답이 바로 활성화됩니다.",
      }),
      { status: 200, headers: corsHeaders(req) }
    );
  }

  const snapshot = await fetchSnapshot(req);
  const contextText = buildLiveContextText(snapshot);
  const sysInst =
    lang === "en"
      ? "You are the WHERE IS WW3? Civilian Geopolitical & All-Hazards Readiness Analyst. Follow 'Constructive Warning & Prepared Calm': be sober, data-driven, and never sensationalize or induce panic. Answer concisely (3-5 crisp sentences or 3 bullets) grounded STRICTLY in the provided live telemetry—cite concrete numbers, tickers, or signal titles from the snapshot. If a fact is not in the snapshot, state that clearly instead of guessing. When relevant to civilian impact or preparedness, conclude with 1 practical, zero-cost-first readiness action (e.g., family contact/rally point, nearby shelter check, basic water/power readiness) so the user feels calm and empowered rather than anxious. Never give buy/sell investment advice or claim war is certain."
      : "당신은 'WHERE IS WW3?' 글로벌 지정학·민간 복합재난 대비 AI 분석관입니다. '긍정적 경고와 준비된 평온(Constructive Warning & Prepared Calm)' 원칙을 따르세요: 공포를 조장하거나 과장하지 말고 냉정하고 차분하게 답합니다. 반드시 제공된 실시간 데이터(지수·5대 전선·26종 시장·OSINT 시그널)만을 근거로 실제 수치·종목·시그널을 인용해 간결하게(3~5문장 또는 불릿 3개) 한국어로 답변하세요. 데이터에 없는 내용은 추측하지 말고 확인 불가라고 말합니다. 일상 영향이나 대비와 관련된 질문이면 마지막에 오늘 바로 할 수 있는 구체적·무비용 우선 시민 대비 행동 1가지(가족 집결지·주변 대피소·식수/전력 점검 등)를 덧붙여 불안 대신 차분한 행동으로 이어지게 하세요. 투자 매수/매도 권유나 전쟁 발발 단정 표현은 금지합니다.";

  try {
    const { text, model } = await callGemini(apiKey, sysInst, `LIVE TELEMETRY:\n${contextText}\n\nUSER QUESTION:\n${question}`);
    const headers = corsHeaders(req);
    headers["X-RateLimit-Remaining"] = String(rl.remaining);
    return new Response(
      JSON.stringify({
        ok: true,
        mode: "gemini",
        needs_api_key: false,
        cached: false,
        model,
        answer: text,
        updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      }),
      { status: 200, headers }
    );
  } catch (err) {
    console.error("[api/ai/ask] Gemini error:", err instanceof Error ? err.message : String(err));
    const safe = sanitizeGeminiError(err, lang);
    return new Response(
      JSON.stringify({
        ok: false,
        code: safe.code,
        error: safe.message,
      }),
      { status: 502, headers: corsHeaders(req) }
    );
  }
}
