"""Multi-channel source adapters for WHERE IS WW3? (pure Python stdlib)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import json
import os
import re
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


USER_AGENT = "Mozilla/5.0 (compatible; WhereIsWW3-Collector/2.0; +https://github.com/where-is-ww3)"

DEFAULT_RSS_FEEDS: tuple[tuple[str, str], ...] = (
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("NPR World", "https://feeds.npr.org/1004/rss.xml"),
    (
        "UN Peace & Security",
        "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml",
    ),
)

DEFAULT_YOUTUBE_CHANNELS: tuple[tuple[str, str], ...] = (
    ("YouTube · Al Jazeera", "UCNye-wNBqNL5ZzHSJj3l8Bg"),
    ("YouTube · BBC News", "UC16niRr50-MSBwiO3YDb3RA"),
    ("YouTube · DW News", "UCknLrEdhRCp1aegoMqRaCZg"),
    ("YouTube · France 24", "UCQfwfsi5VrQ8yKZ-UWmAEFg"),
    ("YouTube · Sky News", "UCoMdktPbSTixAyNGwb-UYkQ"),
)

DEFAULT_TELEGRAM_CHANNELS: tuple[str, ...] = ("osintdefender",)

DEFAULT_TRENDS_GEOS: tuple[str, ...] = ("US", "KR")

GDELT_DOC_URL = (
    "https://api.gdeltproject.org/api/v2/doc/doc"
    "?query=(escalation%20OR%20missile%20OR%20blockade%20OR%20nuclear%20OR%20airstrike%20OR%20mobilization)"
    "%20sourcelang:eng&mode=ArtList&maxrecords=30&format=json&timespan=24h"
)

MARKET_SYMBOLS: tuple[tuple[str, str], ...] = (
    ("CL=F", "WTI Crude Oil"),
    ("GC=F", "Gold Futures"),
    ("^VIX", "CBOE VIX"),
)


@dataclass(frozen=True)
class ArticleSignal:
    title: str
    url: str
    source_name: str
    published_at: str
    source_type: str  # "rss" | "gdelt" | "youtube" | "telegram" | "trends" | "reddit"
    summary: str = ""
    traffic_hint: int = 0


@dataclass(frozen=True)
class MarketQuote:
    symbol: str
    label: str
    price: float
    prev_close: float
    pct_change: float


def _http_get_text(url: str, timeout: int = 10, headers: dict[str, str] | None = None) -> str:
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
            elif cname == "group":
                for gchild in child:
                    if _strip_tag(gchild.tag) == "description" and (gchild.text or "").strip() and not summary:
                        summary = (gchild.text or "").strip()

        if title:
            items.append(
                ArticleSignal(
                    title=_clean_text(title),
                    url=link,
                    source_name=source_name,
                    published_at=_normalize_iso(pub_date),
                    source_type=source_type,
                    summary=_clean_text(summary)[:240],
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
                f"[Trend {geo} · {traffic_num:,}+] {keyword}"
                if traffic_num
                else f"[Trend {geo}] {keyword}"
            )
            items.append(
                ArticleSignal(
                    title=display_title,
                    url=news_url,
                    source_name=f"Google Trends ({geo})",
                    published_at=_normalize_iso(pub_date),
                    source_type="trends",
                    summary=news_title[:240] if news_title else f"{geo} 실시간 급상승 검색어",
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
        if len(cleaned) < 20:
            continue

        post_id = post_match.group(1) if post_match else channel
        url = f"https://t.me/{post_id}"
        title = cleaned[:130] + ("..." if len(cleaned) > 130 else "")
        items.append(
            ArticleSignal(
                title=title,
                url=url,
                source_name=f"Telegram · @{channel}",
                published_at=_normalize_iso(dt_match.group(1) if dt_match else None),
                source_type="telegram",
                summary=cleaned[:240],
            )
        )
    return items[-12:]


def fetch_rss_feeds(
    feeds: tuple[tuple[str, str], ...] = DEFAULT_RSS_FEEDS, timeout: int = 10
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []

    for name, url in feeds:
        try:
            xml_text = _http_get_text(url, timeout=timeout)
            collected.extend(parse_rss_xml(xml_text, source_name=name, source_type="rss")[:15])
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as exc:
            errors.append(f"RSS[{name}]: {exc}")

    return collected, errors


def fetch_youtube_feeds(
    channels: tuple[tuple[str, str], ...] = DEFAULT_YOUTUBE_CHANNELS, timeout: int = 10
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []

    for name, channel_id in channels:
        url = f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"
        try:
            xml_text = _http_get_text(url, timeout=timeout)
            collected.extend(parse_rss_xml(xml_text, source_name=name, source_type="youtube")[:8])
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as exc:
            errors.append(f"YouTube[{name}]: {exc}")

    return collected, errors


def fetch_google_trends(
    geos: tuple[str, ...] = DEFAULT_TRENDS_GEOS, timeout: int = 10
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []

    for geo in geos:
        url = f"https://trends.google.com/trending/rss?geo={geo}"
        try:
            xml_text = _http_get_text(url, timeout=timeout)
            collected.extend(parse_trends_rss_xml(xml_text, geo=geo)[:20])
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as exc:
            errors.append(f"Trends[{geo}]: {exc}")

    return collected, errors


def fetch_telegram_osint(
    channels: tuple[str, ...] = DEFAULT_TELEGRAM_CHANNELS, timeout: int = 10
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []

    for channel in channels:
        url = f"https://t.me/s/{channel}"
        try:
            html_text = _http_get_text(url, timeout=timeout)
            collected.extend(parse_telegram_preview_html(html_text, channel=channel))
        except (HTTPError, URLError, TimeoutError, OSError) as exc:
            errors.append(f"Telegram[@{channel}]: {exc}")

    return collected, errors


def fetch_reddit_optional(timeout: int = 10) -> tuple[list[ArticleSignal], list[str]]:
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
                "User-Agent": "WhereIsWW3-Collector/2.0",
            },
        )
        with urlopen(token_req, timeout=timeout) as resp:
            token_data = json.loads(resp.read().decode("utf-8"))
        access_token = token_data.get("access_token")
        if not access_token:
            return [], ["Reddit: missing access_token"]

        results: list[ArticleSignal] = []
        for sub in ("worldnews", "geopolitics"):
            raw = _http_get_text(
                f"https://oauth.reddit.com/r/{sub}/hot?limit=12",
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
                        summary=f"Score {post.get('score', 0)} · Comments {post.get('num_comments', 0)}",
                    )
                )
        return results, []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError, OSError) as exc:
        return [], [f"Reddit: {exc}"]


def fetch_gdelt_articles(timeout: int = 10) -> tuple[list[ArticleSignal], list[str]]:
    try:
        raw = _http_get_text(GDELT_DOC_URL, timeout=timeout)
        payload = json.loads(raw)
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
        return [], [f"GDELT: {exc}"]

    articles = payload.get("articles") or []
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
    return results, []


def fetch_market_indicators(
    symbols: tuple[tuple[str, str], ...] = MARKET_SYMBOLS, timeout: int = 10
) -> tuple[list[MarketQuote], list[str]]:
    quotes: list[MarketQuote] = []
    errors: list[str] = []

    for sym, label in symbols:
        encoded = quote(sym, safe="")
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=5d&interval=1d"
        try:
            raw = _http_get_text(url, timeout=timeout)
            data: dict[str, Any] = json.loads(raw)
            result = (data.get("chart") or {}).get("result") or []
            if not result:
                errors.append(f"Market[{sym}]: empty chart result")
                continue
            meta = result[0].get("meta") or {}
            price = meta.get("regularMarketPrice")
            prev = meta.get("chartPreviousClose") or meta.get("previousClose")
            if price is None or prev in (None, 0):
                errors.append(f"Market[{sym}]: missing price/prevClose")
                continue
            price_f = float(price)
            prev_f = float(prev)
            pct = ((price_f - prev_f) / prev_f) * 100.0
            quotes.append(
                MarketQuote(
                    symbol=sym,
                    label=label,
                    price=round(price_f, 2),
                    prev_close=round(prev_f, 2),
                    pct_change=round(pct, 2),
                )
            )
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError, OSError) as exc:
            errors.append(f"Market[{sym}]: {exc}")

    return quotes, errors


def get_mock_bundle() -> tuple[list[ArticleSignal], list[MarketQuote]]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    articles = [
        ArticleSignal(
            title="Maritime coalition issues Red Sea and Strait of Hormuz tanker transit advisory",
            url="https://example.org/mock-hormuz",
            source_name="Wire Mock · BBC World",
            published_at=now_iso,
            source_type="rss",
        ),
        ArticleSignal(
            title="Overnight drone and missile strikes target Eastern European power substations",
            url="https://example.org/mock-eu",
            source_name="GDELT Mock · wire.example",
            published_at=now_iso,
            source_type="gdelt",
        ),
        ArticleSignal(
            title="European port operators report coordinated cyberattack disruption",
            url="https://example.org/mock-cyber",
            source_name="Telegram · @osintdefender",
            published_at=now_iso,
            source_type="telegram",
        ),
        ArticleSignal(
            title="Ballistic missile test prompts maritime warning in East Sea",
            url="https://example.org/mock-yt",
            source_name="YouTube · DW News",
            published_at=now_iso,
            source_type="youtube",
        ),
        ArticleSignal(
            title="[Trend US · 50,000+] Iran Hormuz missile blockade",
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
        MarketQuote(symbol="CL=F", label="WTI Crude Oil", price=76.8, prev_close=74.1, pct_change=3.64),
        MarketQuote(symbol="GC=F", label="Gold Futures", price=2692.0, prev_close=2645.0, pct_change=1.78),
        MarketQuote(symbol="^VIX", label="CBOE VIX", price=21.4, prev_close=18.9, pct_change=13.23),
    ]
    return articles, quotes
