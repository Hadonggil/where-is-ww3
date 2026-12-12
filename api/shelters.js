export const config = {
  runtime: "edge",
};

const OVERPASS_ENDPOINTS = [
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

const USER_AGENT = "WhereIsWW3-ShelterFinder/1.0 (https://github.com/Hadonggil/where-is-ww3)";

function buildOverpassQuery(lat, lng, radius) {
  return (
    `[out:json][timeout:16];(` +
    `nwr(around:${radius},${lat},${lng})["amenity"="civil_defence"];` +
    `nwr(around:${radius},${lat},${lng})["emergency"="shelter"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="shelter"];` +
    `nwr(around:${radius},${lat},${lng})["building"="bunker"];` +
    `nwr(around:${radius},${lat},${lng})["military"="bunker"];` +
    `node(around:${radius},${lat},${lng})["railway"="subway_entrance"];` +
    `nwr(around:${radius},${lat},${lng})["station"="subway"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="hospital"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="fire_station"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="police"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="community_centre"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="townhall"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="school"];` +
    `nwr(around:${radius},${lat},${lng})["amenity"="clinic"];` +
    `nwr(around:${radius},${lat},${lng})["railway"="station"];` +
    `);out center 300;`
  );
}

async function fetchOverpass(endpoint, query, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json?.error) throw new Error(String(json.error).slice(0, 140));
    if (!Array.isArray(json?.elements)) throw new Error("Invalid Overpass response");
    const remark = json?.remark ? String(json.remark).slice(0, 140) : null;
    if (remark && /runtime error|timed out|out of memory/i.test(remark) && json.elements.length === 0) {
      throw new Error(remark);
    }
    return { elements: json.elements, remark };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req) {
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

  const query = buildOverpassQuery(lat.toFixed(5), lng.toFixed(5), radius);
  const errors = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const { elements, remark } = await fetchOverpass(endpoint, query);
      return new Response(
        JSON.stringify({ ok: true, source: "osm-overpass", endpoint, remark, elements }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
          },
        }
      );
    } catch (err) {
      errors.push(`${new URL(endpoint).hostname}: ${err?.message || err}`);
    }
  }

  return new Response(
    JSON.stringify({ ok: false, error: "All Overpass endpoints failed", details: errors }),
    {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    }
  );
}
