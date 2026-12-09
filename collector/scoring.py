"""Noise filtering, event clustering, rolling baseline normalization, and 0-100 scoring."""

from __future__ import annotations

from datetime import datetime, timezone
import math
import re
from statistics import median
from typing import Any

from sources import ArticleSignal, MarketQuote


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
    "champions league",
)

THEATER_KEYWORDS: dict[str, tuple[str, ...]] = {
    "middle_east": (
        "hormuz",
        "red sea",
        "iran",
        "israel",
        "gaza",
        "lebanon",
        "yemen",
        "houthi",
        "syria",
        "gulf",
        "iraq",
        "tehran",
        "saudi",
        "riyadh",
    ),
    "eastern_europe": (
        "ukraine",
        "russia",
        "kyiv",
        "moscow",
        "nato",
        "baltic",
        "black sea",
        "belarus",
        "poland",
        "crimea",
        "eastern europe",
        "donetsk",
        "zaporizhzhia",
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
    ),
    "korean_peninsula": (
        "korea",
        "pyongyang",
        "seoul",
        "dmz",
        "east sea",
        "yellow sea",
        "kim jong",
        "한반도",
        "북한",
        "미사일",
    ),
    "east_asia": (
        "taiwan",
        "south china sea",
        "strait",
        "beijing",
        "china",
        "philippines",
        "japan",
        "pla",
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

ESCALATION_WEIGHTS: dict[str, float] = {
    "nuclear": 5.5,
    "blockade": 5.0,
    "mobilization": 4.5,
    "missile": 3.5,
    "ballistic": 3.5,
    "airstrike": 3.5,
    "strike": 2.5,
    "drone": 2.0,
    "sabotage": 3.5,
    "cyberattack": 3.0,
    "warship": 2.5,
    "submarine": 2.5,
    "troops": 2.0,
    "sanctions": 1.5,
    "escalation": 3.0,
    "전쟁": 3.0,
    "핵무기": 5.0,
    "핵실험": 5.0,
    "핵전쟁": 5.5,
    "핵미사일": 5.0,
    "핵위협": 4.5,
    "미사일": 3.5,
    "방독면": 3.0,
    "비상식량": 2.5,
    "ceasefire": -2.5,
    "truce": -2.5,
    "diplomatic talks": -1.5,
}

MARITIME_OR_OSINT_TERMS: tuple[str, ...] = (
    "maritime",
    "tanker",
    "strait",
    "navigation",
    "warship",
    "submarine",
    "cyberattack",
    "subsea",
    "satellite",
    "airspace",
    "reconnaissance",
)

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
        "drone",
        "drones",
        "gaza",
        "iran",
        "israel",
        "korea",
        "missile",
        "missiles",
        "russia",
        "russian",
        "saudi",
        "strike",
        "strikes",
        "ukraine",
        "ukrainian",
        "war",
    }
)


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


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
    return score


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
    return shared >= 2 and (shared / max(1, union)) >= 0.20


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


def _channel_for_signal(source_type: str, is_osint: bool) -> str:
    if source_type in ("youtube", "trends"):
        return "CH-04"
    if source_type in ("telegram", "reddit") or is_osint:
        return "CH-03"
    return "CH-01"


def filter_and_score_articles(
    articles: list[ArticleSignal],
    baseline_entries: list[dict[str, Any]] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, float], dict[str, float], dict[str, float]]:
    """Filter noise, cluster duplicate events, and normalize CH-01 / CH-03 / CH-04."""
    clusters: list[dict[str, Any]] = []

    for art in articles:
        combined = f"{art.title} {art.summary}".strip()
        if is_noise(combined):
            continue

        raw_score = score_article_escalation(combined)
        # Minimum escalation signal guard keeps unrelated tech/general stories out
        if abs(raw_score) < 2.0:
            continue

        # Anti-rumor cap on single-source Telegram/Reddit items until corroborated
        if art.source_type in ("telegram", "reddit"):
            raw_score = clamp(raw_score, -3.5, 4.5)

        theater = classify_theater(combined)
        tokens = _identity_tokens(combined)
        is_osint = any(term in combined.lower() for term in MARITIME_OR_OSINT_TERMS)

        matched = None
        for cluster in clusters:
            if _same_event(tokens, theater, cluster["tokens"], cluster["theater"]):
                matched = cluster
                break

        if matched is not None:
            matched["sources"].add(art.source_name)
            matched["source_types"].add(art.source_type)
            matched["tokens"] |= tokens
            matched["is_osint"] = matched["is_osint"] or is_osint
            if abs(raw_score) > abs(matched["raw_score"]):
                matched["rep"] = art
                matched["raw_score"] = raw_score
        else:
            clusters.append(
                {
                    "rep": art,
                    "raw_score": raw_score,
                    "theater": theater,
                    "tokens": tokens,
                    "is_osint": is_osint,
                    "sources": {art.source_name},
                    "source_types": {art.source_type},
                }
            )

    accepted: list[dict[str, Any]] = []
    theater_heat: dict[str, float] = {k: 0.0 for k in THEATER_KEYWORDS}
    news_scores: list[float] = []
    osint_raw = 0.0
    attention_raw = 0.0

    for idx, cl in enumerate(clusters, start=1):
        art: ArticleSignal = cl["rep"]
        corroboration = len(cl["sources"])
        multiplier = 1.0 + min(0.35, max(0, corroboration - 1) * 0.12)
        eff_score = cl["raw_score"] * multiplier

        theater = cl["theater"]
        if theater in theater_heat:
            theater_heat[theater] += max(0.0, eff_score)

        channel_code = _channel_for_signal(art.source_type, cl["is_osint"])
        if channel_code == "CH-04":
            traffic_boost = math.log10(max(10, art.traffic_hint)) * 0.8 if art.traffic_hint else 0.0
            attention_raw += max(1.0, abs(eff_score) * 0.8 + traffic_boost)
        elif channel_code == "CH-03":
            osint_raw += max(1.0, abs(eff_score) * 0.7)
            news_scores.append(eff_score * 0.6)
        else:
            news_scores.append(eff_score)

        abs_score = abs(eff_score)
        if abs_score >= 5.0:
            impact = "HIGH"
        elif abs_score >= 2.5:
            impact = "MED"
        else:
            impact = "LOW"

        delta_est = clamp(eff_score * 0.25, -2.5, 2.5)
        sign = "+" if delta_est >= 0 else ""

        base_summary = art.summary or "자동 수집된 1차 공개 징후입니다."
        summary = (
            f"[복수 매체 {corroboration}곳 보도] {base_summary}"
            if corroboration > 1
            else base_summary
        )

        accepted.append(
            {
                "id": f"sig-{idx:02d}",
                "timestamp": art.published_at,
                "channel": channel_code,
                "theater": THEATER_CODES[theater],
                "impact": impact,
                "delta_effect": f"{sign}{delta_est:.1f}",
                "title": art.title,
                "summary": summary,
                "source_name": art.source_name,
                "url": art.url,
                "corroboration": corroboration,
                "_sort_weight": abs_score + (0.6 if corroboration > 1 else 0.0),
            }
        )

    accepted.sort(key=lambda item: (item["_sort_weight"], item["timestamp"]), reverse=True)
    for item in accepted:
        item.pop("_sort_weight", None)

    pos_scores = sorted((max(0.0, s) for s in news_scores), reverse=True)
    top_sum = sum(pos_scores[:10])
    avg_intensity = (sum(news_scores) / len(news_scores)) if news_scores else 0.0
    news_raw = round(top_sum * 0.55 + avg_intensity * 2.0 + math.log1p(len(news_scores)) * 2.0, 2)
    osint_raw = round(osint_raw, 2)
    attention_raw = round(attention_raw, 2)

    entries = baseline_entries or []
    news_hist = [float(e["news_raw"]) for e in entries if "news_raw" in e]
    osint_hist = [float(e["osint_raw"]) for e in entries if "osint_raw" in e]
    attn_hist = [float(e["attention_raw"]) for e in entries if "attention_raw" in e]

    norm_scores = {
        "news": normalize_against_baseline(news_raw, news_hist, default_median=24.0, min_scale=6.0),
        "osint": normalize_against_baseline(osint_raw, osint_hist, default_median=10.0, min_scale=4.0),
        "attention": normalize_against_baseline(attention_raw, attn_hist, default_median=8.0, min_scale=4.0),
    }
    raw_metrics = {
        "news_raw": news_raw,
        "osint_raw": osint_raw,
        "attention_raw": attention_raw,
    }
    return accepted[:14], theater_heat, norm_scores, raw_metrics


def score_market_stress(
    quotes: list[MarketQuote],
    baseline_entries: list[dict[str, Any]] | None = None,
) -> tuple[float, float, list[dict[str, Any]], str]:
    if not quotes:
        return 55.0, 55.0, [], "DEGRADED"

    raw_stress = 48.0
    signals: list[dict[str, Any]] = []
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    stress_drivers = 0
    vix_only_excess = 0.0
    commodity_excess = 0.0

    for q in quotes:
        if q.symbol == "^VIX":
            vix_only_excess = max(0.0, (q.price - 15.0) * 1.1) + max(0.0, q.pct_change * 0.7)
            if q.pct_change >= 4.0 or q.price >= 21.0:
                stress_drivers += 1
        else:
            delta = max(-4.0, q.pct_change * 2.4)
            commodity_excess += delta
            if q.pct_change >= 1.0:
                stress_drivers += 1

        if abs(q.pct_change) >= 1.5 or (q.symbol == "^VIX" and q.price >= 20.0):
            sign = "+" if q.pct_change >= 0 else ""
            effect = clamp(q.pct_change * 0.3, -2.0, 2.0)
            eff_sign = "+" if effect >= 0 else ""
            signals.append(
                {
                    "id": f"mkt-{q.symbol}",
                    "timestamp": now_iso,
                    "channel": "CH-02",
                    "theater": "ME-HORMUZ" if q.symbol == "CL=F" else "GLOBAL",
                    "impact": "HIGH" if abs(q.pct_change) >= 3.0 else "MED",
                    "delta_effect": f"{eff_sign}{effect:.1f}",
                    "title": f"{q.label} ({q.symbol}) {q.price:.2f} ({sign}{q.pct_change:.2f}%)",
                    "summary": f"전일 종가 {q.prev_close:.2f} 대비 변동 반영",
                    "source_name": "Yahoo Finance Market Feed",
                    "url": "#",
                }
            )

    if stress_drivers == 1 and commodity_excess <= 1.0 and vix_only_excess > 0:
        vix_only_excess *= 0.6

    market_raw = round(clamp(raw_stress + vix_only_excess + commodity_excess, 15.0, 95.0), 2)
    entries = baseline_entries or []
    mkt_hist = [float(e["market_raw"]) for e in entries if "market_raw" in e]
    market_score = normalize_against_baseline(market_raw, mkt_hist, default_median=53.0, min_scale=5.0)

    is_spike = stress_drivers >= 2 and market_score >= 70.0
    return market_score, market_raw, signals, ("SPIKE" if is_spike else "ACTIVE")


def classify_tier(score: float) -> tuple[str, str]:
    if score >= 90:
        return "LEVEL 5 · CRITICAL THRESHOLD", "임계 경보 국면 (전면 충돌 직전 수준)"
    if score >= 75:
        return "LEVEL 4 · SEVERE ESCALATION", "심각 국면 (직접 충돌 위험 상존)"
    if score >= 55:
        return "LEVEL 3 · ELEVATED FRICTION", "고긴장 국면 (직접 충돌 임계 하단)"
    if score >= 30:
        return "LEVEL 2 · GUARDED", "경계 국면 (국지 마찰 모니터링)"
    return "LEVEL 1 · LOW BASELINE", "저긴장 기저 상태"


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


def build_tension_payload(
    existing_data: dict[str, Any],
    articles: list[ArticleSignal],
    quotes: list[MarketQuote],
    source_errors: list[str],
    mode: str,
    baseline_data: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = now_dt.strftime("%Y-%m-%d")

    prev_overall = existing_data.get("overall") or {}
    prev_score = float(prev_overall.get("score", 60.0))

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
    osint_failed = not any(a.source_type in ("telegram", "reddit", "rss", "gdelt") for a in articles)
    attn_failed = not any(a.source_type in ("youtube", "trends") for a in articles)

    if news_failed:
        news_score = float(prev_channels.get("news_gdelt", {}).get("score", 58.0))
    if osint_failed:
        osint_score = float(prev_channels.get("osint_maritime", {}).get("score", 54.0))
    if attn_failed:
        attn_score = float(prev_channels.get("public_attention", {}).get("score", 50.0))

    composite = round(
        clamp(
            news_score * 0.35 + market_score * 0.25 + osint_score * 0.20 + attn_score * 0.20,
            0.0,
            100.0,
        ),
        1,
    )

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

    tier, label = classify_tier(composite)

    theaters = []
    for th in existing_data.get("theaters", []):
        tid = th["id"]
        old_s = float(th.get("score", 55.0))
        heat = theater_heat.get(tid, 0.0)
        target = clamp(46.0 + heat * 2.1, 25.0, 95.0)
        new_s = round(old_s * 0.65 + target * 0.35, 1) if articles else old_s
        theaters.append(
            {
                "id": tid,
                "name": th["name"],
                "code": th["code"],
                "score": new_s,
                "delta_24h": round(new_s - old_s, 1),
                "status": th.get("status", "모니터링 중"),
            }
        )

    channels = [
        {
            "id": "news_gdelt",
            "name": "외신 · GDELT 이벤트",
            "code": "CH-01",
            "source_hint": "GDELT · BBC · Al Jazeera · NPR · UN (30일 정규화)",
            "score": round(news_score, 1),
            "delta_24h": round(news_score - float(prev_channels.get("news_gdelt", {}).get("score", news_score)), 1),
            "weight": 0.35,
            "status": "DEGRADED" if news_failed else ("SPIKE" if news_score >= 75 else "ACTIVE"),
        },
        {
            "id": "market_stress",
            "name": "원자재 · 변동성 지표",
            "code": "CH-02",
            "source_hint": "WTI Crude · Gold · CBOE VIX (동조화 필터)",
            "score": round(market_score, 1),
            "delta_24h": round(market_score - float(prev_channels.get("market_stress", {}).get("score", market_score)), 1),
            "weight": 0.25,
            "status": market_status,
        },
        {
            "id": "osint_maritime",
            "name": "공개 첩보 · 텔레그램 OSINT",
            "code": "CH-03",
            "source_hint": "Telegram OSINT · Maritime · Cyber Keywords",
            "score": round(osint_score, 1),
            "delta_24h": round(osint_score - float(prev_channels.get("osint_maritime", {}).get("score", osint_score)), 1),
            "weight": 0.20,
            "status": "DEGRADED" if osint_failed else ("SPIKE" if osint_score >= 75 else "ACTIVE"),
        },
        {
            "id": "public_attention",
            "name": "유튜브 · 검색 트렌드",
            "code": "CH-04",
            "source_hint": "YouTube 5개 보도채널 RSS · Google Trends (US/KR)",
            "score": round(attn_score, 1),
            "delta_24h": round(attn_score - float(prev_channels.get("public_attention", {}).get("score", attn_score)), 1),
            "weight": 0.20,
            "status": "DEGRADED" if attn_failed else ("SPIKE" if attn_score >= 75 else "ACTIVE"),
        },
    ]

    combined_signals = (market_signals + article_signals)[:14]
    if not combined_signals:
        combined_signals = existing_data.get("signals", [])

    top_theater = max(theaters, key=lambda t: t["score"], default={"name": "글로벌"})
    sign_str = "+" if delta_24h >= 0 else ""
    degraded_note = f" (일부 소스 응답 지연 {len(source_errors)}건)" if source_errors else ""
    briefing = (
        f"현재 종합 지수는 {composite:.1f}%({sign_str}{delta_24h:.1f}p)로 집계되었습니다. "
        f"가장 높은 긴장도는 '{top_theater['name']}' 전선이며, "
        f"외신·GDELT({news_score:.1f}%), 시장({market_score:.1f}%), OSINT({osint_score:.1f}%), 유튜브·트렌드({attn_score:.1f}%)를 합산했습니다.{degraded_note}"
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
        "schema_version": existing_data.get("schema_version", "1.0"),
        "mode": effective_mode,
        "updated_at": now_iso,
        "overall": {
            "score": composite,
            "delta_24h": delta_24h,
            "delta_7d": delta_7d,
            "tier": tier,
            "label": label,
            "briefing": briefing,
        },
        "history": history,
        "historical_markers": existing_data.get("historical_markers", []),
        "theaters": theaters,
        "channels": channels,
        "what_if_scenarios": existing_data.get("what_if_scenarios", []),
        "signals": combined_signals,
    }
    return tension_payload, next_baseline
