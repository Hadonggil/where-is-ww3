"""Multinational Embassy & Diplomatic Evacuation Monitor (Lv.1 - Lv.4).

Tracks official diplomatic travel advisories and embassy security/departure alerts
across 5 governments (US, UK, KR, JP, AU), classifies them into 4 action tiers,
and detects Multi-Embassy Consensus (>=2 distinct governments alerting the same
flashpoint theater).
"""

from __future__ import annotations

import re
from typing import Any

from sources import (
    DIPLOMATIC_FLASHPOINT_COUNTRIES,
    STATE_DEPT_ADVISORIES_URL,
    ArticleSignal,
    fetch_rss_feeds,
)


def _gnews_site(domain: str, query: str = "", lang: str = "en") -> str:
    q = f"site:{domain}" + (f"+{query}" if query else "") + "+when:7d"
    if lang == "ko":
        return f"https://news.google.com/rss/search?q={q}&hl=ko&gl=KR&ceid=KR:ko"
    return f"https://news.google.com/rss/search?q={q}&hl=en-US&gl=US&ceid=US:en"


EMBASSY_FEEDS: tuple[tuple[str, str, str], ...] = (
    # (display_name, gov_code, url)
    ("US State Dept (Official)", "US", STATE_DEPT_ADVISORIES_URL),
    ("UK FCDO Travel Advice (Official)", "UK", "https://www.gov.uk/foreign-travel-advice.atom"),
    ("US Embassies Security Alerts", "US", _gnews_site("usembassy.gov", "(alert+OR+departure+OR+shelter+OR+travel)", "en")),
    ("ROK MOFA · 외교부 여행경보", "KR", _gnews_site("0404.go.kr", "", "ko")),
    ("Australia Smartraveller", "AU", _gnews_site("smartraveller.gov.au", "(do+not+travel+OR+leave+OR+reconsider)", "en")),
    ("Japan MOFA · 외무성 안전정보", "JP", _gnews_site("anzen.mofa.go.jp", "", "en")),
)

THEATER_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "ME-HORMUZ",
        re.compile(r"\b(iran|israel|lebanon|syria|iraq|yemen|red sea|saudi|jordan|gaza|hormuz|bahrain|kuwait)\b|이란|이스라엘|레바논|시리아|예멘|중동", re.IGNORECASE),
    ),
    (
        "EU-EAST",
        re.compile(r"\b(ukraine|russia|belarus|poland|moldova|baltic|estonia|latvia|lithuania|nato)\b|우크라이나|러시아|벨라루스|폴란드", re.IGNORECASE),
    ),
    (
        "EA-STRAIT",
        re.compile(r"\b(taiwan|china|south china sea|philippines|japan|strait)\b|대만|중국|남중국해|일본", re.IGNORECASE),
    ),
    (
        "KR-DMZ",
        re.compile(r"\b(north korea|south korea|korea|pyongyang|seoul|dprk)\b|북한|한반도|평양", re.IGNORECASE),
    ),
)

LV4_RE = re.compile(
    r"(suspend(s|ed|ing)?\s+(consular|embassy|operations)|embassy\s+(clos|relocat|evacuat)|"
    r"non-combatant\s+evacuation|military\s+evacuation|공관\s*(철수|폐쇄|이전)|군\s*수송기|전세기\s*대피)",
    re.IGNORECASE,
)
LV3_RE = re.compile(
    r"(ordered\s+departure|do\s+not\s+travel|level\s*4|leave\s+(now|immediately)|"
    r"depart\s+(now|immediately)|evacuate|advise\s+against\s+all\s+travel|"
    r"여행금지|철수\s*권고|즉시\s*출국|강제\s*철수|4단계)",
    re.IGNORECASE,
)
LV2_RE = re.compile(
    r"(authorized\s+departure|non-emergency\s+(personnel|staff)|family\s+members|"
    r"reconsider\s+travel|level\s*3|advise\s+against\s+all\s+but\s+essential|"
    r"특별여행주의보|출국\s*권고|가족\s*철수|3단계)",
    re.IGNORECASE,
)
LV1_RE = re.compile(
    r"(security\s+alert|shelter\s+in\s+place|movement\s+restrict|airspace\s+clos|"
    r"demonstration\s+alert|heightened\s+caution|level\s*2|안전\s*공지|신변\s*안전|이동\s*제한|여행자제)",
    re.IGNORECASE,
)

LEVEL_META: dict[int, dict[str, str]] = {
    4: {"code": "LV4", "label_ko": "Lv.4 공관 폐쇄·이전", "label_en": "Lv.4 Closure / NEO"},
    3: {"code": "LV3", "label_ko": "Lv.3 강제 철수·출국령", "label_en": "Lv.3 Ordered Departure"},
    2: {"code": "LV2", "label_ko": "Lv.2 자발적 철수·주의보", "label_en": "Lv.2 Authorized Departure"},
    1: {"code": "LV1", "label_ko": "Lv.1 보안 경보", "label_en": "Lv.1 Security Alert"},
}


def classify_embassy_level(title: str, summary: str) -> int:
    blob = f"{title} {summary}"
    if LV4_RE.search(blob):
        return 4
    if LV3_RE.search(blob):
        return 3
    if LV2_RE.search(blob):
        return 2
    if LV1_RE.search(blob):
        return 1
    return 0


def detect_embassy_theater(title: str, summary: str) -> str:
    blob = f"{title} {summary}"
    for code, pat in THEATER_PATTERNS:
        if pat.search(blob):
            return code
    return "GLOBAL"


def _is_flashpoint_relevant(title: str, summary: str) -> bool:
    low = f"{title} {summary}".lower()
    if any(c in low for c in DIPLOMATIC_FLASHPOINT_COUNTRIES):
        return True
    return detect_embassy_theater(title, summary) != "GLOBAL"


def fetch_multinational_embassy_alerts(
    timeout: int = 6,
    per_feed_limit: int = 10,
) -> tuple[list[ArticleSignal], dict[str, Any], list[str]]:
    """Collect multinational embassy/travel alerts, classify Lv.1-Lv.4, and detect consensus."""
    gov_by_source = {name: gov for name, gov, _ in EMBASSY_FEEDS}
    rss_pairs = tuple((name, url) for name, _, url in EMBASSY_FEEDS)
    raw_articles, errors = fetch_rss_feeds(
        feeds=rss_pairs,
        timeout=timeout,
        source_type="embassy",
        per_feed_limit=per_feed_limit,
    )

    accepted_articles: list[ArticleSignal] = []
    structured_alerts: list[dict[str, Any]] = []
    theater_govs: dict[str, set[str]] = {}
    theater_max_lv: dict[str, int] = {}

    for art in raw_articles:
        if not _is_flashpoint_relevant(art.title, art.summary):
            continue
        lv = classify_embassy_level(art.title, art.summary)
        if lv == 0:
            continue
        gov = gov_by_source.get(art.source_name, "INTL")
        theater = detect_embassy_theater(art.title, art.summary)
        meta = LEVEL_META[lv]

        tagged_title = f"[{meta['code']} · {gov}] {art.title}"
        accepted_articles.append(
            ArticleSignal(
                title=tagged_title,
                summary=art.summary or f"{gov} diplomatic alert ({meta['label_en']})",
                source_name=art.source_name,
                url=art.url,
                published_at=art.published_at,
                source_type="embassy",
                traffic_hint=lv * 100,
            )
        )
        structured_alerts.append(
            {
                "gov": gov,
                "source_name": art.source_name,
                "theater": theater,
                "level": lv,
                "level_code": meta["code"],
                "level_ko": meta["label_ko"],
                "level_en": meta["label_en"],
                "title": art.title,
                "url": art.url,
                "published_at": art.published_at,
            }
        )
        if lv >= 2 and theater != "GLOBAL":
            theater_govs.setdefault(theater, set()).add(gov)
            theater_max_lv[theater] = max(theater_max_lv.get(theater, 0), lv)

    structured_alerts.sort(key=lambda x: (x["level"], x["published_at"]), reverse=True)

    consensus_theaters: list[dict[str, Any]] = []
    for th, govs in theater_govs.items():
        if len(govs) >= 2:
            mlv = theater_max_lv.get(th, 2)
            consensus_theaters.append(
                {
                    "theater": th,
                    "governments": sorted(govs),
                    "gov_count": len(govs),
                    "max_level": mlv,
                    "level_ko": LEVEL_META[mlv]["label_ko"],
                    "level_en": LEVEL_META[mlv]["label_en"],
                }
            )
    consensus_theaters.sort(key=lambda x: (x["max_level"], x["gov_count"]), reverse=True)

    max_level = max((a["level"] for a in structured_alerts), default=0)
    status = {
        "monitored_govs": ["US", "UK", "KR", "JP", "AU"],
        "total_alerts": len(structured_alerts),
        "max_level": max_level,
        "max_level_ko": LEVEL_META[max_level]["label_ko"] if max_level else "특이 철수 경보 없음",
        "max_level_en": LEVEL_META[max_level]["label_en"] if max_level else "No Evacuation Alerts",
        "consensus_active": bool(consensus_theaters),
        "consensus_theaters": consensus_theaters,
        "alerts": structured_alerts[:8],
    }
    return accepted_articles[:12], status, errors
