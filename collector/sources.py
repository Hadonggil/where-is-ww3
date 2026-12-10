"""Global multi-channel source adapters for WHERE IS WW3? (pure Python stdlib, parallel I/O)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import html
import json
import math
import os
import re
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


USER_AGENT = "Mozilla/5.0 (compatible; WhereIsWW3-Collector/3.0; +https://github.com/where-is-ww3)"

# 1. Global Wire & World News RSS (CH-01)
DEFAULT_WIRE_FEEDS: tuple[tuple[str, str], ...] = (
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("The Guardian World", "https://www.theguardian.com/world/rss"),
    ("France 24", "https://www.france24.com/en/rss"),
    ("NPR World", "https://feeds.npr.org/1004/rss.xml"),
    (
        "DW World",
        "https://rss.dw.com/xml/rss-en-world",
    ),
    (
        "Google News · Middle East",
        "https://news.google.com/rss/search?q=(Hormuz+OR+Iran+missile+OR+Red+Sea+OR+Israel+strike)+when:3d&hl=en-US&gl=US&ceid=US:en",
    ),
    (
        "Google News · Europe/NATO",
        "https://news.google.com/rss/search?q=(Ukraine+missile+OR+NATO+Russia+OR+drone+strike)+when:3d&hl=en-US&gl=US&ceid=US:en",
    ),
    (
        "Google News · Indo-Pacific",
        "https://news.google.com/rss/search?q=(Taiwan+Strait+PLA+OR+South+China+Sea+OR+North+Korea+missile)+when:3d&hl=en-US&gl=US&ceid=US:en",
    ),
    (
        "Google News · Strategic/Cyber",
        "https://news.google.com/rss/search?q=(cyberattack+grid+OR+undersea+cable+sabotage+OR+nuclear+deterrence)+when:3d&hl=en-US&gl=US&ceid=US:en",
    ),
)

# 2. Specialist Military & Defense Intelligence RSS (CH-03 / CH-01)
DEFAULT_DEFENSE_FEEDS: tuple[tuple[str, str], ...] = (
    ("Defense News", "https://www.defensenews.com/arc/outboundfeeds/rss/?outputType=xml"),
    ("Breaking Defense", "https://breakingdefense.com/feed/"),
    ("USNI News", "https://news.usni.org/feed"),
    ("The War Zone", "https://www.twz.com/feed"),
    ("Naval News", "https://www.navalnews.com/feed/"),
)

# 3. YouTube Global Broadcast & Defense Channels (CH-04)
DEFAULT_YOUTUBE_CHANNELS: tuple[tuple[str, str], ...] = (
    ("YouTube · Al Jazeera", "UCNye-wNBqNL5ZzHSJj3l8Bg"),
    ("YouTube · BBC News", "UC16niRr50-MSBwiO3YDb3RA"),
    ("YouTube · DW News", "UCknLrEdhRCp1aegoMqRaCZg"),
    ("YouTube · France 24", "UCQfwfsi5VrQ8yKZ-UWmAEFg"),
    ("YouTube · Sky News", "UCoMdktPbSTixAyNGwb-UYkQ"),
)

# 4. Telegram Public OSINT Channels (CH-03)
DEFAULT_TELEGRAM_CHANNELS: tuple[str, ...] = (
    "osintdefender",
    "AuroraIntel",
    "liveuamap",
    "clashreport",
    "warmonitors",
)

# 5. Google Trends Daily Surge RSS (CH-04)
DEFAULT_TRENDS_GEOS: tuple[str, ...] = ("US", "GB", "DE", "KR", "JP", "TW")

BREAKING_1H_WIRE_FEEDS: tuple[tuple[str, str], ...] = (
    (
        "Google News · Breaking 1H",
        "https://news.google.com/rss/search?q=(missile+OR+airstrike+OR+blockade+OR+nuclear+OR+NATO+OR+warship+OR+evacuation)+when:1h&hl=en-US&gl=US&ceid=US:en",
    ),
)

STATE_DEPT_ADVISORIES_URL = "https://travel.state.gov/_res/rss/TAsTWs.xml"

DIPLOMATIC_FLASHPOINT_COUNTRIES: tuple[str, ...] = (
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
)

HN_CYBER_ALGOLIA_URL = (
    "https://hn.algolia.com/api/v1/search_by_date"
    "?query=cyberattack%20OR%20subsea%20cable%20OR%20power%20grid%20OR%20telecom%20outage"
    "&tags=story&numericFilters=points%3E15&hitsPerPage=8"
)

GDELT_DOC_URL = (
    "https://api.gdeltproject.org/api/v2/doc/doc"
    "?query=(escalation%20OR%20missile%20OR%20blockade%20OR%20nuclear%20OR%20airstrike)"
    "%20sourcelang:eng&mode=ArtList&maxrecords=25&format=json&timespan=24h"
)

GDELT_FALLBACK_WIRE_RSS = (
    "https://news.google.com/rss/search"
    "?q=(Reuters+OR+AP)+AND+(military+OR+missile+OR+ceasefire+OR+sanctions+OR+warship)+when:2d"
    "&hl=en-US&gl=US&ceid=US:en"
)

# 6. Global War-Risk Market Telemetry (CH-02: Energy, Food Futures, FX, Safe Havens, Crypto, Volatility)
MARKET_SYMBOLS: tuple[tuple[str, str], ...] = (
    ("BZ=F", "Brent Crude Oil"),
    ("CL=F", "WTI Crude Oil"),
    ("NG=F", "Natural Gas Futures"),
    ("ZW=F", "Wheat Futures (CBOT)"),
    ("ZC=F", "Corn Futures (CBOT)"),
    ("DBA", "Agri Food Futures ETF"),
    ("GC=F", "Gold Futures"),
    ("PAXG-USD", "Weekend War Gold (PAXG 24/7)"),
    ("DX-Y.NYB", "US Dollar Index (DXY)"),
    ("KRW=X", "USD/KRW Exchange Rate"),
    ("ITA", "US Aerospace & Defense ETF"),
    ("BTC-USD", "Bitcoin (24/7 Liquidity)"),
    ("^VIX", "CBOE Volatility Index"),
)

MARKET_META: dict[str, dict[str, str]] = {
    "BZ=F": {
        "label_ko": "브렌트유 선물",
        "category": "energy",
        "unit": "usd",
        "theater": "ME-HORMUZ",
        "war_signal_en": "Pricing Strait of Hormuz & Red Sea maritime oil transit risk.",
        "war_signal_ko": "호르무즈·홍해 해상 원유 봉쇄 및 중동 전선 확전 프리미엄 반영.",
    },
    "CL=F": {
        "label_ko": "WTI 서부텍사스유",
        "category": "energy",
        "unit": "usd",
        "theater": "ME-HORMUZ",
        "war_signal_en": "Acute physical crude supply tightness & refinery war premium.",
        "war_signal_ko": "실물 원유 수급 타이트 및 단기 공급 충격 압력 반영.",
    },
    "NG=F": {
        "label_ko": "천연가스 선물",
        "category": "energy",
        "unit": "usd",
        "theater": "EU-EAST",
        "war_signal_en": "European pipeline, LNG chokepoint & power-grid winter weaponization.",
        "war_signal_ko": "유럽 파이프라인·해저 인프라 및 LNG 에너지 무기화 위험 반영.",
    },
    "ZW=F": {
        "label_ko": "소맥(밀) 선물",
        "category": "food",
        "unit": "cents",
        "theater": "EU-EAST",
        "war_signal_en": "Black Sea grain corridor disruption & wartime staple food inflation.",
        "war_signal_ko": "흑해 곡물 항로 봉쇄·전쟁 식량 안보 및 글로벌 식량 인플레이션 선행 지표.",
    },
    "ZC=F": {
        "label_ko": "옥수수 선물",
        "category": "food",
        "unit": "cents",
        "theater": "EU-EAST",
        "war_signal_en": "Grain supply-chain squeeze & global food reserve stress.",
        "war_signal_ko": "곡물·사료 공급망 경색 및 글로벌 식량 비축 수요 확대 지표.",
    },
    "DBA": {
        "label_ko": "글로벌 농산물 지수 ETF",
        "category": "food",
        "unit": "usd",
        "theater": "GLOBAL",
        "war_signal_en": "Broad agricultural commodity hoarding & shipping insurance inflation.",
        "war_signal_ko": "밀·대두·설탕 등 종합 농산물 선물 및 해상 식량 조달 물가 지표.",
    },
    "GC=F": {
        "label_ko": "금(Gold) 선물",
        "category": "safe_haven",
        "unit": "usd",
        "theater": "GLOBAL",
        "war_signal_en": "Sovereign reserve flight & kinetic escalation safe-haven demand.",
        "war_signal_ko": "각국 중앙은행 및 자본의 대표적 지정학 안전자산 피신 지표.",
    },
    "PAXG-USD": {
        "label_ko": "주말 24/7 전쟁 금 (PAXG)",
        "category": "safe_haven",
        "unit": "usd",
        "theater": "GLOBAL",
        "war_signal_en": "24/7 physical-gold token pricing weekend & overnight war shocks while NYMEX is closed.",
        "war_signal_ko": "뉴욕 선물 휴장(주말·심야) 중 기습 공습 발생 시 실시간 전쟁 금 프리미엄을 반영하는 24시간 지표.",
    },
    "DX-Y.NYB": {
        "label_ko": "미국 달러 지수 (DXY)",
        "category": "currency",
        "unit": "index",
        "theater": "GLOBAL",
        "war_signal_en": "Global USD funding squeeze & flight from regional EM currencies.",
        "war_signal_ko": "위기 시 글로벌 자금이 신흥국 통화에서 기축통화(달러)로 도피하는 강도 측정.",
    },
    "KRW=X": {
        "label_ko": "원/달러 환율",
        "category": "currency",
        "unit": "krw",
        "theater": "KR-DMZ",
        "war_signal_en": "Korean Peninsula & East Asia geopolitical capital outflow gauge.",
        "war_signal_ko": "한반도·동북아 안보 리스크 및 한국 시장 외환 경계 심리를 즉각 반영.",
    },
    "ITA": {
        "label_ko": "미국 방산·항공우주 ETF",
        "category": "defense",
        "unit": "usd",
        "theater": "GLOBAL",
        "war_signal_en": "Rearmament order backlog & NATO/Indo-Pacific weapons spending.",
        "war_signal_ko": "전 세계 재무장·탄약 발주 및 방위산업 수주 기대감 반영.",
    },
    "BTC-USD": {
        "label_ko": "비트코인 (24/7 유동성)",
        "category": "crypto",
        "unit": "usd",
        "theater": "GLOBAL",
        "war_signal_en": "24/7 weekend/after-hours crisis liquidation or cross-border flight.",
        "war_signal_ko": "정규 시장 휴장(주말·야간) 중 지정학 충격 시 즉각 반응하는 24시간 유동성·자본도피 지표.",
    },
    "^VIX": {
        "label_ko": "CBOE 공포지수 (VIX)",
        "category": "volatility",
        "unit": "index",
        "theater": "GLOBAL",
        "war_signal_en": "Institutional tail-risk hedging & equity crash protection demand.",
        "war_signal_ko": "기관 투자자들의 테일 리스크(전면전·금융쇼크) 헤지 비용 측정.",
    },
}


@dataclass(frozen=True)
class ArticleSignal:
    title: str
    url: str
    source_name: str
    published_at: str
    source_type: str  # "rss" | "defense" | "gdelt" | "youtube" | "telegram" | "trends" | "reddit"
    summary: str = ""
    traffic_hint: int = 0


@dataclass(frozen=True)
class MarketQuote:
    symbol: str
    label: str
    price: float
    prev_close: float
    pct_change: float
    category: str = "macro"
    sparkline: tuple[float, ...] = ()


def _http_get_text(url: str, timeout: int = 8, headers: dict[str, str] | None = None) -> str:
    req_headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if headers:
        req_headers.update(headers)
    req = Request(url, headers=req_headers)
    with urlopen(req, timeout=timeout) as resp:
        charset = resp.headers.get_content_charset() or "utf-8"
        return resp.read().decode(charset, errors="replace")


def _normalize_iso(raw_date: str | None) -> str:
    if not raw_date:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    text = raw_date.strip()
    try:
        dt = parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, ValueError):
        pass

    for fmt in ("%Y%m%dT%H%M:%SZ", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z", "%Y-%m-%dT%H:%M:%S.%fZ"):
        try:
            dt = datetime.strptime(text, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            continue
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        pass
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _strip_tag(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _clean_text(text: str) -> str:
    unescaped = html.unescape(text)
    without_tags = re.sub(r"<[^>]+>", " ", unescaped)
    return re.sub(r"\s+", " ", without_tags).strip()


def parse_rss_xml(
    xml_text: str,
    source_name: str,
    source_type: str = "rss",
) -> list[ArticleSignal]:
    root = ET.fromstring(xml_text)
    items: list[ArticleSignal] = []

    for node in root.iter():
        tag = _strip_tag(node.tag)
        if tag not in ("item", "entry"):
            continue

        title = ""
        link = "#"
        pub_date = ""
        summary = ""
        sub_source = ""

        for child in node:
            cname = _strip_tag(child.tag)
            ctext = (child.text or "").strip()
            if cname == "title" and ctext:
                title = ctext
            elif cname == "link":
                href = child.attrib.get("href")
                link = href.strip() if href else (ctext or link)
            elif cname in ("pubDate", "published", "updated") and ctext and not pub_date:
                pub_date = ctext
            elif cname in ("description", "summary") and ctext and not summary:
                summary = ctext
            elif cname == "source" and ctext and not sub_source:
                sub_source = _clean_text(ctext)
            elif cname == "group":
                for gchild in child:
                    if _strip_tag(gchild.tag) == "description" and (gchild.text or "").strip() and not summary:
                        summary = (gchild.text or "").strip()

        if title:
            clean_title = _clean_text(title)
            effective_source = source_name
            if source_name.startswith("Google News") and sub_source:
                suffix = f" - {sub_source}"
                if clean_title.endswith(suffix):
                    clean_title = clean_title[: -len(suffix)].strip()
                effective_source = f"{sub_source} (via Google News)"

            clean_summary = _clean_text(summary)[:240]
            if clean_summary == clean_title:
                clean_summary = ""

            items.append(
                ArticleSignal(
                    title=clean_title,
                    url=link,
                    source_name=effective_source,
                    published_at=_normalize_iso(pub_date),
                    source_type=source_type,
                    summary=clean_summary,
                )
            )
    return items


def parse_trends_rss_xml(xml_text: str, geo: str) -> list[ArticleSignal]:
    root = ET.fromstring(xml_text)
    items: list[ArticleSignal] = []

    for node in root.iter():
        if _strip_tag(node.tag) != "item":
            continue
        keyword = ""
        pub_date = ""
        traffic_num = 0
        news_title = ""
        news_url = f"https://trends.google.com/trending?geo={geo}"

        for child in node:
            cname = _strip_tag(child.tag)
            ctext = (child.text or "").strip()
            if cname == "title" and ctext:
                keyword = _clean_text(ctext)
            elif cname == "pubDate" and ctext:
                pub_date = ctext
            elif cname == "approx_traffic" and ctext:
                digits = re.sub(r"[^0-9]", "", ctext)
                traffic_num = int(digits) if digits else 0
            elif cname == "news_item":
                for sub in child:
                    sname = _strip_tag(sub.tag)
                    stext = (sub.text or "").strip()
                    if sname == "news_item_title" and stext and not news_title:
                        news_title = _clean_text(stext)
                    elif sname == "news_item_url" and stext and news_url.startswith("https://trends."):
                        news_url = stext

        if keyword:
            display_title = (
                f"[Search Surge {geo} · {traffic_num:,}+] {keyword}"
                if traffic_num
                else f"[Search Surge {geo}] {keyword}"
            )
            items.append(
                ArticleSignal(
                    title=display_title,
                    url=news_url,
                    source_name=f"Google Trends ({geo})",
                    published_at=_normalize_iso(pub_date),
                    source_type="trends",
                    summary=news_title[:240] if news_title else f"Trending search spike in {geo}",
                    traffic_hint=traffic_num,
                )
            )
    return items


def parse_telegram_preview_html(html_text: str, channel: str) -> list[ArticleSignal]:
    """Extract recent posts from public t.me/s/<channel> preview HTML."""
    blocks = re.split(r'(?=<div class="tgme_widget_message_wrap)', html_text)
    items: list[ArticleSignal] = []

    for block in blocks:
        if "tgme_widget_message_text" not in block:
            continue
        post_match = re.search(r'data-post="([^"]+)"', block)
        msg_match = re.search(
            r'class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>',
            block,
            re.S,
        )
        dt_match = re.search(r'datetime="([^"]+)"', block)
        if not msg_match:
            continue

        cleaned = _clean_text(msg_match.group(1))
        if len(cleaned) < 22:
            continue

        post_id = post_match.group(1) if post_match else channel
        url = f"https://t.me/{post_id}"
        title = cleaned[:135] + ("..." if len(cleaned) > 135 else "")
        items.append(
            ArticleSignal(
                title=title,
                url=url,
                source_name=f"Telegram · @{channel}",
                published_at=_normalize_iso(dt_match.group(1) if dt_match else None),
                source_type="telegram",
                summary=cleaned[:240] if len(cleaned) > 135 else "Public OSINT Telegram dispatch.",
            )
        )
    return items[-12:]


def _run_parallel(
    tasks: list[tuple[str, Callable[[], list[ArticleSignal]]]],
    max_workers: int = 10,
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        future_map = {pool.submit(fn): label for label, fn in tasks}
        for fut in as_completed(future_map):
            label = future_map[fut]
            try:
                collected.extend(fut.result())
            except Exception as exc:  # noqa: BLE001
                errors.append(f"{label}: {exc}")
    return collected, errors


def fetch_rss_feeds(
    feeds: tuple[tuple[str, str], ...] = DEFAULT_WIRE_FEEDS,
    timeout: int = 8,
    source_type: str = "rss",
    per_feed_limit: int = 20,
) -> tuple[list[ArticleSignal], list[str]]:
    tasks: list[tuple[str, Callable[[], list[ArticleSignal]]]] = []
    for name, url in feeds:
        tasks.append(
            (
                f"RSS[{name}]",
                lambda n=name, u=url: parse_rss_xml(
                    _http_get_text(u, timeout=timeout), source_name=n, source_type=source_type
                )[:per_feed_limit],
            )
        )
    return _run_parallel(tasks)


def fetch_defense_feeds(
    feeds: tuple[tuple[str, str], ...] = DEFAULT_DEFENSE_FEEDS, timeout: int = 8
) -> tuple[list[ArticleSignal], list[str]]:
    return fetch_rss_feeds(feeds=feeds, timeout=timeout, source_type="defense", per_feed_limit=18)


def fetch_youtube_feeds(
    channels: tuple[tuple[str, str], ...] = DEFAULT_YOUTUBE_CHANNELS, timeout: int = 8
) -> tuple[list[ArticleSignal], list[str]]:
    tasks: list[tuple[str, Callable[[], list[ArticleSignal]]]] = []
    for name, channel_id in channels:
        url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
        tasks.append(
            (
                f"YouTube[{name}]",
                lambda n=name, u=url: parse_rss_xml(
                    _http_get_text(u, timeout=timeout), source_name=n, source_type="youtube"
                )[:10],
            )
        )
    return _run_parallel(tasks)


def fetch_google_trends(
    geos: tuple[str, ...] = DEFAULT_TRENDS_GEOS, timeout: int = 8
) -> tuple[list[ArticleSignal], list[str]]:
    tasks: list[tuple[str, Callable[[], list[ArticleSignal]]]] = []
    for geo in geos:
        url = f"https://trends.google.com/trending/rss?geo={geo}"
        tasks.append(
            (
                f"Trends[{geo}]",
                lambda g=geo, u=url: parse_trends_rss_xml(_http_get_text(u, timeout=timeout), geo=g)[:20],
            )
        )
    return _run_parallel(tasks, max_workers=min(6, len(geos)))


def parse_diplomatic_advisories_xml(xml_text: str) -> list[ArticleSignal]:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%dT%H:%M:%SZ")
    items = parse_rss_xml(xml_text, source_name="US State Dept · Diplomatic Alert", source_type="defense")
    results: list[ArticleSignal] = []
    severity_terms = ("level 4", "do not travel", "ordered departure", "authorized departure", "evacuat")
    for it in items:
        if it.published_at and it.published_at < cutoff:
            continue
        hay = f"{it.title} {it.summary}".lower()
        if not any(term in hay for term in severity_terms):
            continue
        if not any(country in hay for country in DIPLOMATIC_FLASHPOINT_COUNTRIES):
            continue
        results.append(
            ArticleSignal(
                title=f"[Diplomatic Alert] {it.title}",
                url=it.url,
                source_name="US State Dept · Diplomatic Alert",
                published_at=it.published_at,
                source_type="defense",
                summary=it.summary or "Official consular Level 4 / evacuation security warning.",
            )
        )
    return results


def fetch_diplomatic_advisories(timeout: int = 8) -> tuple[list[ArticleSignal], list[str]]:
    try:
        xml_text = _http_get_text(STATE_DEPT_ADVISORIES_URL, timeout=timeout)
        return parse_diplomatic_advisories_xml(xml_text), []
    except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as exc:
        return [], [f"DiplomaticRSS: {exc}"]


def parse_hn_algolia_cyber(payload: dict[str, Any]) -> list[ArticleSignal]:
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=72)).strftime("%Y-%m-%dT%H:%M:%SZ")
    results: list[ArticleSignal] = []
    for hit in payload.get("hits") or []:
        pts = int(hit.get("points") or 0)
        if pts < 15:
            continue
        title = _clean_text(str(hit.get("title") or ""))
        if not title:
            continue
        iso = _normalize_iso(hit.get("created_at"))
        if iso < cutoff:
            continue
        url = str(hit.get("url") or "").strip()
        if not url and hit.get("objectID"):
            url = f"https://news.ycombinator.com/item?id={hit['objectID']}"
        results.append(
            ArticleSignal(
                title=title,
                url=url or "#",
                source_name="HN Tech/Infra OSINT",
                published_at=iso,
                source_type="defense",
                summary=f"Hacker News ({pts} pts) · Real-time subsea cable, power grid & cyber signal",
            )
        )
    return results


def fetch_hn_cyber_incidents(timeout: int = 6) -> tuple[list[ArticleSignal], list[str]]:
    try:
        raw = _http_get_text(HN_CYBER_ALGOLIA_URL, timeout=timeout, headers={"Accept": "application/json"})
        return parse_hn_algolia_cyber(json.loads(raw)), []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
        return [], [f"HNCyber: {exc}"]


def fetch_telegram_osint(
    channels: tuple[str, ...] = DEFAULT_TELEGRAM_CHANNELS, timeout: int = 8
) -> tuple[list[ArticleSignal], list[str]]:
    tasks: list[tuple[str, Callable[[], list[ArticleSignal]]]] = []
    for channel in channels:
        url = f"https://t.me/s/{channel}"
        tasks.append(
            (
                f"Telegram[@{channel}]",
                lambda ch=channel, u=url: parse_telegram_preview_html(
                    _http_get_text(u, timeout=timeout), channel=ch
                ),
            )
        )
    return _run_parallel(tasks, max_workers=5)


def fetch_reddit_optional(timeout: int = 8) -> tuple[list[ArticleSignal], list[str]]:
    """Optional Reddit OAuth adapter; skipped cleanly when credentials are unset."""
    client_id = os.environ.get("REDDIT_CLIENT_ID", "").strip()
    client_secret = os.environ.get("REDDIT_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        return [], []

    try:
        import base64

        creds = base64.b64encode(f"{client_id}:{client_secret}".encode("utf-8")).decode("ascii")
        token_req = Request(
            "https://www.reddit.com/api/v1/access_token",
            data=urlencode({"grant_type": "client_credentials"}).encode("utf-8"),
            headers={
                "Authorization": f"Basic {creds}",
                "User-Agent": "WhereIsWW3-Collector/3.0",
            },
        )
        with urlopen(token_req, timeout=timeout) as resp:
            token_data = json.loads(resp.read().decode("utf-8"))
        access_token = token_data.get("access_token")
        if not access_token:
            return [], ["Reddit: missing access_token"]

        results: list[ArticleSignal] = []
        for sub in ("worldnews", "CredibleDefense", "geopolitics"):
            raw = _http_get_text(
                f"https://oauth.reddit.com/r/{sub}/hot?limit=15",
                timeout=timeout,
                headers={"Authorization": f"Bearer {access_token}"},
            )
            listing = json.loads(raw)
            for child in (listing.get("data") or {}).get("children") or []:
                post = child.get("data") or {}
                title = _clean_text(post.get("title") or "")
                if not title:
                    continue
                created = datetime.fromtimestamp(float(post.get("created_utc") or 0), tz=timezone.utc)
                results.append(
                    ArticleSignal(
                        title=title,
                        url=f"https://www.reddit.com{post.get('permalink', '')}",
                        source_name=f"Reddit · r/{sub}",
                        published_at=created.strftime("%Y-%m-%dT%H:%M:%SZ"),
                        source_type="reddit",
                        summary=f"Upvotes {post.get('score', 0)} · Comments {post.get('num_comments', 0)}",
                    )
                )
        return results, []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError, OSError) as exc:
        return [], [f"Reddit: {exc}"]


def fetch_gdelt_articles(timeout: int = 5) -> tuple[list[ArticleSignal], list[str]]:
    try:
        raw = _http_get_text(GDELT_DOC_URL, timeout=timeout)
        payload = json.loads(raw)
        articles = payload.get("articles") or []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        try:
            fallback_raw = _http_get_text(GDELT_FALLBACK_WIRE_RSS, timeout=timeout)
            fallback_signals = parse_rss_xml(
                fallback_raw, source_name="Global Wire · Reuters/AP", source_type="gdelt"
            )[:25]
            if fallback_signals:
                return fallback_signals, []
        except (HTTPError, URLError, TimeoutError, OSError, ET.ParseError) as fb_exc:
            return [], [f"GDELT: {exc}", f"GDELT-Fallback: {fb_exc}"]
        return [], [f"GDELT: {exc}"]

    results: list[ArticleSignal] = []
    for art in articles[:25]:
        title = (art.get("title") or "").strip()
        if not title:
            continue
        domain = (art.get("domain") or "GDELT").strip()
        results.append(
            ArticleSignal(
                title=_clean_text(title),
                url=(art.get("url") or "#").strip(),
                source_name=f"GDELT · {domain}",
                published_at=_normalize_iso(art.get("seendate")),
                source_type="gdelt",
            )
        )
    if not results:
        try:
            fallback_raw = _http_get_text(GDELT_FALLBACK_WIRE_RSS, timeout=timeout)
            fallback_signals = parse_rss_xml(
                fallback_raw, source_name="Global Wire · Reuters/AP", source_type="gdelt"
            )[:25]
            if fallback_signals:
                return fallback_signals, []
        except (HTTPError, URLError, TimeoutError, OSError, ET.ParseError):
            pass
    return results, []


def fetch_market_indicators(
    symbols: tuple[tuple[str, str], ...] = MARKET_SYMBOLS, timeout: int = 8
) -> tuple[list[MarketQuote], list[str]]:
    quotes: list[MarketQuote] = []
    errors: list[str] = []

    def _fetch_one(sym: str, label: str) -> MarketQuote:
        encoded = quote(sym, safe="")
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=14d&interval=1d"
        raw = _http_get_text(url, timeout=timeout)
        data: dict[str, Any] = json.loads(raw)
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            raise ValueError("empty chart result")
        meta = result[0].get("meta") or {}
        price = meta.get("regularMarketPrice")
        raw_closes = (((result[0].get("indicators") or {}).get("quote") or [{}])[0].get("close") or [])
        closes = [round(float(c), 2) for c in raw_closes if c is not None]
        if price is None:
            if not closes:
                raise ValueError("missing price")
            price_f = float(closes[-1])
        else:
            price_f = float(price)

        prev_fallback = meta.get("previousClose") or meta.get("chartPreviousClose")
        if len(closes) >= 2 and closes[-2] > 0:
            prev_f = float(closes[-2])
        elif prev_fallback not in (None, 0):
            prev_f = float(prev_fallback)
        else:
            raise ValueError("missing price/prevClose")

        pct = ((price_f - prev_f) / prev_f) * 100.0
        spark_pts = closes[-12:] if len(closes) >= 2 else [round(prev_f, 2), round(price_f, 2)]
        spark_pts[-1] = round(price_f, 2)
        return MarketQuote(
            symbol=sym,
            label=label,
            price=round(price_f, 2),
            prev_close=round(prev_f, 2),
            pct_change=round(pct, 2),
            category=MARKET_META.get(sym, {}).get("category", "macro"),
            sparkline=tuple(spark_pts),
        )

    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(_fetch_one, s, lbl): s for s, lbl in symbols}
        for fut in as_completed(futs):
            sym = futs[fut]
            try:
                quotes.append(fut.result())
            except Exception as exc:  # noqa: BLE001
                errors.append(f"Market[{sym}]: {exc}")

    # Preserve symbol order
    order = {s: i for i, (s, _) in enumerate(symbols)}
    quotes.sort(key=lambda q: order.get(q.symbol, 99))
    return quotes, errors


USGS_WEEK_GEOJSON_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
USGS_DAY_GEOJSON_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"

NUCLEAR_WATCH_SITES: tuple[dict[str, Any], ...] = (
    {
        "id": "punggye_ri",
        "lat": 41.28,
        "lng": 129.08,
        "radius_km": 220.0,
        "theater": "KR-DMZ",
        "name": "Punggye-ri Nuclear Test Zone",
        "name_ko": "풍계리 핵실험장 권역",
    },
    {
        "id": "lop_nur",
        "lat": 41.55,
        "lng": 88.70,
        "radius_km": 240.0,
        "theater": "EA-STRAIT",
        "name": "Lop Nur Nuclear Test Zone",
        "name_ko": "롭누르 핵실험장 권역",
    },
    {
        "id": "novaya_zemlya",
        "lat": 73.37,
        "lng": 54.76,
        "radius_km": 260.0,
        "theater": "CYBER-GRID",
        "name": "Novaya Zemlya Arctic Test Zone",
        "name_ko": "노바야제믈랴 북극 핵실험장 권역",
    },
    {
        "id": "natanz_iran",
        "lat": 33.72,
        "lng": 51.73,
        "radius_km": 260.0,
        "theater": "ME-HORMUZ",
        "name": "Central Iran Nuclear Corridor",
        "name_ko": "나탄즈·중앙 이란 핵시설 권역",
    },
    {
        "id": "fordow_iran",
        "lat": 34.88,
        "lng": 50.99,
        "radius_km": 200.0,
        "theater": "ME-HORMUZ",
        "name": "Fordow Enrichment Corridor",
        "name_ko": "포르도 우라늄 농축 권역",
    },
    {
        "id": "south_asia_test",
        "lat": 28.85,
        "lng": 64.90,
        "radius_km": 220.0,
        "theater": "GLOBAL",
        "name": "South Asia Strategic Test Belt",
        "name_ko": "남아시아 핵실험 감시 권역",
    },
)

FLASHPOINT_SEISMIC_BOXES: tuple[dict[str, Any], ...] = (
    {
        "theater": "ME-HORMUZ",
        "lat_min": 12.0,
        "lat_max": 40.0,
        "lng_min": 32.0,
        "lng_max": 62.0,
        "name": "Middle East / Gulf Seismic Belt",
        "name_ko": "중동 · 걸프 활성 단층대",
    },
    {
        "theater": "EA-STRAIT",
        "lat_min": 14.0,
        "lat_max": 32.0,
        "lng_min": 118.0,
        "lng_max": 132.0,
        "name": "Taiwan / Ryukyu Trench",
        "name_ko": "대만 · 류큐 해구 권역",
    },
    {
        "theater": "KR-DMZ",
        "lat_min": 33.0,
        "lat_max": 43.0,
        "lng_min": 124.0,
        "lng_max": 135.0,
        "name": "Korean Peninsula / East Sea",
        "name_ko": "한반도 · 동해 권역",
    },
    {
        "theater": "EU-EAST",
        "lat_min": 36.0,
        "lat_max": 52.0,
        "lng_min": 22.0,
        "lng_max": 46.0,
        "name": "Black Sea / Aegean Flank",
        "name_ko": "흑해 · 에게해 동부 전선",
    },
    {
        "theater": "CYBER-GRID",
        "lat_min": 58.0,
        "lat_max": 68.0,
        "lng_min": -28.0,
        "lng_max": -5.0,
        "name": "GIUK / Subsea Cable Ridge",
        "name_ko": "북대서양 GIUK 해저케이블 해령",
    },
)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * (math.sin(dl / 2.0) ** 2)
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def filter_usgs_seismic_features(
    payload: dict[str, Any], max_items: int = 12
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for idx, feat in enumerate(payload.get("features") or []):
        props = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        mag = props.get("mag")
        if mag is None:
            continue
        mag_f = float(mag)
        if mag_f < 2.5:
            continue

        lng_f = float(coords[0])
        lat_f = float(coords[1])
        depth_f = float(coords[2]) if len(coords) >= 3 and coords[2] is not None else 10.0
        event_type = str(props.get("type") or "earthquake").lower()
        time_ms = props.get("time")
        if time_ms:
            time_iso = datetime.fromtimestamp(float(time_ms) / 1000.0, tz=timezone.utc).strftime(
                "%Y-%m-%dT%H:%M:%SZ"
            )
        else:
            time_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        best_site: dict[str, Any] | None = None
        best_dist = 99999.0
        for site in NUCLEAR_WATCH_SITES:
            dist = haversine_km(lat_f, lng_f, float(site["lat"]), float(site["lng"]))
            if dist <= float(site["radius_km"]) and dist < best_dist:
                best_site = site
                best_dist = dist

        if best_site is not None:
            results.append(
                {
                    "id": str(feat.get("id") or f"usgs-nw-{idx}"),
                    "mag": round(mag_f, 1),
                    "place": str(props.get("place") or best_site["name"]),
                    "lat": round(lat_f, 3),
                    "lng": round(lng_f, 3),
                    "depth_km": round(depth_f, 1),
                    "time": time_iso,
                    "url": str(props.get("url") or "https://earthquake.usgs.gov/"),
                    "event_type": event_type,
                    "category": "nuclear_watch",
                    "theater": best_site["theater"],
                    "watch_site": best_site["name"],
                    "watch_site_ko": best_site["name_ko"],
                    "distance_km": round(best_dist, 1),
                    "is_shallow": depth_f <= 10.0,
                    "is_explosion": event_type != "earthquake",
                }
            )
            continue

        if mag_f >= 4.5:
            for box in FLASHPOINT_SEISMIC_BOXES:
                if (
                    box["lat_min"] <= lat_f <= box["lat_max"]
                    and box["lng_min"] <= lng_f <= box["lng_max"]
                ):
                    results.append(
                        {
                            "id": str(feat.get("id") or f"usgs-fp-{idx}"),
                            "mag": round(mag_f, 1),
                            "place": str(props.get("place") or box["name"]),
                            "lat": round(lat_f, 3),
                            "lng": round(lng_f, 3),
                            "depth_km": round(depth_f, 1),
                            "time": time_iso,
                            "url": str(props.get("url") or "https://earthquake.usgs.gov/"),
                            "event_type": event_type,
                            "category": "flashpoint_quake",
                            "theater": box["theater"],
                            "watch_site": box["name"],
                            "watch_site_ko": box["name_ko"],
                            "distance_km": None,
                            "is_shallow": depth_f <= 10.0,
                            "is_explosion": event_type != "earthquake",
                        }
                    )
                    break

    results.sort(
        key=lambda ev: (0 if ev["category"] == "nuclear_watch" else 1, -float(ev["mag"]), ev["time"])
    )
    return results[:max_items]


def fetch_usgs_seismic_events(
    timeout: int = 8, url: str = USGS_WEEK_GEOJSON_URL
) -> tuple[list[dict[str, Any]], list[str]]:
    try:
        raw = _http_get_text(url, timeout=timeout)
        payload = json.loads(raw)
        return filter_usgs_seismic_features(payload), []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
        return [], [f"USGS: {exc}"]


def get_mock_seismic_events() -> list[dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return [
        {
            "id": "mock-usgs-iran-1",
            "mag": 3.4,
            "place": "148 km SE of Natanz Facility Corridor, Iran",
            "lat": 32.81,
            "lng": 52.84,
            "depth_km": 6.0,
            "time": now_iso,
            "url": "https://earthquake.usgs.gov/earthquakes/map/",
            "event_type": "earthquake",
            "category": "nuclear_watch",
            "theater": "ME-HORMUZ",
            "watch_site": "Central Iran Nuclear Corridor",
            "watch_site_ko": "나탄즈·중앙 이란 핵시설 권역",
            "distance_km": 148.0,
            "is_shallow": True,
            "is_explosion": False,
        },
        {
            "id": "mock-usgs-taiwan-1",
            "mag": 5.4,
            "place": "74 km ESE of Hualien, Taiwan",
            "lat": 23.72,
            "lng": 122.25,
            "depth_km": 21.5,
            "time": now_iso,
            "url": "https://earthquake.usgs.gov/earthquakes/map/",
            "event_type": "earthquake",
            "category": "flashpoint_quake",
            "theater": "EA-STRAIT",
            "watch_site": "Taiwan / Ryukyu Trench",
            "watch_site_ko": "대만 · 류큐 해구 권역",
            "distance_km": None,
            "is_shallow": False,
            "is_explosion": False,
        },
    ]


def get_mock_bundle() -> tuple[list[ArticleSignal], list[MarketQuote]]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    articles = [
        ArticleSignal(
            title="Maritime coalition issues Red Sea and Strait of Hormuz tanker transit advisory",
            url="https://example.org/mock-hormuz",
            source_name="BBC World",
            published_at=now_iso,
            source_type="rss",
        ),
        ArticleSignal(
            title="US Navy carrier strike group repositions destroyers in Eastern Mediterranean",
            url="https://example.org/mock-usni",
            source_name="USNI News",
            published_at=now_iso,
            source_type="defense",
        ),
        ArticleSignal(
            title="Overnight drone and missile strikes target Eastern European power substations",
            url="https://example.org/mock-eu",
            source_name="GDELT · wire.example",
            published_at=now_iso,
            source_type="gdelt",
        ),
        ArticleSignal(
            title="European port operators report coordinated cyberattack disruption across terminals",
            url="https://example.org/mock-cyber",
            source_name="Telegram · @osintdefender",
            published_at=now_iso,
            source_type="telegram",
        ),
        ArticleSignal(
            title="Ballistic missile test prompts naval patrol alert in East Sea",
            url="https://example.org/mock-yt",
            source_name="YouTube · DW News",
            published_at=now_iso,
            source_type="youtube",
        ),
        ArticleSignal(
            title="[Search Surge US · 50,000+] Iran Hormuz missile blockade",
            url="https://example.org/mock-trend",
            source_name="Google Trends (US)",
            published_at=now_iso,
            source_type="trends",
            summary="Surging search interest around Hormuz maritime security",
            traffic_hint=50000,
        ),
        ArticleSignal(
            title="Call of Duty WW3 trailer breaks streaming records on Netflix",
            url="https://example.org/noise-game",
            source_name="Noise Filter Test",
            published_at=now_iso,
            source_type="rss",
        ),
    ]
    quotes = [
        MarketQuote(symbol="BZ=F", label="Brent Crude Oil", price=79.4, prev_close=76.5, pct_change=3.79, category="energy", sparkline=(73.2, 74.1, 75.0, 75.8, 76.2, 76.5, 79.4)),
        MarketQuote(symbol="CL=F", label="WTI Crude Oil", price=76.8, prev_close=74.1, pct_change=3.64, category="energy", sparkline=(70.8, 71.5, 72.4, 73.0, 73.6, 74.1, 76.8)),
        MarketQuote(symbol="NG=F", label="Natural Gas Futures", price=3.45, prev_close=3.35, pct_change=2.99, category="energy", sparkline=(3.12, 3.18, 3.21, 3.28, 3.31, 3.35, 3.45)),
        MarketQuote(symbol="ZW=F", label="Wheat Futures (CBOT)", price=574.25, prev_close=558.0, pct_change=2.91, category="food", sparkline=(541.0, 544.5, 549.0, 551.2, 555.0, 558.0, 574.25)),
        MarketQuote(symbol="ZC=F", label="Corn Futures (CBOT)", price=455.0, prev_close=446.5, pct_change=1.9, category="food", sparkline=(438.0, 439.5, 441.0, 443.2, 444.8, 446.5, 455.0)),
        MarketQuote(symbol="DBA", label="Agri Food Futures ETF", price=26.4, prev_close=26.1, pct_change=1.15, category="food", sparkline=(25.5, 25.6, 25.8, 25.9, 26.0, 26.1, 26.4)),
        MarketQuote(symbol="GC=F", label="Gold Futures", price=2692.0, prev_close=2645.0, pct_change=1.78, category="safe_haven", sparkline=(2595.0, 2608.0, 2619.0, 2630.0, 2638.0, 2645.0, 2692.0)),
        MarketQuote(symbol="PAXG-USD", label="Weekend War Gold (PAXG 24/7)", price=2698.5, prev_close=2650.0, pct_change=1.83, category="safe_haven", sparkline=(2601.0, 2612.0, 2624.0, 2635.0, 2642.0, 2650.0, 2698.5)),
        MarketQuote(symbol="DX-Y.NYB", label="US Dollar Index (DXY)", price=104.9, prev_close=104.4, pct_change=0.48, category="currency", sparkline=(103.6, 103.8, 104.0, 104.1, 104.3, 104.4, 104.9)),
        MarketQuote(symbol="KRW=X", label="USD/KRW Exchange Rate", price=1322.0, prev_close=1316.0, pct_change=0.46, category="currency", sparkline=(1304.0, 1308.0, 1310.0, 1312.0, 1314.0, 1316.0, 1322.0)),
        MarketQuote(symbol="ITA", label="US Aerospace & Defense ETF", price=154.2, prev_close=151.0, pct_change=2.12, category="defense", sparkline=(147.8, 148.4, 149.1, 149.8, 150.4, 151.0, 154.2)),
        MarketQuote(symbol="BTC-USD", label="Bitcoin (24/7 Liquidity)", price=47880.0, prev_close=47120.0, pct_change=1.61, category="crypto", sparkline=(46100.0, 46450.0, 46720.0, 46880.0, 47010.0, 47120.0, 47880.0)),
        MarketQuote(symbol="^VIX", label="CBOE Volatility Index", price=21.4, prev_close=18.9, pct_change=13.23, category="volatility", sparkline=(16.2, 16.9, 17.4, 18.0, 18.4, 18.9, 21.4)),
    ]
    return articles, quotes
