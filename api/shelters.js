export const config = {
  runtime: "edge",
};

const GEOAPIFY_BASE = "https://api.geoapify.com/v2/places";

const CATEGORY_GROUPS = [
  {
    group: "underground",
    tier: 2,
    categories: "public_transport.subway,public_transport.subway.entrance,public_transport.train",
    limit: 10,
  },
  {
    group: "emergency",
    tier: 3,
    categories: "healthcare.hospital,healthcare.clinic_or_praxis,service.fire_station,service.ambulance_station",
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
  if (has("healthcare.clinic_or_praxis")) {
    return { group: "emergency", tier: 3, ko: "의원·클리닉", en: "CLINIC" };
  }
  if (has("education.school")) {
    return { group: "public", tier: 4, ko: "학교 (집결 후보)", en: "SCHOOL (ASSEMBLY)" };
  }
  return { group: fallbackGroup, tier: 4, ko: "공공 거점", en: "PUBLIC FACILITY" };
}

async function fetchGroup(cfg, lat, lng, radius, apiKey, timeoutMs = 10000) {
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
      throw new Error(json?.message || `Geoapify HTTP ${res.status}`);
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
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req) {
  const apiKey = (typeof process !== "undefined" && process.env && process.env.GEOAPIFY_API_KEY) || "";
  if (!apiKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "GEOAPIFY_API_KEY is not configured in Vercel environment variables." }),
      { status: 500, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }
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
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return new Response(JSON.stringify({ ok: false, error: "Valid lat and lng are required" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const settled = await Promise.allSettled(
    CATEGORY_GROUPS.map((cfg) => fetchGroup(cfg, lat, lng, radius, apiKey))
  );

  const items = [];
  const errors = [];
  for (const r of settled) {
    if (r.status === "fulfilled") items.push(...r.value);
    else errors.push(r.reason?.message || String(r.reason));
  }

  if (items.length === 0 && errors.length === CATEGORY_GROUPS.length) {
    return new Response(
      JSON.stringify({ ok: false, error: errors[0] || "Geoapify request failed", details: errors }),
      { status: 502, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } }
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
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
