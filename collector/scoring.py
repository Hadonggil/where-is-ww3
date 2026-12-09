"""Noise filtering, theater classification, and 0-100 scoring for WHERE IS WW3?"""

from __future__ import annotations

from datetime import datetime, timezone
import re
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
    "warning": 1.5,
    "advisory": 1.5,
    "escalation": 3.0,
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


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def is_noise(text: str) -> bool:
    lower = text.lower()
    return any(term in lower for term in NOISE_TERMS)


def _contains_term(lower_text: str, term: str) -> bool:
    return re.search(rf"\b{re.escape(term)}\b", lower_text) is not None


def classify_theater(text: str) -> str:
    lower = text.lower()
    best_theater = "global"
    best_hits = 0
    for theater, terms in THEATER_KEYWORDS.items():
        hits = sum(1 for term in terms if _contains_term(lower, term) or (term == "korea" and "korean" in lower))
        if hits > best_hits:
            best_hits = hits
            best_theater = theater
    return best_theater


def score_article_escalation(text: str) -> float:
    lower = text.lower()
    score = 0.0
    for term, weight in ESCALATION_WEIGHTS.items():
        if term in lower:
            score += weight
    return score


def _title_fingerprint(title: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\s]", "", title.lower())
    words = [w for w in cleaned.split() if len(w) > 2][:7]
    return " ".join(words)


def filter_and_score_articles(
    articles: list[ArticleSignal],
) -> tuple[list[dict[str, Any]], dict[str, float], float, float]:
    """Filter noise, deduplicate, and return signals + theater pressures."""
    seen: set[str] = set()
    accepted: list[dict[str, Any]] = []
    theater_heat: dict[str, float] = {k: 0.0 for k in THEATER_KEYWORDS}
    osint_hits = 0.0
    total_escalation = 0.0

    for art in articles:
        combined = f"{art.title} {art.summary}".strip()
        if is_noise(combined):
            continue

        fp = _title_fingerprint(art.title)
        if not fp or fp in seen:
            continue
        seen.add(fp)

        raw_score = score_article_escalation(combined)
        if raw_score == 0.0:
            continue

        theater = classify_theater(combined)
        if theater in theater_heat:
            theater_heat[theater] += max(0.0, raw_score)
        total_escalation += raw_score

        is_osint = any(term in combined.lower() for term in MARITIME_OR_OSINT_TERMS)
        if is_osint:
            osint_hits += max(1.0, raw_score * 0.6)

        abs_score = abs(raw_score)
        if abs_score >= 5.0:
            impact = "HIGH"
        elif abs_score >= 2.5:
            impact = "MED"
        else:
            impact = "LOW"

        delta_est = clamp(raw_score * 0.25, -2.5, 2.5)
        sign = "+" if delta_est >= 0 else ""

        accepted.append(
            {
                "id": f"sig-{len(accepted) + 1:02d}",
                "timestamp": art.published_at,
                "channel": "CH-03" if is_osint else "CH-01",
                "theater": THEATER_CODES[theater],
                "impact": impact,
                "delta_effect": f"{sign}{delta_est:.1f}",
                "title": art.title,
                "summary": art.summary or "자동 수집된 1차 외신·GDELT 징후입니다.",
                "source_name": art.source_name,
                "url": art.url,
                "_sort_weight": abs_score,
            }
        )

    accepted.sort(key=lambda item: (item["_sort_weight"], item["timestamp"]), reverse=True)
    for item in accepted:
        item.pop("_sort_weight", None)

    news_score = clamp(42.0 + total_escalation * 1.1, 20.0, 92.0)
    osint_score = clamp(44.0 + osint_hits * 1.8, 20.0, 90.0)
    return accepted[:12], theater_heat, news_score, osint_score


def score_market_stress(quotes: list[MarketQuote]) -> tuple[float, list[dict[str, Any]], str]:
    if not quotes:
        return 55.0, [], "DEGRADED"

    stress = 45.0
    signals: list[dict[str, Any]] = []
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    has_spike = False

    for q in quotes:
        if q.symbol == "^VIX":
            stress += max(0.0, (q.price - 15.0) * 1.2) + max(0.0, q.pct_change * 0.8)
            if q.pct_change >= 6.0 or q.price >= 24.0:
                has_spike = True
        else:
            stress += max(-4.0, q.pct_change * 2.4)
            if q.pct_change >= 2.5:
                has_spike = True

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

    return round(clamp(stress, 15.0, 95.0), 1), signals, ("SPIKE" if has_spike else "ACTIVE")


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


def build_tension_payload(
    existing_data: dict[str, Any],
    articles: list[ArticleSignal],
    quotes: list[MarketQuote],
    source_errors: list[str],
    mode: str,
) -> dict[str, Any]:
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = now_dt.strftime("%Y-%m-%d")

    prev_overall = existing_data.get("overall") or {}
    prev_score = float(prev_overall.get("score", 60.0))

    article_signals, theater_heat, news_score, osint_score = filter_and_score_articles(articles)
    market_score, market_signals, market_status = score_market_stress(quotes)

    # Channel 4 (public search/video surge) remains baseline until Phase 2 adapters
    prev_channels = {ch["id"]: ch for ch in existing_data.get("channels", [])}
    ch4_prev = prev_channels.get("public_attention", {})
    ch4_score = float(ch4_prev.get("score", 50.0))

    # If live feeds failed completely for news, hold previous news/osint scores cleanly
    news_failed = not articles
    if news_failed:
        news_score = float(prev_channels.get("news_gdelt", {}).get("score", 60.0))
        osint_score = float(prev_channels.get("osint_maritime", {}).get("score", 58.0))

    composite = round(
        clamp(
            news_score * 0.35 + market_score * 0.30 + osint_score * 0.20 + ch4_score * 0.15,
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

    # Update theaters smoothly by blending previous score with observed article heat
    theaters = []
    for th in existing_data.get("theaters", []):
        tid = th["id"]
        old_s = float(th.get("score", 55.0))
        heat = theater_heat.get(tid, 0.0)
        target = clamp(48.0 + heat * 2.2, 25.0, 95.0)
        new_s = round(old_s * 0.65 + target * 0.35, 1) if not news_failed else old_s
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
            "source_hint": "GDELT / BBC / Al Jazeera / NPR / UN",
            "score": round(news_score, 1),
            "delta_24h": round(news_score - float(prev_channels.get("news_gdelt", {}).get("score", news_score)), 1),
            "weight": 0.35,
            "status": "DEGRADED" if news_failed else ("SPIKE" if news_score >= 75 else "ACTIVE"),
        },
        {
            "id": "market_stress",
            "name": "원자재 · 변동성 지표",
            "code": "CH-02",
            "source_hint": "WTI Crude · Gold · CBOE VIX",
            "score": round(market_score, 1),
            "delta_24h": round(market_score - float(prev_channels.get("market_stress", {}).get("score", market_score)), 1),
            "weight": 0.30,
            "status": market_status,
        },
        {
            "id": "osint_maritime",
            "name": "공개 첩보 · 항로 동향",
            "code": "CH-03",
            "source_hint": "Maritime · Cyber · OSINT Keywords",
            "score": round(osint_score, 1),
            "delta_24h": round(osint_score - float(prev_channels.get("osint_maritime", {}).get("score", osint_score)), 1),
            "weight": 0.20,
            "status": "DEGRADED" if news_failed else "ACTIVE",
        },
        {
            "id": "public_attention",
            "name": "대중 검색 · 미디어 급등",
            "code": "CH-04",
            "source_hint": "Phase 2 Adapter Pending (Baseline)",
            "score": round(ch4_score, 1),
            "delta_24h": 0.0,
            "weight": 0.15,
            "status": "NOMINAL",
        },
    ]

    combined_signals = (market_signals + article_signals)[:12]
    if not combined_signals:
        combined_signals = existing_data.get("signals", [])

    top_theater = max(theaters, key=lambda t: t["score"], default={"name": "글로벌"})
    sign_str = "+" if delta_24h >= 0 else ""
    degraded_note = f" (일부 소스 응답 지연 {len(source_errors)}건)" if source_errors else ""
    briefing = (
        f"현재 종합 지수는 {composite:.1f}%({sign_str}{delta_24h:.1f}p)로 집계되었습니다. "
        f"가장 높은 긴장도는 '{top_theater['name']}' 전선이며, "
        f"외신·GDELT({news_score:.1f}%)와 시장 변동성({market_score:.1f}%)이 핵심 반영 요인입니다.{degraded_note}"
    )

    effective_mode = mode
    if mode == "live" and source_errors:
        effective_mode = "partial"

    return {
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
