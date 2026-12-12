"""Global noise filtering, event clustering, rolling 80-item feed, and 0-100 scoring."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import math
from pathlib import Path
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
    "sheriff's station",
    "sheriff station",
    "west hollywood",
    "gas odor",
    "gas leak",
    "drone show",
    "drone light show",
    "drone delivery",
    "amazon drone",
    "union strike",
    "labor strike",
    "workers strike",
    "teachers strike",
    "rail strike",
    "pilots strike",
    "writers strike",
    "actors strike",
    "tv blackout",
    "nfl blackout",
)

CIVILIAN_NOISE_PATTERNS: tuple[str, ...] = (
    r"\b(?:nuclear power|nuclear reactor(?:s)?|nuclear plant(?:s)?|nuclear energy|nuclear fuel|small modular reactor(?:s)?|smr(?:s)?|fusion energy|nuclear development fund|clean energy|data center power)\b",
    r"\b(?:oklo|nuscale|constellation energy|edf touts|westinghouse electric)\b",
    r"\b(?:wildfire|bushfire|hurricane|tornado|typhoon|flooding|landslide|apartment fire|house fire|school evacuation|weather evacuation|storm blackout)\b",
    r"\b(?:stock price|earnings report|quarterly earnings|price target|buy rating|wall street analysts|dividend yield)\b",
)

MILITARY_OVERRIDE_PATTERNS: tuple[str, ...] = (
    r"\b(?:warhead|nuclear weapon|nuclear strike|nuclear test|nuclear threat|icbm|ballistic|airstrike|missile|enrichment|centrifuge|uranium enrichment|plutonium|military|blast|explosion|nato|idf|irgc|pla|pentagon|kremlin|ukraine|ukrainian|russia|russian|iran|iranian|israel|israeli|taiwan|north korea|korean|pyongyang|china|chinese|troops|warship|submarine|aircraft carrier|blockade|mobilization)\b",
    r"(?:핵무기|핵실험|핵전쟁|미사일|공습|전쟁|군사|폭발|북한|이란|이스라엘|우크라이나|러시아|대만)",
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


RHETORIC_SPECULATION_PATTERNS: tuple[str, ...] = (
    r"\b(?:could|might|may|would|if|whether)\b",
    r"\b(?:warn(?:s|ed|ing)?|threaten(?:s|ed|ing)?|fear(?:s|ed)?|risk(?:s)? of|speculat\w+|analyst(?:s)? say|opinion|editorial|commentary|could trigger|could spark|could escalate|raises fears|raises concerns|warns of)\b",
    r"(?:우려|경고|가능성|전망|추측|예측|분석가|칼럼|사설)",
)

CONFIRMED_KINETIC_PATTERNS: tuple[str, ...] = (
    r"\b(?:struck|strikes hit|missile hit|bombed|shelled|launched|fired at|intercepted|shot down|sunk|seized|invaded|crossed border|declared war|invoked article 5|mobilized|deployed|detonated|under attack|airstrike hit|drone hit)\b",
    r"(?:타격|폭격|발사|격추|나포|침공|선전포고|발동|동원령|배치 완료|교전 발생)",
)

SUPERPOWER_TRIGGER_PATTERNS: tuple[str, ...] = (
    r"\b(?:declaration of war|declared war|formal war declaration|article 5 invoked|invoke article 5|nato article 5|nuclear detonation|tactical nuclear|nuclear strike|nuclear weapon used|defcon 1|defcon 2|direct combat between us and russia|direct combat between us and china|us-china direct clash|nato-russia direct clash)\b",
    r"(?:선전포고|나토 5조 발동|전술핵 사용|핵폭발|핵공격|미-러 직접 교전|미-중 직접 충돌)",
)


def is_noise(text: str) -> bool:
    lower = (text or "").lower()
    if any(term in lower for term in NOISE_TERMS):
        return True
    if any(re.search(pat, lower) for pat in CIVILIAN_NOISE_PATTERNS):
        return not any(re.search(pat, lower) for pat in MILITARY_OVERRIDE_PATTERNS)
    return False


def is_rhetoric_only(text: str) -> bool:
    """Return True when headline/summary is primarily warning/speculation without confirmed kinetic action."""
    lower = (text or "").lower()
    if not lower:
        return False
    has_rhetoric = any(re.search(pat, lower) for pat in RHETORIC_SPECULATION_PATTERNS)
    has_confirmed = any(re.search(pat, lower) for pat in CONFIRMED_KINETIC_PATTERNS)
    return has_rhetoric and not has_confirmed


def load_scoring_rubric() -> dict[str, Any]:
    rubric_path = Path(__file__).resolve().parent.parent / "data" / "scoring_rubric.json"
    if rubric_path.exists():
        try:
            return json.loads(rubric_path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "version": "3.0",
        "hard_cap_without_superpower": 55.0,
        "superpower_unlock_threshold": 4.0,
        "pillars": [
            {"id": "fronts", "max": 25, "label": "Multi-Front Conflict", "label_ko": "다중 전선·교전 구조"},
            {"id": "superpower", "max": 30, "label": "Great-Power & Nuclear", "label_ko": "강대국 군사·핵 태세"},
            {"id": "intel", "max": 20, "label": "Live Wire & OSINT", "label_ko": "실시간 외신·OSINT"},
            {"id": "markets", "max": 15, "label": "War Market Stress", "label_ko": "전쟁 시장 스트레스"},
            {"id": "diplomacy", "max": 10, "label": "Diplomatic & Maritime", "label_ko": "외교·물류·민간 경보"},
        ],
        "historical_markers": [],
    }


def compute_five_pillar_breakdown(
    theaters: list[dict[str, Any]],
    signals: list[dict[str, Any]],
    market_tape: list[dict[str, Any]],
    seismic_events: list[dict[str, Any]] | None = None,
    superpower_layer: float = 0.0,
    rubric: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compute auditable 5-pillar absolute outbreak breakdown (25/30/20/15/10 = 100p)."""
    rub = rubric or load_scoring_rubric()
    hard_cap = float(rub.get("hard_cap_without_superpower", 55.0))
    unlock_threshold = float(rub.get("superpower_unlock_threshold", 4.0))

    # 1) Multi-Front Conflict (0..25)
    active_fronts = [t for t in (theaters or []) if float(t.get("score", 0) or 0) >= 40.0]
    avg_front = sum(float(t.get("score", 0) or 0) for t in (theaters or [])) / max(1, len(theaters or []))
    fronts_score = round(clamp((len(active_fronts) * 2.4) + (avg_front / 100.0) * 14.0, 0.0, 25.0), 1)

    # 2) Great-Power & Nuclear Posture (0..30)
    confirmed_sp_hits = 0
    rhetoric_dampened = 0
    for sig in signals or []:
        txt = f"{sig.get('title', '')} {sig.get('summary', '')}"
        if is_rhetoric_only(txt):
            rhetoric_dampened += 1
            continue
        if any(re.search(pat, txt.lower()) for pat in SUPERPOWER_TRIGGER_PATTERNS):
            confirmed_sp_hits += 1
    seismic_nuc = sum(
        1
        for ev in (seismic_events or [])
        if ev.get("category") == "nuclear_watch"
        and (ev.get("is_explosion") or (ev.get("is_shallow") and float(ev.get("mag", 0) or 0) >= 4.2))
    )
    sp_from_hits = confirmed_sp_hits * 7.5 + seismic_nuc * 5.0
    sp_from_layer = float(superpower_layer or 0.0) * (30.0 / 38.0)
    superpower_score = round(clamp(max(sp_from_hits, sp_from_layer), 0.0, 30.0), 1)

    # 3) Live Wire & OSINT Velocity (0..20)
    effective_high = 0.0
    effective_med = 0.0
    for sig in signals or []:
        txt = f"{sig.get('title', '')} {sig.get('summary', '')}"
        weight = 0.45 if is_rhetoric_only(txt) else 1.0
        imp = str(sig.get("impact", "LOW")).upper()
        if imp == "HIGH":
            effective_high += weight
        elif imp == "MED":
            effective_med += weight
    intel_score = round(clamp(effective_high * 1.35 + effective_med * 0.45, 0.0, 20.0), 1)

    # 4) War Market Stress (0..15)
    inverted_fx = ("EURUSD=X", "GBPUSD=X", "CHF=X", "JPY=X")
    semi_syms = ("^SOX", "TSM", "005930.KS", "000660.KS", "ASML", "8035.T", "NVDA")
    positive_stress = []
    semi_stress = []
    has_kinetic_mkt_stress = False
    for q in market_tape or []:
        pct = float(q.get("pct_change", 0.0) or 0.0)
        sym = str(q.get("symbol", "")).upper()
        if sym in semi_syms:
            semi_stress.append(min(max(0.0, -pct), 12.0))
            continue
        if sym in ("BTC-USD",):
            stress = max(0.0, -pct) * 0.6
        elif sym in inverted_fx:
            stress = max(0.0, -pct)
        else:
            stress = max(0.0, pct)
        if sym not in ("BTC-USD", "^VIX") and stress >= 1.2:
            has_kinetic_mkt_stress = True
        positive_stress.append(min(stress, 12.0))
    if has_kinetic_mkt_stress and semi_stress:
        positive_stress.extend(semi_stress)
    avg_mkt_stress = sum(positive_stress) / max(1, len(positive_stress)) if positive_stress else 0.0
    markets_score = round(clamp(2.5 + avg_mkt_stress * 2.6, 0.0, 15.0), 1)

    # 5) Diplomatic & Maritime Alerts (0..10)
    diplo_hits = 0
    for sig in signals or []:
        txt = f"{sig.get('title', '')} {sig.get('summary', '')}".lower()
        if any(k in txt for k in ("embassy", "evacuat", "sanction", "hormuz", "red sea", "airspace", "travel advisory", "maritime", "shipping")):
            diplo_hits += 1
    diplomacy_score = round(clamp(1.5 + diplo_hits * 0.85, 0.0, 10.0), 1)

    pillar_map = {
        "fronts": fronts_score,
        "superpower": superpower_score,
        "intel": intel_score,
        "markets": markets_score,
        "diplomacy": diplomacy_score,
    }
    uncapped_total = round(sum(pillar_map.values()), 1)
    cap_applied = superpower_score < unlock_threshold and uncapped_total > hard_cap
    total_score = round(min(uncapped_total, hard_cap) if cap_applied else clamp(uncapped_total, 0.0, 100.0), 1)

    meta_by_id = {p["id"]: p for p in rub.get("pillars", []) if isinstance(p, dict) and "id" in p}
    pillars_list = []
    for pid, default_max, default_en, default_ko in (
        ("fronts", 25, "Multi-Front Conflict", "다중 전선·교전 구조"),
        ("superpower", 30, "Great-Power & Nuclear", "강대국 군사·핵 태세"),
        ("intel", 20, "Live Wire & OSINT", "실시간 외신·OSINT"),
        ("markets", 15, "War Market Stress", "전쟁 시장 스트레스"),
        ("diplomacy", 10, "Diplomatic & Maritime", "외교·물류·민간 경보"),
    ):
        meta = meta_by_id.get(pid, {})
        pillars_list.append(
            {
                "id": pid,
                "max": int(meta.get("max", default_max)),
                "score": pillar_map[pid],
                "label": meta.get("label", default_en),
                "label_ko": meta.get("label_ko", default_ko),
            }
        )

    return {
        "score": total_score,
        "uncapped_score": uncapped_total,
        "cap_applied": cap_applied,
        "hard_cap": hard_cap,
        "pillars": pillars_list,
        "pillar_map": pillar_map,
        "rhetoric_dampened": rhetoric_dampened,
        "confirmed_superpower_triggers": confirmed_sp_hits,
    }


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
    if source_type in ("official", "embassy"):
        return "CH-05"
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

    official_score_budget = 5.0  # Hard cap on total CH-05 score contribution across all official releases
    official_standalone_count = 0
    official_cross_verified_count = 0

    for idx, cl in enumerate(clusters, start=1):
        art: ArticleSignal = cl["rep"]
        corroboration = len(cl["sources"])
        superpower_inputs.append((f"{art.title} {art.summary}", corroboration))
        multiplier = 1.0 + min(0.35, max(0, corroboration - 1) * 0.12)
        eff_score = cl["raw_score"] * multiplier

        theater = cl["theater"]
        channel_code = _channel_for_signal(art.source_type, cl["is_osint"])
        official_corroboration = ""

        if channel_code == "CH-05":
            has_independent = any(st != "official" for st in cl["source_types"])
            if has_independent:
                # Cross-verified by independent wire/OSINT: grant capped confirmation bonus
                official_cross_verified_count += 1
                official_corroboration = "CROSS_VERIFIED"
                eff_score = cl["raw_score"] * min(1.35, multiplier + 0.12)
                if theater in theater_heat:
                    theater_heat[theater] += max(0.0, eff_score) * 0.85
                if official_score_budget > 0.0:
                    osint_add = min(official_score_budget, abs(eff_score) * 0.55)
                    news_add = min(official_score_budget, max(0.0, eff_score) * 0.45)
                    osint_scores.append(osint_add)
                    if news_add > 0.0:
                        news_scores.append(news_add)
                    official_score_budget = max(0.0, official_score_budget - max(osint_add, news_add))
                delta_est = clamp(eff_score * 0.22, -1.8, 1.8)
            else:
                # Standalone official statement: anti-propaganda dampening + strict cap
                official_standalone_count += 1
                official_corroboration = "STANDALONE_DAMPENED"
                eff_score = clamp(cl["raw_score"] * 0.35, -2.4, 2.4)
                if theater in theater_heat:
                    theater_heat[theater] += max(0.0, eff_score) * 0.30
                if official_score_budget > 0.0:
                    micro_add = min(official_score_budget, min(1.2, abs(eff_score) * 0.25))
                    osint_scores.append(micro_add)
                    official_score_budget = max(0.0, official_score_budget - micro_add)
                delta_est = clamp(eff_score * 0.18, -0.5, 0.5)
        else:
            if theater in theater_heat:
                theater_heat[theater] += max(0.0, eff_score)
            if channel_code == "CH-04":
                traffic_boost = math.log10(max(10, art.traffic_hint)) * 0.6 if art.traffic_hint else 0.0
                attention_scores.append(abs(eff_score) * 0.8 + traffic_boost)
            elif channel_code == "CH-03":
                osint_scores.append(abs(eff_score) * 0.75)
                news_scores.append(eff_score * 0.5)
            else:
                news_scores.append(eff_score)
            delta_est = clamp(eff_score * 0.22, -2.5, 2.5)

        abs_score = abs(eff_score)
        if abs_score >= 5.2:
            impact = "HIGH"
        elif abs_score >= 2.6:
            impact = "MED"
        else:
            impact = "LOW"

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

        sig_entry: dict[str, Any] = {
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
        if official_corroboration:
            sig_entry["official_corroboration"] = official_corroboration
        accepted.append(sig_entry)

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
    from verifier import verify_signals

    verified_signals, verification_summary = verify_signals(accepted[:MAX_SIGNALS])
    raw_metrics = {
        "news_raw": news_raw,
        "osint_raw": osint_raw,
        "attention_raw": attention_raw,
        "superpower_raw": superpower_raw,
        "verification_summary": verification_summary,
    }
    return verified_signals, theater_heat, norm_scores, raw_metrics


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
        if is_noise(f"{old.get('title', '')} {old.get('summary', '')}"):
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
    semi_syms = ("^SOX", "TSM", "005930.KS", "000660.KS", "ASML", "8035.T", "NVDA")
    semi_deltas: list[float] = []
    semi_stressed = False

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
        elif q.symbol in ("DX-Y.NYB", "KRW=X", "EURUSD=X", "JPY=X", "CNY=X", "GBPUSD=X", "CHF=X", "TWD=X"):
            stress_pct = -q.pct_change if q.symbol in ("EURUSD=X", "GBPUSD=X", "CHF=X", "JPY=X") else q.pct_change
            delta = clamp(stress_pct * 1.5, -1.8, 3.5)
            category_deltas.setdefault("currency", []).append(delta)
            if stress_pct >= 0.7:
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
        elif q.symbol in semi_syms:
            # Semiconductor supply-chain shock (falls on escalation; gated by cross-asset confirmation)
            stress_pct = -q.pct_change
            delta = clamp(stress_pct * 0.85, -1.5, 3.5)
            semi_deltas.append(delta)
            if stress_pct >= 2.2:
                semi_stressed = True
            should_emit = abs(q.pct_change) >= 2.5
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
            signed_for_effect = -q.pct_change if q.symbol in ("EURUSD=X", "GBPUSD=X", "CHF=X", "JPY=X") + semi_syms else q.pct_change
            effect = clamp(signed_for_effect * 0.25, -2.0, 2.0)
            eff_sign = "+" if effect >= 0 else ""
            theater = meta.get("theater") or ("ME-HORMUZ" if q.symbol in ("CL=F", "BZ=F") else "GLOBAL")
            if unit == "cents":
                price_disp = f"{q.price:.2f}¢"
            elif unit == "krw":
                price_disp = f"₩{q.price:,.0f}"
            elif unit == "jpy_int":
                price_disp = f"¥{q.price:,.0f}"
            elif unit == "jpy":
                price_disp = f"¥{q.price:,.2f}"
            elif unit == "cny":
                price_disp = f"¥{q.price:.4f}"
            elif unit == "twd":
                price_disp = f"NT${q.price:,.2f}"
            elif unit in ("eurusd", "gbpusd", "chf"):
                price_disp = f"{q.price:.4f}"
            elif unit == "index":
                price_disp = f"{q.price:.2f}"
            else:
                price_disp = f"${q.price:,.2f}"
            prev_disp = f"{q.prev_close:.4f}" if unit in ("eurusd", "gbpusd", "chf", "cny") else f"{q.prev_close:.2f}"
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
                    "summary": f"Prior close {prev_disp} · {war_note}",
                    "source_name": "Global Market Telemetry",
                    "url": "#",
                    "corroboration": 1,
                    "related_sources": [],
                }
            )

    # Cross-asset confirmation gate: count semiconductor sell-offs only when kinetic/macro war assets are stressed
    kinetic_confirm = any(c in stressed_categories for c in ("energy", "safe_haven", "defense", "food", "currency"))
    if kinetic_confirm and semi_deltas:
        category_deltas["semiconductor"] = semi_deltas
        if semi_stressed:
            stressed_categories.add("semiconductor")

    category_weights = {
        "energy": 1.5,
        "safe_haven": 1.0,
        "defense": 1.0,
        "food": 1.1,
        "currency": 1.1,
        "crypto": 1.0,
        "semiconductor": 1.05,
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


LIVE_CRISIS_KINETIC_TERMS: tuple[str, ...] = (
    "missile",
    "missiles",
    "airstrike",
    "airstrikes",
    "blockade",
    "nuclear",
    "warhead",
    "icbm",
    "ballistic",
    "invasion",
    "mobilization",
    "article 5",
    "carrier",
    "warship",
    "strait",
    "subsea",
    "sanctions",
    "embargo",
    "sabotage",
    "bombed",
    "struck",
    "seized",
    "sunk",
    "evacuation",
    "ordered departure",
    "hypersonic",
    "shelling",
    "drone",
)

DEESCALATION_RESOLUTION_TERMS: tuple[str, ...] = (
    "ceasefire",
    "truce",
    "peace deal",
    "peace agreement",
    "armistice",
    "de-escalation",
    "withdrawal",
    "troops withdraw",
    "forces withdraw",
    "blockade lifted",
    "reopened",
    "reopens",
    "shipping resumes",
    "stand down",
    "hostilities end",
    "휴전",
    "정전",
    "평화협정",
    "철수",
    "봉쇄 해제",
)

THEATER_BENCHMARK_SYMBOLS: dict[str, tuple[tuple[str, float], ...]] = {
    "ME-HORMUZ": (("BZ=F", 3.0), ("CL=F", 3.0), ("NG=F", 3.5)),
    "EU-EAST": (("NG=F", 3.5), ("ZW=F", 3.0), ("ZC=F", 3.0), ("BZ=F", 3.0), ("EURUSD=X", 1.2), ("ASML", 3.5)),
    "EA-STRAIT": (("TWD=X", 1.0), ("CNY=X", 1.0), ("JPY=X", 1.5), ("KRW=X", 1.5), ("DX-Y.NYB", 1.2), ("GC=F", 2.5), ("PAXG-USD", 2.5), ("TSM", 3.5), ("^SOX", 3.5), ("8035.T", 3.5), ("NVDA", 4.0)),
    "KR-DMZ": (("KRW=X", 1.5), ("GC=F", 2.5), ("PAXG-USD", 2.5), ("005930.KS", 3.0), ("000660.KS", 3.5)),
    "CYBER-GRID": (("BTC-USD", 4.5), ("GC=F", 2.5), ("ITA", 2.5)),
    "GLOBAL": (("BZ=F", 3.0), ("GC=F", 2.5), ("PAXG-USD", 2.5), ("CHF=X", 1.2), ("BTC-USD", 4.5), ("^SOX", 3.5)),
}

THEATER_SHORT_KO: dict[str, str] = {
    "ME-HORMUZ": "중동·호르무즈",
    "EU-EAST": "동유럽·나토",
    "EA-STRAIT": "대만·인태",
    "KR-DMZ": "한반도·DMZ",
    "CYBER-GRID": "사이버·인프라",
    "GLOBAL": "글로벌 위기",
}


def _make_short_headline(title: str, max_len: int = 28) -> str:
    cleaned = re.sub(r"^\[[^\]]+\]\s*", "", str(title or "")).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    if len(cleaned) <= max_len:
        return cleaned
    return cleaned[: max_len - 1].rstrip() + "…"


def _slug_hash(text: str) -> str:
    h = 2166136261
    for ch in text:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h:08x}"[:6]


def detect_live_crises(
    signals: list[dict[str, Any]],
    quotes: list[Any] | None = None,
    seismic_events: list[dict[str, Any]] | None = None,
    now_dt: datetime | None = None,
    max_events: int = 8,
) -> list[dict[str, Any]]:
    """Detect objective real-time geopolitical crises via 3-gate verification for auto-pinning on futures charts."""
    now = now_dt or datetime.now(timezone.utc)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    today_str = now.strftime("%Y-%m-%d")

    quote_pct: dict[str, float] = {}
    for q in quotes or []:
        if isinstance(q, dict):
            sym = str(q.get("symbol") or "").upper()
            pct = float(q.get("pct_change", 0.0) or 0.0)
        else:
            sym = str(getattr(q, "symbol", "") or "").upper()
            pct = float(getattr(q, "pct_change", 0.0) or 0.0)
        if sym:
            quote_pct[sym] = pct

    vix_shock = abs(quote_pct.get("^VIX", 0.0)) >= 10.0
    detected: list[dict[str, Any]] = []

    # Gate 3A: USGS nuclear_watch shallow (<=10km) M>=3.5 or explosion
    for ev in seismic_events or []:
        mag_f = float(ev.get("mag", 0.0) or 0.0)
        is_nuc = ev.get("category") == "nuclear_watch"
        is_trigger = is_nuc and (ev.get("is_explosion") or (ev.get("is_shallow") and mag_f >= 3.5))
        if not is_trigger:
            continue
        theater = str(ev.get("theater") or "GLOBAL")
        ev_time = str(ev.get("time") or now_iso)
        ev_date = ev_time[:10] if len(ev_time) >= 10 else today_str
        site_en = str(ev.get("watch_site") or "Nuclear Watch Zone")
        site_ko = str(ev.get("watch_site_ko") or THEATER_SHORT_KO.get(theater, "핵감시 구역"))
        detected.append(
            {
                "id": f"live-{ev_date}-{theater.lower()}-usgs-{_slug_hash(str(ev.get('id', site_en)))}",
                "date": ev_date,
                "theater": theater,
                "severity": "critical" if (ev.get("is_explosion") or mag_f >= 4.2) else "high",
                "short_en": _make_short_headline(f"M{mag_f:.1f} {site_en}", 26),
                "short_ko": _make_short_headline(f"M{mag_f:.1f} {site_ko}", 16),
                "title_en": f"USGS M{mag_f:.1f} Shallow Seismic Alert near {site_en}",
                "title_ko": f"USGS M{mag_f:.1f} 천발 지진 경보 ({site_ko})",
                "source_name": "USGS Seismic Monitor",
                "source_url": str(ev.get("url") or "https://earthquake.usgs.gov/"),
                "corroboration": 1,
                "trigger_gate": "GATE-3",
                "trigger_reason_en": f"USGS nuclear_watch M{mag_f:.1f} (depth {ev.get('depth_km', 0)} km)",
                "trigger_reason_ko": f"USGS 핵감시 구역 M{mag_f:.1f} · 깊이 {ev.get('depth_km', 0)}km",
                "published_at": ev_time,
                "detected_at": now_iso,
                "last_seen_at": now_iso,
                "status": "active",
                "is_live": True,
            }
        )

    # Gate 1, Gate 2, Gate 3B across verified live signals
    for sig in signals or []:
        sid = str(sig.get("id") or "")
        if sid.startswith("mkt-") or sid.startswith("usgs-"):
            continue
        title = str(sig.get("title") or "").strip()
        summary = str(sig.get("summary") or "").strip()
        if not title:
            continue
        combined = f"{title} {summary}"
        lower = combined.lower()
        theater = str(sig.get("theater") or "GLOBAL")
        impact = str(sig.get("impact") or "LOW").upper()
        corrob = max(1, int(sig.get("corroboration", 1) or 1))
        src_type = str(sig.get("source_type") or "rss").lower()
        src_name = str(sig.get("source_name") or "Live Wire")
        ts = str(sig.get("timestamp") or now_iso)
        ev_date = ts[:10] if len(ts) >= 10 else today_str

        is_diplo_hard = (
            "[diplomatic alert]" in lower
            or "ordered departure" in lower
            or ("level 4" in lower and "do not travel" in lower)
        )
        has_kinetic = any(_contains_term(lower, kw) for kw in LIVE_CRISIS_KINETIC_TERMS)
        rhetoric_only = is_rhetoric_only(combined)

        gate: str | None = None
        reason_en = ""
        reason_ko = ""
        severity = "high"

        if is_diplo_hard:
            gate = "GATE-3"
            reason_en = "Official Diplomatic Level 4 / Ordered Departure Alert"
            reason_ko = "미 국무부 4단계 여행금지 · 대사관 철수 경보"
            severity = "critical" if "ordered departure" in lower else "high"
        elif impact == "HIGH" and not rhetoric_only:
            if (corrob >= 2 or src_type == "defense") and has_kinetic:
                gate = "GATE-1"
                if corrob >= 2:
                    reason_en = f"HIGH impact · {corrob}-outlet corroborated kinetic signal"
                    reason_ko = f"고위험 · {corrob}개 외신 교차검증 실전 경보"
                else:
                    reason_en = f"HIGH impact · Official defense intel ({src_name})"
                    reason_ko = f"고위험 · 군사 전문매체 확인 ({src_name})"
                severity = (
                    "critical"
                    if (corrob >= 2 or any(_contains_term(lower, k) for k in ("nuclear", "blockade", "invasion", "article 5", "icbm")))
                    else "high"
                )
            else:
                benchmarks = THEATER_BENCHMARK_SYMBOLS.get(theater, THEATER_BENCHMARK_SYMBOLS["GLOBAL"])
                matched_mkt = None
                for sym, thresh in benchmarks:
                    pct = quote_pct.get(sym)
                    if pct is not None and abs(pct) >= thresh:
                        matched_mkt = (sym, pct)
                        break
                if matched_mkt or vix_shock:
                    gate = "GATE-2"
                    if matched_mkt:
                        sym, pct = matched_mkt
                        sign = "+" if pct >= 0 else ""
                        reason_en = f"HIGH impact + Market shock ({sym} {sign}{pct:.1f}%)"
                        reason_ko = f"고위험 + 선물 급변동 확인 ({sym} {sign}{pct:.1f}%)"
                    else:
                        vpct = quote_pct.get("^VIX", 0.0)
                        reason_en = f"HIGH impact + VIX volatility spike ({vpct:+.1f}%)"
                        reason_ko = f"고위험 + VIX 변동성 급등 확인 ({vpct:+.1f}%)"
                    severity = "critical"

        if not gate:
            continue

        th_ko = THEATER_SHORT_KO.get(theater, "글로벌")
        detected.append(
            {
                "id": f"live-{ev_date}-{theater.lower()}-{_slug_hash(title)}",
                "date": ev_date,
                "theater": theater,
                "severity": severity,
                "short_en": _make_short_headline(title, 26),
                "short_ko": _make_short_headline(f"{th_ko} 긴급속보", 16),
                "title_en": title,
                "title_ko": f"[{th_ko} 실시간 감지] {title}",
                "source_name": src_name,
                "source_url": str(sig.get("url") or "#"),
                "corroboration": corrob,
                "trigger_gate": gate,
                "trigger_reason_en": reason_en,
                "trigger_reason_ko": reason_ko,
                "published_at": ts,
                "detected_at": now_iso,
                "last_seen_at": now_iso,
                "status": "active",
                "is_live": True,
            }
        )

    return merge_dynamic_crises([], detected, max_events=max_events, dedup_days=7)


def _parse_iso_dt(val: str | None) -> datetime | None:
    if not val:
        return None
    raw = str(val).strip()
    if not raw:
        return None
    try:
        if raw.endswith("Z"):
            raw = raw[:-1] + "+00:00"
        dt = datetime.fromisoformat(raw)
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        try:
            return datetime.strptime(raw[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            return None


def merge_dynamic_crises(
    existing_events: list[dict[str, Any]],
    new_events: list[dict[str, Any]],
    max_events: int = 60,
    dedup_days: int = 7,
) -> list[dict[str, Any]]:
    """Merge live-detected crises into a rolling archive with 7-day same-theater deduplication & re-escalation."""
    sev_rank = {"critical": 2, "high": 1}

    def _parse_date(val: str) -> datetime | None:
        try:
            return datetime.strptime(str(val)[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            return None

    merged: list[dict[str, Any]] = []
    for ev in existing_events or []:
        if not isinstance(ev, dict) or not ev.get("date"):
            continue
        norm = dict(ev)
        status = str(norm.get("status") or ("active" if norm.get("is_live", True) else "resolved")).lower()
        if status not in ("active", "cooling", "resolved"):
            status = "active"
        norm["status"] = status
        norm["is_live"] = status == "active"
        merged.append(norm)

    for cand in new_events or []:
        if not isinstance(cand, dict) or not cand.get("date"):
            continue
        cand_date = _parse_date(str(cand["date"]))
        cand_theater = str(cand.get("theater") or "GLOBAL")
        cand_url = str(cand.get("source_url") or "")
        cand_id = str(cand.get("id") or "")

        matched_idx: int | None = None
        for idx, ex in enumerate(merged):
            if ex.get("id") == cand_id:
                matched_idx = idx
                break
            if cand_url and cand_url != "#" and ex.get("source_url") == cand_url:
                matched_idx = idx
                break
            if str(ex.get("theater") or "GLOBAL") == cand_theater and cand_date is not None:
                ex_date = _parse_date(str(ex.get("date") or ""))
                if ex_date is not None and abs((cand_date - ex_date).days) <= dedup_days:
                    matched_idx = idx
                    break

        if matched_idx is not None:
            ex = merged[matched_idx]
            cand_rank = (sev_rank.get(str(cand.get("severity")), 0), int(cand.get("corroboration", 1) or 1))
            ex_rank = (sev_rank.get(str(ex.get("severity")), 0), int(ex.get("corroboration", 1) or 1))
            latest_seen = cand.get("last_seen_at") or cand.get("detected_at") or ex.get("last_seen_at")
            if cand_rank > ex_rank:
                updated = dict(cand)
                updated["id"] = ex.get("id", cand_id)
                if ex.get("peak_theater_score"):
                    updated["peak_theater_score"] = ex["peak_theater_score"]
            else:
                updated = dict(ex)
                if cand.get("published_at") and not updated.get("published_at"):
                    updated["published_at"] = cand["published_at"]
            # Active follow-up / re-escalation refreshes last_seen_at and restores active status
            updated["last_seen_at"] = latest_seen
            updated["status"] = "active"
            updated["is_live"] = True
            for k in ("cooling_at", "resolved_at", "resolution_gate", "resolution_reason_en", "resolution_reason_ko"):
                updated.pop(k, None)
            merged[matched_idx] = updated
        else:
            item = dict(cand)
            item["status"] = str(item.get("status") or "active")
            item["is_live"] = item["status"] == "active"
            if not item.get("last_seen_at") and item.get("detected_at"):
                item["last_seen_at"] = item["detected_at"]
            merged.append(item)

    merged.sort(key=lambda e: (str(e.get("date", "")), str(e.get("detected_at", ""))))
    return merged[-max_events:]


def evaluate_crisis_lifecycle(
    events: list[dict[str, Any]],
    signals: list[dict[str, Any]] | None = None,
    quotes: list[Any] | None = None,
    theaters: list[dict[str, Any]] | None = None,
    now_dt: datetime | None = None,
) -> list[dict[str, Any]]:
    """Transition dynamic crises across active -> cooling -> resolved via objective 4-Gate de-escalation criteria."""
    now = now_dt or datetime.now(timezone.utc)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    cutoff_24h = now - timedelta(hours=24)

    quote_pct: dict[str, float] = {}
    for q in quotes or []:
        if isinstance(q, dict):
            sym = str(q.get("symbol") or "").upper()
            pct = float(q.get("pct_change", 0.0) or 0.0)
        else:
            sym = str(getattr(q, "symbol", "") or "").upper()
            pct = float(getattr(q, "pct_change", 0.0) or 0.0)
        if sym:
            quote_pct[sym] = pct

    vix_calm = abs(quote_pct.get("^VIX", 0.0)) < 5.0

    theater_scores: dict[str, float] = {}
    for th in theaters or []:
        if not isinstance(th, dict):
            continue
        code = str(th.get("code") or "").upper()
        if code:
            theater_scores[code] = float(th.get("score", 0.0) or 0.0)

    recent_kinetic_ts: dict[str, datetime] = {}
    confirmed_deesc: dict[str, dict[str, Any]] = {}

    for sig in signals or []:
        if not isinstance(sig, dict):
            continue
        sid = str(sig.get("id") or "")
        if sid.startswith("mkt-"):
            continue
        theater = str(sig.get("theater") or "GLOBAL")
        title = str(sig.get("title") or "").strip()
        summary = str(sig.get("summary") or "").strip()
        combined = f"{title} {summary}"
        lower = combined.lower()
        impact = str(sig.get("impact") or "LOW").upper()
        corrob = max(1, int(sig.get("corroboration", 1) or 1))
        src_type = str(sig.get("source_type") or "rss").lower()
        sig_dt = _parse_iso_dt(sig.get("timestamp"))

        has_kinetic = any(_contains_term(lower, kw) for kw in LIVE_CRISIS_KINETIC_TERMS)
        is_diplo_hard = (
            "[diplomatic alert]" in lower
            or "ordered departure" in lower
            or ("level 4" in lower and "do not travel" in lower)
        )
        if (
            sig_dt is not None
            and sig_dt >= cutoff_24h
            and ((impact == "HIGH" and has_kinetic and not is_rhetoric_only(combined)) or is_diplo_hard)
        ):
            prev_ts = recent_kinetic_ts.get(theater)
            if prev_ts is None or sig_dt > prev_ts:
                recent_kinetic_ts[theater] = sig_dt

        has_deesc = any(_contains_term(lower, kw) for kw in DEESCALATION_RESOLUTION_TERMS)
        if has_deesc and (corrob >= 2 or src_type in ("defense", "diplomatic")):
            prev_d = confirmed_deesc.get(theater)
            if prev_d is None or corrob > int(prev_d.get("corroboration", 1) or 1):
                confirmed_deesc[theater] = {
                    "source_name": str(sig.get("source_name") or "Wire"),
                    "corroboration": corrob,
                    "title": title,
                }

    def _is_market_normalized(theater_code: str) -> bool:
        if not vix_calm:
            return False
        benchmarks = THEATER_BENCHMARK_SYMBOLS.get(theater_code, THEATER_BENCHMARK_SYMBOLS["GLOBAL"])
        checked = 0
        for sym, thresh in benchmarks:
            if sym in quote_pct:
                checked += 1
                if abs(quote_pct[sym]) >= thresh * 0.5:
                    return False
        return checked > 0

    updated_events: list[dict[str, Any]] = []
    for raw_ev in events or []:
        if not isinstance(raw_ev, dict) or not raw_ev.get("date"):
            continue
        ev = dict(raw_ev)
        theater = str(ev.get("theater") or "GLOBAL")
        status = str(ev.get("status") or ("active" if ev.get("is_live", True) else "resolved")).lower()
        if status not in ("active", "cooling", "resolved"):
            status = "active"

        cur_th_score = theater_scores.get(theater, 0.0)
        prev_peak = float(ev.get("peak_theater_score", 0.0) or 0.0)
        peak_th_score = max(prev_peak, cur_th_score)
        if peak_th_score > 0:
            ev["peak_theater_score"] = round(peak_th_score, 1)

        if status == "resolved":
            ev["status"] = "resolved"
            ev["is_live"] = False
            updated_events.append(ev)
            continue

        last_seen_dt = (
            _parse_iso_dt(ev.get("last_seen_at"))
            or _parse_iso_dt(ev.get("detected_at"))
            or _parse_iso_dt(f"{str(ev['date'])[:10]}T00:00:00Z")
            or now
        )

        has_recent_kinetic = theater in recent_kinetic_ts
        if has_recent_kinetic:
            if recent_kinetic_ts[theater] > last_seen_dt:
                last_seen_dt = recent_kinetic_ts[theater]
            ev["last_seen_at"] = last_seen_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
            ev["status"] = "active"
            ev["is_live"] = True
            for k in ("cooling_at", "resolved_at", "resolution_gate", "resolution_reason_en", "resolution_reason_ko"):
                ev.pop(k, None)
            updated_events.append(ev)
            continue

        ev["last_seen_at"] = last_seen_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        hours_since_seen = max(0.0, (now - last_seen_dt).total_seconds() / 3600.0)
        market_norm = _is_market_normalized(theater)

        # Gate R-1: Explicit multi-source or official de-escalation confirmation + 24h kinetic quiet
        if theater in confirmed_deesc:
            info = confirmed_deesc[theater]
            src = info["source_name"]
            corrob = info["corroboration"]
            ev["status"] = "resolved"
            ev["is_live"] = False
            ev["resolved_at"] = now_iso
            ev["resolution_gate"] = "GATE-R1"
            ev["resolution_reason_en"] = f"De-escalation confirmed ({src} · {corrob}-outlet)"
            ev["resolution_reason_ko"] = f"외교·군사 완화 확인 ({src} · {corrob}개 출처)"
        # Gate R-4: Cooling crisis + significant theater tension drop
        elif (
            status == "cooling"
            and cur_th_score > 0
            and (cur_th_score < 40.0 or (peak_th_score - cur_th_score) >= 10.0)
        ):
            drop = max(0.0, peak_th_score - cur_th_score)
            ev["status"] = "resolved"
            ev["is_live"] = False
            ev["resolved_at"] = now_iso
            ev["resolution_gate"] = "GATE-R4"
            ev["resolution_reason_en"] = f"Theater tension subsided ({cur_th_score:.1f}p, -{drop:.1f}p from peak)"
            ev["resolution_reason_ko"] = f"전선 긴장도 하락 해소 ({cur_th_score:.1f}점 · 피크 대비 -{drop:.1f}p)"
        else:
            # Gate R-2 (+ Gate R-3 market normalization acceleration): 72h -> cooling, 96h/168h -> resolved
            resolve_hours = 96.0 if market_norm else 168.0
            cooling_hours = 72.0
            days_quiet = max(1, int(hours_since_seen // 24))
            if hours_since_seen >= resolve_hours:
                ev["status"] = "resolved"
                ev["is_live"] = False
                ev["resolved_at"] = now_iso
                if market_norm and hours_since_seen < 168.0:
                    ev["resolution_gate"] = "GATE-R2+R3"
                    ev["resolution_reason_en"] = f"No kinetic follow-up for {days_quiet}d + market stress normalized"
                    ev["resolution_reason_ko"] = f"{days_quiet}일간 후속 교전 미감지 + 시장 변동성 정상화"
                else:
                    ev["resolution_gate"] = "GATE-R2"
                    ev["resolution_reason_en"] = f"Signal expired ({days_quiet}d without HIGH kinetic follow-up)"
                    ev["resolution_reason_ko"] = f"{days_quiet}일간 후속 고위험 실전 신호 미감지로 자동 해소"
            elif hours_since_seen >= cooling_hours:
                ev["status"] = "cooling"
                ev["is_live"] = False
                ev["cooling_at"] = ev.get("cooling_at") or now_iso
                ev["resolution_gate"] = "GATE-R2-COOL"
                ev["resolution_reason_en"] = f"Cooling down ({days_quiet}d without follow-up kinetic strikes)"
                ev["resolution_reason_ko"] = f"진정 국면 진입 ({days_quiet}일간 후속 교전 미감지)"
            else:
                ev["status"] = status
                ev["is_live"] = status == "active"

        updated_events.append(ev)

    return updated_events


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
            reason_ko = "⚡ 전쟁 시장 변동"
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
    prediction_markets: list[dict[str, Any]] | None = None,
    think_tank_reports: list[dict[str, Any]] | None = None,
    physical_sensors: dict[str, Any] | None = None,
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
            "source_hint": "Oil · NatGas · Wheat/Food · Gold · Major FX (8) · Semis (7) · BTC · VIX · Defense",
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

    live_crises = detect_live_crises(
        signals=combined_signals,
        quotes=market_tape,
        seismic_events=list(seismic_events or []),
        now_dt=now_dt,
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

    rubric = load_scoring_rubric()
    pillar_breakdown = compute_five_pillar_breakdown(
        theaters=theaters,
        signals=combined_signals,
        market_tape=market_tape,
        seismic_events=seismic_events,
        superpower_layer=float(layers.get("superpower", 0.0)),
        rubric=rubric,
    )
    calibrated_markers = rubric.get("historical_markers") or existing_data.get("historical_markers", [])

    tension_payload = {
        "schema_version": "2.1",
        "mode": effective_mode,
        "updated_at": now_iso,
        "raw_scanned_count": len(articles) + len(quotes),
        "overall": {
            "score": composite,
            "points_to_ww3": points_to_ww3,
            "layers": layers,
            "pillars": pillar_breakdown["pillars"],
            "pillar_map": pillar_breakdown["pillar_map"],
            "uncapped_score": pillar_breakdown["uncapped_score"],
            "cap_applied": pillar_breakdown["cap_applied"],
            "hard_cap": pillar_breakdown["hard_cap"],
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
        "prediction_markets": list(prediction_markets or []),
        "think_tank_reports": list(think_tank_reports or []),
        "physical_sensors": physical_sensors or {},
        "seismic_events": list(seismic_events or []),
        "trending_topics": trending_topics,
        "threat_alerts": threat_alerts,
        "live_crises": live_crises,
        "pulse_metrics": {
            "osint_dispatches": osint_count,
            "doomscroll_signals": attn_count,
            "multi_source_clusters": corroborated_count,
            "total_signals": len(combined_signals),
        },
        "history": history,
        "historical_markers": calibrated_markers,
        "theaters": theaters,
        "channels": channels,
        "what_if_scenarios": existing_data.get("what_if_scenarios", []),
        "signals": combined_signals,
    }
    return tension_payload, next_baseline
