"""Source adapters for WHERE IS WW3? v1 collector (pure Python stdlib)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import html
import json
import re
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET


USER_AGENT = "WhereIsWW3-Collector/1.0 (+https://github.com/where-is-ww3)"

DEFAULT_RSS_FEEDS: tuple[tuple[str, str], ...] = (
    ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
    ("Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"),
    ("NPR World", "https://feeds.npr.org/1004/rss.xml"),
    (
        "UN Peace & Security",
        "https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml",
    ),
)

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
    source_type: str  # "rss" | "gdelt"
    summary: str = ""


@dataclass(frozen=True)
class MarketQuote:
    symbol: str
    label: str
    price: float
    prev_close: float
    pct_change: float


def _http_get_text(url: str, timeout: int = 10) -> str:
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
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

    for fmt in ("%Y%m%dT%H%M%SZ", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%dT%H:%M:%S%z"):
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


def parse_rss_xml(xml_text: str, source_name: str) -> list[ArticleSignal]:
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

        if title:
            items.append(
                ArticleSignal(
                    title=_clean_text(title),
                    url=link,
                    source_name=source_name,
                    published_at=_normalize_iso(pub_date),
                    source_type="rss",
                    summary=_clean_text(summary)[:240],
                )
            )
    return items


def fetch_rss_feeds(
    feeds: tuple[tuple[str, str], ...] = DEFAULT_RSS_FEEDS, timeout: int = 10
) -> tuple[list[ArticleSignal], list[str]]:
    collected: list[ArticleSignal] = []
    errors: list[str] = []

    for name, url in feeds:
        try:
            xml_text = _http_get_text(url, timeout=timeout)
            collected.extend(parse_rss_xml(xml_text, source_name=name)[:15])
        except (HTTPError, URLError, TimeoutError, ET.ParseError, OSError) as exc:
            errors.append(f"RSS[{name}]: {exc}")

    return collected, errors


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
                title=title,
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
            title="European port logistics operators report coordinated cyberattack disruption",
            url="https://example.org/mock-cyber",
            source_name="GDELT Mock · maritime.example",
            published_at=now_iso,
            source_type="gdelt",
        ),
        ArticleSignal(
            title="Ballistic missile test prompts maritime navigation warning in East Sea",
            url="https://example.org/mock-kr",
            source_name="Wire Mock · NPR World",
            published_at=now_iso,
            source_type="rss",
        ),
        ArticleSignal(
            title="Envoys hold diplomatic talks on maritime ceasefire corridor",
            url="https://example.org/mock-talks",
            source_name="Wire Mock · UN Peace & Security",
            published_at=now_iso,
            source_type="rss",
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
