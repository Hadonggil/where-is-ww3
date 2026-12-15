// Shared Edge API security guard: Origin/Referer verification + Hybrid Rate Limiting
// Supports distributed Upstash Redis REST API (when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN
// are set in Vercel Env) with automatic zero-config in-memory Edge isolate fallback.

const BASE_ALLOWED_ORIGINS = [
  "https://where-is-ww3.vercel.app",
  "http://localhost",
  "http://127.0.0.1",
];

// Per-isolate fallback rate-limit buckets: Map<string, { count: number, resetAt: number }>
const memoryBuckets = new Map();
const MAX_MEMORY_BUCKETS = 2000;

function getAllowedOrigins() {
  const list = [...BASE_ALLOWED_ORIGINS];
  const vercelUrl = (typeof process !== "undefined" && process.env && process.env.VERCEL_URL) || "";
  if (vercelUrl) {
    const clean = vercelUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (clean) list.push(`https://${clean}`);
  }
  const extra = (typeof process !== "undefined" && process.env && process.env.ALLOWED_ORIGINS) || "";
  if (extra) {
    for (const item of extra.split(",")) {
      const trimmed = item.trim().replace(/\/+$/, "");
      if (trimmed) list.push(trimmed);
    }
  }
  return list;
}

export function isAllowedOriginValue(origin) {
  if (!origin || typeof origin !== "string") return false;
  const clean = origin.trim().replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.pathname !== "/" || parsed.search || parsed.hash) return false;
  const normalized = parsed.origin;
  return getAllowedOrigins().some((base) => {
    if (normalized === base) return true;
    if (base === "http://localhost" || base === "http://127.0.0.1") {
      return parsed.protocol === "http:" && `${parsed.protocol}//${parsed.hostname}` === base;
    }
    return false;
  });
}

/**
 * Verifies request origin for Edge APIs.
 * - For POST / mutating / uncached endpoints (`requireOriginHeader: true`):
 *   Rejects missing Origin header (blocks bare curl/scripts) and non-whitelisted Origins.
 * - For GET endpoints (`requireOriginHeader: false`):
 *   If Origin is present, it MUST be whitelisted.
 *   If Origin is absent (normal same-origin browser GET), requires a whitelisted Referer
 *   OR `Sec-Fetch-Site: same-origin`. Blocks bare curl/bots with no Origin/Referer/Sec-Fetch-Site.
 */
export function verifyRequestOrigin(req, { requireOriginHeader = false } = {}) {
  const origin = (req.headers.get("origin") || "").trim();
  const referer = (req.headers.get("referer") || "").trim();
  const secFetchSite = (req.headers.get("sec-fetch-site") || "").trim().toLowerCase();

  if (origin) {
    return isAllowedOriginValue(origin)
      ? { ok: true, origin }
      : { ok: false, origin, reason: "Origin not allowed" };
  }

  if (requireOriginHeader) {
    // Allow same-origin POST only if Referer matches allowed origin AND Sec-Fetch-Site is same-origin
    if (referer && secFetchSite === "same-origin") {
      try {
        const refOrigin = new URL(referer).origin;
        if (isAllowedOriginValue(refOrigin)) return { ok: true, origin: refOrigin };
      } catch {
        // invalid referer URL
      }
    }
    return { ok: false, origin: "", reason: "Missing Origin header" };
  }

  // GET request without Origin header: accept same-origin browser fetch via Referer or Sec-Fetch-Site
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (isAllowedOriginValue(refOrigin)) return { ok: true, origin: refOrigin };
      return { ok: false, origin: "", reason: "Referer origin not allowed" };
    } catch {
      return { ok: false, origin: "", reason: "Invalid Referer header" };
    }
  }

  if (secFetchSite === "same-origin") {
    return { ok: true, origin: "" };
  }

  return { ok: false, origin: "", reason: "Missing Origin or Referer" };
}

export function buildCorsHeaders(
  req,
  { methods = "GET, OPTIONS", cacheControl = "no-store", allowHeaders = "Content-Type" } = {}
) {
  const origin = (req.headers.get("origin") || "").trim();
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
  };
  if (origin && isAllowedOriginValue(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = methods;
    headers["Access-Control-Allow-Headers"] = allowHeaders;
    headers["Vary"] = "Origin";
  }
  return headers;
}

export function getClientIp(req) {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip") || req.headers.get("cf-connecting-ip") || "";
  return realIp.trim().slice(0, 64) || "anon";
}

function checkMemoryRateLimit(key, limit, windowSec) {
  const now = Date.now();
  const windowMs = windowSec * 1000;

  if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    for (const [k, entry] of memoryBuckets.entries()) {
      if (entry.resetAt <= now) memoryBuckets.delete(k);
    }
    // If still full, evict oldest entries
    if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
      const excess = memoryBuckets.size - Math.floor(MAX_MEMORY_BUCKETS * 0.75);
      let removed = 0;
      for (const k of memoryBuckets.keys()) {
        memoryBuckets.delete(k);
        if (++removed >= excess) break;
      }
    }
  }

  let entry = memoryBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 1, resetAt: now + windowMs };
    memoryBuckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSec: windowSec,
      backend: "memory",
    };
  }

  entry.count += 1;
  const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSec,
    backend: "memory",
  };
}

async function checkUpstashRateLimit(key, limit, windowSec) {
  const url = (typeof process !== "undefined" && process.env && process.env.UPSTASH_REDIS_REST_URL) || "";
  const token = (typeof process !== "undefined" && process.env && process.env.UPSTASH_REDIS_REST_TOKEN) || "";
  if (!url || !token) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const base = url.replace(/\/+$/, "");
    const res = await fetch(`${base}/pipeline`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, windowSec, "NX"],
        ["TTL", key],
      ]),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const count = Number(data?.[0]?.result ?? 0);
    const ttl = Number(data?.[2]?.result ?? windowSec);
    const retryAfterSec = ttl > 0 ? ttl : windowSec;
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSec,
      backend: "upstash",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkRateLimit(req, { namespace, limit, windowSec }) {
  const ip = getClientIp(req);
  const key = `ww3:rl:${namespace}:${ip}`;
  const upstashResult = await checkUpstashRateLimit(key, limit, windowSec);
  if (upstashResult) return upstashResult;
  return checkMemoryRateLimit(key, limit, windowSec);
}

export function rateLimitedResponse(req, rl, { lang = "ko", methods = "GET, OPTIONS" } = {}) {
  const headers = buildCorsHeaders(req, { methods, cacheControl: "no-store" });
  headers["Retry-After"] = String(rl.retryAfterSec);
  headers["X-RateLimit-Remaining"] = "0";
  const message =
    lang === "en"
      ? `Too many requests. Please wait ${rl.retryAfterSec}s and try again.`
      : `요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`;
  return new Response(
    JSON.stringify({
      ok: false,
      code: "RATE_LIMITED",
      error: message,
      retry_after: rl.retryAfterSec,
    }),
    { status: 429, headers }
  );
}

export function forbiddenOriginResponse() {
  return new Response(
    JSON.stringify({ ok: false, code: "FORBIDDEN_ORIGIN", error: "Forbidden origin" }),
    {
      status: 403,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}

export function parseGeminiCandidateModels(defaultModels) {
  const envMulti = (typeof process !== "undefined" && process.env && process.env.GEMINI_MODELS) || "";
  const envSingle = (typeof process !== "undefined" && process.env && process.env.GEMINI_MODEL) || "";
  const customList = envMulti
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  if (envSingle.trim() && !customList.includes(envSingle.trim())) {
    customList.unshift(envSingle.trim());
  }
  if (!customList.length) return defaultModels;
  return [...customList, ...defaultModels.filter((m) => !customList.includes(m))];
}

export function sanitizeGeminiError(err, lang = "ko") {
  const raw = err instanceof Error ? err.message : String(err || "");
  const statusMatch = raw.match(/Gemini HTTP (\d{3})/);
  const status = statusMatch ? Number(statusMatch[1]) : 0;

  if (status === 429) {
    return {
      code: "UPSTREAM_429",
      message:
        lang === "en"
          ? "Gemini AI quota is temporarily busy. Please try again in a moment."
          : "Gemini AI 요청 한도가 일시적으로 혼잡합니다. 잠시 후 다시 시도해 주세요.",
    };
  }
  if (status === 401 || status === 403) {
    return {
      code: `UPSTREAM_${status}`,
      message:
        lang === "en"
          ? "Gemini AI authentication failed. Check server API configuration."
          : "Gemini AI 인증에 실패했습니다. 서버 API 키 설정을 확인해 주세요.",
    };
  }
  if (status === 404) {
    return {
      code: "UPSTREAM_404",
      message:
        lang === "en"
          ? "Configured Gemini AI model is unavailable. Falling back to local summary."
          : "설정된 Gemini AI 모델을 사용할 수 없어 로컬 요약으로 전환했습니다.",
    };
  }
  return {
    code: status ? `UPSTREAM_${status}` : "UPSTREAM_ERROR",
    message:
      lang === "en"
        ? "Gemini AI is temporarily unavailable. Please try again shortly."
        : "Gemini AI가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해 주세요.",
  };
}
