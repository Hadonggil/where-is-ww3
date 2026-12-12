"""Global defense & geopolitical think-tank report collector (RSS/Atom)."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any
from urllib.error import HTTPError, URLError
import xml.etree.ElementTree as ET

THINK_TANK_FEEDS: tuple[dict[str, str], ...] = (
    {
        "code": "CSIS",
        "name": "CSIS",
        "name_ko": "CSIS (전략국제문제연구소)",
        "host": "www.csis.org",
        "path": "/analysis/feed",
        "home": "/analysis",
        "default_theater": "GLOBAL",
    },
    {
        "code": "ISW",
        "name": "ISW",
        "name_ko": "ISW (전쟁연구소)",
        "host": "www.understandingwar.org",
        "path": "/rss.xml",
        "home": "/",
        "default_theater": "EU-EAST",
    },
    {
        "code": "RUSI",
        "name": "RUSI",
        "name_ko": "RUSI (영국 왕립합동군사연)",
        "host": "rusi.org",
        "path": "/rss/latest-publications",
        "home": "/explore-our-research/publications",
        "default_theater": "EU-EAST",
    },
    {
        "code": "RAND",
        "name": "RAND",
        "name_ko": "RAND (랜드연구소)",
        "host": "www.rand.org",
        "path": "/topics/national-security.xml",
        "home": "/topics/national-security.html",
        "default_theater": "GLOBAL",
    },
    {
        "code": "38NORTH",
        "name": "38 North",
        "name_ko": "38 North (북한 위성·핵 분석)",
        "host": "www.38north.org",
        "path": "/feed/",
        "home": "/",
        "default_theater": "KR-DMZ",
    },
    {
        "code": "ASPI",
        "name": "ASPI",
        "name_ko": "ASPI (호주 전략정책연)",
        "host": "www.aspistrategist.org.au",
        "path": "/feed/",
        "home": "/",
        "default_theater": "EA-TAIWAN",
    },
    {
        "code": "FAS",
        "name": "FAS",
        "name_ko": "FAS (미국과학자연맹·핵태세)",
        "host": "fas.org",
        "path": "/feed/",
        "home": "/initiative/status-world-nuclear-forces/",
        "default_theater": "GLOBAL",
    },
)

_THEATER_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("KR-DMZ", re.compile(r"\b(north korea|pyongyang|dprk|korean peninsula|yongbyon|punggye|kim jong)\b", re.I)),
    ("EA-TAIWAN", re.compile(r"\b(taiwan|pla|south china sea|indo-pacific|beijing|strait|aukus|japan.*defense)\b", re.I)),
    ("ME-HORMUZ", re.compile(r"\b(iran|israel|hormuz|gaza|hezbollah|houthi|red sea|middle east|syria|tehran|centcom)\b", re.I)),
    ("EU-EAST", re.compile(r"\b(ukraine|russia|nato|kremlin|donbas|black sea|baltic|poland|belarus|european defense)\b", re.I)),
    ("CYBER-SEA", re.compile(r"\b(cyber|undersea cable|subsea|satellite|space force|electronic warfare|gps jamming|grid)\b", re.I)),
)

_TOPIC_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("nuclear", re.compile(r"\b(nuclear|warhead|deterrence|icbm|plutonium|uranium|triad)\b", re.I)),
    ("missile", re.compile(r"\b(missile|hypersonic|drone|uav|air defense|artillery|strike|munition)\b", re.I)),
    ("maritime", re.compile(r"\b(naval|navy|fleet|carrier|submarine|strait|maritime|blockade)\b", re.I)),
    ("cyber", re.compile(r"\b(cyber|ai warfare|electronic warfare|space|satellite|cable)\b", re.I)),
)


def classify_report_theater(text: str, default_theater: str = "GLOBAL") -> str:
    for code, pat in _THEATER_RULES:
        if pat.search(text or ""):
            return code
    return default_theater


def classify_report_topic(text: str) -> str:
    for code, pat in _TOPIC_RULES:
        if pat.search(text or ""):
            return code
    return "strategy"


def _clean_summary(raw: str, max_len: int = 230) -> str:
    import html as _html

    clean = _html.unescape(re.sub(r"<[^>]+>", " ", raw or ""))
    clean = re.sub(r"\s+", " ", clean).strip()
    if len(clean) > max_len:
        clean = clean[: max_len - 1].rstrip() + "…"
    return clean


def fetch_think_tank_reports(
    feeds: tuple[dict[str, str], ...] = THINK_TANK_FEEDS,
    timeout: int = 8,
    per_feed_limit: int = 6,
) -> tuple[list[dict[str, Any]], list[str]]:
    import html as _html
    from urllib.parse import quote
    from sources import _http_get_text, parse_rss_xml  # local import to avoid cycle

    scheme = "https://"
    gn_host = "news.google.com"
    reports: list[dict[str, Any]] = []
    errors: list[str] = []
    seen_urls: set[str] = set()

    for feed in feeds:
        code = feed["code"]
        feed_url = f"{scheme}{feed['host']}{feed['path']}"
        parsed = []
        used_fallback = False
        try:
            raw_xml = _http_get_text(feed_url, timeout=timeout)
            parsed = parse_rss_xml(raw_xml, source_name=feed["name"], source_type="report")[:per_feed_limit]
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError, ValueError) as exc:
            errors.append(f"{code}: {exc}")

        if not parsed:
            domain = feed["host"].removeprefix("www.")
            gn_path = f"/rss/search?q={quote(f'site:{domain}')}&hl=en-US&gl=US&ceid=US:en"
            try:
                gn_xml = _http_get_text(f"{scheme}{gn_host}{gn_path}", timeout=timeout)
                parsed = parse_rss_xml(gn_xml, source_name=feed["name"], source_type="report")[:per_feed_limit]
                used_fallback = bool(parsed)
            except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError, ValueError) as exc:
                errors.append(f"{code}-gn: {exc}")

        for art in parsed:
            url = (art.url or "").strip()
            if not url or url in seen_urls:
                continue
            seen_urls.add(url)
            title_clean = _html.unescape((art.title or "").strip())
            if used_fallback:
                title_clean = re.sub(r"\s+-\s+[^-]+$", "", title_clean).strip()
            summary_clean = _clean_summary(art.summary)
            if used_fallback and summary_clean.startswith(title_clean[:24]):
                summary_clean = ""
            combined = f"{title_clean} {summary_clean}"
            item: dict[str, Any] = {
                "id": f"rep-{code.lower()}-{abs(hash(url)) % 1000000}",
                "org": code,
                "org_name": feed["name"],
                "org_name_ko": feed["name_ko"],
                "title": title_clean,
                "summary": summary_clean,
                "published_at": art.published_at,
                "theater": classify_report_theater(combined, feed["default_theater"]),
                "topic": classify_report_topic(combined),
                "url": url,
            }
            if used_fallback:
                item["fallback_via"] = "google_news_rss"
            reports.append(item)

    reports.sort(key=lambda r: r.get("published_at") or "", reverse=True)
    return reports[:42], errors


def get_mock_think_tank_reports() -> list[dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return [
        {
            "id": "ref-rep-csis-1",
            "org": "CSIS",
            "org_name": "CSIS",
            "org_name_ko": "CSIS (전략국제문제연구소)",
            "title": "Missile Defense & Deterrence Posture Across Multi-Theater Flashpoints",
            "summary": "Assessment of integrated air-and-missile defense stockpiles, maritime chokepoint resilience, and allied escalation management.",
            "published_at": now_iso,
            "theater": "EA-TAIWAN",
            "topic": "missile",
            "url": "https://www.csis.org/analysis",
        },
        {
            "id": "ref-rep-isw-1",
            "org": "ISW",
            "org_name": "ISW",
            "org_name_ko": "ISW (전쟁연구소)",
            "title": "Russian Offensive Campaign & NATO Eastern Flank Force Posture Assessment",
            "summary": "Daily operational mapping of force regeneration, long-range strike tempo, and deterrence signaling along NATO borders.",
            "published_at": now_iso,
            "theater": "EU-EAST",
            "topic": "strategy",
            "url": "https://www.understandingwar.org/",
        },
        {
            "id": "ref-rep-38north-1",
            "org": "38NORTH",
            "org_name": "38 North",
            "org_name_ko": "38 North (북한 위성·핵 분석)",
            "title": "Commercial Satellite Imagery Review: Yongbyon & Strategic Missile Facilities",
            "summary": "High-resolution satellite imagery tracks reactor cooling activity and launch-support logistics across northern sites.",
            "published_at": now_iso,
            "theater": "KR-DMZ",
            "topic": "nuclear",
            "url": "https://www.38north.org/",
        },
        {
            "id": "ref-rep-rusi-1",
            "org": "RUSI",
            "org_name": "RUSI",
            "org_name_ko": "RUSI (영국 왕립합동군사연)",
            "title": "Maritime Chokepoints, Drone Swarms & Defense Industrial Surge Capacity",
            "summary": "Evaluation of Red Sea and Hormuz naval attrition economics alongside European artillery and interceptor production ramps.",
            "published_at": now_iso,
            "theater": "ME-HORMUZ",
            "topic": "maritime",
            "url": "https://rusi.org/explore-our-research/publications",
        },
        {
            "id": "ref-rep-rand-1",
            "org": "RAND",
            "org_name": "RAND",
            "org_name_ko": "RAND (랜드연구소)",
            "title": "Great-Power Escalation Management & Conventional-Nuclear Thresholds",
            "summary": "Wargaming insights on escalation ladders, signaling miscalculations, and allied crisis-stability guardrails.",
            "published_at": now_iso,
            "theater": "GLOBAL",
            "topic": "nuclear",
            "url": "https://www.rand.org/topics/national-security.html",
        },
        {
            "id": "ref-rep-aspi-1",
            "org": "ASPI",
            "org_name": "ASPI",
            "org_name_ko": "ASPI (호주 전략정책연)",
            "title": "Indo-Pacific Subsea Cable Resilience & Gray-Zone Maritime Deterrence",
            "summary": "Strategic review of critical seabed communications, Taiwan Strait gray-zone pressure, and regional cyber defense.",
            "published_at": now_iso,
            "theater": "CYBER-SEA",
            "topic": "cyber",
            "url": "https://www.aspistrategist.org.au/",
        },
        {
            "id": "ref-rep-fas-1",
            "org": "FAS",
            "org_name": "FAS",
            "org_name_ko": "FAS (미국과학자연맹·핵태세)",
            "title": "Status of World Nuclear Forces & Strategic Modernization Tracker",
            "summary": "Updated inventory estimates of deployed warheads, dual-capable delivery systems, and strategic nuclear alert postures.",
            "published_at": now_iso,
            "theater": "GLOBAL",
            "topic": "nuclear",
            "url": "https://fas.org/initiative/status-world-nuclear-forces/",
        },
    ]
