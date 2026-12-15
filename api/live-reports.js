export const config = {
  runtime: "edge",
};

const THINK_TANK_FEEDS = [
  {
    code: "CSIS",
    name: "CSIS",
    name_ko: "CSIS (전략국제문제연구소)",
    host: "www.csis.org",
    path: "/analysis/feed",
    default_theater: "GLOBAL",
  },
  {
    code: "ISW",
    name: "ISW",
    name_ko: "ISW (전쟁연구소)",
    host: "www.understandingwar.org",
    path: "/rss.xml",
    default_theater: "EU-EAST",
  },
  {
    code: "RUSI",
    name: "RUSI",
    name_ko: "RUSI (영국 왕립합동군사연)",
    host: "rusi.org",
    path: "/rss/latest-publications",
    default_theater: "EU-EAST",
  },
  {
    code: "RAND",
    name: "RAND",
    name_ko: "RAND (랜드연구소)",
    host: "www.rand.org",
    path: "/topics/national-security.xml",
    default_theater: "GLOBAL",
  },
  {
    code: "38NORTH",
    name: "38 North",
    name_ko: "38 North (북한 위성·핵 분석)",
    host: "www.38north.org",
    path: "/feed/",
    default_theater: "KR-DMZ",
  },
  {
    code: "ASPI",
    name: "ASPI",
    name_ko: "ASPI (호주 전략정책연)",
    host: "www.aspistrategist.org.au",
    path: "/feed/",
    default_theater: "EA-TAIWAN",
  },
  {
    code: "FAS",
    name: "FAS",
    name_ko: "FAS (미국과학자연맹·핵태세)",
    host: "fas.org",
    path: "/feed/",
    default_theater: "GLOBAL",
  },
];

const THEATER_RULES = [
  ["KR-DMZ", /\b(north korea|pyongyang|dprk|korean peninsula|yongbyon|punggye|kim jong)\b/i],
  ["EA-TAIWAN", /\b(taiwan|pla|south china sea|indo-pacific|beijing|strait|aukus|japan.*defense)\b/i],
  ["ME-HORMUZ", /\b(iran|israel|hormuz|gaza|hezbollah|houthi|red sea|middle east|syria|tehran|centcom)\b/i],
  ["EU-EAST", /\b(ukraine|russia|nato|kremlin|donbas|black sea|baltic|poland|belarus|european defense)\b/i],
  ["CYBER-SEA", /\b(cyber|undersea cable|subsea|satellite|space force|electronic warfare|gps jamming|grid)\b/i],
];

const TOPIC_RULES = [
  ["nuclear", /\b(nuclear|warhead|deterrence|icbm|plutonium|uranium|triad)\b/i],
  ["missile", /\b(missile|hypersonic|drone|uav|air defense|artillery|strike|munition)\b/i],
  ["maritime", /\b(naval|navy|fleet|carrier|submarine|strait|maritime|blockade)\b/i],
  ["cyber", /\b(cyber|ai warfare|electronic warfare|space|satellite|cable)\b/i],
];

const NON_REPORT_RE = /\b(cart|bookstore|checkout|subscribe|newsletter signup|log ?in|sign ?in|my account|privacy policy|terms of (use|service)|cookie policy)\b/i;

function decodeCleanText(raw) {
  return String(raw || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/<[a-z][^>]*$/i, "")
    .replace(/\s*The post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i, "")
    .replace(/\s*\[\u2026\]|\s*\[\.\.\.\]/g, "…")
    .replace(/\s+/g, " ")
    .trim();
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

function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 1000000;
}

function classifyTheater(text, defaultTheater = "GLOBAL") {
  for (const [code, re] of THEATER_RULES) {
    if (re.test(text || "")) return code;
  }
  return defaultTheater;
}

function classifyTopic(text) {
  for (const [code, re] of TOPIC_RULES) {
    if (re.test(text || "")) return code;
  }
  return "strategy";
}

function parseFeedReports(xml, feed, limit = 6) {
  const entries = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)];
  const items = [];
  for (const m of entries.slice(0, limit)) {
    const body = m[1];
    const title = decodeCleanText(extractTag(body, "title"));
    if (!title) continue;
    let url = decodeCleanText(extractTag(body, "link"));
    if (!url || !/^https?:\/\//i.test(url)) {
      const hrefM = body.match(/<link[^>]+href=["'](https?:\/\/[^"']+)["']/i);
      url = hrefM ? hrefM[1] : "";
    }
    if (!url) continue;
    const pubRaw =
      extractTag(body, "pubDate") || extractTag(body, "published") || extractTag(body, "updated");
    let summary = decodeCleanText(
      extractTag(body, "description") || extractTag(body, "summary")
    );
    if (summary.length > 230) summary = `${summary.slice(0, 229).trimEnd()}…`;
    const combined = `${title} ${summary}`;
    items.push({
      id: `rep-${feed.code.toLowerCase()}-${simpleHash(url)}`,
      org: feed.code,
      org_name: feed.name,
      org_name_ko: feed.name_ko,
      title,
      summary,
      published_at: toIsoSafe(pubRaw),
      theater: classifyTheater(combined, feed.default_theater),
      topic: classifyTopic(combined),
      url,
    });
  }
  return items;
}

async function fetchTextWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; WhereIsWW3-ReportsEdge/1.0)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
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
    const urlObj = new URL(req?.url || "https://localhost/api/live-reports");
    isFresh = urlObj.searchParams.get("fresh") === "1";
  } catch {
    isFresh = false;
  }

  const settled = await Promise.allSettled(
    THINK_TANK_FEEDS.map(async (feed) => {
      try {
        const xml = await fetchTextWithTimeout(`https://${feed.host}${feed.path}`, 6500);
        const direct = parseFeedReports(xml, feed, 6);
        if (direct.length > 0) return direct;
      } catch {
        // Fall through to Google News site: RSS fallback
      }
      const domain = feed.host.replace(/^www\./, "");
      const gnUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`site:${domain}`)}&hl=en-US&gl=US&ceid=US:en`;
      const gnXml = await fetchTextWithTimeout(gnUrl, 6500);
      return parseFeedReports(gnXml, feed, 10)
        .map((item) => {
          const cleanTitle = item.title
            .replace(/\s+-\s+[^-]+$/, "")
            .replace(/\s+-\s+[^-]+$/, (m) => (m.toLowerCase().includes(feed.name.toLowerCase()) ? "" : m))
            .trim();
          return {
            ...item,
            title: cleanTitle,
            summary: "",
            fallback_via: "google_news_rss",
          };
        })
        .filter((item) => item.title && !NON_REPORT_RE.test(`${item.title} ${item.url}`)) 
        .slice(0, 6);
    })
  );

  const reports = [];
  const errors = [];
  const seenUrls = new Set();

  settled.forEach((res, idx) => {
    const feed = THINK_TANK_FEEDS[idx];
    if (res.status === "fulfilled" && Array.isArray(res.value)) {
      for (const item of res.value) {
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);
        reports.push(item);
      }
    } else {
      const msg = res.status === "rejected" ? String(res.reason?.message || res.reason) : "empty";
      errors.push(`${feed.code}: ${msg}`);
    }
  });

  reports.sort((a, b) => String(b.published_at || "").localeCompare(String(a.published_at || "")));
  const capped = reports.slice(0, 42);

  return new Response(
    JSON.stringify({
      ok: capped.length > 0,
      updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      source: "think-tank-rss",
      count: capped.length,
      errors,
      reports: capped,
    }),
    {
      status: capped.length > 0 ? 200 : 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": isFresh
          ? "public, s-maxage=30, stale-while-revalidate=30"
          : "public, s-maxage=900, stale-while-revalidate=300",
      },
    }
  );
}
