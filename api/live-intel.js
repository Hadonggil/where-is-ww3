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

const TELEGRAM_CHANNELS = [
  "osintdefender",
  "AuroraIntel",
  "clashreport",
  "NOELreports",
  "nexta_live",
  "warmonitors",
  "BellumActaNews",
];
const REDDIT_FEEDS = [
  { name: "Reddit · r/CredibleDefense", sub: "CredibleDefense", limit: 10 },
  { name: "Reddit · r/CombatFootage", sub: "CombatFootage", limit: 10 },
  { name: "Reddit · r/worldnews", sub: "worldnews", limit: 12 },
];
const BLUESKY_QUERIES = [
  "missile OR airstrike OR blockade OR nuclear OR warship",
  "NATO OR Taiwan OR Hormuz OR ceasefire OR mobilization",
];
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
  "sheriff's station",
  "sheriff station",
  "west hollywood",
  "gas odor",
  "gas leak",
  "drone show",
  "drone light show",
  "drone delivery",
  "amazon drone",
  "union strike",
  "labor strike",
  "workers strike",
  "teachers strike",
  "rail strike",
  "pilots strike",
  "tv blackout",
  "nfl blackout",
];

const CIVILIAN_NOISE_PATTERNS = [
  /\b(?:nuclear power|nuclear reactors?|nuclear plants?|nuclear energy|nuclear fuel|small modular reactors?|smrs?|fusion energy|nuclear development fund|clean energy|data center power)\b/i,
  /\b(?:oklo|nuscale|constellation energy|edf touts|westinghouse electric)\b/i,
  /\b(?:wildfire|bushfire|hurricane|tornado|typhoon|flooding|landslide|apartment fire|house fire|school evacuation|weather evacuation|storm blackout)\b/i,
  /\b(?:stock price|earnings report|quarterly earnings|price target|buy rating|wall street analysts|dividend yield)\b/i,
];

const MILITARY_OVERRIDE_PATTERN =
  /\b(?:warhead|nuclear weapon|nuclear strike|nuclear test|nuclear threat|icbm|ballistic|airstrike|missile|enrichment|centrifuge|uranium enrichment|plutonium|military|blast|explosion|nato|idf|irgc|pla|pentagon|kremlin|ukraine|ukrainian|russia|russian|iran|iranian|israel|israeli|taiwan|north korea|korean|pyongyang|china|chinese|troops|warship|submarine|aircraft carrier|blockade|mobilization)\b/i;

function isNoiseText(hay) {
  if (NOISE_TERMS.some((nt) => hay.includes(nt))) return true;
  if (CIVILIAN_NOISE_PATTERNS.some((re) => re.test(hay))) {
    return !MILITARY_OVERRIDE_PATTERN.test(hay);
  }
  return false;
}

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
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/<[a-z/!][^>]*$/i, " ")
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
    const isGoogleNews = sourceName.startsWith("Google News") || /news\.google\.com\/rss\//i.test(url);
    let desc = isGoogleNews
      ? ""
      : decodeCleanText(extractTag(body, "description") || extractTag(body, "summary"));
    if (sourceType === "reddit" && desc) {
      desc = desc
        .replace(/submitted by\s+\/u\/\S+[\s\S]*$/i, "")
        .replace(/\[(?:link|comments)\]/gi, "")
        .replace(/\s+/g, " ")
        .trim();
    }
    if (desc) desc = desc.slice(0, 220);
    const subSource = decodeCleanText(extractTag(body, "source"));
    let finalSource = sourceName;
    if (sourceName.startsWith("Google News") && subSource) {
      if (title.endsWith(` - ${subSource}`)) title = title.slice(0, -subSource.length - 3).trim();
      finalSource = `${subSource} (via Google News)`;
    }
    const normDesc = desc.toLowerCase();
    const normTitle = title.toLowerCase();
    const cleanDesc =
      !desc || normDesc === normTitle || (subSource && normDesc === `${normTitle} ${subSource.toLowerCase()}`)
        ? ""
        : desc;
    items.push({
      title,
      url,
      source_name: finalSource,
      source_type: sourceType,
      published_at: toIsoSafe(pubRaw),
      summary: cleanDesc,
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

function parseBlueskyJson(raw) {
  let json = null;
  try {
    json = JSON.parse(raw);
  } catch {
    return [];
  }
  const posts = Array.isArray(json?.posts) ? json.posts : [];
  const items = [];
  for (const post of posts) {
    const rec = post?.record || {};
    const handle = post?.author?.handle || "bsky";
    const text = decodeCleanText(rec?.text || "");
    if (text.length < 22) continue;
    const uri = String(post?.uri || "");
    const rkey = uri.includes("/") ? uri.split("/").pop() : "";
    const url = rkey
      ? `https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}`
      : `https://bsky.app/profile/${encodeURIComponent(handle)}`;
    items.push({
      title: text.length > 138 ? `${text.slice(0, 135)}...` : text,
      url,
      source_name: `Bluesky · @${handle}`,
      source_type: "bluesky",
      published_at: toIsoSafe(rec?.createdAt || post?.indexedAt || ""),
      summary: text.slice(0, 220),
    });
  }
  return items;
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
    if (isNoiseText(hay)) continue;

    let rawScore = 0;
    for (const [term, w] of Object.entries(ESCALATION_WEIGHTS)) {
      if (matchKeyword(hay, term)) rawScore += w;
    }
    if (Math.abs(rawScore) < 1.4) continue;

    const urlKey = it.url && it.url !== "#" ? it.url.toLowerCase() : it.title.toLowerCase();
    const normTitle = it.title
      .toLowerCase()
      .replace(/^(rt\s+@?[a-z0-9_.-]+:?\s*|forwarded from [^:]+:\s*|\[breaking\]\s*|breaking:\s*)/i, "")
      .replace(/[^a-z0-9가-힣\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const prefix = normTitle.slice(0, 60);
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
      : it.source_type === "defense" ||
          it.source_type === "telegram" ||
          it.source_type === "bluesky" ||
          it.source_type === "reddit" ||
          it.source_type === "x" ||
          it.source_type === "threads"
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
      summary: it.summary || "",
      source_name: it.source_name,
      url: it.url || "#",
      corroboration: 1,
      related_sources: [],
    });
  }

  signals.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return signals.slice(0, 45);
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

function detectLiveCrisesEdge(signals, seismicEvents) {
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const todayStr = nowIso.slice(0, 10);
  const kineticTerms = [
    "missile", "airstrike", "blockade", "nuclear", "warhead", "icbm", "ballistic",
    "invasion", "mobilization", "article 5", "carrier", "warship", "strait",
    "subsea", "sanctions", "embargo", "sabotage", "evacuation", "ordered departure", "drone",
  ];
  const rhetoricRe = /\b(?:could|might|may|would|warns?|threatens?|fears?|risks? of|speculat|opinion|editorial|commentary)\b/i;
  const confirmedRe = /\b(?:struck|strikes hit|missile hit|bombed|shelled|launched|fired at|intercepted|shot down|sunk|seized|invaded|declared war|mobilized|deployed|detonated)\b/i;
  const theaterKo = {
    "ME-HORMUZ": "중동·호르무즈",
    "EU-EAST": "동유럽·나토",
    "EA-STRAIT": "대만·인태",
    "KR-DMZ": "한반도·DMZ",
    "CYBER-GRID": "사이버·인프라",
    GLOBAL: "글로벌 위기",
  };
  const out = [];
  const seenTheaters = new Set();

  for (const ev of seismicEvents || []) {
    const mag = Number(ev.mag || 0);
    if (ev.category === "nuclear_watch" && (ev.is_explosion || (ev.is_shallow && mag >= 3.5))) {
      const th = ev.theater || "GLOBAL";
      const dateStr = String(ev.time || nowIso).slice(0, 10) || todayStr;
      out.push({
        id: `live-${dateStr}-${th.toLowerCase()}-usgs-${String(ev.id || "eq").slice(0, 8)}`,
        date: dateStr,
        theater: th,
        severity: ev.is_explosion || mag >= 4.2 ? "critical" : "high",
        short_en: `M${mag.toFixed(1)} ${String(ev.watch_site || "Watch").slice(0, 20)}`,
        short_ko: `M${mag.toFixed(1)} ${String(ev.watch_site_ko || theaterKo[th] || "핵감시").slice(0, 11)}`,
        title_en: `USGS M${mag.toFixed(1)} Shallow Seismic Alert near ${ev.watch_site || "Watch Zone"}`,
        title_ko: `USGS M${mag.toFixed(1)} 천발 지진 경보 (${ev.watch_site_ko || theaterKo[th] || "핵감시 구역"})`,
        source_name: "USGS Seismic Monitor",
        source_url: ev.url || "https://earthquake.usgs.gov/",
        corroboration: 1,
        trigger_gate: "GATE-3",
        trigger_reason_en: `USGS nuclear_watch M${mag.toFixed(1)} (depth ${ev.depth_km ?? 0} km)`,
        trigger_reason_ko: `USGS 핵감시 구역 M${mag.toFixed(1)} · 깊이 ${ev.depth_km ?? 0}km`,
        detected_at: nowIso,
        is_live: true,
      });
      seenTheaters.add(`${th}|${dateStr}`);
    }
  }

  for (const sig of signals || []) {
    if (out.length >= 6) break;
    const title = String(sig.title || "").trim();
    const summary = String(sig.summary || "").trim();
    const hay = `${title} ${summary}`.toLowerCase();
    const th = sig.theater || "GLOBAL";
    const dateStr = String(sig.timestamp || nowIso).slice(0, 10) || todayStr;
    if (seenTheaters.has(`${th}|${dateStr}`)) continue;

    const isDiplo = hay.includes("[diplomatic alert]") || hay.includes("ordered departure") || (hay.includes("level 4") && hay.includes("do not travel"));
    const isRhetoricOnly = rhetoricRe.test(hay) && !confirmedRe.test(hay);
    const hasKinetic = kineticTerms.some((kw) => matchKeyword(hay, kw));

    let gate = null;
    let reasonEn = "";
    let reasonKo = "";
    let severity = "high";

    if (isDiplo) {
      gate = "GATE-3";
      reasonEn = "Official Diplomatic Level 4 / Ordered Departure Alert";
      reasonKo = "미 국무부 4단계 여행금지 · 대사관 철수 경보";
      severity = hay.includes("ordered departure") ? "critical" : "high";
    } else if (sig.impact === "HIGH" && !isRhetoricOnly && (sig.source_type === "defense" || Number(sig.corroboration || 1) >= 2) && hasKinetic) {
      gate = "GATE-1";
      reasonEn = `HIGH impact · Official/verified kinetic signal (${sig.source_name || "Wire"})`;
      reasonKo = `고위험 · 공식/검증 실전 경보 (${sig.source_name || "외신"})`;
      severity = "critical";
    }

    if (!gate) continue;
    seenTheaters.add(`${th}|${dateStr}`);
    const shortEn = title.replace(/^\[[^\]]+\]\s*/, "").slice(0, 25);
    const thKo = theaterKo[th] || "글로벌";
    out.push({
      id: `live-${dateStr}-${th.toLowerCase()}-${String(sig.id || out.length).replace(/[^a-z0-9]/gi, "").slice(0, 8)}`,
      date: dateStr,
      theater: th,
      severity,
      short_en: shortEn.length < title.length ? `${shortEn}…` : shortEn,
      short_ko: `${thKo} 긴급속보`,
      title_en: title,
      title_ko: `[${thKo} 실시간 감지] ${title}`,
      source_name: sig.source_name || "Live Wire",
      source_url: sig.url || "#",
      corroboration: Number(sig.corroboration || 1),
      trigger_gate: gate,
      trigger_reason_en: reasonEn,
      trigger_reason_ko: reasonKo,
      detected_at: nowIso,
      is_live: true,
    });
  }
  return out;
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

  let isFresh = false;
  try {
    const urlObj = new URL(req?.url || "https://localhost/api/live-intel");
    isFresh = urlObj.searchParams.get("fresh") === "1";
  } catch {
    isFresh = false;
  }

  const rl = await checkRateLimit(req, {
    namespace: isFresh ? "live-intel-fresh" : "live-intel",
    limit: isFresh ? 5 : 30,
    windowSec: 300,
  });
  if (!rl.allowed) {
    return rateLimitedResponse(req, rl, { lang: "ko", methods: "GET, OPTIONS" });
  }

  const tasks = [
    ...FAST_RSS_FEEDS.map((f) =>
      fetchTextWithTimeout(f.url, 6000).then((xml) => parseRssOrAtom(xml, f.name, f.type, f.limit))
    ),
    ...TELEGRAM_CHANNELS.map((ch) =>
      fetchTextWithTimeout(`https://t.me/s/${ch}`, 4500).then((html) => parseTelegramHtml(html, ch))
    ),
    ...BLUESKY_QUERIES.map((q) =>
      fetchTextWithTimeout(
        `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&limit=15&sort=latest`,
        5000
      ).then((raw) => parseBlueskyJson(raw))
    ),
    ...REDDIT_FEEDS.map((rf) =>
      fetchTextWithTimeout(`https://www.reddit.com/r/${rf.sub}/new/.rss`, 5000).then((xml) =>
        parseRssOrAtom(xml, rf.name, "reddit", rf.limit)
      )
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
    (async () => {
      try {
        const socialUrl = new URL("/data/social_x.json", req?.url || "https://localhost/").toString();
        const raw = await fetchTextWithTimeout(socialUrl, 2500);
        const json = JSON.parse(raw);
        return Array.isArray(json?.items) ? json.items : [];
      } catch {
        return [];
      }
    })(),
    (async () => {
      try {
        const thUrl = new URL("/data/social_threads.json", req?.url || "https://localhost/").toString();
        const raw = await fetchTextWithTimeout(thUrl, 2500);
        const json = JSON.parse(raw);
        return Array.isArray(json?.items) ? json.items : [];
      } catch {
        return [];
      }
    })(),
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
  const platformCounts = {};
  for (const s of freshSignals) {
    const k = s.source_type || "rss";
    platformCounts[k] = (platformCounts[k] || 0) + 1;
  }
  const trendingTopics = extractTrendingTopics(freshSignals);
  const liveCrises = detectLiveCrisesEdge(freshSignals, seismicEvents);

  // Keep a 30s CDN shield even on ?fresh=1 so burst traffic cannot trigger 20+ upstream fan-outs per request
  const cacheControl = isFresh
    ? "public, s-maxage=30, stale-while-revalidate=30"
    : "public, s-maxage=60, stale-while-revalidate=30";

  return new Response(
    JSON.stringify({
      ok: true,
      updated_at: new Date().toISOString(),
      source: isFresh ? "edge-intel-fresh" : "edge-intel",
      scanned: rawArticles.length,
      platform_counts: platformCounts,
      fresh_signals: freshSignals,
      trending_topics: trendingTopics,
      seismic_events: seismicEvents,
      live_crises: liveCrises,
    }),
    {
      status: 200,
      headers: buildCorsHeaders(req, { methods: "GET, OPTIONS", cacheControl }),
    }
  );
}
