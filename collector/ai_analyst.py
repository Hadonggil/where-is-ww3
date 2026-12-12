"""Gemini Free-Tier AI Analyst & J2 Briefing Engine for WHERE IS WW3?.

Zero external dependencies (uses Python stdlib urllib.request).
Reads GEMINI_API_KEY from environment or project-root .env file.
Includes server-side caching (45m for J2 briefings, 10m for Q&A) and
per-IP rate limiting to stay well within Gemini free-tier limits.
"""

from __future__ import annotations

import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT_DIR / ".env"

DEFAULT_MODELS = ("gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.6-flash")
BRIEFING_TTL_SECONDS = 2700.0  # 45 minutes
ASK_CACHE_TTL_SECONDS = 600.0  # 10 minutes
RATE_LIMIT_WINDOW_SEC = 600.0  # 10 minutes
RATE_LIMIT_MAX_REQ = 12

_BRIEFING_LOCK = threading.Lock()
_BRIEFING_CACHE: dict[str, dict[str, Any]] = {}

_ASK_LOCK = threading.Lock()
_ASK_CACHE: dict[str, dict[str, Any]] = {}
_RATE_BUCKETS: dict[str, list[float]] = {}


def _load_api_key() -> str:
    env_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if env_key:
        return env_key
    if ENV_FILE.exists():
        try:
            for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                if k.strip() == "GEMINI_API_KEY":
                    val = v.strip().strip('"').strip("'")
                    if val:
                        return val
        except OSError:
            pass
    return ""


def _candidate_models() -> tuple[str, ...]:
    custom = (os.environ.get("GEMINI_MODEL") or "").strip()
    if custom:
        return (custom, *tuple(m for m in DEFAULT_MODELS if m != custom))
    return DEFAULT_MODELS


def _call_gemini(
    api_key: str,
    system_instruction: str,
    user_prompt: str,
    *,
    json_mode: bool = False,
    max_tokens: int = 900,
    temperature: float = 0.25,
    timeout: int = 20,
) -> tuple[str, str]:
    """Call Gemini generateContent REST API; returns (text, model_used).

    Uses x-goog-api-key header (required/preferred for AQ. Authentication Keys).
    If an AQ. key receives 401/403 on generativelanguage.googleapis.com (e.g. Vertex AI
    Express Mode key), automatically retries against aiplatform.googleapis.com.
    """
    last_err: Exception | None = None
    endpoints = [
        ("ai_studio", "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"),
    ]
    if api_key.startswith("AQ."):
        endpoints.append(
            ("vertex_express", "https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent")
        )

    for model in _candidate_models():
        gen_cfg: dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        }
        if json_mode:
            gen_cfg["responseMimeType"] = "application/json"

        body = {
            "systemInstruction": {"parts": [{"text": system_instruction}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": gen_cfg,
        }
        payload_bytes = json.dumps(body, ensure_ascii=False).encode("utf-8")

        for ep_name, ep_tpl in endpoints:
            url = ep_tpl.format(model=model)
            req = urllib.request.Request(
                url,
                data=payload_bytes,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    raw = resp.read().decode("utf-8", errors="replace")
                parsed = json.loads(raw)
                candidates = parsed.get("candidates") or []
                if not candidates:
                    raise RuntimeError("Empty Gemini candidates")
                parts = ((candidates[0].get("content") or {}).get("parts")) or []
                text = "".join(str(p.get("text") or "") for p in parts if not p.get("thought")).strip()
                if not text:
                    raise RuntimeError("Empty Gemini response text")
                return text, model
            except urllib.error.HTTPError as exc:
                err_body = ""
                try:
                    err_body = exc.read().decode("utf-8", errors="replace")[:300]
                except Exception:
                    pass
                last_err = RuntimeError(f"Gemini HTTP {exc.code} ({model}/{ep_name}): {err_body}")
                # If AI Studio rejects AQ. key with 401/403, try Vertex Express next before aborting
                if exc.code in (401, 403) and ep_name == "ai_studio" and len(endpoints) > 1:
                    continue
                # Stop immediately on unrecoverable auth/bad-request errors
                if exc.code in (400, 401, 403):
                    raise last_err
                # Otherwise break inner loop to try next fallback model (e.g. 404/429/503)
                break
            except Exception as exc:
                last_err = exc
                break
    raise last_err or RuntimeError("All Gemini models failed")


def _build_live_context_text(snapshot: dict[str, Any]) -> str:
    """Distill live tension.json + market quotes + reports into a compact grounding block."""
    overall = snapshot.get("overall") or {}
    score = overall.get("score", "--")
    delta = overall.get("delta_24h", 0)
    tier = overall.get("tier", "")
    updated = snapshot.get("updated_at") or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    lines = [
        f"[DASHBOARD SNAPSHOT UTC: {updated}]",
        f"WW3 Outbreak Index: {score}/100 (24h delta: {delta:+.1f}p, tier: {tier})"
        if isinstance(delta, (int, float))
        else f"WW3 Outbreak Index: {score}/100 (tier: {tier})",
    ]

    # Regional fronts
    theaters = snapshot.get("theaters") or []
    if theaters:
        th_parts = []
        for t in theaters[:6]:
            th_parts.append(f"{t.get('name_ko') or t.get('name')}={t.get('score')}/100({t.get('status')})")
        lines.append("Regional Fronts: " + " | ".join(th_parts))

    # War Markets (top movers + key anchors + semiconductors)
    tape = snapshot.get("market_tape") or []
    if tape:
        key_syms = {"BZ=F", "GC=F", "NG=F", "^VIX", "KRW=X", "TWD=X", "ITA", "BTC-USD", "^SOX", "TSM", "005930.KS", "000660.KS", "ASML", "8035.T", "NVDA"}
        selected = [q for q in tape if q.get("symbol") in key_syms]
        mkt_lines = []
        for q in selected:
            pct = float(q.get("pct_change") or 0.0)
            mkt_lines.append(f"{q.get('symbol')}({q.get('label_ko') or q.get('label')}): {q.get('price')} ({pct:+.2f}%)")
        lines.append("War Markets & Semis: " + " | ".join(mkt_lines))

    # Official Ministries of Defense & Int'l Agency releases (CH-05)
    official_sigs = snapshot.get("official_signals") or [
        s for s in (snapshot.get("signals") or []) if s.get("channel") == "CH-05"
    ]
    if official_sigs:
        lines.append("OFFICIAL DEFENSE / INT'L AGENCY RELEASES (CH-05):")
        for s in official_sigs[:6]:
            lines.append(
                f"- [{s.get('theater', 'GLOBAL')}/{s.get('impact', 'MED')}] {s.get('title', '')} "
                f"(official_src: {s.get('source_name', '')})"
            )
    else:
        lines.append("OFFICIAL DEFENSE / INT'L AGENCY RELEASES (CH-05): No urgent official escalation bulletin in current cache.")

    # Independent OSINT & wire signals
    indep_sigs = snapshot.get("live_signals") or [
        s for s in (snapshot.get("signals") or []) if s.get("channel") != "CH-05"
    ]
    if indep_sigs:
        lines.append("INDEPENDENT OSINT & WIRE SIGNALS:")
        for s in indep_sigs[:10]:
            lines.append(
                f"- [{s.get('theater', 'GLOBAL')}/{s.get('impact', 'MED')}] {s.get('title', '')} "
                f"(src: {s.get('source_name', '')})"
            )

    # Multinational Embassy & Diplomatic Evacuation Monitor (US/UK/KR/JP/AU)
    emb = snapshot.get("embassy_status")
    if isinstance(emb, dict):
        cons = emb.get("consensus_theaters") or []
        emb_alerts = emb.get("alerts") or []
        if cons:
            cons_txt = ", ".join(
                f"{c.get('theater')}({','.join(c.get('governments') or [])}: {c.get('level_en')})"
                for c in cons[:3]
            )
            lines.append(f"MULTI-EMBASSY CONSENSUS ALERT (>=2 GOVS): {cons_txt}")
        else:
            lines.append(
                f"MULTINATIONAL EMBASSY MONITOR (US/UK/KR/JP/AU): "
                f"max_level={emb.get('max_level_en', 'None')}, alerts={emb.get('total_alerts', 0)}, consensus=False"
            )
        for ea in emb_alerts[:4]:
            lines.append(f"- [{ea.get('level_code')}/{ea.get('gov')}/{ea.get('theater')}] {ea.get('title', '')}")

    # Think-tank reports if provided
    reports = snapshot.get("reports") or []
    if reports:
        lines.append("Recent Think-Tank Reports:")
        for r in reports[:4]:
            lines.append(f"- [{r.get('source', '')}] {r.get('title', '')}")

    return "\n".join(lines)


def _build_fallback_briefing(snapshot: dict[str, Any], lang: str, needs_key: bool, error_note: str = "") -> dict[str, Any]:
    """Deterministic local J2 brief when GEMINI_API_KEY is not set or API quota is hit."""
    overall = snapshot.get("overall") or {}
    score = float(overall.get("score") or 0.0)
    delta = float(overall.get("delta_24h") or 0.0)
    theaters = sorted(snapshot.get("theaters") or [], key=lambda x: float(x.get("score") or 0), reverse=True)
    top_th = theaters[0] if theaters else {}
    tape = snapshot.get("market_tape") or []
    top_mkt = sorted(tape, key=lambda x: abs(float(x.get("pct_change") or 0)), reverse=True)[:3]
    signals = (snapshot.get("signals") or [])[:3]

    if lang == "en":
        headline = f"WW3 Index at {score:.1f}/100 ({delta:+.1f}p) — {top_th.get('name', 'Global')} leads regional tension"
        summary = (
            f"Automated local J2 digest (connect a free GEMINI_API_KEY in .env to unlock live Gemini 3.8 Flash analysis). "
            f"Highest regional front is {top_th.get('name', 'N/A')} at {top_th.get('score', '--')}/100."
        )
        key_points = [
            f"[{s.get('theater', 'GLOBAL')}] {s.get('title', '')}" for s in signals
        ] or ["Monitoring live OSINT, defense RSS, and 26 market benchmarks."]
        mkt_str = ", ".join(f"{q.get('symbol')} {float(q.get('pct_change') or 0):+.2f}%" for q in top_mkt)
        market_read = f"Top 24h movers across 26 tracked war markets: {mkt_str or 'No major swings'}."
        watch_next = "Watch cross-asset confirmation between Oil/Gold/FX and Semiconductor Supply-Chain anchors (^SOX, TSM, Samsung, Hynix)."
    else:
        top_th_name = str(top_th.get("name_ko") or "글로벌").strip()
        top_th_disp = top_th_name if top_th_name.endswith("전선") else f"{top_th_name} 전선"
        headline = f"현재 WW3 지수 {score:.1f}/100 ({delta:+.1f}p) — {top_th_disp} 긴장 최고"
        summary = (
            f"현재 로컬 규칙 기반 J2 요약 모드입니다(무료 GEMINI_API_KEY를 .env에 입력하면 Gemini 3.8 Flash 실시간 분석이 활성화됩니다). "
            f"5대 전선 중 {top_th.get('name_ko') or '주요 전선'}이 {top_th.get('score', '--')}/100으로 가장 높습니다."
        )
        key_points = [
            f"[{s.get('theater', 'GLOBAL')}] {s.get('title', '')}" for s in signals
        ] or ["실시간 OSINT·국방 RSS 및 26종 전쟁 시장을 추적 중입니다."]
        mkt_str = ", ".join(f"{q.get('label_ko') or q.get('symbol')} {float(q.get('pct_change') or 0):+.2f}%" for q in top_mkt)
        market_read = f"26종 전쟁 시장 중 최근 변동 상위: {mkt_str or '특이 변동 없음'}."
        watch_next = "유가·금·주요국 환율과 반도체 안보 7종(SOX·TSMC·삼성·하이닉스)의 동반 충격 여부를 주시하세요."

    off_sigs = snapshot.get("official_signals") or []
    if lang == "en":
        div_obj = {
            "level": "MODERATE" if abs(delta) >= 2.0 else "LOW",
            "official_claim": (
                f"{off_sigs[0].get('source_name', 'Official')}: {off_sigs[0].get('title', '')}"
                if off_sigs
                else "No urgent official MoD/NATO/IAEA escalation bulletin in current window."
            ),
            "ground_reality": market_read,
            "verdict": "Connect live Gemini 3.8 Flash for real-time cross-examination of official statements vs. OSINT and market pricing.",
        }
    else:
        div_obj = {
            "level": "MODERATE" if abs(delta) >= 2.0 else "LOW",
            "official_claim": (
                f"{off_sigs[0].get('source_name', '공식 채널')}: {off_sigs[0].get('title', '')}"
                if off_sigs
                else "현재 수집 구간 내 긴급 공식 국방부·NATO·IAEA 경보 발령 없음."
            ),
            "ground_reality": market_read,
            "verdict": "실시간 Gemini 3.8 Flash 연결 시 공식 국방부 성명과 OSINT·시장 가격 간 괴리를 자동 대조합니다.",
        }

    return {
        "ok": True,
        "mode": "fallback",
        "model": "local-rule-engine",
        "needs_api_key": needs_key,
        "error_note": error_note,
        "lang": lang,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "briefing": {
            "headline": headline,
            "summary": summary,
            "key_points": key_points[:3],
            "market_read": market_read,
            "watch_next": watch_next,
            "narrative_divergence": div_obj,
        },
    }


def _strip_json_fences(raw: str) -> str:
    txt = raw.strip()
    txt = re.sub(r"^```(?:json)?\s*", "", txt)
    txt = re.sub(r"\s*```$", "", txt)
    return txt.strip()


def get_ai_briefing(snapshot: dict[str, Any], lang: str = "ko", force_fresh: bool = False) -> dict[str, Any]:
    lang = "en" if str(lang).lower().startswith("en") else "ko"
    api_key = _load_api_key()
    if not api_key:
        return _build_fallback_briefing(snapshot, lang, needs_key=True)

    now_ts = time.monotonic()
    if not force_fresh:
        with _BRIEFING_LOCK:
            cached = _BRIEFING_CACHE.get(lang)
            if cached and now_ts < float(cached.get("_expires_at", 0.0)):
                out = dict(cached)
                out.pop("_expires_at", None)
                out["cached"] = True
                return out

    context_text = _build_live_context_text(snapshot)
    if lang == "en":
        sys_inst = (
            "You are a senior defense intelligence (J2) analyst for the WHERE IS WW3? dashboard. "
            "Ground EVERY claim strictly in the provided live dashboard snapshot. Never invent events, "
            "never give investment advice, and never claim war is guaranteed. Respond ONLY in valid JSON "
            'with exact keys: "headline" (string, <=90 chars), "summary" (string, 2 concise sentences), '
            '"key_points" (array of 3 concise bullet strings citing real signals/scores), '
            '"market_read" (string, 1-2 sentences analyzing oil/gold/FX vs semiconductor supply chain), '
            '"watch_next" (string, 1 concise actionable monitoring trigger), '
            '"narrative_divergence" (object with keys: "level" ["LOW"|"MODERATE"|"HIGH"], '
            '"official_claim" [1 concise sentence on official MoD/NATO/IAEA statements or absence thereof], '
            '"ground_reality" [1 concise sentence on what independent OSINT & 26 war markets show], '
            '"verdict" [1 crisp sentence judging whether official rhetoric aligns with or diverges from ground/market reality]).'
        )
        user_prompt = f"Generate the live J2 situation briefing including Narrative Divergence in English from this telemetry:\n\n{context_text}"
    else:
        sys_inst = (
            "당신은 'WHERE IS WW3?' 대시보드의 수석 국방정보(J2) 분석관입니다. "
            "반드시 제공된 실시간 스냅샷 수치·공식 국방 발표(CH-05)·민간 OSINT·26종 시장 데이터만 근거로 분석하세요. "
            "없는 사건을 지어내거나 투자 권유·전쟁 발발 단정을 절대 하지 마세요. "
            "반드시 아래 키만 포함한 순수 JSON으로만 응답하세요: "
            '"headline" (문자열, 45자 이내 한국어 핵심 헤드라인), '
            '"summary" (문자열, 2문장 한국어 상황 요약), '
            '"key_points" (실제 시그널·수치를 인용한 한국어 핵심 포인트 3개 문자열 배열), '
            '"market_read" (문자열, 1~2문장 유가·금·환율과 반도체 공급망 교차 해석), '
            '"watch_next" (문자열, 1문장 다음 핵심 주시 포인트), '
            '"narrative_divergence" (객체: "level" ["LOW"|"MODERATE"|"HIGH" 중 택1], '
            '"official_claim" [1문장: 공식 국방부·NATO·IAEA 발표 요지 또는 특이 경보 부재 명시], '
            '"ground_reality" [1문장: 독립 OSINT·외신 및 26종 전쟁 시장이 실제로 보여주는 신호], '
            '"verdict" [1문장: 공식 발표와 시장·현장 반응이 일치하는지 괴리가 있는지 J2 이면 해석]).'
        )
        user_prompt = f"아래 실시간 대시보드 데이터를 기반으로 최신 J2 상황 브리핑과 '공식 발표 vs 시장·OSINT 괴리 분석'을 한국어 JSON으로 작성하세요:\n\n{context_text}"

    try:
        raw_text, model_used = _call_gemini(
            api_key,
            sys_inst,
            user_prompt,
            json_mode=True,
            max_tokens=1800,
            temperature=0.2,
        )
        parsed = json.loads(_strip_json_fences(raw_text))
        kp = parsed.get("key_points")
        if not isinstance(kp, list) or not kp:
            kp = []
        raw_div = parsed.get("narrative_divergence")
        div_clean = None
        if isinstance(raw_div, dict):
            lvl = str(raw_div.get("level") or "LOW").upper().strip()
            if lvl not in ("LOW", "MODERATE", "HIGH"):
                lvl = "MODERATE"
            oc = str(raw_div.get("official_claim") or "").strip()
            gr = str(raw_div.get("ground_reality") or "").strip()
            vd = str(raw_div.get("verdict") or "").strip()
            if oc or gr or vd:
                div_clean = {
                    "level": lvl,
                    "official_claim": oc,
                    "ground_reality": gr,
                    "verdict": vd,
                }
        brief = {
            "headline": str(parsed.get("headline") or "").strip(),
            "summary": str(parsed.get("summary") or "").strip(),
            "key_points": [str(x).strip() for x in kp[:3] if str(x).strip()],
            "market_read": str(parsed.get("market_read") or "").strip(),
            "watch_next": str(parsed.get("watch_next") or "").strip(),
            "narrative_divergence": div_clean,
        }
        if not brief["headline"] or not brief["summary"]:
            raise ValueError("Incomplete JSON fields from Gemini")
        result = {
            "ok": True,
            "mode": "gemini",
            "model": model_used,
            "needs_api_key": False,
            "cached": False,
            "lang": lang,
            "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "briefing": brief,
        }
        with _BRIEFING_LOCK:
            stored = dict(result)
            stored["_expires_at"] = time.monotonic() + BRIEFING_TTL_SECONDS
            _BRIEFING_CACHE[lang] = stored
        return result
    except Exception as exc:
        return _build_fallback_briefing(snapshot, lang, needs_key=False, error_note=str(exc)[:180])


def _check_rate_limit(client_ip: str) -> bool:
    now = time.monotonic()
    with _ASK_LOCK:
        bucket = [t for t in _RATE_BUCKETS.get(client_ip, []) if now - t < RATE_LIMIT_WINDOW_SEC]
        if len(bucket) >= RATE_LIMIT_MAX_REQ:
            _RATE_BUCKETS[client_ip] = bucket
            return False
        bucket.append(now)
        _RATE_BUCKETS[client_ip] = bucket
        return True


def ask_ai_analyst(
    question: str,
    snapshot: dict[str, Any],
    lang: str = "ko",
    client_ip: str = "127.0.0.1",
) -> tuple[int, dict[str, Any]]:
    lang = "en" if str(lang).lower().startswith("en") else "ko"
    q_clean = re.sub(r"\s+", " ", str(question or "")).strip()
    if not q_clean:
        return 400, {"ok": False, "error": "질문을 입력해 주세요." if lang == "ko" else "Please enter a question."}
    if len(q_clean) > 400:
        q_clean = q_clean[:400]

    api_key = _load_api_key()
    if not api_key:
        msg = (
            "무료 Gemini API 키가 아직 설정되지 않았습니다. 프로젝트 루트의 `.env` 파일에 "
            "`GEMINI_API_KEY=발급받은키`를 저장하고 서버를 재시작하면 실시간 AI 질의응답이 바로 활성화됩니다."
            if lang == "ko"
            else "No GEMINI_API_KEY configured yet. Add GEMINI_API_KEY=your_key to .env in the project root and restart the server."
        )
        return 200, {
            "ok": True,
            "mode": "fallback",
            "needs_api_key": True,
            "model": "none",
            "answer": msg,
        }

    cache_key = f"{lang}:{q_clean.lower()}"
    now_ts = time.monotonic()
    with _ASK_LOCK:
        cached = _ASK_CACHE.get(cache_key)
        if cached and now_ts < float(cached.get("_expires_at", 0.0)):
            out = dict(cached)
            out.pop("_expires_at", None)
            out["cached"] = True
            return 200, out

    if not _check_rate_limit(client_ip):
        return 429, {
            "ok": False,
            "error": (
                "무료 API 쿼터 보호를 위해 10분당 12회로 제한됩니다. 잠시 후 다시 시도해 주세요."
                if lang == "ko"
                else "Rate limit reached (12 questions / 10 min) to protect free-tier quota. Please wait briefly."
            ),
        }

    context_text = _build_live_context_text(snapshot)
    if lang == "en":
        sys_inst = (
            "You are the WHERE IS WW3? Defense & Geo-Market AI Analyst. "
            "Answer concisely (3-5 crisp sentences or 3 bullets) grounded STRICTLY in the provided live telemetry. "
            "Cite concrete numbers, tickers, or signal titles from the snapshot. "
            "If the snapshot does not contain the requested fact, state that clearly instead of guessing. "
            "Never give buy/sell investment advice or claim war is certain."
        )
    else:
        sys_inst = (
            "당신은 'WHERE IS WW3?' 국방·지정학 금융 AI 애널리스트입니다. "
            "반드시 제공된 실시간 대시보드 데이터(지수·5대 전선·26종 시장·OSINT 시그널)만을 근거로 "
            "핵심만 간결하게(3~5문장 또는 불릿 3개) 한국어로 답변하세요. "
            "실제 수치와 종목·시그널을 인용하되, 데이터에 없는 내용은 추측하지 말고 확인 불가라고 말하세요. "
            "투자 매수/매도 권유나 전쟁 발발 단정 표현은 금지합니다."
        )

    user_prompt = f"LIVE TELEMETRY:\n{context_text}\n\nUSER QUESTION:\n{q_clean}"
    try:
        answer_text, model_used = _call_gemini(
            api_key,
            sys_inst,
            user_prompt,
            json_mode=False,
            max_tokens=650,
            temperature=0.25,
        )
        result = {
            "ok": True,
            "mode": "gemini",
            "needs_api_key": False,
            "cached": False,
            "model": model_used,
            "answer": answer_text,
            "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        with _ASK_LOCK:
            stored = dict(result)
            stored["_expires_at"] = time.monotonic() + ASK_CACHE_TTL_SECONDS
            _ASK_CACHE[cache_key] = stored
        return 200, result
    except Exception as exc:
        return 502, {
            "ok": False,
            "error": (
                f"Gemini API 호출 중 오류가 발생했습니다: {str(exc)[:160]}"
                if lang == "ko"
                else f"Gemini API error: {str(exc)[:160]}"
            ),
        }
