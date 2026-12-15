export const config = {
  runtime: "edge",
};

const FIRMS_HOST = "firms.modaps.eosdis.nasa.gov";
const FIRMS_PATH = "/data/active_fire/noaa-20-viirs-c2/Global/J1_VIIRS_C2_Global_24h.csv";

const IODA_HOST = "api.ioda.inetintel.cc.gatech.edu";
const IODA_PATH = "/v2/outages/alerts";

const THEATER_BBOXES = [
  { theater: "EU-EAST", name: "Ukraine / Black Sea Corridor", name_ko: "동유럽·흑해 전선", lat_min: 44.3, lat_max: 51.8, lon_min: 30.0, lon_max: 40.5 },
  { theater: "ME-HORMUZ", name: "Middle East / Persian Gulf", name_ko: "중동·호르무즈 권역", lat_min: 24.5, lat_max: 35.5, lon_min: 34.0, lon_max: 57.5 },
  { theater: "EA-TAIWAN", name: "Taiwan Strait Corridor", name_ko: "대만해협 권역", lat_min: 21.8, lat_max: 26.5, lon_min: 117.5, lon_max: 122.5 },
  { theater: "KR-DMZ", name: "Korean Peninsula / DMZ", name_ko: "한반도·DMZ 권역", lat_min: 37.5, lat_max: 41.8, lon_min: 124.5, lon_max: 130.0 },
];

const WATCH_COUNTRIES = {
  UA: "EU-EAST", RU: "EU-EAST", PL: "EU-EAST", EE: "EU-EAST", LV: "EU-EAST", LT: "EU-EAST",
  IR: "ME-HORMUZ", IL: "ME-HORMUZ", LB: "ME-HORMUZ", YE: "ME-HORMUZ", IQ: "ME-HORMUZ", SY: "ME-HORMUZ",
  TW: "EA-TAIWAN", CN: "EA-TAIWAN", JP: "EA-TAIWAN", PH: "EA-TAIWAN",
  KR: "KR-DMZ", KP: "KR-DMZ",
};

function parseFirmsCsv(rawCsv, minFrp = 25.0, highFrp = 50.0) {
  const byTheater = {};
  for (const b of THEATER_BBOXES) {
    byTheater[b.theater] = {
      theater: b.theater,
      name: b.name,
      name_ko: b.name_ko,
      count: 0,
      high_frp_count: 0,
      max_frp: 0.0,
      status: "BASELINE",
    };
  }
  const text = String(rawCsv || "");
  const firstNl = text.indexOf("\n");
  if (!text || firstNl < 0) {
    return { ok: true, source: "NASA FIRMS VIIRS 24H", total_hotspots: 0, total_high_frp: 0, by_theater: byTheater, alerts: [] };
  }
  const headers = text.slice(0, firstNl).trim().split(",").map((h) => h.trim().toLowerCase());
  const latIdx = headers.indexOf("latitude");
  const lonIdx = headers.indexOf("longitude");
  const frpIdx = headers.indexOf("frp");
  const confIdx = headers.indexOf("confidence");
  if (latIdx < 0 || lonIdx < 0 || frpIdx < 0) throw new Error("Invalid FIRMS CSV header");

  let totalMatched = 0;
  let totalHigh = 0;
  let pos = firstNl + 1;
  while (pos < text.length) {
    let nextNl = text.indexOf("\n", pos);
    if (nextNl < 0) nextNl = text.length;
    const line = text.slice(pos, nextNl).trim();
    pos = nextNl + 1;
    if (!line) continue;
    const cols = line.split(",");
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    const frp = Number(cols[frpIdx]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(frp) || frp < minFrp) continue;
    const conf = confIdx >= 0 ? String(cols[confIdx] || "").trim().toLowerCase() : "";
    if (conf === "l" || conf === "low") continue;
    for (const box of THEATER_BBOXES) {
      if (lat >= box.lat_min && lat <= box.lat_max && lon >= box.lon_min && lon <= box.lon_max) {
        const entry = byTheater[box.theater];
        entry.count += 1;
        totalMatched += 1;
        if (frp >= highFrp) {
          entry.high_frp_count += 1;
          totalHigh += 1;
        }
        if (frp > entry.max_frp) entry.max_frp = Math.round(frp * 10) / 10;
        break;
      }
    }
  }

  const alerts = [];
  for (const entry of Object.values(byTheater)) {
    if (entry.high_frp_count >= 12) {
      entry.status = "SURGE";
      alerts.push(entry);
    } else if (entry.high_frp_count >= 4) {
      entry.status = "ELEVATED";
      alerts.push(entry);
    }
  }
  return {
    ok: true,
    source: "NASA FIRMS VIIRS 24H",
    total_hotspots: totalMatched,
    total_high_frp: totalHigh,
    by_theater: byTheater,
    alerts,
  };
}

function parseIodaAlerts(payload) {
  const rows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
  const alerts = [];
  const seen = new Set();
  for (const item of rows) {
    if (!item || typeof item !== "object") continue;
    const entity = item.entity && typeof item.entity === "object" ? item.entity : {};
    const code = String(entity.code || item.entityCode || "").toUpperCase().trim();
    if (!WATCH_COUNTRIES[code]) continue;
    const level = String(item.level || "").toLowerCase().trim();
    if (level !== "critical" && level !== "warning") continue;
    const key = `${code}:${level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const isoTime =
      typeof item.time === "number" && item.time > 0
        ? new Date(item.time * 1000).toISOString().replace(/\.\d{3}Z$/, "Z")
        : "";
    alerts.push({
      country_code: code,
      country_name: String(entity.name || code),
      theater: WATCH_COUNTRIES[code],
      level,
      datasource: String(item.datasource || "ioda"),
      time: isoTime,
    });
  }
  alerts.sort((a, b) => (a.level === "critical" ? 0 : 1) - (b.level === "critical" ? 0 : 1) || a.country_code.localeCompare(b.country_code));
  return {
    ok: true,
    source: "IODA Internet Outage Monitor",
    active_outages: alerts.length,
    critical_count: alerts.filter((a) => a.level === "critical").length,
    alerts: alerts.slice(0, 10),
  };
}

async function fetchText(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 WhereIsWW3-SensorsEdge/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req) {
  if (req?.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: { "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }
  if (req?.method && req.method !== "GET") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Allow": "GET, OPTIONS", "Cache-Control": "no-store" },
    });
  }

  let isFresh = false;
  try {
    const urlObj = new URL(req?.url || "https://localhost/api/live-sensors");
    isFresh = urlObj.searchParams.get("fresh") === "1";
  } catch {
    isFresh = false;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - 86400;
  const firmsUrl = `https://${FIRMS_HOST}${FIRMS_PATH}`;
  const iodaQuery = `https://${IODA_HOST}${IODA_PATH}?from=${fromSec}&until=${nowSec}&entityType=country`;

  const [firmsRes, iodaRes] = await Promise.allSettled([
    fetchText(firmsUrl, 10000).then((csv) => parseFirmsCsv(csv)),
    fetchText(iodaQuery, 8000).then((raw) => parseIodaAlerts(JSON.parse(raw))),
  ]);

  const errors = [];
  const firms =
    firmsRes.status === "fulfilled"
      ? firmsRes.value
      : (errors.push(`FIRMS: ${firmsRes.reason?.message || firmsRes.reason}`),
        { ok: false, source: "NASA FIRMS VIIRS 24H", total_hotspots: 0, total_high_frp: 0, by_theater: {}, alerts: [] });

  const internet =
    iodaRes.status === "fulfilled"
      ? iodaRes.value
      : (errors.push(`IODA: ${iodaRes.reason?.message || iodaRes.reason}`),
        { ok: false, source: "IODA Internet Outage Monitor", active_outages: 0, critical_count: 0, alerts: [] });

  const confirmed = new Set();
  for (const a of firms.alerts || []) {
    if (a.status === "SURGE") confirmed.add(String(a.theater));
  }
  for (const a of internet.alerts || []) {
    if (a.level === "critical") confirmed.add(String(a.theater));
  }

  const online = (firms.ok ? 1 : 0) + (internet.ok ? 1 : 0);
  const updatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const physicalSensors = {
    updated_at: updatedAt,
    firms,
    internet,
    confirmed_theaters: [...confirmed].sort(),
    sensor_health: { online, total: 2 },
  };

  return new Response(
    JSON.stringify({
      ok: online > 0,
      updated_at: updatedAt,
      source: "firms-ioda",
      errors,
      physical_sensors: physicalSensors,
    }),
    {
      status: online > 0 ? 200 : 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": isFresh
          ? "public, s-maxage=30, stale-while-revalidate=30"
          : "public, s-maxage=900, stale-while-revalidate=300",
      },
    }
  );
}
