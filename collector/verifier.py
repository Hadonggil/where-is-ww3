"""Step 3: Lightweight False-Positive, Rumor & Cross-Source Verification Engine.

Zero-dependency deterministic classifier + cross-source/physical-sensor
corroboration engine that works out-of-the-box without paid API keys, with
optional hooks for:
  1) Gemini LLM second-pass verification (when GEMINI_API_KEY is set), and
  2) Private Telegram Bot verified-only breaking alerts (when
     TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set).
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import os
import re
import time
from typing import Any, Dict, List, Optional, Tuple
import urllib.request

SCHEME = "https://"
GEMINI_API_HOST = "generativelanguage.googleapis.com"
GEMINI_API_PATH_TMPL = "/v1beta/models/{model}:generateContent?key={key}"
TG_BOT_HOST = "api.telegram.org"

TIER1_WIRE_NAMES = (
    "reuters",
    "associated press",
    "ap news",
    "afp",
    "bbc",
    "bloomberg",
    "financial times",
    "wall street journal",
    "new york times",
    "the guardian",
    "al jazeera",
    "yonhap",
    "nhk",
)

OFFICIAL_DEFENSE_NAMES = (
    "pentagon",
    "u.s. department of defense",
    "dod",
    "nato",
    "centcom",
    "uk mod",
    "ministry of defense",
    "ministry of defence",
    "idf",
    "isw",
    "csis",
    "rusi",
    "rand",
    "38 north",
    "aspi",
    "fas",
    "usni",
    "defense news",
    "janes",
    "breaking defense",
    "war on the rocks",
    "the war zone",
)

HOAX_DROP_PATTERNS = re.compile(
    r"\b("
    r"debunked|hoax|deepfake|ai[- ]generated|staged video|old footage|"
    r"footage from 20\d\d|video from 20\d\d|clip from 20\d\d|"
    r"parody|satire|satirical|april fools|fake news|fabricated claim|"
    r"fact[- ]check:\s*false|falsely claims|miscaptioned|"
    r"arma 3|war thunder|dcs world|call of duty|battlefield \d"
    r")\b|"
    r"(가짜뉴스|조작된 영상|합성 영상|예전 영상|만우절|패러디|사실무근|오보로 확인)",
    re.IGNORECASE,
)

RUMOR_HEDGING_PATTERNS = re.compile(
    r"\b("
    r"unconfirmed|unverified|rumor|rumour|rumors|rumours|allegedly|"
    r"unsubstantiated|claims without evidence|circulating online|"
    r"viral video|social media claims|speculation|hearsay|"
    r"could start ww3|might trigger ww3|brink of ww3|ww3 incoming|"
    r"experts warn|here'?s why|opinion:|editorial:|op-ed|"
    r"reacts to|slams|blasts|destroys|shocking"
    r")\b|"
    r"(확인되지 않은|미확인|루머|카더라|소문|추정된다|관측이 나온다|논란|설전|사설|칼럼)",
    re.IGNORECASE,
)

ROUTINE_OR_ARCHIVE_PATTERNS = re.compile(
    r"\b("
    r"annual exercise|scheduled exercise|routine drill|routine patrol|"
    r"planned drill|joint exercise|tabletop exercise|war game|wargame|"
    r"anniversary|years ago|on this day|throwback|documentary|book review|podcast"
    r")\b|"
    r"(정례 훈련|연례 훈련|정기 훈련|주년|다큐멘터리|회고)",
    re.IGNORECASE,
)

PHYSICAL_CONFIRMED_PATTERNS = re.compile(
    r"\b("
    r"confirmed by|official statement|ministry confirmed|satellite imagery|"
    r"geolocated|air raid siren|sirens sounding|notam issued|"
    r"seismic|radar track|intercepted|shot down|direct hit"
    r")\b|"
    r"(공식 확인|국방부 발표|위성 사진|공습경보 발령|요격 확인|격추 확인)",
    re.IGNORECASE,
)

STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "over", "into", "after",
    "near", "amid", "says", "said", "have", "has", "are", "were", "will", "about",
    "more", "than", "report", "reports", "update", "breaking", "alert", "live",
    "news", "today", "just", "now", "new", "war", "military", "forces", "attack",
}


def classify_source_family(source_name: str, source_type: str = "", channel: str = "") -> str:
    """Classify a signal into an independent source family for cross-verification."""
    low_name = (source_name or "").lower()
    low_type = (source_type or "").lower()
    if low_type in ("adsb_mil", "air_raid", "seismic", "sensor") or "ads-b" in low_name or "air raid" in low_name or "usgs" in low_name:
        return "physical_sensor"
    if any(k in low_name for k in OFFICIAL_DEFENSE_NAMES) or low_type == "defense":
        return "official_defense"
    if any(k in low_name for k in TIER1_WIRE_NAMES):
        return "tier1_wire"
    if low_type == "telegram" or "telegram" in low_name or low_name.startswith("@"):
        return "osint_telegram"
    if low_type in ("youtube", "trends") or channel == "CH-04":
        return "social_attention"
    if channel == "CH-01" or low_type in ("rss", "gdelt"):
        return "wire_news"
    if channel == "CH-03":
        return "osint_defense"
    return "other"


def _extract_tactical_tokens(text: str) -> set[str]:
    tokens = re.findall(r"[a-zA-Z0-9]{4,}|[가-힣]{2,}", (text or "").lower())
    return {t for t in tokens if t not in STOPWORDS}


def _check_physical_corroboration(theater: str, physical_context: Optional[Dict[str, Any]]) -> List[str]:
    """Return physical sensor tags confirming active kinetic/alert posture in the same theater."""
    if not physical_context:
        return []
    matches: List[str] = []
    th = (theater or "").upper()

    air_raid = physical_context.get("air_raid") or {}
    ua_active = int((air_raid.get("ukraine") or {}).get("active_count", 0) or 0)
    il_active = int((air_raid.get("israel") or {}).get("active_count", 0) or 0)
    if th in ("EU-EAST", "EASTERN_EUROPE") and ua_active >= 1:
        matches.append(f"AIR_RAID_UA({ua_active})")
    if th in ("ME-HORMUZ", "MIDDLE_EAST") and il_active >= 1:
        matches.append(f"AIR_RAID_IL({il_active})")

    adsb = physical_context.get("adsb_mil") or {}
    if adsb.get("ok"):
        level = str(adsb.get("alert_level") or "NORMAL").upper()
        theater_counts = adsb.get("theater_counts") or {}
        th_air = int(theater_counts.get(th, 0) or 0)
        if level in ("ELEVATED", "HIGH") or th_air >= 4:
            matches.append(f"ADSB_MIL({level})")

    return matches


def verify_borderline_with_gemini(signal: Dict[str, Any], timeout: float = 5.0) -> Optional[Dict[str, Any]]:
    """Optional second-pass verification using Gemini API when GEMINI_API_KEY is configured."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    model = os.environ.get("GEMINI_VERIFIER_MODEL", "gemini-2.0-flash-lite").strip()
    url = SCHEME + GEMINI_API_HOST + GEMINI_API_PATH_TMPL.format(model=model, key=api_key)
    prompt = (
        "Classify this geopolitical/military breaking headline for credibility. "
        "Respond strictly as compact JSON with keys: verdict (CONFIRMED|CORROBORATED|UNVERIFIED_RUMOR|HOAX), "
        "confidence (0-100 int), reason (max 12 words).\n"
        f"Source: {signal.get('source_name', '')}\n"
        f"Title: {signal.get('title', '')}\n"
        f"Summary: {str(signal.get('summary', ''))[:240]}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 120},
    }
    try:
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        text = raw["candidates"][0]["content"]["parts"][0]["text"]
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if not match:
            return None
        parsed = json.loads(match.group(0))
        if parsed.get("verdict") in ("CONFIRMED", "CORROBORATED", "UNVERIFIED_RUMOR", "HOAX"):
            return parsed
    except Exception:
        return None
    return None


def verify_signals(
    signals: List[Dict[str, Any]],
    *,
    physical_context: Optional[Dict[str, Any]] = None,
    llm_enabled: bool = False,
) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    """Cross-verify signals, drop outright hoaxes, and calibrate rumor weights.

    Returns (verified_signals, summary_counts).
    """
    summary = {
        "confirmed": 0,
        "corroborated": 0,
        "single_source": 0,
        "unverified_rumor": 0,
        "dropped_hoax": 0,
    }
    if not signals:
        return [], summary

    # Pre-compute tactical tokens and source families for peer cross-checking
    prepared: List[Tuple[Dict[str, Any], str, set[str]]] = []
    for sig in signals:
        title = str(sig.get("title") or "")
        summary_txt = str(sig.get("summary") or "")
        combined = f"{title} {summary_txt}"
        if HOAX_DROP_PATTERNS.search(combined):
            summary["dropped_hoax"] += 1
            continue
        fam = classify_source_family(
            str(sig.get("source_name") or sig.get("source") or ""),
            str(sig.get("source_type") or sig.get("transport") or ""),
            str(sig.get("channel") or ""),
        )
        tokens = _extract_tactical_tokens(combined)
        prepared.append((sig, fam, tokens))

    verified: List[Dict[str, Any]] = []
    llm_calls = 0

    for idx, (sig, fam, tokens) in enumerate(prepared):
        title = str(sig.get("title") or "")
        summary_txt = str(sig.get("summary") or "")
        combined = f"{title} {summary_txt}"
        theater = str(sig.get("theater") or "GLOBAL")

        # Gather independent corroborating source families
        families = {fam}
        corroborating_names: List[str] = []
        base_corrob = int(sig.get("corroboration") or 1)

        for rel in (sig.get("related_sources") or []):
            rel_name = str(rel.get("source_name") or "")
            if rel_name:
                corroborating_names.append(rel_name)
                families.add(classify_source_family(rel_name))

        # Cross-match against other signals in the same batch & theater
        peer_matches = 0
        if len(tokens) >= 2:
            for j, (other_sig, other_fam, other_tokens) in enumerate(prepared):
                if j == idx:
                    continue
                if str(other_sig.get("theater") or "GLOBAL") != theater:
                    continue
                overlap = tokens & other_tokens
                if len(overlap) >= 2:
                    peer_matches += 1
                    families.add(other_fam)
                    other_name = str(other_sig.get("source_name") or other_sig.get("source") or "")
                    if other_name and other_name not in corroborating_names:
                        corroborating_names.append(other_name)

        phys_matches = _check_physical_corroboration(theater, physical_context)
        if phys_matches:
            families.add("physical_sensor")
            corroborating_names.extend(phys_matches)

        has_rumor_hedge = bool(RUMOR_HEDGING_PATTERNS.search(combined))
        has_routine_flag = bool(ROUTINE_OR_ARCHIVE_PATTERNS.search(combined))
        has_physical_text = bool(PHYSICAL_CONFIRMED_PATTERNS.search(combined))

        flags: List[str] = []
        confidence = 55

        if fam == "physical_sensor":
            confidence += 35
            flags.append("direct_physical_sensor")
        elif fam == "official_defense":
            confidence += 25
            flags.append("official_defense_source")
        elif fam == "tier1_wire":
            confidence += 20
            flags.append("tier1_wire")
        elif fam == "osint_telegram":
            confidence -= 8
            flags.append("telegram_osint")
        elif fam == "social_attention":
            confidence -= 12
            flags.append("social_attention")

        total_sources = max(base_corrob, 1 + len(set(corroborating_names)))
        if len(families) >= 2 or total_sources >= 2:
            confidence += min(28, 12 * (len(families) - 1) + 6 * min(3, total_sources - 1))
            flags.append("multi_source_corroborated")
        if phys_matches:
            confidence += 14
            flags.append("physical_sensor_match")
        if has_physical_text:
            confidence += 8
            flags.append("confirmed_language")
        if has_rumor_hedge:
            confidence -= 26
            flags.append("rumor_or_hype_hedging")
        if has_routine_flag:
            confidence -= 15
            flags.append("routine_drill_or_archive")

        confidence = max(5, min(99, int(round(confidence))))

        # Optional LLM second pass for high-impact single-source items
        if (
            llm_enabled
            and llm_calls < 3
            and len(families) == 1
            and str(sig.get("impact") or sig.get("severity") or "").upper() == "HIGH"
        ):
            llm_res = verify_borderline_with_gemini(sig)
            if llm_res:
                llm_calls += 1
                flags.append("llm_verified")
                if llm_res["verdict"] == "HOAX":
                    summary["dropped_hoax"] += 1
                    continue
                confidence = int(round((confidence + int(llm_res.get("confidence", confidence))) / 2))

        # Assign status & calibration multiplier
        if fam == "physical_sensor" or (
            confidence >= 80 and (len(families) >= 2 or fam in ("official_defense", "tier1_wire")) and not has_rumor_hedge
        ):
            status = "CONFIRMED"
            weight = 1.15
            summary["confirmed"] += 1
        elif (len(families) >= 2 or total_sources >= 2) and confidence >= 60 and not has_rumor_hedge:
            status = "CORROBORATED"
            weight = 1.0
            summary["corroborated"] += 1
        elif has_rumor_hedge or confidence < 45:
            status = "UNVERIFIED_RUMOR"
            weight = 0.35
            summary["unverified_rumor"] += 1
        else:
            status = "SINGLE_SOURCE"
            weight = 0.75 if not has_routine_flag else 0.50
            summary["single_source"] += 1

        enriched = dict(sig)
        enriched["verification_status"] = status
        enriched["verification_confidence"] = confidence
        enriched["verification_flags"] = flags
        enriched["verification_weight"] = weight
        enriched["source_diversity"] = len(families)
        if total_sources > int(enriched.get("corroboration") or 1):
            enriched["corroboration"] = total_sources

        # Prevent unverified single-source rumors from staying HIGH severity
        if status == "UNVERIFIED_RUMOR":
            if str(enriched.get("impact") or "").upper() == "HIGH":
                enriched["impact"] = "MEDIUM"
            if str(enriched.get("severity") or "").upper() == "HIGH":
                enriched["severity"] = "MEDIUM"
            if "score_contribution" in enriched and isinstance(enriched["score_contribution"], (int, float)):
                enriched["score_contribution"] = round(float(enriched["score_contribution"]) * weight, 2)

        verified.append(enriched)

    return verified, summary


class TelegramAlertDispatcher:
    """Optional private Telegram Bot alert pusher for CONFIRMED/CORROBORATED HIGH flash events."""

    def __init__(self, cooldown_seconds: float = 600.0):
        self.token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
        self.chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
        self.cooldown_seconds = cooldown_seconds
        self._sent_keys: Dict[str, float] = {}

    @property
    def enabled(self) -> bool:
        return bool(self.token and self.chat_id)

    def should_dispatch(self, signal: Dict[str, Any]) -> bool:
        if not self.enabled:
            return False
        status = str(signal.get("verification_status") or "").upper()
        if status not in ("CONFIRMED", "CORROBORATED"):
            return False
        sev = str(signal.get("impact") or signal.get("severity") or "").upper()
        if sev != "HIGH" and signal.get("transport") != "air_raid":
            return False
        key = str(signal.get("id") or signal.get("title", "")[:80])
        now = time.monotonic()
        last = self._sent_keys.get(key)
        if last is not None and (now - last) < self.cooldown_seconds:
            return False
        return True

    def dispatch(self, signal: Dict[str, Any], timeout: float = 5.0) -> bool:
        if not self.should_dispatch(signal):
            return False
        key = str(signal.get("id") or signal.get("title", "")[:80])
        status = signal.get("verification_status", "CORROBORATED")
        conf = signal.get("verification_confidence", 0)
        src = signal.get("source_name") or signal.get("source") or "OSINT"
        title = signal.get("title", "")
        url_link = signal.get("url", "")
        text = (
            f"🚨 [WHERE IS WW3? · {status} {conf}%]\n"
            f"• 출처: {src}\n"
            f"• 내용: {title}\n"
            + (f"• 원문: {url_link}" if url_link else "")
        )
        endpoint = f"{SCHEME}{TG_BOT_HOST}/bot{self.token}/sendMessage"
        payload = json.dumps({"chat_id": self.chat_id, "text": text, "disable_web_page_preview": True}).encode("utf-8")
        try:
            req = urllib.request.Request(
                endpoint,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                ok = resp.status == 200
            if ok:
                self._sent_keys[key] = time.monotonic()
            return ok
        except Exception:
            return False
