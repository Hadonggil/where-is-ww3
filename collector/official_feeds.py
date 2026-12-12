"""Official Ministries of Defense & International Security Agency feeds (CH-05).

Tier 1: Direct official RSS/Atom feeds (US DoD, UK MoD, IAEA).
Tier 2: Official domain newsroom bridges (NATO, ROK MND, Japan MoD, Taiwan MND, Ukraine MoD).
"""

from __future__ import annotations

from sources import ArticleSignal, fetch_rss_feeds


def _gnews_site(domain: str, lang: str = "en") -> str:
    if lang == "ko":
        return f"https://news.google.com/rss/search?q=site:{domain}+when:7d&hl=ko&gl=KR&ceid=KR:ko"
    return f"https://news.google.com/rss/search?q=site:{domain}+when:7d&hl=en-US&gl=US&ceid=US:en"


OFFICIAL_DEFENSE_FEEDS: tuple[tuple[str, str], ...] = (
    ("US DoD (Official)", _gnews_site("defense.gov", "en")),
    ("UK MoD (Official)", "https://www.gov.uk/government/organisations/ministry-of-defence.atom"),
    ("IAEA Nuclear (Official)", "https://www.iaea.org/feeds/topnews"),
    ("NATO Newsroom (Official)", _gnews_site("nato.int", "en")),
    ("ROK MND · 국방부 (Official)", _gnews_site("mnd.go.kr", "ko")),
    ("Japan MoD · 방위성 (Official)", _gnews_site("mod.go.jp", "en")),
    ("Taiwan MND · 대만 국방부 (Official)", _gnews_site("mnd.gov.tw", "en")),
    ("Ukraine MoD (Official)", _gnews_site("mod.gov.ua", "en")),
)


def fetch_official_defense_feeds(
    feeds: tuple[tuple[str, str], ...] = OFFICIAL_DEFENSE_FEEDS,
    timeout: int = 6,
    per_feed_limit: int = 8,
) -> tuple[list[ArticleSignal], list[str]]:
    """Fetch official defense ministry & security agency feeds tagged as source_type='official'."""
    return fetch_rss_feeds(
        feeds=feeds,
        timeout=timeout,
        source_type="official",
        per_feed_limit=per_feed_limit,
    )
