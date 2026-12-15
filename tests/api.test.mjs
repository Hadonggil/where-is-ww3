import test from "node:test";
import assert from "node:assert/strict";

import {
  isAllowedOriginValue,
  verifyRequestOrigin,
  buildCorsHeaders,
  checkRateLimit,
  rateLimitedResponse,
  parseGeminiCandidateModels,
  sanitizeGeminiError,
} from "../api/_lib/guard.js";
import funnelHandler from "../api/funnel.js";
import deleteAccountHandler from "../api/delete-account.js";
import sheltersHandler from "../api/shelters.js";
import askHandler from "../api/ai/ask.js";
import briefingHandler from "../api/ai/briefing.js";
import liveIntelHandler from "../api/live-intel.js";
import liveMarketsHandler from "../api/live-markets.js";
import liveReportsHandler from "../api/live-reports.js";
import liveSensorsHandler from "../api/live-sensors.js";
import marketHistoryHandler from "../api/market-history.js";
import ogHandler from "../api/og.js";

const PROD_ORIGIN = "https://where-is-ww3.vercel.app";
const LOCALHOST_ORIGIN = "http://localhost";
const LOOPBACK_ORIGIN = "http://127.0.0.1";
const UNTRUSTED_ORIGIN = PROD_ORIGIN.replace("where-is-ww3", "untrusted-app");
const SPOOFED_LOCALHOST = `${LOCALHOST_ORIGIN}:3000@untrusted-host`;
const SUFFIX_SPOOF = `${PROD_ORIGIN}.untrusted`;

test("api/_lib/guard.js: strict origin validation, CORS headers, rate limit, and Gemini error sanitization", async () => {
  assert.equal(isAllowedOriginValue(PROD_ORIGIN), true);
  assert.equal(isAllowedOriginValue(`${LOCALHOST_ORIGIN}:5173`), true);
  assert.equal(isAllowedOriginValue(`${LOOPBACK_ORIGIN}:4173`), true);
  assert.equal(isAllowedOriginValue(SPOOFED_LOCALHOST), false, "Must reject userinfo spoofed origins");
  assert.equal(isAllowedOriginValue(SUFFIX_SPOOF), false);
  assert.equal(isAllowedOriginValue(UNTRUSTED_ORIGIN), false);
  assert.equal(isAllowedOriginValue("javascript:alert(1)"), false);
  assert.equal(isAllowedOriginValue(""), false);

  const postNoOrigin = new Request(`${PROD_ORIGIN}/api/ai/ask`, { method: "POST" });
  assert.equal(verifyRequestOrigin(postNoOrigin, { requireOriginHeader: true }).ok, false);

  const postGoodOrigin = new Request(`${PROD_ORIGIN}/api/ai/ask`, {
    method: "POST",
    headers: { Origin: PROD_ORIGIN },
  });
  assert.equal(verifyRequestOrigin(postGoodOrigin, { requireOriginHeader: true }).ok, true);

  const getSameOrigin = new Request(`${PROD_ORIGIN}/api/shelters`, {
    method: "GET",
    headers: { "Sec-Fetch-Site": "same-origin" },
  });
  assert.equal(verifyRequestOrigin(getSameOrigin, { requireOriginHeader: false }).ok, true);

  const getBareBot = new Request(`${PROD_ORIGIN}/api/shelters`, { method: "GET" });
  assert.equal(verifyRequestOrigin(getBareBot, { requireOriginHeader: false }).ok, false);

  const cors = buildCorsHeaders(postGoodOrigin, {
    methods: "POST, OPTIONS",
    allowHeaders: "Authorization, Content-Type",
  });
  assert.equal(cors["Access-Control-Allow-Origin"], PROD_ORIGIN);
  assert.equal(cors["Access-Control-Allow-Headers"], "Authorization, Content-Type");

  const rlReq = new Request(`${PROD_ORIGIN}/api/test`, {
    headers: { "x-forwarded-for": "203.0.113.42", Origin: PROD_ORIGIN },
  });
  const ns = `test-rl-${Date.now()}`;
  const r1 = await checkRateLimit(rlReq, { namespace: ns, limit: 2, windowSec: 60 });
  const r2 = await checkRateLimit(rlReq, { namespace: ns, limit: 2, windowSec: 60 });
  const r3 = await checkRateLimit(rlReq, { namespace: ns, limit: 2, windowSec: 60 });
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  const rlRes = rateLimitedResponse(rlReq, r3, { lang: "en" });
  assert.equal(rlRes.status, 429);
  assert.ok(Number(rlRes.headers.get("Retry-After")) >= 1);

  assert.equal(sanitizeGeminiError(new Error("Gemini HTTP 429: quota"), "en").code, "UPSTREAM_429");
  assert.equal(sanitizeGeminiError(new Error("Gemini HTTP 403: denied"), "ko").code, "UPSTREAM_403");
  assert.equal(sanitizeGeminiError(new Error("Gemini HTTP 404: missing"), "en").code, "UPSTREAM_404");
  assert.equal(sanitizeGeminiError(new Error("boom"), "ko").code, "UPSTREAM_ERROR");

  const models = parseGeminiCandidateModels(["m1", "m2"]);
  assert.ok(Array.isArray(models) && models.includes("m1"));
});

test("api/funnel.js: method guard, UTF-8 byte cap, JSON & schema validation, and 204 acceptance", async () => {
  const optRes = await funnelHandler(
    new Request(`${PROD_ORIGIN}/api/funnel`, { method: "OPTIONS", headers: { Origin: PROD_ORIGIN } })
  );
  assert.equal(optRes.status, 204);

  const getRes = await funnelHandler(new Request(`${PROD_ORIGIN}/api/funnel`, { method: "GET" }));
  assert.equal(getRes.status, 405);

  const bigUtf8 = JSON.stringify({ event: "tab_view", props: { tab: "가".repeat(800) } });
  const bigRes = await funnelHandler(
    new Request(`${PROD_ORIGIN}/api/funnel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.10" },
      body: bigUtf8,
    })
  );
  assert.equal(bigRes.status, 413);

  const badJsonRes = await funnelHandler(
    new Request(`${PROD_ORIGIN}/api/funnel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.11" },
      body: "{not-json",
    })
  );
  assert.equal(badJsonRes.status, 400);

  const badEventRes = await funnelHandler(
    new Request(`${PROD_ORIGIN}/api/funnel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.12" },
      body: JSON.stringify({ event: "unknown_event", props: {} }),
    })
  );
  assert.equal(badEventRes.status, 400);

  const okRes = await funnelHandler(
    new Request(`${PROD_ORIGIN}/api/funnel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.13" },
      body: JSON.stringify({ event: "tab_view", props: { tab: "overview", email: "user@example.com" } }),
    })
  );
  assert.equal(okRes.status, 204);
});

test("api/delete-account.js: method guard, missing service key 503, and missing bearer token 401", async () => {
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    const optRes = await deleteAccountHandler(
      new Request(`${PROD_ORIGIN}/api/delete-account`, { method: "OPTIONS", headers: { Origin: PROD_ORIGIN } })
    );
    assert.equal(optRes.status, 204);

    const getRes = await deleteAccountHandler(new Request(`${PROD_ORIGIN}/api/delete-account`, { method: "GET" }));
    assert.equal(getRes.status, 405);

    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const noKeyRes = await deleteAccountHandler(
      new Request(`${PROD_ORIGIN}/api/delete-account`, {
        method: "POST",
        headers: { Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.20" },
      })
    );
    assert.equal(noKeyRes.status, 503);

    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy-test-key";
    const noTokenRes = await deleteAccountHandler(
      new Request(`${PROD_ORIGIN}/api/delete-account`, {
        method: "POST",
        headers: { Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.21" },
      })
    );
    assert.equal(noTokenRes.status, 401);
  } finally {
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test("api/shelters.js: origin check, method guard, missing API key 500, and coordinate validation 400", async () => {
  const prevKey = process.env.GEOAPIFY_API_KEY;
  try {
    const forbidden = await sheltersHandler(
      new Request(`${PROD_ORIGIN}/api/shelters?lat=37.5&lng=127.0`, { method: "GET", headers: { Origin: UNTRUSTED_ORIGIN } })
    );
    assert.equal(forbidden.status, 403);

    const postRes = await sheltersHandler(
      new Request(`${PROD_ORIGIN}/api/shelters`, { method: "POST", headers: { Origin: PROD_ORIGIN } })
    );
    assert.equal(postRes.status, 405);

    delete process.env.GEOAPIFY_API_KEY;
    const noKey = await sheltersHandler(
      new Request(`${PROD_ORIGIN}/api/shelters?lat=37.5&lng=127.0`, {
        method: "GET",
        headers: { Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.30" },
      })
    );
    assert.equal(noKey.status, 500);

    process.env.GEOAPIFY_API_KEY = "dummy-geoapify-key";
    const badCoords = await sheltersHandler(
      new Request(`${PROD_ORIGIN}/api/shelters?lat=120&lng=999`, {
        method: "GET",
        headers: { Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.31" },
      })
    );
    assert.equal(badCoords.status, 400);
  } finally {
    if (prevKey === undefined) delete process.env.GEOAPIFY_API_KEY;
    else process.env.GEOAPIFY_API_KEY = prevKey;
  }
});

test("api/ai/ask.js & api/ai/briefing.js: origin/method guards, body size cap, and keyless fallback", async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  try {
    delete process.env.GEMINI_API_KEY;

    const askForbidden = await askHandler(
      new Request(`${PROD_ORIGIN}/api/ai/ask`, { method: "POST", headers: { Origin: UNTRUSTED_ORIGIN }, body: "{}" })
    );
    assert.equal(askForbidden.status, 403);

    const askMethod = await askHandler(
      new Request(`${PROD_ORIGIN}/api/ai/ask`, { method: "GET", headers: { Origin: PROD_ORIGIN } })
    );
    assert.equal(askMethod.status, 405);

    const askOversized = await askHandler(
      new Request(`${PROD_ORIGIN}/api/ai/ask`, {
        method: "POST",
        headers: { Origin: PROD_ORIGIN, "Content-Type": "application/json", "x-forwarded-for": "198.51.100.40" },
        body: JSON.stringify({ question: "x".repeat(9000) }),
      })
    );
    assert.equal(askOversized.status, 413);

    const askEmpty = await askHandler(
      new Request(`${PROD_ORIGIN}/api/ai/ask`, {
        method: "POST",
        headers: { Origin: PROD_ORIGIN, "Content-Type": "application/json", "x-forwarded-for": "198.51.100.41" },
        body: JSON.stringify({ question: "   ", lang: "en" }),
      })
    );
    assert.equal(askEmpty.status, 400);

    const askFallback = await askHandler(
      new Request(`${PROD_ORIGIN}/api/ai/ask`, {
        method: "POST",
        headers: { Origin: PROD_ORIGIN, "Content-Type": "application/json", "x-forwarded-for": "198.51.100.42" },
        body: JSON.stringify({ question: "What is the current index?", lang: "en" }),
      })
    );
    assert.equal(askFallback.status, 200);
    const askJson = await askFallback.json();
    assert.equal(askJson.ok, true);
    assert.equal(askJson.mode, "fallback");
    assert.equal(askJson.needs_api_key, true);

    const briefForbidden = await briefingHandler(
      new Request(`${PROD_ORIGIN}/api/ai/briefing`, { method: "GET", headers: { Origin: UNTRUSTED_ORIGIN } })
    );
    assert.equal(briefForbidden.status, 403);

    const briefMethod = await briefingHandler(
      new Request(`${PROD_ORIGIN}/api/ai/briefing`, { method: "POST", headers: { Origin: PROD_ORIGIN } })
    );
    assert.equal(briefMethod.status, 405);

    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          overall: { score: 44.5, delta_24h: 1.2 },
          theaters: [{ name: "Middle East", name_ko: "중동", score: 65 }],
          market_tape: [{ symbol: "BZ=F", label_ko: "브렌트유", pct_change: 2.5 }],
          signals: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    try {
      const briefFallback = await briefingHandler(
        new Request(`${PROD_ORIGIN}/api/ai/briefing?lang=ko`, {
          method: "GET",
          headers: { Origin: PROD_ORIGIN, "x-forwarded-for": "198.51.100.43" },
        })
      );
      assert.equal(briefFallback.status, 200);
      const briefJson = await briefFallback.json();
      assert.equal(briefJson.ok, true);
      assert.equal(briefJson.mode, "fallback");
      assert.equal(briefJson.needs_api_key, true);
      assert.match(briefJson.briefing.headline, /44\.5\/100/);
    } finally {
      globalThis.fetch = origFetch;
    }
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test("Public GET Edge APIs: method guards, symbol allowlist, and malformed URL handling", async () => {
  const intelForbidden = await liveIntelHandler(
    new Request(`${PROD_ORIGIN}/api/live-intel`, { method: "GET", headers: { Origin: UNTRUSTED_ORIGIN } })
  );
  assert.equal(intelForbidden.status, 403);
  const intelMethod = await liveIntelHandler(
    new Request(`${PROD_ORIGIN}/api/live-intel`, { method: "POST", headers: { Origin: PROD_ORIGIN } })
  );
  assert.equal(intelMethod.status, 405);

  for (const [name, fn] of [
    ["live-markets", liveMarketsHandler],
    ["live-reports", liveReportsHandler],
    ["live-sensors", liveSensorsHandler],
    ["market-history", marketHistoryHandler],
  ]) {
    const optRes = await fn(new Request(`${PROD_ORIGIN}/api/${name}`, { method: "OPTIONS" }));
    assert.equal(optRes.status, 204, `${name} OPTIONS must return 204`);
    const postRes = await fn(new Request(`${PROD_ORIGIN}/api/${name}`, { method: "POST" }));
    assert.equal(postRes.status, 405, `${name} POST must return 405`);
  }

  const badSym = await marketHistoryHandler(
    new Request(`${PROD_ORIGIN}/api/market-history?symbol=INVALID_TICKER`, { method: "GET" })
  );
  assert.equal(badSym.status, 400);

  const ogMethod = await ogHandler(new Request(`${PROD_ORIGIN}/api/og`, { method: "POST" }));
  assert.equal(ogMethod.status, 405);

  const ogBadUrl = await ogHandler({ method: "GET", url: "not-a-valid-url" });
  assert.equal(ogBadUrl.status, 400);
});
