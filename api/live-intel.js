export const config = {
  runtime: "edge",
};

const FAST_RSS_FEEDS = [
  {
    name: "Google News · Breaking 1H",
    type: "rss",
    url: "https://news.google.com/rss/search?q=(missile+OR+airstrike+OR+blockade+OR+nuclear+OR+NATO+OR+warship+OR+evacuation)+when:1h&hl=en-US&gl=US&ceid=US:en",
    limit: 16,
  },
  { name: "BBC World", type: "rss", url: "https://feeds.bbci.co.uk/news/world/rss.xml", limit: 12 },
  { name: "Al Jazeera", type: "rss", url: "https://www.aljazeera.com/xml/rss/all.xml", limit: 12 },
  { name: "DW World", type: "rss", url: "https://rss.dw.com/xml/rss-en-world", limit: 10 },
  { name: "USNI News", type: "defense", url: "https://news.usni.org/feed", limit: 10 },
  { name: "The War Zone", type: "defense", url: "https://www.twz.com/feed", limit: 10 },
];

const TELEGRAM_CHANNELS = ["osintdefender", "AuroraIntel", "clashreport"];
const TRENDS_GEOS = ["US", "KR", "JP", "TW"];
const STATE_DEPT_URL = "https://travel.state.gov/_res/rss/TAsTWs.xml";
const HN_CYBER_URL =
  "https://hn.algolia.com/api/v1/search_by_date?query=cyberattack%20OR%20subsea%20cable%20OR%20power%20grid%20OR%20telecom%20outage&tags=story&numericFilters=points%3E15&hitsPerPage=8";
const USGS_DAY_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";

const DIPLO_COUNTRIES = [
  "iran",
  "israel",
  "lebanon",
  "syria",
  "iraq",
  "yemen",
  "red sea",
  "saudi",
  "jordan",
  "ukraine",
  "russia",
  "belarus",
  "poland",
  "taiwan",
  "china",
  "north korea",
  "south korea",
  "philippines",
  "baltic",
];

const NOISE_TERMS = [
  "call of duty",
  "battlefield",
  "world war 3 game",
  "ww3 game",
  "trailer",
  "netflix",
  "movie",
  "box office",
  "video game",
  "playstation",
  "xbox",
  "steam",
  "world war ii",
  "world war 2",
  "wwii",
  "1945",
  "podcast",
  "esports",
  "premier league",
  "champions league",
  "world cup",
  "fifa",
  "nba",
  "nfl",
  "mlb",
];

const ESCALATION_WEIGHTS = {
  nuclear: 5.5,
  "tactical nuke": 6.0,
  warhead: 4.8,
  icbm: 4.8,
  hypersonic: 4.2,
  blockade: 5.0,
  mobilization: 4.5,
  invasion: 4.5,
  ultimatum: 3.8,
  "ordered departure": 4.5,
  "authorized departure": 3.6,
  "do not travel": 3.2,
  evacuation: 3.4,
  ballistic: 3.5,
  airstrike: 3.5,
  missile: 3.4,
  sabotage: 3.5,
  cyberattack: 3.2,
  strike: 2.4,
  drone: 2.1,
  artillery: 2.5,
  warship: 2.5,
  "aircraft carrier": 2.8,
  submarine: 2.5,
  escalation: 3.0,
  sanctions: 1.6,
  hezbollah: 1.8,
  houthi: 2.0,
  irgc: 2.0,
  nato: 1.6,
  kremlin: 1.6,
  idf: 1.7,
  pla: 1.7,
  ceasefire: -2.0,
  truce: -1.8,
};

const THEATER_MAP = [
  ["ME-HORMUZ", ["hormuz", "red sea", "iran", "israel", "idf", "gaza", "lebanon", "hezbollah", "houthi", "yemen", "syria", "tehran", "riyadh", "irgc"]],
  ["EU-EAST", ["ukraine", "russia", "kyiv", "moscow", "kremlin", "nato", "baltic", "black sea", "poland", "belarus"]],
  ["EA-STRAIT", ["taiwan", "taipei", "south china sea", "taiwan strait", "beijing", "china", "philippines", "okinawa", "pla", "indo-pacific"]],
  ["KR-DMZ", ["korea", "pyongyang", "seoul", "dmz", "east sea", "icbm", "북한", "한반도"]],
  ["CYBER-GRID", ["cyber", "cyberattack", "ransomware", "subsea", "undersea cable", "power grid", "blackout", "satellite"]],
];

const TOPIC_CATALOG = [
  { id: "hormuz", tag: "#Hormuz", tag_ko: "#호르무즈·원유", theater: "ME-HORMUZ", query: "Hormuz", keywords: ["hormuz", "persian gulf", "tanker", "brent", "oil sanction"] },
  { id: "middle_east_strike", tag: "#MiddleEastStrike", tag_ko: "#중동·공습교전", theater: "ME-HORMUZ", query: "Iran", keywords: ["iran", "israel", "tehran", "idf", "hezbollah", "houthi", "red sea", "riyadh"] },
  { id: "nato_east", tag: "#NATOFlank", tag_ko: "#나토·동유럽전선", theater: "EU-EAST", query: "NATO", keywords: ["nato", "poland", "baltic", "airspace", "article 5", "kaliningrad", "eastern flank"] },
  { id: "ukraine_front", tag: "#UkraineWar", tag_ko: "#우크라·러시아", theater: "EU-EAST", query: "Ukraine", keywords: ["ukraine", "kyiv", "kremlin", "russia", "black sea", "kharkiv", "crimea"] },
  { id: "taiwan_strait", tag: "#TaiwanStrait", tag_ko: "#대만해협·인태", theater: "EA-STRAIT", query: "Taiwan", keywords: ["taiwan", "taipei", "pla", "adiz", "south china sea", "okinawa", "philippines"] },
  { id: "korea_dmz", tag: "#KoreaDMZ", tag_ko: "#한반도·탄도미사일", theater: "KR-DMZ", query: "Korea", keywords: ["north korea", "pyongyang", "dmz", "icbm", "east sea", "seoul", "북한", "한반도"] },
  { id: "nuclear_deterrence", tag: "#NuclearAlert", tag_ko: "#핵·전략무기", theater: "GLOBAL", query: "nuclear", keywords: ["nuclear", "warhead", "uranium", "enrichment", "hypersonic", "ballistic", "punggye", "natanz"] },
  { id: "naval_carrier", tag: "#CarrierFleet", tag_ko: "#항모·해상작전", theater: "GLOBAL", query: "carrier", keywords: ["carrier", "warship", "destroyer", "submarine", "blockade", "naval", "fleet"] },
  { id: "cyber_subsea", tag: "#SubseaCyber", tag_ko: "#해저케이블·사이버", theater: "CYBER-GRID", query: "cyber", keywords: ["cyber", "cyberattack", "subsea", "cable", "power grid", "blackout", "ransomware", "jamming"] },
  { id: "grain_food", tag: "#FoodCorridor", tag_ko: "#식량·곡물위기", theater: "EU-EAST", query: "Wheat", keywords: ["wheat", "grain", "corn", "food", "agri", "fertilizer"] },
  { id: "drone_missile", tag: "#DroneSwarm", tag_ko: "#드론·방공망", theater: "GLOBAL", query: "drone", keywords: ["drone", "drones", "air defense", "patriot", "thaad", "intercept"] },
  { id: "diplomatic_evac", tag: "#EmbassyAlert", tag_ko: "#외교·철수경보", theater: "GLOBAL", query: "Departure", keywords: ["do not travel", "ordered departure", "evacuation", "embassy", "ultimatum"] },
  { id: "safe_haven_gold", tag: "#WarGoldFX", tag_ko: "#전쟁금·환율", theater: "GLOBAL", query: "Gold", keywords: ["gold", "paxg", "dollar index", "krw", "vix", "bitcoin"] },
  { id: "diplomacy_ceasefire", tag: "#CeasefireTalks", tag_ko: "#휴전·외교협상", theater: "GLOBAL", query: "ceasefire", keywords: ["ceasefire", "truce", "peace talks", "summit", "de-escalation"] },
];

const NUCLEAR_WATCH_SITES = [
  { lat: 41.28, lng: 129.08, radiusKm: 220, theater: "KR-DMZ", name: "Punggye-ri Nuclear Test Zone", nameKo: "풍계리 핵실험장 권역" },
  { lat: 41.55, lng: 88.7, radiusKm: 240, theater: "EA-STRAIT", name: "Lop Nur Nuclear Test Zone", nameKo: "롭누르 핵실험장 권역" },
  { lat: 73.37, lng: 54.76, radiusKm: 260, theater: "CYBER-GRID", name: "Novaya Zemlya Arctic Test Zone", nameKo: "노바야제믈랴 북극 핵실험장 권역" },
  { lat: 33.72, lng: 51.73, radiusKm: 260, theater: "ME-HORMUZ", name: "Central Iran Nuclear Corridor", nameKo: "나탄즈·중앙 이란 핵시설 권역" },
  { lat: 34.88, lng: 50.99, radiusKm: 200, theater: "ME-HORMUZ", name: "Fordow Enrichment Corridor", nameKo: "포르도 우라늄 농축 권역" },
  { lat: 28.85, lng: 64.9, radiusKm: 220, theater: "GLOBAL", name: "South Asia Strategic Test Belt", nameKo: "남아시아 핵실험 감시 권역" },
];

const FLASHPOINT_BOXES = [
  { theater: "ME-HORMUZ", latMin: 12, latMax: 40, lngMin: 32, lngMax: 62, name: "Middle East / Gulf Seismic Belt", nameKo: "중동 · 걸프 활성 단층대" },
  { theater: "EA-STRAIT", latMin: 14, latMax: 32, lngMin: 118, lngMax: 132, name: "Taiwan / Ryukyu Trench", nameKo: "대만 · 류큐 해구 권역" },
  { theater: "KR-DMZ", latMin: 33, latMax: 43, lngMin: 124, lngMax: 135, name: "Korean Peninsula / East Sea", nameKo: "한반도 · 동해 권역" },
  { theater: "EU-EAST", latMin: 36, latMax: 52, lngMin: 22, lngMax: 46, name: "Black Sea / Aegean Flank", nameKo: "흑해 · 에게해 동부 전선" },
  { theater: "CYBER-GRID", latMin: 58, latMax: 68, lngMin: -28, lngMax: -5, name: "GIUK / Subsea Cable Ridge", nameKo: "북대서양 GIUK 해저케이블 해령" },
];

function decodeCleanText(raw) {
  return String(raw || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function matchKeyword(haystack, kw) {
  if (/[^\x00-\x7f]/.test(kw)) return haystack.includes(kw);
  const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${esc}\\b`, "i").test(haystack);
}

function toIsoSafe(raw) {
  if (!raw) return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const d = new Date(raw);
  return Number.isNaN(d.getTime())
    ? new Date().toISOString().replace(/\.\d{3}Z$/, "Z")
    : d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function extractTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? m[1] : "";
}

function parseRssOrAtom(xml, sourceName, sourceType, limit = 14) {
  const entries = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)];
  const items = [];
  for (const m of entries.slice(0, limit)) {
    const body = m[1];
    let title = decodeCleanText(extractTag(body, "title"));
    if (!title) continue;
    let url = decodeCleanText(extractTag(body, "link"));
    if (!url || !/^https?:\/\//i.test(url)) {
      const hrefM = body.match(/<link[^>]+href=["'](https?:\/\/[^"']+)["']/i);
      url = hrefM ? hrefM[1] : "#";
    }
    const pubRaw = extractTag(body, "pubDate") || extractTag(body, "published") || extractTag(body, "updated");
    const desc = decodeCleanText(extractTag(body, "description") || extractTag(body, "summary")).slice(0, 220);
    const subSource = decodeCleanText(extractTag(body, "source"));
    let finalSource = sourceName;
    if (sourceName.startsWith("Google News") && subSource) {
      if (title.endsWith(` - ${subSource}`)) title = title.slice(0, -subSource.length - 3).trim();
      finalSource = `${subSource} (via Google News)`;
    }
    items.push({
      title,
      url,
      source_name: finalSource,
      source_type: sourceType,
      published_at: toIsoSafe(pubRaw),
      summary: desc === title ? "" : desc,
    });
  }
  return items;
}

function parseTelegramHtml(htmlText, channel) {
  const blocks = [...htmlText.matchAll(/<div class="tgme_widget_message_wrap[\s\S]*?(?=<div class="tgme_widget_message_wrap|$)/g)];
  const items = [];
  for (const b of blocks.slice(-8)) {
    const chunk = b[0];
    const txtM = chunk.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!txtM) continue;
    const text = decodeCleanText(txtM[1]);
    if (text.length < 18) continue;
    const linkM = chunk.match(/href="(https:\/\/t\.me\/[^"]+)"/);
    const dtM = chunk.match(/datetime="([^"]+)"/);
    items.push({
      title: text.length > 138 ? `${text.slice(0, 135)}...` : text,
      url: linkM ? linkM[1] : `https://t.me/s/${channel}`,
      source_name: `Telegram · @${channel}`,
      source_type: "telegram",
      published_at: toIsoSafe(dtM ? dtM[1] : ""),
      summary: text.slice(0, 220),
    });
  }
  return items.reverse();
}

function scoreAndClassify(rawItems) {
  const cutoffMs = Date.now() - 48 * 3600 * 1000;
  const seenUrl = new Set();
  const seenPrefix = new Set();
  const signals = [];

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i];
    const tsMs = new Date(it.published_at).getTime();
    if (!Number.isNaN(tsMs) && tsMs < cutoffMs) continue;
    const hay = `${it.title} ${it.summary || ""}`.toLowerCase();
    if (NOISE_TERMS.some((nt) => hay.includes(nt))) continue;

    let rawScore = 0;
    for (const [term, w] of Object.entries(ESCALATION_WEIGHTS)) {
      if (matchKeyword(hay, term)) rawScore += w;
    }
    if (Math.abs(rawScore) < 1.4) continue;

    const urlKey = it.url && it.url !== "#" ? it.url.toLowerCase() : it.title.toLowerCase();
    const prefix = it.title.toLowerCase().slice(0, 60);
    if (seenUrl.has(urlKey) || seenPrefix.has(prefix)) continue;
    seenUrl.add(urlKey);
    seenPrefix.add(prefix);

    let theater = "GLOBAL";
    for (const [code, kws] of THEATER_MAP) {
      if (kws.some((kw) => matchKeyword(hay, kw))) {
        theater = code;
        break;
      }
    }

    const ch = it.source_type === "youtube" || it.source_type === "trends"
      ? "CH-04"
      : it.source_type === "defense" || it.source_type === "telegram"
        ? "CH-03"
        : "CH-01";
    const absScore = Math.abs(rawScore);
    const impact = absScore >= 5.2 ? "HIGH" : absScore >= 2.6 ? "MED" : "LOW";
    const delta = Math.max(-2.5, Math.min(2.5, rawScore * 0.22));
    const idSeed = `${it.url || it.title}`.replace(/[^a-z0-9]/gi, "").slice(0, 12);

    signals.push({
      id: `live-${idSeed || i}`,
      timestamp: it.published_at,
      channel: ch,
      source_type: it.source_type,
      theater,
      impact,
      delta_effect: `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}`,
      title: it.title,
      summary: it.summary || `Real-time ${it.source_type.toUpperCase()} dispatch.`,
      source_name: it.source_name,
      url: it.url || "#",
      corroboration: 1,
      related_sources: [],
    });
  }

  signals.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return signals.slice(0, 35);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function filterUsgsEvents(geojson) {
  const out = [];
  for (const feat of geojson?.features || []) {
    const props = feat?.properties || {};
    const coords = feat?.geometry?.coordinates || [];
    const mag = Number(props.mag);
    if (!Number.isFinite(mag) || mag < 2.5 || coords.length < 2) continue;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    const depth = Number.isFinite(Number(coords[2])) ? Number(coords[2]) : 10.0;
    const evType = String(props.type || "earthquake").toLowerCase();
    const timeIso = toIsoSafe(props.time);

    let site = null;
    let minD = 99999;
    for (const s of NUCLEAR_WATCH_SITES) {
      const d = haversineKm(lat, lng, s.lat, s.lng);
      if (d <= s.radiusKm && d < minD) {
        site = s;
        minD = d;
      }
    }
    if (site) {
      out.push({
        id: String(feat.id || out.length),
        mag: Math.round(mag * 10) / 10,
        place: String(props.place || site.name),
        lat: Math.round(lat * 1000) / 1000,
        lng: Math.round(lng * 1000) / 1000,
        depth_km: Math.round(depth * 10) / 10,
        time: timeIso,
        url: String(props.url || "https://earthquake.usgs.gov/"),
        event_type: evType,
        category: "nuclear_watch",
        theater: site.theater,
        watch_site: site.name,
        watch_site_ko: site.nameKo,
        distance_km: Math.round(minD * 10) / 10,
        is_shallow: depth <= 10.0,
        is_explosion: evType !== "earthquake",
      });
      continue;
    }

    if (mag >= 4.5) {
      const box = FLASHPOINT_BOXES.find((b) => lat >= b.latMin && lat <= b.latMax && lng >= b.lngMin && lng <= b.lngMax);
      if (box) {
        out.push({
          id: String(feat.id || out.length),
          mag: Math.round(mag * 10) / 10,
          place: String(props.place || box.name),
          lat: Math.round(lat * 1000) / 1000,
          lng: Math.round(lng * 1000) / 1000,
          depth_km: Math.round(depth * 10) / 10,
          time: timeIso,
          url: String(props.url || "https://earthquake.usgs.gov/"),
          event_type: evType,
          category: "flashpoint_quake",
          theater: box.theater,
          watch_site: box.name,
          watch_site_ko: box.nameKo,
          distance_km: null,
          is_shallow: depth <= 10.0,
          is_explosion: evType !== "earthquake",
        });
      }
    }
  }
  return out.slice(0, 12);
}

function extractTrendingTopics(signals) {
  const recentCutoff = new Date(Date.now() - 8 * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const ranked = [];
  for (const t of TOPIC_CATALOG) {
    let mentions = 0;
    let recentHits = 0;
    let highHits = 0;
    for (const s of signals) {
      const hay = `${s.title || ""} ${s.summary || ""}`.toLowerCase();
      if (t.keywords.some((kw) => matchKeyword(hay, kw))) {
        mentions++;
        if (String(s.timestamp || "") >= recentCutoff) recentHits++;
        if (s.impact === "HIGH") highHits++;
      }
    }
    if (mentions < 1) continue;
    const velocity = recentHits * 2.2 + mentions * 1.0 + highHits * 1.4;
    ranked.push({
      velocity,
      mentions,
      item: {
        id: t.id,
        tag: t.tag,
        tag_ko: t.tag_ko,
        theater: t.theater,
        query: t.query,
        mentions,
        surge_pct: Math.min(480, Math.max(25, Math.round(velocity * 24))),
        heat: recentHits >= 2 || highHits >= 2 || mentions >= 5 ? "hot" : "warm",
      },
    });
  }
  ranked.sort((a, b) => b.velocity - a.velocity || b.mentions - a.mentions);
  return ranked.slice(0, 6).map((r) => r.item);
}

async function fetchTextWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 WhereIsWW3-IntelEdge/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(_req) {
  const tasks = [
    ...FAST_RSS_FEEDS.map((f) =>
      fetchTextWithTimeout(f.url, 6000).then((xml) => parseRssOrAtom(xml, f.name, f.type, f.limit))
    ),
    ...TELEGRAM_CHANNELS.map((ch) =>
      fetchTextWithTimeout(`https://t.me/s/${ch}`, 5500).then((html) => parseTelegramHtml(html, ch))
    ),
    fetchTextWithTimeout(STATE_DEPT_URL, 6000).then((xml) => {
      const items = parseRssOrAtom(xml, "US State Dept · Diplomatic Alert", "defense", 40);
      return items
        .filter((it) => {
          const hay = `${it.title} ${it.summary}`.toLowerCase();
          return (
            /(level 4|do not travel|ordered departure|authorized departure|evacuat)/.test(hay) &&
            DIPLO_COUNTRIES.some((c) => hay.includes(c))
          );
        })
        .map((it) => ({ ...it, title: `[Diplomatic Alert] ${it.title}` }));
    }),
    fetchTextWithTimeout(HN_CYBER_URL, 5500).then((raw) => {
      const json = JSON.parse(raw);
      return (json.hits || [])
        .filter((h) => Number(h.points || 0) >= 15 && h.title)
        .map((h) => ({
          title: decodeCleanText(h.title),
          url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
          source_name: "HN Tech/Infra OSINT",
          source_type: "defense",
          published_at: toIsoSafe(h.created_at),
          summary: `Hacker News (${h.points} pts) · Real-time infra/cyber signal`,
        }));
    }),
    ...TRENDS_GEOS.map((geo) =>
      fetchTextWithTimeout(`https://trends.google.com/trending/rss?geo=${geo}`, 5500).then((xml) =>
        parseRssOrAtom(xml, `Google Trends (${geo})`, "trends", 15).map((it) => ({
          ...it,
          title: `[Search Surge ${geo}] ${it.title}`,
        }))
      )
    ),
    fetchTextWithTimeout(USGS_DAY_URL, 5500).then((raw) => ({ __usgs: filterUsgsEvents(JSON.parse(raw)) })),
  ];

  const settled = await Promise.allSettled(tasks);
  const rawArticles = [];
  let seismicEvents = [];
  for (const res of settled) {
    if (res.status !== "fulfilled" || !res.value) continue;
    if (Array.isArray(res.value)) {
      rawArticles.push(...res.value);
    } else if (res.value.__usgs) {
      seismicEvents = res.value.__usgs;
    }
  }

  const freshSignals = scoreAndClassify(rawArticles);
  const trendingTopics = extractTrendingTopics(freshSignals);

  return new Response(
    JSON.stringify({
      ok: true,
      updated_at: new Date().toISOString(),
      source: "edge-intel",
      scanned: rawArticles.length,
      fresh_signals: freshSignals,
      trending_topics: trendingTopics,
      seismic_events: seismicEvents,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=60",
      },
    }
  );
}
