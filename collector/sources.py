"""Global multi-channel source adapters for WHERE IS WW3? (pure Python stdlib, parallel I/O)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import json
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
DEFAULT_TRENDS_GEOS: tuple[str, ...] = ("US", "GB", "DE", "KR")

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

    for fmt in ("%Y%m%dT%H%M:%SZ", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z"):
        try:
            dt = datetime.strptime(text, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            continue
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
    return _run_parallel(tasks, max_workers=4)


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
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=5d&interval=1d"
        raw = _http_get_text(url, timeout=timeout)
        data: dict[str, Any] = json.loads(raw)
        result = (data.get("chart") or {}).get("result") or []
        if not result:
            raise ValueError("empty chart result")
        meta = result[0].get("meta") or {}
        price = meta.get("regularMarketPrice")
        prev = meta.get("chartPreviousClose") or meta.get("previousClose")
        if price is None or prev in (None, 0):
            raise ValueError("missing price/prevClose")
        price_f = float(price)
        prev_f = float(prev)
        pct = ((price_f - prev_f) / prev_f) * 100.0
        return MarketQuote(
            symbol=sym,
            label=label,
            price=round(price_f, 2),
            prev_close=round(prev_f, 2),
            pct_change=round(pct, 2),
            category=MARKET_META.get(sym, {}).get("category", "macro"),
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
        MarketQuote(symbol="BZ=F", label="Brent Crude Oil", price=79.4, prev_close=76.5, pct_change=3.79, category="energy"),
        MarketQuote(symbol="CL=F", label="WTI Crude Oil", price=76.8, prev_close=74.1, pct_change=3.64, category="energy"),
        MarketQuote(symbol="NG=F", label="Natural Gas Futures", price=3.45, prev_close=3.35, pct_change=2.99, category="energy"),
        MarketQuote(symbol="ZW=F", label="Wheat Futures (CBOT)", price=574.25, prev_close=558.0, pct_change=2.91, category="food"),
        MarketQuote(symbol="ZC=F", label="Corn Futures (CBOT)", price=455.0, prev_close=446.5, pct_change=1.9, category="food"),
        MarketQuote(symbol="DBA", label="Agri Food Futures ETF", price=26.4, prev_close=26.1, pct_change=1.15, category="food"),
        MarketQuote(symbol="GC=F", label="Gold Futures", price=2692.0, prev_close=2645.0, pct_change=1.78, category="safe_haven"),
        MarketQuote(symbol="DX-Y.NYB", label="US Dollar Index (DXY)", price=104.9, prev_close=104.4, pct_change=0.48, category="currency"),
        MarketQuote(symbol="KRW=X", label="USD/KRW Exchange Rate", price=1322.0, prev_close=1316.0, pct_change=0.46, category="currency"),
        MarketQuote(symbol="ITA", label="US Aerospace & Defense ETF", price=154.2, prev_close=151.0, pct_change=2.12, category="defense"),
        MarketQuote(symbol="BTC-USD", label="Bitcoin (24/7 Liquidity)", price=47880.0, prev_close=47120.0, pct_change=1.61, category="crypto"),
        MarketQuote(symbol="^VIX", label="CBOE Volatility Index", price=21.4, prev_close=18.9, pct_change=13.23, category="volatility"),
    ]
    return articles, quotes
