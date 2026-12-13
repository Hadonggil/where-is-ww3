import {
  verifyRequestOrigin,
  buildCorsHeaders,
  checkRateLimit,
  rateLimitedResponse,
  forbiddenOriginResponse,
} from "./_lib/guard.js";

export const config = {
  runtime: "edge",
};

const GEOAPIFY_BASE = "https://api.geoapify.com/v2/places";

const CATEGORY_GROUPS = [
  {
    group: "shelter",
    tier: 1,
    categories: "emergency.assembly_point,emergency.disaster_help_point,emergency.disaster_response,emergency.control_centre",
    limit: 10,
  },
  {
    group: "underground",
    tier: 2,
    categories: "public_transport.subway,public_transport.subway.entrance,public_transport.train",
    limit: 10,
  },
  {
    group: "emergency",
    tier: 3,
    categories: "healthcare.hospital,healthcare.clinic_or_praxis,service.fire_station,service.ambulance_station,service.police",
    limit: 10,
  },
  {
    group: "public",
    tier: 4,
    categories: "education.school",
    limit: 10,
  },
];

function classifyFeature(cats = [], fallbackGroup = "public") {
  const has = (prefix) => cats.some((c) => c === prefix || c.startsWith(`${prefix}.`));
  if (has("emergency.disaster_response") || has("emergency.control_centre")) {
    return { group: "shelter", tier: 1, ko: "재난 대응 거점", en: "DISASTER RESPONSE HUB" };
  }
  if (has("emergency.assembly_point") || has("emergency.disaster_help_point")) {
    return { group: "shelter", tier: 1, ko: "지정 집결·대피 거점", en: "ASSEMBLY / DISASTER POINT" };
  }
  if (has("public_transport.subway") || has("public_transport.train")) {
    return { group: "underground", tier: 2, ko: "지하철 · 역", en: "UNDERGROUND / TRANSIT" };
  }
  if (has("healthcare.hospital")) {
    return { group: "emergency", tier: 3, ko: "응급·의료기관", en: "HOSPITAL" };
  }
  if (has("service.fire_station")) {
    return { group: "emergency", tier: 3, ko: "소방 거점", en: "FIRE STATION" };
  }
  if (has("service.ambulance_station")) {
    return { group: "emergency", tier: 3, ko: "구급 거점", en: "AMBULANCE STATION" };
  }
  if (has("service.police")) {
    return { group: "emergency", tier: 3, ko: "경찰 거점", en: "POLICE" };
  }
  if (has("healthcare.clinic_or_praxis")) {
    return { group: "emergency", tier: 3, ko: "의원·클리닉", en: "CLINIC" };
  }
  if (has("education.school")) {
    return { group: "public", tier: 4, ko: "학교 (집결 후보)", en: "SCHOOL (ASSEMBLY)" };
  }
  return { group: fallbackGroup, tier: 4, ko: "공공 거점", en: "PUBLIC FACILITY" };
}

async function fetchGroup(cfg, lat, lng, radius, apiKey, timeoutMs = 10000, attempt = 0) {
  const params = new URLSearchParams({
    categories: cfg.categories,
    filter: `circle:${lng},${lat},${radius}`,
    bias: `proximity:${lng},${lat}`,
    limit: String(cfg.limit),
    apiKey,
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${GEOAPIFY_BASE}?${params.toString()}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      if (attempt < 1 && (res.status === 429 || res.status >= 500)) {
        clearTimeout(timer);
        await new Promise((r) => setTimeout(r, 350));
        return fetchGroup(cfg, lat, lng, radius, apiKey, timeoutMs, attempt + 1);
      }
      throw new Error(`[${cfg.group}] ${json?.message || `Geoapify HTTP ${res.status}`}`);
    }
    const features = Array.isArray(json?.features) ? json.features : [];
    return features.map((f) => {
      const p = f?.properties || {};
      const coords = f?.geometry?.coordinates || [];
      const fLng = Number.isFinite(p.lon) ? p.lon : Number(coords[0]);
      const fLat = Number.isFinite(p.lat) ? p.lat : Number(coords[1]);
      const cats = Array.isArray(p.categories) ? p.categories : [];
      const cls = classifyFeature(cats, cfg.group);
      return {
        name: p.name || p.address_line1 || cls.ko,
        group: cls.group,
        tier: cls.tier,
        kind_label_ko: cls.ko,
        kind_label_en: cls.en,
        lat: fLat,
        lng: fLng,
        distance_m: Number.isFinite(p.distance) ? Math.round(p.distance) : null,
        address: p.formatted || p.address_line2 || null,
        osm_url:
          Number.isFinite(fLat) && Number.isFinite(fLng)
            ? `https://www.openstreetmap.org/?mlat=${fLat.toFixed(6)}&mlon=${fLng.toFixed(6)}#map=18/${fLat.toFixed(6)}/${fLng.toFixed(6)}`
            : null,
      };
    }).filter((it) => Number.isFinite(it.lat) && Number.isFinite(it.lng));
  } catch (err) {
    if (attempt < 1 && err?.name === "AbortError") {
      clearTimeout(timer);
      return fetchGroup(cfg, lat, lng, radius, apiKey, timeoutMs, attempt + 1);
    }
    throw err?.name === "AbortError" ? new Error(`[${cfg.group}] Geoapify timeout`) : err;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req, { methods: "GET, OPTIONS" }) });
  }
  const originCheck = verifyRequestOrigin(req, { requireOriginHeader: false });
  if (!originCheck.ok) {
    return forbiddenOriginResponse();
  }
  if (req.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: buildCorsHeaders(req, { methods: "GET, OPTIONS" }),
    });
  }

  const rl = await checkRateLimit(req, { namespace: "shelters", limit: 25, windowSec: 300 });
  if (!rl.allowed) {
    return rateLimitedResponse(req, rl, { lang: "ko", methods: "GET, OPTIONS" });
  }

  const apiKey = (typeof process !== "undefined" && process.env && process.env.GEOAPIFY_API_KEY) || "";
  if (!apiKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "GEOAPIFY_API_KEY is not configured in Vercel environment variables." }),
      { status: 500, headers: buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl: "no-store" }) }
    );
  }

  let lat = NaN;
  let lng = NaN;
  let radius = 1000;
  try {
    const urlObj = new URL(req?.url || "https://localhost/api/shelters");
    lat = Number.parseFloat(urlObj.searchParams.get("lat") || "");
    lng = Number.parseFloat(urlObj.searchParams.get("lng") || "");
    const rawRadius = Number.parseInt(urlObj.searchParams.get("radius") || "1000", 10);
    if (Number.isFinite(rawRadius)) radius = Math.max(200, Math.min(5000, rawRadius));
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Invalid request URL" }), {
      status: 400,
      headers: buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl: "no-store" }),
    });
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return new Response(JSON.stringify({ ok: false, error: "Valid lat and lng are required" }), {
      status: 400,
      headers: buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl: "no-store" }),
    });
  }

  lat = Math.round(lat * 1000) / 1000;
  lng = Math.round(lng * 1000) / 1000;

  const settled = await Promise.allSettled(
    CATEGORY_GROUPS.map((cfg) => fetchGroup(cfg, lat, lng, radius, apiKey))
  );

  const items = [];
  const seen = new Set();
  const errors = [];
  for (const r of settled) {
    if (r.status === "fulfilled") {
      for (const it of r.value) {
        const key = `${it.group}|${it.name.trim().toLowerCase()}|${it.lat.toFixed(4)}|${it.lng.toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(it);
      }
    } else {
      errors.push(r.reason?.message || String(r.reason));
    }
  }

  if (items.length === 0 && errors.length === CATEGORY_GROUPS.length) {
    return new Response(
      JSON.stringify({ ok: false, error: errors[0] || "Geoapify request failed", details: errors }),
      { status: 502, headers: buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl: "no-store" }) }
    );
  }

  return new Response(
    JSON.stringify({
      ok: true,
      provider: "geoapify",
      items,
      warnings: errors.length > 0 ? errors : undefined,
    }),
    {
      status: 200,
      headers: buildCorsHeaders(req, {
        methods: "GET, OPTIONS",
        cacheControl: "public, s-maxage=1800, stale-while-revalidate=3600",
      }),
    }
  );
}
