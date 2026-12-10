"""Global noise filtering, event clustering, rolling 80-item feed, and 0-100 scoring."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import math
import re
from statistics import median
from typing import Any

from sources import MARKET_META, ArticleSignal, MarketQuote

MAX_SIGNALS = 80

NOISE_TERMS: tuple[str, ...] = (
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
    "board game",
    "world war ii",
    "world war 2",
    "wwii",
    "1945",
    "1939 documentary",
    "podcast",
    "esports",
    "microsoft",
    "neuralese",
    "crossword",
    "nyt mini",
    "celebrity",
    "football",
    "soccer",
    "premier league",
    "champions league",
    "world cup",
    "fifa",
    "uefa",
    "nba",
    "nfl",
    "mlb",
    "nhl",
    "touchdown",
    "quarterback",
    "striker",
    "goalscorer",
    "playoffs",
    "tennis",
    "golf",
    "cricket",
    "grand prix",
    "formula 1",
)

THEATER_KEYWORDS: dict[str, tuple[str, ...]] = {
    "middle_east": (
        "hormuz",
        "red sea",
        "bab el-mandeb",
        "iran",
        "iranian",
        "israel",
        "israeli",
        "idf",
        "gaza",
        "lebanon",
        "hezbollah",
        "hamas",
        "yemen",
        "houthi",
        "houthis",
        "syria",
        "damascus",
        "gulf",
        "iraq",
        "tehran",
        "saudi",
        "riyadh",
        "irgc",
    ),
    "eastern_europe": (
        "ukraine",
        "ukrainian",
        "russia",
        "russian",
        "kyiv",
        "moscow",
        "kremlin",
        "nato",
        "baltic",
        "black sea",
        "belarus",
        "poland",
        "crimea",
        "eastern europe",
        "donetsk",
        "zaporizhzhia",
        "kharkiv",
        "kursk",
    ),
    "cyber_infra": (
        "cyber",
        "cyberattack",
        "ransomware",
        "subsea",
        "undersea cable",
        "power grid",
        "seaport",
        "port operator",
        "logistics",
        "satellite",
        "gps jamming",
        "blackout",
        "hacker",
    ),
    "korean_peninsula": (
        "korea",
        "korean",
        "pyongyang",
        "seoul",
        "dmz",
        "east sea",
        "yellow sea",
        "kim jong",
        "icbm",
        "한반도",
        "북한",
    ),
    "east_asia": (
        "taiwan",
        "taipei",
        "south china sea",
        "taiwan strait",
        "strait",
        "beijing",
        "china",
        "chinese",
        "philippines",
        "manila",
        "japan",
        "okinawa",
        "pla",
        "indo-pacific",
    ),
}

THEATER_CODES: dict[str, str] = {
    "middle_east": "ME-HORMUZ",
    "eastern_europe": "EU-EAST",
    "cyber_infra": "CYBER-GRID",
    "korean_peninsula": "KR-DMZ",
    "east_asia": "EA-STRAIT",
    "global": "GLOBAL",
}

DEFAULT_THEATER_META: list[dict[str, str]] = [
    {
        "id": "middle_east",
        "name": "Middle East · Hormuz",
        "name_ko": "중동 · 호르무즈",
        "code": "ME-HORMUZ",
        "status": "Tanker transit alerts, regional strikes & sanctions friction",
        "status_ko": "해상 통항 경계 및 역내 공습·제재 마찰 지속",
    },
    {
        "id": "eastern_europe",
        "name": "Eastern Europe · NATO Flank",
        "name_ko": "동유럽 · 나토 전선",
        "code": "EU-EAST",
        "status": "Sustained drone/missile infrastructure strikes & air defense sorties",
        "status_ko": "에너지 인프라 타격 및 방공 교전 지속",
    },
    {
        "id": "east_asia",
        "name": "Taiwan Strait · Indo-Pacific",
        "name_ko": "대만 해협 · 인도태평양",
        "code": "EA-STRAIT",
        "status": "Joint naval-air patrols & maritime ADIZ pressure",
        "status_ko": "해공군 합동 기동 및 해협 경계 활동 상시화",
    },
    {
        "id": "korean_peninsula",
        "name": "Korean Peninsula",
        "name_ko": "한반도",
        "code": "KR-DMZ",
        "status": "Ballistic readiness & maritime reconnaissance monitoring",
        "status_ko": "탄도 시험 감시 및 해상 경계 유지",
    },
    {
        "id": "cyber_infra",
        "name": "Cyber · Subsea Grid",
        "name_ko": "사이버 · 해저 인프라",
        "code": "CYBER-GRID",
        "status": "Elevated probing on energy, port & telecom networks",
        "status_ko": "전력·항만·통신망 대상 침투 경보 지속",
    },
]

ESCALATION_WEIGHTS: dict[str, float] = {
    # Tier 1: Strategic / Severe Escalation
    "nuclear": 5.5,
    "tactical nuke": 6.0,
    "warhead": 4.8,
    "icbm": 4.8,
    "hypersonic": 4.2,
    "enrichment": 3.5,
    "uranium": 3.5,
    "blockade": 5.0,
    "mobilization": 4.5,
    "martial law": 4.0,
    "invasion": 4.5,
    "ultimatum": 3.8,
    "defcon": 4.5,
    "ballistic": 3.5,
    "airstrike": 3.5,
    "airstrikes": 3.5,
    "missile": 3.4,
    "missiles": 3.4,
    "sabotage": 3.5,
    "cyberattack": 3.2,
    # Tier 2: Kinetic & Military Operations
    "strike": 2.4,
    "strikes": 2.4,
    "drone": 2.1,
    "drones": 2.1,
    "artillery": 2.5,
    "shelling": 2.6,
    "bombardment": 3.0,
    "bomber": 2.8,
    "fighter jet": 2.4,
    "fighter jets": 2.4,
    "warplane": 2.5,
    "airspace": 2.4,
    "intercept": 2.2,
    "intercepted": 2.2,
    "incursion": 2.8,
    "warship": 2.5,
    "warships": 2.5,
    "aircraft carrier": 2.8,
    "carrier strike": 3.0,
    "destroyer": 2.3,
    "frigate": 2.2,
    "submarine": 2.5,
    "torpedo": 3.2,
    "troops": 2.0,
    "brigade": 2.0,
    "battalion": 2.0,
    "deployment": 2.0,
    "casualties": 2.2,
    "frontline": 2.0,
    "ransomware": 2.4,
    "gps jamming": 2.5,
    "blackout": 2.2,
    "escalation": 3.0,
    "do not travel": 3.2,
    "ordered departure": 4.5,
    "authorized departure": 3.6,
    "evacuation": 3.4,
    # Tier 3: Geopolitical / Defense Friction (passes 1.4 feed threshold)
    "sanctions": 1.6,
    "embargo": 2.0,
    "hezbollah": 1.8,
    "houthi": 2.0,
    "houthis": 2.0,
    "irgc": 2.0,
    "nato": 1.6,
    "pentagon": 1.5,
    "kremlin": 1.6,
    "idf": 1.7,
    "pla": 1.7,
    "military": 1.5,
    "naval": 1.5,
    "air defense": 2.0,
    "air defence": 2.0,
    "patriot": 1.8,
    "iron dome": 2.0,
    "drill": 1.6,
    "drills": 1.6,
    "exercise": 1.5,
    "reconnaissance": 1.7,
    "surveillance": 1.5,
    "convoy": 1.6,
    "tanker": 1.6,
    "strait": 1.6,
    "ammunition": 1.6,
    "weapons": 1.5,
    # Korean crisis keywords (for KR Trends)
    "전쟁": 3.0,
    "핵무기": 5.0,
    "핵실험": 5.0,
    "핵전쟁": 5.5,
    "핵미사일": 5.0,
    "핵위협": 4.5,
    "미사일": 3.5,
    "공습": 3.4,
    "포격": 3.0,
    "방독면": 3.0,
    "비상식량": 2.5,
    # De-escalation
    "ceasefire": -2.5,
    "truce": -2.5,
    "peace deal": -2.8,
    "peace talks": -2.0,
    "armistice": -2.5,
    "prisoner swap": -1.8,
    "diplomatic talks": -1.6,
    "de-escalation": -2.2,
}

MARITIME_OR_OSINT_TERMS: tuple[str, ...] = (
    "maritime",
    "tanker",
    "strait",
    "navigation",
    "warship",
    "destroyer",
    "frigate",
    "aircraft carrier",
    "submarine",
    "cyberattack",
    "subsea",
    "satellite",
    "airspace",
    "reconnaissance",
    "gps jamming",
)

SUPERPOWER_OUTBREAK_TERMS: dict[str, float] = {
    "declaration of war": 6.5,
    "declare war": 6.0,
    "declared war": 6.5,
    "formal war": 5.5,
    "article 5": 5.5,
    "nato-russia": 4.5,
    "direct clash": 4.5,
    "nuclear strike": 6.5,
    "nuclear detonation": 7.0,
    "tactical nuclear": 5.0,
    "icbm launch": 5.5,
    "defcon 1": 6.0,
    "general mobilization": 5.0,
    "strait blockade": 4.0,
    "full-scale invasion": 4.5,
    "선전포고": 6.5,
    "핵공격": 6.5,
    "총동원령": 5.0,
}

STOPWORDS: frozenset[str] = frozenset(
    {
        "about",
        "after",
        "amid",
        "and",
        "are",
        "been",
        "being",
        "before",
        "for",
        "from",
        "have",
        "into",
        "more",
        "near",
        "new",
        "now",
        "officials",
        "over",
        "report",
        "reports",
        "said",
        "say",
        "says",
        "that",
        "the",
        "their",
        "they",
        "this",
        "warns",
        "what",
        "whom",
        "will",
        "with",
        "year",
    }
)

GENERIC_CONFLICT_TOKENS: frozenset[str] = frozenset(
    {
        "attack",
        "attacks",
        "china",
        "defense",
        "defence",
        "drone",
        "drones",
        "forces",
        "gaza",
        "iran",
        "israel",
        "korea",
        "military",
        "missile",
        "missiles",
        "navy",
        "russia",
        "russian",
        "saudi",
        "strike",
        "strikes",
        "troops",
        "ukraine",
        "ukrainian",
        "war",
    }
)


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def compute_seconds_to_midnight(score: float) -> int:
    s = clamp(score, 0.0, 100.0)
    return max(5, int(round(((100.0 - s) / 100.0) ** 1.22 * 540)))


def is_noise(text: str) -> bool:
    lower = text.lower()
    return any(term in lower for term in NOISE_TERMS)


def _contains_term(lower_text: str, term: str) -> bool:
    if any(ord(ch) > 127 for ch in term):
        return term in lower_text
    return re.search(rf"\b{re.escape(term)}\b", lower_text) is not None


def classify_theater(text: str) -> str:
    lower = text.lower().replace("china lake", "california range")
    best_theater = "global"
    best_hits = 0
    for theater, terms in THEATER_KEYWORDS.items():
        hits = sum(
            1
            for term in terms
            if _contains_term(lower, term) or (term == "korea" and "korean" in lower)
        )
        if hits > best_hits:
            best_hits = hits
            best_theater = theater
    return best_theater


def score_article_escalation(text: str) -> float:
    lower = text.lower()
    score = 0.0
    for term, weight in ESCALATION_WEIGHTS.items():
        if _contains_term(lower, term):
            score += weight
    return round(score, 2)


def _identity_tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]{3,}", text.lower())
    return {w for w in words if w not in STOPWORDS and w not in GENERIC_CONFLICT_TOKENS}


def _same_event(tokens_a: set[str], theater_a: str, tokens_b: set[str], theater_b: str) -> bool:
    if theater_a != theater_b or not tokens_a or not tokens_b:
        return False
    shared = len(tokens_a & tokens_b)
    if shared >= 3:
        return True
    union = len(tokens_a | tokens_b)
    return shared >= 2 and (shared / max(1, union)) >= 0.22


def normalize_against_baseline(
    raw_value: float,
    history_values: list[float],
    default_median: float,
    min_scale: float,
) -> float:
    series = history_values if len(history_values) >= 3 else [default_median]
    med = float(median(series))
    abs_devs = [abs(x - med) for x in series]
    mad = float(median(abs_devs)) if abs_devs else 0.0
    scale = max(min_scale, 1.4826 * mad)
    z = (raw_value - med) / scale
    return round(clamp(54.0 + z * 14.0, 15.0, 95.0), 1)


def score_channel_outbreak(
    raw_value: float,
    history_values: list[float],
    default_median: float,
    min_scale: float,
    baseline_anchor: float = 38.0,
) -> float:
    """Map channel activity onto the 0-100 Outbreak scale (~38% current proxy-war baseline)."""
    series = history_values if len(history_values) >= 3 else [default_median]
    med = float(median(series))
    abs_devs = [abs(x - med) for x in series]
    mad = float(median(abs_devs)) if abs_devs else 0.0
    scale = max(min_scale, 1.4826 * mad)
    z = (raw_value - med) / scale
    return round(clamp(baseline_anchor + z * 12.0, 5.0, 98.0), 1)


def compute_superpower_surge(cluster_scores: list[tuple[str, int]]) -> float:
    """Compute Great-Power Outbreak layer (0-38 pts) reserved for direct superpower / declaration triggers."""
    if not cluster_scores:
        return 0.0
    total = 0.0
    for text, corroboration in cluster_scores:
        lower = text.lower()
        hits = sum(
            weight for term, weight in SUPERPOWER_OUTBREAK_TERMS.items() if _contains_term(lower, term)
        )
        if hits > 0:
            corrob_mult = 1.0 + min(0.5, max(0, corroboration - 1) * 0.25)
            total += min(20.0, hits * corrob_mult)
    return round(clamp(total, 0.0, 38.0), 2)


def compute_outbreak_composite(
    news_score: float,
    market_score: float,
    osint_score: float,
    attn_score: float,
    superpower_raw: float,
) -> tuple[float, dict[str, float]]:
    """3-layer Outbreak Index: Structural (8-28) + Velocity (2-34) + Superpower Triggers (0-38) = 0-100%."""
    structural_driver = news_score * 0.45 + osint_score * 0.35 + market_score * 0.20
    velocity_driver = news_score * 0.35 + market_score * 0.25 + osint_score * 0.20 + attn_score * 0.20

    superpower_pts = round(clamp(superpower_raw, 0.0, 38.0), 1)
    structural_pts = round(clamp(8.0 + (structural_driver / 100.0) * 20.0 + superpower_pts * 0.22, 8.0, 28.0), 1)
    velocity_pts = round(clamp(2.0 + (velocity_driver / 60.0) * 32.0 + superpower_pts * 0.26, 2.0, 34.0), 1)

    composite = round(clamp(structural_pts + velocity_pts + superpower_pts, 0.0, 100.0), 1)
    layers = {
        "structural": structural_pts,
        "velocity": velocity_pts,
        "superpower": superpower_pts,
    }
    return composite, layers


def _channel_for_signal(source_type: str, is_osint: bool) -> str:
    if source_type in ("youtube", "trends"):
        return "CH-04"
    if source_type in ("telegram", "reddit", "defense") or is_osint:
        return "CH-03"
    return "CH-01"


def filter_and_score_articles(
    articles: list[ArticleSignal],
    baseline_entries: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, float], dict[str, float], dict[str, float]]:
    """Filter noise, cluster duplicate events with related_sources, and score CH-01/03/04."""
    clusters: list[dict[str, Any]] = []
    seen_urls: set[str] = set()
    fresh_cutoff = (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")

    for art in articles:
        if art.published_at and art.published_at < fresh_cutoff:
            continue
        if art.url and art.url != "#" and art.url in seen_urls:
            continue
        combined = f"{art.title} {art.summary}".strip()
        if is_noise(combined):
            continue

        raw_score = score_article_escalation(combined)
        if abs(raw_score) < 1.4:
            continue

        if art.url and art.url != "#":
            seen_urls.add(art.url)

        if art.source_type in ("telegram", "reddit"):
            raw_score = clamp(raw_score, -3.5, 4.5)

        theater = classify_theater(combined)
        tokens = _identity_tokens(combined)
        is_osint = art.source_type == "defense" or any(
            term in combined.lower() for term in MARITIME_OR_OSINT_TERMS
        )

        matched = None
        for cluster in clusters:
            if any(
                _same_event(tokens, theater, member_toks, cluster["theater"])
                for member_toks in cluster["member_tokens"]
            ):
                matched = cluster
                break

        item_ref = {
            "title": art.title,
            "source_name": art.source_name,
            "url": art.url,
            "source_type": art.source_type,
        }

        if matched is not None:
            matched["sources"].add(art.source_name)
            matched["source_types"].add(art.source_type)
            matched["is_osint"] = matched["is_osint"] or is_osint
            if len(matched["member_tokens"]) < 3:
                matched["member_tokens"].append(tokens)
            if len(matched["related"]) < 6 and not any(
                r["url"] == art.url or r["title"] == art.title for r in matched["related"]
            ):
                matched["related"].append(item_ref)
            if abs(raw_score) > abs(matched["raw_score"]):
                matched["rep"] = art
                matched["raw_score"] = raw_score
        else:
            clusters.append(
                {
                    "rep": art,
                    "raw_score": raw_score,
                    "theater": theater,
                    "member_tokens": [tokens],
                    "is_osint": is_osint,
                    "sources": {art.source_name},
                    "source_types": {art.source_type},
                    "related": [item_ref],
                }
            )

    accepted: list[dict[str, Any]] = []
    theater_heat: dict[str, float] = {k: 0.0 for k in THEATER_KEYWORDS}
    news_scores: list[float] = []
    osint_scores: list[float] = []
    attention_scores: list[float] = []
    superpower_inputs: list[tuple[str, int]] = []

    for idx, cl in enumerate(clusters, start=1):
        art: ArticleSignal = cl["rep"]
        corroboration = len(cl["sources"])
        superpower_inputs.append((f"{art.title} {art.summary}", corroboration))
        multiplier = 1.0 + min(0.35, max(0, corroboration - 1) * 0.12)
        eff_score = cl["raw_score"] * multiplier

        theater = cl["theater"]
        if theater in theater_heat:
            theater_heat[theater] += max(0.0, eff_score)

        channel_code = _channel_for_signal(art.source_type, cl["is_osint"])
        if channel_code == "CH-04":
            traffic_boost = math.log10(max(10, art.traffic_hint)) * 0.6 if art.traffic_hint else 0.0
            attention_scores.append(abs(eff_score) * 0.8 + traffic_boost)
        elif channel_code == "CH-03":
            osint_scores.append(abs(eff_score) * 0.75)
            news_scores.append(eff_score * 0.5)
        else:
            news_scores.append(eff_score)

        abs_score = abs(eff_score)
        if abs_score >= 5.2:
            impact = "HIGH"
        elif abs_score >= 2.6:
            impact = "MED"
        else:
            impact = "LOW"

        delta_est = clamp(eff_score * 0.22, -2.5, 2.5)
        sign = "+" if delta_est >= 0 else ""

        base_summary = art.summary or f"First-hand {art.source_type.upper()} intelligence dispatch."
        summary = (
            f"[Corroborated by {corroboration} outlets] {base_summary}"
            if corroboration > 1
            else base_summary
        )

        related_others = [
            r for r in cl["related"] if r["url"] != art.url and r["title"] != art.title
        ][:5]

        accepted.append(
            {
                "id": f"sig-{idx:02d}",
                "timestamp": art.published_at,
                "channel": channel_code,
                "source_type": art.source_type,
                "theater": THEATER_CODES[theater],
                "impact": impact,
                "delta_effect": f"{sign}{delta_est:.1f}",
                "title": art.title,
                "summary": summary,
                "source_name": art.source_name,
                "url": art.url,
                "corroboration": corroboration,
                "related_sources": related_others,
                "_sort_weight": abs_score + (0.7 if corroboration > 1 else 0.0),
            }
        )

    accepted.sort(key=lambda item: (item["timestamp"][:13], item["_sort_weight"]), reverse=True)
    # Put top high-impact items near front while preserving freshness
    accepted.sort(key=lambda item: (item["_sort_weight"], item["timestamp"]), reverse=True)
    for item in accepted:
        item.pop("_sort_weight", None)

    # Calibrated top-cluster intensity so expanding feed volume doesn't inflate 0-100 score
    pos_news = sorted((max(0.0, s) for s in news_scores), reverse=True)
    top12_news = pos_news[:12]
    news_mean = (sum(top12_news) / len(top12_news)) if top12_news else 0.0
    news_raw = round(news_mean * 3.8 + math.log1p(len(pos_news)) * 2.5, 2)

    top10_osint = sorted(osint_scores, reverse=True)[:10]
    osint_mean = (sum(top10_osint) / len(top10_osint)) if top10_osint else 0.0
    osint_raw = round(osint_mean * 2.6 + math.log1p(len(osint_scores)) * 1.5, 2)

    top8_attn = sorted(attention_scores, reverse=True)[:8]
    attn_mean = (sum(top8_attn) / len(top8_attn)) if top8_attn else 0.0
    attention_raw = round(attn_mean * 2.2 + math.log1p(len(attention_scores)) * 1.4, 2)

    entries = baseline_entries or []
    news_hist = [float(e["news_raw"]) for e in entries if "news_raw" in e]
    osint_hist = [float(e["osint_raw"]) for e in entries if "osint_raw" in e]
    attn_hist = [float(e["attention_raw"]) for e in entries if "attention_raw" in e]

    superpower_raw = compute_superpower_surge(superpower_inputs)

    norm_scores = {
        "news": score_channel_outbreak(news_raw, news_hist, default_median=34.5, min_scale=6.0),
        "osint": score_channel_outbreak(osint_raw, osint_hist, default_median=18.5, min_scale=4.5),
        "attention": score_channel_outbreak(attention_raw, attn_hist, default_median=16.5, min_scale=4.5),
    }
    raw_metrics = {
        "news_raw": news_raw,
        "osint_raw": osint_raw,
        "attention_raw": attention_raw,
        "superpower_raw": superpower_raw,
    }
    return accepted[:MAX_SIGNALS], theater_heat, norm_scores, raw_metrics


def merge_rolling_signals(
    fresh_signals: list[dict[str, Any]],
    previous_signals: list[dict[str, Any]],
    now_dt: datetime,
    max_items: int = MAX_SIGNALS,
) -> list[dict[str, Any]]:
    """Retain <48h non-duplicate signals so the live feed stays rich across runs."""
    cutoff = (now_dt - timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")
    merged = list(fresh_signals)
    seen_keys = {
        (s.get("url") if s.get("url") != "#" else s.get("title", "")).lower()
        for s in merged
    }
    seen_titles = {s.get("title", "").lower()[:65] for s in merged}

    for old in previous_signals:
        if len(merged) >= max_items:
            break
        if str(old.get("id", "")).startswith("mkt-"):
            continue
        ts = str(old.get("timestamp") or "")
        if ts and ts < cutoff:
            continue
        key = (old.get("url") if old.get("url") != "#" else old.get("title", "")).lower()
        t_prefix = str(old.get("title", "")).lower()[:65]
        if key in seen_keys or t_prefix in seen_titles:
            continue
        seen_keys.add(key)
        seen_titles.add(t_prefix)
        merged.append(old)

    return merged[:max_items]


def score_market_stress(
    quotes: list[MarketQuote],
    baseline_entries: list[dict[str, Any]] | None = None,
) -> tuple[float, float, list[dict[str, Any]], str]:
    if not quotes:
        return 55.0, 55.0, [], "DEGRADED"

    raw_stress = 48.0
    signals: list[dict[str, Any]] = []
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    vix_only_excess = 0.0
    vix_stressed = False
    category_deltas: dict[str, list[float]] = {}
    stressed_categories: set[str] = set()

    for q in quotes:
        meta = MARKET_META.get(q.symbol, {})
        unit = meta.get("unit", "usd")
        should_emit = False

        if q.symbol == "^VIX":
            vix_only_excess = max(0.0, (q.price - 15.0) * 1.1) + max(0.0, q.pct_change * 0.7)
            if q.pct_change >= 4.0 or q.price >= 21.0:
                vix_stressed = True
            should_emit = abs(q.pct_change) >= 1.5 or q.price >= 20.0
        elif q.symbol == "ITA":
            delta = max(-2.5, q.pct_change * 1.8)
            category_deltas.setdefault("defense", []).append(delta)
            if q.pct_change >= 1.2:
                stressed_categories.add("defense")
            should_emit = abs(q.pct_change) >= 1.2
        elif q.symbol == "NG=F":
            delta = clamp(q.pct_change * 0.65, -2.0, 3.5)
            category_deltas.setdefault("energy", []).append(delta)
            if q.pct_change >= 2.5:
                stressed_categories.add("energy")
            should_emit = abs(q.pct_change) >= 2.0
        elif q.symbol in ("ZW=F", "ZC=F", "DBA"):
            food_scale = 0.55 if q.symbol in ("ZW=F", "ZC=F") else 0.9
            delta = clamp(q.pct_change * food_scale, -2.0, 3.5)
            category_deltas.setdefault("food", []).append(delta)
            if q.pct_change >= 1.8:
                stressed_categories.add("food")
            should_emit = abs(q.pct_change) >= 1.5
        elif q.symbol in ("DX-Y.NYB", "KRW=X"):
            delta = clamp(q.pct_change * 1.5, -1.8, 3.5)
            category_deltas.setdefault("currency", []).append(delta)
            if q.pct_change >= 0.7:
                stressed_categories.add("currency")
            should_emit = abs(q.pct_change) >= 0.65
        elif q.symbol == "BTC-USD":
            # 24/7 geopolitical liquidation / flight proxy: ignore normal +-3.5% crypto swings
            if abs(q.pct_change) >= 3.5:
                delta = clamp((abs(q.pct_change) - 3.0) * 0.75, 0.0, 3.5)
                category_deltas.setdefault("crypto", []).append(delta)
                if abs(q.pct_change) >= 4.5:
                    stressed_categories.add("crypto")
                should_emit = True
        else:
            # Crude (BZ=F, CL=F) and Gold (GC=F)
            is_crude = q.symbol in ("BZ=F", "CL=F")
            cat_key = "energy" if is_crude else "safe_haven"
            crude_scale = 0.65 if is_crude else 1.0
            delta = max(-4.0, q.pct_change * 2.4 * crude_scale)
            category_deltas.setdefault(cat_key, []).append(delta)
            if q.pct_change >= 1.2:
                stressed_categories.add(cat_key)
            should_emit = abs(q.pct_change) >= 1.2

        if should_emit:
            sign = "+" if q.pct_change >= 0 else ""
            effect = clamp(q.pct_change * 0.25, -2.0, 2.0)
            eff_sign = "+" if effect >= 0 else ""
            theater = meta.get("theater") or ("ME-HORMUZ" if q.symbol in ("CL=F", "BZ=F") else "GLOBAL")
            if unit == "cents":
                price_disp = f"{q.price:.2f}¢"
            elif unit == "krw":
                price_disp = f"₩{q.price:,.0f}"
            elif unit == "index":
                price_disp = f"{q.price:.2f}"
            else:
                price_disp = f"${q.price:,.2f}"
            war_note = meta.get("war_signal_en") or "Moved vs. prior close — priced into war-risk tape."
            signals.append(
                {
                    "id": f"mkt-{q.symbol}",
                    "timestamp": now_iso,
                    "channel": "CH-02",
                    "source_type": "market",
                    "theater": theater,
                    "impact": "HIGH" if abs(q.pct_change) >= 3.0 else "MED",
                    "delta_effect": f"{eff_sign}{effect:.1f}",
                    "title": f"{q.label} ({q.symbol}) {price_disp} ({sign}{q.pct_change:.2f}%)",
                    "summary": f"Prior close {q.prev_close:.2f} · {war_note}",
                    "source_name": "Global Market Telemetry",
                    "url": "#",
                    "corroboration": 1,
                    "related_sources": [],
                }
            )

    category_weights = {
        "energy": 1.5,
        "safe_haven": 1.0,
        "defense": 1.0,
        "food": 1.1,
        "currency": 1.1,
        "crypto": 1.0,
    }
    commodity_excess = sum(
        (sum(vals) / len(vals)) * category_weights.get(cat, 1.0)
        for cat, vals in category_deltas.items()
        if vals
    )
    stress_drivers = len(stressed_categories) + (1 if vix_stressed else 0)

    if stress_drivers == 1 and commodity_excess <= 1.0 and vix_only_excess > 0:
        vix_only_excess *= 0.6

    market_raw = round(clamp(raw_stress + vix_only_excess + commodity_excess, 15.0, 95.0), 2)
    entries = baseline_entries or []
    mkt_hist = [float(e["market_raw"]) for e in entries if "market_raw" in e]
    market_score = score_channel_outbreak(market_raw, mkt_hist, default_median=53.0, min_scale=5.0)

    is_spike = stress_drivers >= 2 and market_score >= 70.0
    return market_score, market_raw, signals, ("SPIKE" if is_spike else "ACTIVE")


def classify_tier(score: float) -> tuple[str, str, str, str]:
    if score >= 98:
        return (
            "WW3 OUTBREAK · FORMAL DECLARATION",
            "Threshold reached. Great-power war declarations & direct strategic clash active.",
            "3차 세계대전 개전 · 선전포고 임계 도달",
            "전면전 임계선(100%) 도달. 강대국 간 선전포고 및 직접 충돌이 현실화된 상태입니다.",
        )
    if score >= 85:
        return (
            "DEFCON 1 · IMMINENT WAR DECLARATION",
            "Eve of global war (1939 level). Mobilization & nuclear posture near breaking point.",
            "개전 직전 · 총동원 및 최후통첩 단계",
            "1939년 개전 전야 수준입니다. 비상 물자, 대피 경로 및 가족 연락망을 즉시 점검하세요.",
        )
    if score >= 65:
        return (
            "DEFCON 2 · SUPERPOWER BRINKMANSHIP",
            "Cuban-Missile-grade standoff. Direct great-power confrontation & nuclear signaling.",
            "위기 임계 · 강대국 직접 대치 국면",
            "쿠바 미사일 위기급 대치 국면입니다. 연료·현금·비상식량 점검이 필요한 경고 구간입니다.",
        )
    if score >= 45:
        return (
            "DEFCON 3 · MAJOR REGIONAL ESCALATION",
            "2022 Ukraine-scale shockwaves. Multi-theater kinetic strikes & supply-route disruption.",
            "확전 경보 · 대규모 지역전 격화",
            "2022년 우크라이나 침공 당시 수준의 충격파입니다. 에너지·해협 봉쇄 여부를 예의주시하세요.",
        )
    if score >= 25:
        return (
            "DEFCON 4 · CONTAINED PROXY FRICTION",
            "Regional wars & arms buildup continue, but roughly 60 points remain before WW3.",
            "국지전 지속 · 전면전까지 여유 구간",
            "다중 전선에서 국지전과 군비 경쟁이 진행 중이나, 3차 대전(100%)까지는 아직 상당한 여력이 있습니다.",
        )
    return (
        "DEFCON 5 · GLOBAL PEACETIME",
        "Rare planetary calm. Great-power channels open; outbreak risk remains minimal.",
        "평온 국면 · 글로벌 평화 상태",
        "강대국 간 직접 충돌 징후가 거의 없는 평시 상태입니다. 안심하고 일상을 유지하세요.",
    )


def update_baseline_data(
    existing_baseline: dict[str, Any],
    date_str: str,
    news_raw: float,
    osint_raw: float,
    market_raw: float,
    attention_raw: float,
) -> dict[str, Any]:
    window_days = int(existing_baseline.get("window_days", 30))
    entries = list(existing_baseline.get("entries") or [])
    new_entry = {
        "date": date_str,
        "news_raw": news_raw,
        "osint_raw": osint_raw,
        "market_raw": market_raw,
        "attention_raw": attention_raw,
    }
    if entries and entries[-1].get("date") == date_str:
        entries[-1] = new_entry
    else:
        entries.append(new_entry)
    return {
        "schema_version": existing_baseline.get("schema_version", "1.0"),
        "window_days": window_days,
        "entries": entries[-window_days:],
    }


TOPIC_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "id": "hormuz",
        "tag": "#Hormuz",
        "tag_ko": "#호르무즈·원유",
        "theater": "ME-HORMUZ",
        "query": "Hormuz",
        "keywords": ("hormuz", "persian gulf", "tanker", "brent", "oil sanction"),
    },
    {
        "id": "middle_east_strike",
        "tag": "#MiddleEastStrike",
        "tag_ko": "#중동·공습교전",
        "theater": "ME-HORMUZ",
        "query": "Iran",
        "keywords": ("iran", "israel", "tehran", "idf", "hezbollah", "houthi", "red sea", "riyadh"),
    },
    {
        "id": "nato_east",
        "tag": "#NATOFlank",
        "tag_ko": "#나토·동유럽전선",
        "theater": "EU-EAST",
        "query": "NATO",
        "keywords": ("nato", "poland", "baltic", "airspace", "article 5", "kaliningrad", "eastern flank"),
    },
    {
        "id": "ukraine_front",
        "tag": "#UkraineWar",
        "tag_ko": "#우크라·러시아",
        "theater": "EU-EAST",
        "query": "Ukraine",
        "keywords": ("ukraine", "kyiv", "kremlin", "russia", "black sea", "kharkiv", "crimea"),
    },
    {
        "id": "taiwan_strait",
        "tag": "#TaiwanStrait",
        "tag_ko": "#대만해협·인태",
        "theater": "EA-STRAIT",
        "query": "Taiwan",
        "keywords": ("taiwan", "taipei", "pla", "adiz", "south china sea", "okinawa", "philippines", "台湾"),
    },
    {
        "id": "korea_dmz",
        "tag": "#KoreaDMZ",
        "tag_ko": "#한반도·탄도미사일",
        "theater": "KR-DMZ",
        "query": "Korea",
        "keywords": ("north korea", "pyongyang", "dmz", "icbm", "east sea", "seoul", "북한", "한반도", "北朝鮮"),
    },
    {
        "id": "nuclear_deterrence",
        "tag": "#NuclearAlert",
        "tag_ko": "#핵·전략무기",
        "theater": "GLOBAL",
        "query": "nuclear",
        "keywords": ("nuclear", "warhead", "uranium", "enrichment", "hypersonic", "ballistic", "punggye", "natanz"),
    },
    {
        "id": "naval_carrier",
        "tag": "#CarrierFleet",
        "tag_ko": "#항모·해상작전",
        "theater": "GLOBAL",
        "query": "carrier",
        "keywords": ("carrier", "warship", "destroyer", "submarine", "blockade", "naval", "fleet"),
    },
    {
        "id": "cyber_subsea",
        "tag": "#SubseaCyber",
        "tag_ko": "#해저케이블·사이버",
        "theater": "CYBER-GRID",
        "query": "cyber",
        "keywords": ("cyber", "cyberattack", "subsea", "cable", "power grid", "blackout", "ransomware", "jamming"),
    },
    {
        "id": "grain_food",
        "tag": "#FoodCorridor",
        "tag_ko": "#식량·곡물위기",
        "theater": "EU-EAST",
        "query": "Wheat",
        "keywords": ("wheat", "grain", "corn", "food", "agri", "fertilizer"),
    },
    {
        "id": "drone_missile",
        "tag": "#DroneSwarm",
        "tag_ko": "#드론·방공망",
        "theater": "GLOBAL",
        "query": "drone",
        "keywords": ("drone", "drones", "air defense", "patriot", "thaad", "intercept"),
    },
    {
        "id": "diplomatic_evac",
        "tag": "#EmbassyAlert",
        "tag_ko": "#외교·철수경보",
        "theater": "GLOBAL",
        "query": "Departure",
        "keywords": ("do not travel", "ordered departure", "evacuation", "embassy", "ultimatum"),
    },
    {
        "id": "safe_haven_gold",
        "tag": "#WarGoldFX",
        "tag_ko": "#전쟁금·환율",
        "theater": "GLOBAL",
        "query": "Gold",
        "keywords": ("gold", "paxg", "dollar index", "krw", "vix", "bitcoin"),
    },
    {
        "id": "diplomacy_ceasefire",
        "tag": "#CeasefireTalks",
        "tag_ko": "#휴전·외교협상",
        "theater": "GLOBAL",
        "query": "ceasefire",
        "keywords": ("ceasefire", "truce", "peace talks", "summit", "de-escalation"),
    },
)


def extract_trending_topics(
    signals: list[dict[str, Any]],
    now_dt: datetime | None = None,
    max_topics: int = 6,
) -> list[dict[str, Any]]:
    now = now_dt or datetime.now(timezone.utc)
    recent_cutoff = (now - timedelta(hours=8)).strftime("%Y-%m-%dT%H:%M:%SZ")
    ranked: list[tuple[float, int, dict[str, Any]]] = []

    for topic in TOPIC_CATALOG:
        mentions = 0
        recent_hits = 0
        high_hits = 0
        corrob_bonus = 0
        kws = topic["keywords"]

        for sig in signals:
            hay = f"{sig.get('title', '')} {sig.get('summary', '')}".lower()
            if any(_contains_term(hay, kw) for kw in kws):
                mentions += 1
                if str(sig.get("timestamp") or "") >= recent_cutoff:
                    recent_hits += 1
                if sig.get("impact") == "HIGH":
                    high_hits += 1
                corrob_bonus += max(0, min(3, int(sig.get("corroboration", 1) or 1) - 1))

        if mentions < 1:
            continue

        velocity = recent_hits * 2.2 + mentions * 1.0 + high_hits * 1.4 + corrob_bonus * 0.4
        surge_pct = min(480, max(25, int(round(velocity * 24))))
        heat = "hot" if (recent_hits >= 2 or high_hits >= 2 or mentions >= 5) else "warm"
        ranked.append(
            (
                velocity,
                mentions,
                {
                    "id": topic["id"],
                    "tag": topic["tag"],
                    "tag_ko": topic["tag_ko"],
                    "theater": topic["theater"],
                    "query": topic["query"],
                    "mentions": mentions,
                    "surge_pct": surge_pct,
                    "heat": heat,
                },
            )
        )

    ranked.sort(key=lambda item: (item[0], item[1]), reverse=True)
    return [entry for _, _, entry in ranked[:max_topics]]


def compute_threat_alerts(
    market_tape: list[dict[str, Any]],
    trending_topics: list[dict[str, Any]],
    seismic_events: list[dict[str, Any]],
    theaters: list[dict[str, Any]],
    signals: list[dict[str, Any]],
    layers: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Map live surging signals, markets, topics, and seismic hits into targeted survival prep domains."""
    topic_map = {str(t.get("id")): t for t in (trending_topics or [])}
    quote_map = {str(q.get("symbol")): q for q in (market_tape or [])}
    theater_map = {str(th.get("id")): th for th in (theaters or [])}
    superpower_pts = float((layers or {}).get("superpower", 0.0) or 0.0)

    alerts: list[dict[str, Any]] = []

    # 1. Nuclear / Strategic / Evacuation Alert
    nuc_topic = topic_map.get("nuclear_deterrence")
    evac_topic = topic_map.get("diplomatic_evac")
    nuc_seismic = [
        ev
        for ev in (seismic_events or [])
        if ev.get("category") == "nuclear_watch"
        and (ev.get("is_explosion") or (ev.get("is_shallow") and float(ev.get("mag", 0.0) or 0.0) >= 3.8))
    ]
    nuc_topic_active = bool(nuc_topic and (nuc_topic.get("heat") == "hot" or int(nuc_topic.get("mentions", 0) or 0) >= 3))
    evac_topic_active = bool(evac_topic and (evac_topic.get("heat") == "hot" or int(evac_topic.get("mentions", 0) or 0) >= 2))
    if superpower_pts > 0 or nuc_seismic or nuc_topic_active or evac_topic_active:
        reasons_en: list[str] = []
        reasons_ko: list[str] = []
        if superpower_pts > 0:
            reasons_en.append(f"Superpower trigger +{superpower_pts:.1f}p")
            reasons_ko.append(f"강대국 확전 트리거 +{superpower_pts:.1f}p")
        if nuc_seismic:
            top_ev = nuc_seismic[0]
            reasons_en.append(f"USGS M{float(top_ev.get('mag', 0.0)):.1f} near {top_ev.get('watch_site', 'test site')}")
            reasons_ko.append(f"USGS M{float(top_ev.get('mag', 0.0)):.1f} 지진 ({top_ev.get('watch_site', '감시 구역')})")
        if nuc_topic_active:
            surge = int(nuc_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{nuc_topic.get('tag', '#NuclearAlert')} (+{surge}%)")
            reasons_ko.append(f"{nuc_topic.get('tag_ko', '#핵·전략무기')} (+{surge}%)")
        if evac_topic_active:
            surge = int(evac_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{evac_topic.get('tag', '#EmbassyAlert')} (+{surge}%)")
            reasons_ko.append(f"{evac_topic.get('tag_ko', '#외교·철수경보')} (+{surge}%)")
        for sym in ("PAXG-USD", "GC=F"):
            q = quote_map.get(sym)
            if q and float(q.get("pct_change", 0.0) or 0.0) >= 2.0:
                pct = float(q.get("pct_change", 0.0) or 0.0)
                reasons_en.append(f"{sym} +{pct:.2f}%")
                reasons_ko.append(f"{q.get('label_ko', sym)} +{pct:.2f}%")
                break

        is_high = superpower_pts > 0 or bool(nuc_seismic) or bool(nuc_topic and nuc_topic.get("heat") == "hot")
        alerts.append(
            {
                "id": "nuclear",
                "severity": "high" if is_high else "elevated",
                "icon": "☢️",
                "title": "Nuclear Posture & Evacuation Posture Alert",
                "title_ko": "핵·전략 위협 및 대사관 철수 경보",
                "reason": " · ".join(reasons_en),
                "reason_ko": " · ".join(reasons_ko),
                "item_ids": ["respirator_mask", "crank_radio", "gobag_pack", "doc_pouch"],
                "action_ids": ["shelter_finder", "emergency_radio"],
                "theater": "GLOBAL",
            }
        )

    # 2. Energy & Maritime Chokepoint Shock
    energy_quotes = [quote_map[s] for s in ("BZ=F", "CL=F", "NG=F") if s in quote_map]
    hot_energy = [q for q in energy_quotes if float(q.get("pct_change", 0.0) or 0.0) >= 3.0]
    hormuz_topic = topic_map.get("hormuz")
    hormuz_active = bool(hormuz_topic and (hormuz_topic.get("heat") == "hot" or int(hormuz_topic.get("mentions", 0) or 0) >= 3))
    if hot_energy or hormuz_active:
        max_energy_pct = max((float(q.get("pct_change", 0.0) or 0.0) for q in hot_energy), default=0.0)
        reasons_en = []
        reasons_ko = []
        for q in sorted(hot_energy, key=lambda x: float(x.get("pct_change", 0.0) or 0.0), reverse=True)[:2]:
            pct = float(q.get("pct_change", 0.0) or 0.0)
            reasons_en.append(f"{q.get('symbol')} +{pct:.2f}%")
            reasons_ko.append(f"{q.get('label_ko', q.get('symbol'))} +{pct:.2f}%")
        if hormuz_active:
            surge = int(hormuz_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{hormuz_topic.get('tag', '#Hormuz')} (+{surge}%)")
            reasons_ko.append(f"{hormuz_topic.get('tag_ko', '#호르무즈·원유')} (+{surge}%)")
        is_high = max_energy_pct >= 5.0 or (max_energy_pct >= 3.0 and hormuz_active)
        alerts.append(
            {
                "id": "energy",
                "severity": "high" if is_high else "elevated",
                "icon": "🛢️",
                "title": "Energy & Maritime Chokepoint Shock",
                "title_ko": "에너지·해협 봉쇄 쇼크 (연료·전력 대비)",
                "reason": " · ".join(reasons_en),
                "reason_ko": " · ".join(reasons_ko),
                "item_ids": ["power_bank", "camp_stove", "solar_panel", "led_lantern"],
                "action_ids": ["offline_maps"],
                "theater": "ME-HORMUZ",
            }
        )

    # 3. Food Corridor & Grain Supply Alert
    food_quotes = [quote_map[s] for s in ("ZW=F", "ZC=F", "DBA") if s in quote_map]
    hot_food = [q for q in food_quotes if float(q.get("pct_change", 0.0) or 0.0) >= 2.5]
    grain_topic = topic_map.get("grain_food")
    grain_active = bool(grain_topic and int(grain_topic.get("mentions", 0) or 0) >= 2)
    if hot_food or grain_active:
        max_food_pct = max((float(q.get("pct_change", 0.0) or 0.0) for q in hot_food), default=0.0)
        reasons_en = []
        reasons_ko = []
        for q in sorted(hot_food, key=lambda x: float(x.get("pct_change", 0.0) or 0.0), reverse=True)[:2]:
            pct = float(q.get("pct_change", 0.0) or 0.0)
            reasons_en.append(f"{q.get('label', q.get('symbol'))} ({q.get('symbol')}) +{pct:.2f}%")
            reasons_ko.append(f"{q.get('label_ko', q.get('symbol'))} +{pct:.2f}%")
        if grain_active:
            surge = int(grain_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{grain_topic.get('tag', '#FoodCorridor')} (+{surge}%)")
            reasons_ko.append(f"{grain_topic.get('tag_ko', '#식량·곡물위기')} (+{surge}%)")
        alerts.append(
            {
                "id": "food",
                "severity": "high" if max_food_pct >= 4.5 else "elevated",
                "icon": "🌾",
                "title": "Grain & Food Supply Disruption Watch",
                "title_ko": "곡물·식량 공급망 급등 경보",
                "reason": " · ".join(reasons_en),
                "reason_ko": " · ".join(reasons_ko),
                "item_ids": ["shelf_food", "water_tabs", "water_filter", "camp_stove"],
                "action_ids": [],
                "theater": "EU-EAST",
            }
        )

    # 4. Korean Peninsula / FX Capital Flight Alert
    krw_q = quote_map.get("KRW=X")
    krw_pct = float(krw_q.get("pct_change", 0.0) or 0.0) if krw_q else 0.0
    kr_topic = topic_map.get("korea_dmz")
    kr_topic_active = bool(kr_topic and (kr_topic.get("heat") == "hot" or int(kr_topic.get("mentions", 0) or 0) >= 2))
    kr_th = theater_map.get("KR-DMZ") or {}
    kr_th_delta = float(kr_th.get("delta_24h", 0.0) or 0.0)
    kr_th_score = float(kr_th.get("score", 0.0) or 0.0)
    if krw_pct >= 0.8 or kr_topic_active or kr_th_delta >= 1.5 or kr_th_score >= 55.0:
        reasons_en = []
        reasons_ko = []
        if krw_pct >= 0.8:
            reasons_en.append(f"USD/KRW +{krw_pct:.2f}%")
            reasons_ko.append(f"원/달러 환율 +{krw_pct:.2f}%")
        if kr_topic_active:
            surge = int(kr_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{kr_topic.get('tag', '#KoreaDMZ')} (+{surge}%)")
            reasons_ko.append(f"{kr_topic.get('tag_ko', '#한반도·탄도미사일')} (+{surge}%)")
        if kr_th_delta >= 1.5 or kr_th_score >= 55.0:
            reasons_en.append(f"KR-DMZ {kr_th_score:.1f}% ({kr_th_delta:+.1f}p)")
            reasons_ko.append(f"한반도 전선 {kr_th_score:.1f}% ({kr_th_delta:+.1f}p)")
        alerts.append(
            {
                "id": "korea",
                "severity": "high" if (krw_pct >= 1.4 or kr_th_score >= 60.0) else "elevated",
                "icon": "🇰🇷",
                "title": "Korean Peninsula & FX Stress Alert",
                "title_ko": "한반도 긴장 · 원/달러 급변동 경보",
                "reason": " · ".join(reasons_en),
                "reason_ko": " · ".join(reasons_ko),
                "item_ids": ["doc_pouch", "power_bank", "gobag_pack", "ifa_kit"],
                "action_ids": ["shelter_finder", "family_protocol"],
                "theater": "KR-DMZ",
            }
        )

    # 5. Cyber & Subsea Grid Disruption Alert
    cyber_topic = topic_map.get("cyber_subsea")
    cyber_topic_active = bool(cyber_topic and int(cyber_topic.get("mentions", 0) or 0) >= 2)
    cyber_high_sigs = [s for s in (signals or []) if s.get("theater") == "CYBER-GRID" and s.get("impact") == "HIGH"]
    if cyber_topic_active or cyber_high_sigs:
        reasons_en = []
        reasons_ko = []
        if cyber_topic_active:
            surge = int(cyber_topic.get("surge_pct", 0) or 0)
            reasons_en.append(f"{cyber_topic.get('tag', '#SubseaCyber')} (+{surge}%)")
            reasons_ko.append(f"{cyber_topic.get('tag_ko', '#해저케이블·사이버')} (+{surge}%)")
        if cyber_high_sigs:
            reasons_en.append(f"{len(cyber_high_sigs)} HIGH grid alert(s)")
            reasons_ko.append(f"고위험 인프라 경보 {len(cyber_high_sigs)}건")
        alerts.append(
            {
                "id": "cyber",
                "severity": "high" if (cyber_topic and cyber_topic.get("heat") == "hot") else "elevated",
                "icon": "⚡",
                "title": "Cyber & Subsea Infrastructure Disruption",
                "title_ko": "사이버·해저케이블·전력망 마비 대비",
                "reason": " · ".join(reasons_en),
                "reason_ko": " · ".join(reasons_ko),
                "item_ids": ["power_bank", "crank_radio", "solar_panel", "led_lantern"],
                "action_ids": ["offline_maps", "emergency_radio"],
                "theater": "CYBER-GRID",
            }
        )

    alerts.sort(key=lambda a: 0 if a.get("severity") == "high" else 1)
    return alerts


def build_top_drivers(
    combined_signals: list[dict[str, Any]], max_drivers: int = 3
) -> list[dict[str, Any]]:
    scored: list[tuple[float, int, dict[str, Any]]] = []
    for idx, sig in enumerate(combined_signals):
        try:
            delta_val = abs(float(str(sig.get("delta_effect", "0")).replace("p", "") or 0.0))
        except ValueError:
            delta_val = 0.0
        impact_bonus = 0.55 if sig.get("impact") == "HIGH" else 0.0
        corrob = max(1, int(sig.get("corroboration", 1) or 1))
        corrob_bonus = 0.35 * min(4, corrob - 1)
        seismic_bonus = 0.45 if str(sig.get("id", "")).startswith("usgs-") else 0.0
        rank_score = delta_val + impact_bonus + corrob_bonus + seismic_bonus
        scored.append((rank_score, -idx, sig))

    scored.sort(reverse=True)

    picked: list[dict[str, Any]] = []
    theater_counts: dict[str, int] = {}
    overflow: list[dict[str, Any]] = []
    for _, _, sig in scored:
        th = str(sig.get("theater") or "GLOBAL")
        if theater_counts.get(th, 0) >= 2:
            overflow.append(sig)
            continue
        theater_counts[th] = theater_counts.get(th, 0) + 1
        picked.append(sig)
        if len(picked) >= max_drivers:
            break

    while len(picked) < max_drivers and overflow:
        picked.append(overflow.pop(0))

    drivers: list[dict[str, Any]] = []
    for rank, sig in enumerate(picked, start=1):
        corrob = max(1, int(sig.get("corroboration", 1) or 1))
        sid = str(sig.get("id", ""))
        ch = str(sig.get("channel") or "CH-01")
        if sid.startswith("usgs-"):
            reason_en = "☢️ Seismic Watch"
            reason_ko = "☢️ 지진·핵시설 감시"
        elif corrob >= 2:
            reason_en = f"✓ {corrob}-Outlet Verified"
            reason_ko = f"✓ {corrob}개 출처 교차검증"
        elif ch == "CH-02":
            reason_en = "⚡ War-Market Move"
            reason_ko = "⚡ 전쟁 선물 변동"
        elif ch == "CH-03":
            reason_en = "🛰️ OSINT / Defense"
            reason_ko = "🛰️ OSINT · 군사 포착"
        else:
            reason_en = "📡 Breaking Wire"
            reason_ko = "📡 핵심 외신 속보"

        drivers.append(
            {
                "rank": rank,
                "id": sid,
                "title": sig.get("title", ""),
                "theater": sig.get("theater", "GLOBAL"),
                "channel": ch,
                "impact": sig.get("impact", "MED"),
                "delta_effect": sig.get("delta_effect", "+0.0"),
                "source_name": sig.get("source_name", ""),
                "url": sig.get("url", "#"),
                "corroboration": corrob,
                "reason_tag": reason_en,
                "reason_tag_ko": reason_ko,
            }
        )
    return drivers


def build_tension_payload(
    existing_data: dict[str, Any],
    articles: list[ArticleSignal],
    quotes: list[MarketQuote],
    source_errors: list[str],
    mode: str,
    baseline_data: dict[str, Any] | None = None,
    seismic_events: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = now_dt.strftime("%Y-%m-%d")

    prev_overall = existing_data.get("overall") or {}
    prev_score = float(prev_overall.get("score", 40.0))

    baseline = baseline_data or {"schema_version": "1.0", "window_days": 30, "entries": []}
    baseline_entries = list(baseline.get("entries") or [])

    article_signals, theater_heat, norm_scores, raw_metrics = filter_and_score_articles(
        articles, baseline_entries=baseline_entries
    )
    market_score, market_raw, market_signals, market_status = score_market_stress(
        quotes, baseline_entries=baseline_entries
    )

    news_score = norm_scores["news"]
    osint_score = norm_scores["osint"]
    attn_score = norm_scores["attention"]

    prev_channels = {ch["id"]: ch for ch in existing_data.get("channels", [])}
    news_failed = not any(a.source_type in ("rss", "gdelt") for a in articles)
    osint_failed = not any(
        a.source_type in ("telegram", "reddit", "defense", "rss", "gdelt") for a in articles
    )
    attn_failed = not any(a.source_type in ("youtube", "trends") for a in articles)

    if news_failed:
        news_score = float(prev_channels.get("news_gdelt", {}).get("score", 38.0))
    if osint_failed:
        osint_score = float(prev_channels.get("osint_maritime", {}).get("score", 38.0))
    if attn_failed:
        attn_score = float(prev_channels.get("public_attention", {}).get("score", 36.0))

    composite, layers = compute_outbreak_composite(
        news_score=news_score,
        market_score=market_score,
        osint_score=osint_score,
        attn_score=attn_score,
        superpower_raw=float(raw_metrics.get("superpower_raw", 0.0)),
    )
    points_to_ww3 = round(max(0.0, 100.0 - composite), 1)

    history = list(existing_data.get("history") or [])
    if history and history[-1].get("date") == today_str:
        history[-1] = {"date": today_str, "score": composite}
    else:
        history.append({"date": today_str, "score": composite})
    history = history[-30:]

    prev_day_score = float(history[-2]["score"]) if len(history) >= 2 else prev_score
    ref_7d_score = float(history[max(0, len(history) - 8)]["score"]) if history else prev_score
    delta_24h = round(composite - prev_day_score, 1)
    delta_7d = round(composite - ref_7d_score, 1)

    tier, label_en, tier_ko, label_ko = classify_tier(composite)
    sec_to_midnight = compute_seconds_to_midnight(composite)

    prev_theaters_by_id = {th["id"]: th for th in existing_data.get("theaters", [])}
    is_legacy_scale = not prev_overall.get("layers")
    theaters = []
    for meta in DEFAULT_THEATER_META:
        tid = meta["id"]
        old_s = float(prev_theaters_by_id.get(tid, {}).get("score", 35.0))
        if is_legacy_scale and old_s > 72.0:
            old_s = round(clamp(old_s - 24.0, 20.0, 62.0), 1)
        heat = theater_heat.get(tid, 0.0)
        target = clamp(18.0 + min(54.0, math.sqrt(max(0.0, heat)) * 5.6), 12.0, 88.0)
        new_s = round(old_s * 0.55 + target * 0.45, 1) if articles else old_s
        prev_th = prev_theaters_by_id.get(tid, {})
        prev_hist = [round(float(x), 1) for x in (prev_th.get("history") or [])]
        if not prev_hist:
            prev_hist = [round(clamp(old_s - (6 - i) * 0.4, 8.0, 95.0), 1) for i in range(6)] + [round(old_s, 1)]
        if prev_th.get("history_date") == today_str:
            prev_hist[-1] = new_s
        else:
            prev_hist.append(new_s)
        theaters.append(
            {
                "id": tid,
                "name": meta["name"],
                "name_ko": meta["name_ko"],
                "code": meta["code"],
                "score": new_s,
                "delta_24h": round(new_s - old_s, 1),
                "history": prev_hist[-14:],
                "history_date": today_str,
                "status": meta["status"],
                "status_ko": meta["status_ko"],
            }
        )

    channels = [
        {
            "id": "news_gdelt",
            "name": "Global Wire & GDELT",
            "name_ko": "글로벌 외신 · GDELT",
            "code": "CH-01",
            "source_hint": "BBC · Al Jazeera · Guardian · F24 · NPR · UN · Google News",
            "score": round(news_score, 1),
            "delta_24h": round(news_score - float(prev_channels.get("news_gdelt", {}).get("score", news_score)), 1),
            "weight": 0.35,
            "status": "DEGRADED" if news_failed else ("SPIKE" if news_score >= 75 else "ACTIVE"),
        },
        {
            "id": "market_stress",
            "name": "War-Risk Market Tape",
            "name_ko": "전쟁 리스크 시장 지표",
            "code": "CH-02",
            "source_hint": "Oil · NatGas · Wheat/Food · Gold · DXY/KRW · BTC · VIX · Defense",
            "score": round(market_score, 1),
            "delta_24h": round(market_score - float(prev_channels.get("market_stress", {}).get("score", market_score)), 1),
            "weight": 0.25,
            "status": market_status,
        },
        {
            "id": "osint_maritime",
            "name": "Telegram OSINT & Defense Intel",
            "name_ko": "텔레그램 OSINT · 군사 전문지",
            "code": "CH-03",
            "source_hint": "5 OSINT Telegrams · USNI · The War Zone · Defense News · Naval News",
            "score": round(osint_score, 1),
            "delta_24h": round(osint_score - float(prev_channels.get("osint_maritime", {}).get("score", osint_score)), 1),
            "weight": 0.20,
            "status": "DEGRADED" if osint_failed else ("SPIKE" if osint_score >= 75 else "ACTIVE"),
        },
        {
            "id": "public_attention",
            "name": "YouTube & Global Search Surge",
            "name_ko": "유튜브 보도 · 글로벌 검색 급등",
            "code": "CH-04",
            "source_hint": "5 Broadcast YouTube Feeds · Google Trends (US/UK/DE/KR)",
            "score": round(attn_score, 1),
            "delta_24h": round(attn_score - float(prev_channels.get("public_attention", {}).get("score", attn_score)), 1),
            "weight": 0.20,
            "status": "DEGRADED" if attn_failed else ("SPIKE" if attn_score >= 75 else "ACTIVE"),
        },
    ]

    seismic_signals: list[dict[str, Any]] = []
    for ev in seismic_events or []:
        mag_f = float(ev.get("mag", 0.0) or 0.0)
        if ev.get("category") == "nuclear_watch" and (
            ev.get("is_explosion") or (ev.get("is_shallow") and mag_f >= 3.8)
        ):
            dist_txt = f" ({ev['distance_km']} km from {ev['watch_site']})" if ev.get("distance_km") is not None else ""
            seismic_signals.append(
                {
                    "id": f"usgs-{ev['id']}",
                    "timestamp": ev.get("time", now_iso),
                    "channel": "CH-03",
                    "source_type": "osint",
                    "theater": ev.get("theater", "GLOBAL"),
                    "impact": "HIGH" if mag_f >= 4.5 or ev.get("is_explosion") else "MED",
                    "delta_effect": "+1.2",
                    "title": f"USGS M{mag_f:.1f} shallow seismic event near {ev.get('watch_site')}",
                    "summary": f"{ev.get('place', '')} · depth {ev.get('depth_km', 0)} km{dist_txt}",
                    "source_name": "USGS Seismic Monitor",
                    "url": ev.get("url", "https://earthquake.usgs.gov/"),
                    "corroboration": 1,
                    "related_sources": [],
                }
            )

    fresh_combined = seismic_signals + market_signals + article_signals
    if mode == "mock":
        combined_signals = fresh_combined[:MAX_SIGNALS]
    else:
        combined_signals = merge_rolling_signals(
            fresh_signals=fresh_combined,
            previous_signals=existing_data.get("signals", []),
            now_dt=now_dt,
            max_items=MAX_SIGNALS,
        )

    top_drivers = build_top_drivers(combined_signals)
    trending_topics = extract_trending_topics(combined_signals, now_dt=now_dt)

    market_tape = [
        {
            "symbol": q.symbol,
            "label": q.label,
            "label_ko": MARKET_META.get(q.symbol, {}).get("label_ko", q.label),
            "category": MARKET_META.get(q.symbol, {}).get("category", q.category),
            "unit": MARKET_META.get(q.symbol, {}).get("unit", "usd"),
            "price": q.price,
            "prev_close": q.prev_close,
            "pct_change": q.pct_change,
            "sparkline": list(q.sparkline) if q.sparkline else [q.prev_close, q.price],
            "war_signal": MARKET_META.get(q.symbol, {}).get("war_signal_en", ""),
            "war_signal_ko": MARKET_META.get(q.symbol, {}).get("war_signal_ko", ""),
        }
        for q in quotes
    ]

    threat_alerts = compute_threat_alerts(
        market_tape=market_tape,
        trending_topics=trending_topics,
        seismic_events=list(seismic_events or []),
        theaters=theaters,
        signals=combined_signals,
        layers=layers,
    )

    osint_count = sum(1 for s in combined_signals if s.get("channel") == "CH-03")
    attn_count = sum(1 for s in combined_signals if s.get("channel") == "CH-04")
    corroborated_count = sum(1 for s in combined_signals if int(s.get("corroboration", 1)) > 1)

    top_theater = max(theaters, key=lambda t: t["score"], default={"name": "Global", "name_ko": "글로벌"})
    sign_str = "+" if delta_24h >= 0 else ""
    briefing_en = (
        f"WW3 Outbreak Index stands at {composite:.1f}% ({points_to_ww3:.1f} pts below 100% War Declaration · {sign_str}{delta_24h:.1f}p vs 24h), "
        f"led by {top_theater['name']}. "
        f"Tracking {len(combined_signals)} verified signals across wire, defense press, 5 OSINT Telegrams, YouTube, and market tape."
    )
    briefing_ko = (
        f"현재 3차 세계대전 개전 지수는 {composite:.1f}%(100% 선전포고 임계까지 {points_to_ww3:.1f}p 여유 · {sign_str}{delta_24h:.1f}p)이며 '{top_theater['name_ko']}' 전선이 가장 뜨겁습니다. "
        f"외신·군사 전문지·텔레그램 OSINT 5곳·유튜브·시장에서 검증된 {len(combined_signals)}건의 징후를 추적 중입니다."
    )

    effective_mode = mode
    if mode == "live" and source_errors:
        effective_mode = "partial"

    next_baseline = update_baseline_data(
        existing_baseline=baseline,
        date_str=today_str,
        news_raw=raw_metrics["news_raw"],
        osint_raw=raw_metrics["osint_raw"],
        market_raw=market_raw,
        attention_raw=raw_metrics["attention_raw"],
    )

    tension_payload = {
        "schema_version": "2.0",
        "mode": effective_mode,
        "updated_at": now_iso,
        "raw_scanned_count": len(articles) + len(quotes),
        "overall": {
            "score": composite,
            "points_to_ww3": points_to_ww3,
            "layers": layers,
            "delta_24h": delta_24h,
            "delta_7d": delta_7d,
            "seconds_to_midnight": sec_to_midnight,
            "tier": tier,
            "tier_ko": tier_ko,
            "label": label_en,
            "label_ko": label_ko,
            "briefing": briefing_en,
            "briefing_ko": briefing_ko,
            "top_drivers": top_drivers,
        },
        "market_tape": market_tape,
        "seismic_events": list(seismic_events or []),
        "trending_topics": trending_topics,
        "threat_alerts": threat_alerts,
        "pulse_metrics": {
            "osint_dispatches": osint_count,
            "doomscroll_signals": attn_count,
            "multi_source_clusters": corroborated_count,
            "total_signals": len(combined_signals),
        },
        "history": history,
        "historical_markers": existing_data.get("historical_markers", []),
        "theaters": theaters,
        "channels": channels,
        "what_if_scenarios": existing_data.get("what_if_scenarios", []),
        "signals": combined_signals,
    }
    return tension_payload, next_baseline
